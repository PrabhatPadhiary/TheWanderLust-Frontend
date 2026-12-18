import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { PlaceDto } from '../models/destination.model';

/**
 * Explore's data, as in the app: places near you, places of a kind (beaches,
 * mountains…) near you, and tours (Viator). Answers are kept in memory for
 * the visit, so going back and forth costs nothing. Google photos are the
 * whole Places bill, so pages show them lazily (loading="lazy") and only
 * when the visitor asks for places near them.
 */

export interface NearbyPlace {
  placeId: string;
  name: string;
  vicinity: string;
  rating: number;
  userRatingsTotal: number;
  openNow?: boolean | null;
  photoReference: string;
  lat: number;
  lng: number;
  /** Built from photoReference through our photo proxy, or null. */
  photoUrl: string | null;
  distanceKm?: number;
}

export interface ThemePlace extends PlaceDto {
  distanceKm?: number | null;
}

export interface TourCard {
  id: string;
  title: string;
  imageUrl?: string | null;
  rating?: number | null;
  reviewCount: number;
  durationMinutes?: number | null;
  durationToMinutes?: number | null;
  fromPrice?: number | null;
  currency: string;
  freeCancellation: boolean;
  bookingUrl: string;
}

export interface Tours {
  areaName?: string | null;
  scope: string;
  seeAllUrl?: string | null;
  items: TourCard[];
}

export interface TourPoint { name?: string | null; address?: string | null; description?: string | null; latitude?: number | null; longitude?: number | null }
export interface TourStop { name?: string | null; description?: string | null; durationMinutes?: number | null; day?: string | null; passBy: boolean; admissionIncluded?: boolean | null }

export interface TourDetail {
  id: string;
  title: string;
  description?: string | null;
  images: string[];
  rating?: number | null;
  reviewCount: number;
  durationMinutes?: number | null;
  durationToMinutes?: number | null;
  freeCancellation: boolean;
  cancellationPolicy?: string | null;
  instantConfirmation: boolean;
  privateTour: boolean;
  skipTheLine: boolean;
  maxGroupSize?: number | null;
  languages: string[];
  inclusions: string[];
  exclusions: string[];
  goodToKnow: string[];
  stops: TourStop[];
  itineraryText?: string | null;
  meetingPoint?: TourPoint | null;
  endPoint?: TourPoint | null;
  pickup?: string | null;
  pickupNote?: string | null;
  ticketInfo?: string | null;
  pricePer?: string | null;
  bookingUrl: string;
}

export interface Coords { lat: number; lng: number }

/** Distance in km between two points. */
export function kmBetween(a: Coords, b: Coords): number {
  const rad = (d: number) => d * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export function distanceLabel(km: number | null | undefined): string {
  if (km == null) return '';
  return km < 1 ? `${Math.round(km * 1000)} m away` : `${km < 10 ? km.toFixed(1) : Math.round(km)} km away`;
}

/** "2 hours", "1–2 hours", "45 min", "3 days". */
export function durationLabel(from?: number | null, to?: number | null): string {
  if (!from) return '';
  const one = (m: number) => m >= 1440 ? `${Math.round(m / 1440)} day${Math.round(m / 1440) === 1 ? '' : 's'}`
    : m >= 60 ? `${+(m / 60).toFixed(1)} hour${m === 60 ? '' : 's'}` : `${m} min`;
  if (to && to > from) {
    if (from >= 60 && to < 1440) return `${+(from / 60).toFixed(1)}–${+(to / 60).toFixed(1)} hours`;
    return `${one(from)} – ${one(to)}`;
  }
  return one(from);
}

export function priceLabel(price?: number | null, currency = 'INR'): string {
  if (price == null) return '';
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(price);
  } catch {
    return `${currency} ${Math.round(price)}`;
  }
}

@Injectable({ providedIn: 'root' })
export class ExploreService {
  private http = inject(HttpClient);
  private api = environment.apiUrl;
  private cache = new Map<string, Promise<any>>();
  /** Where the visitor is, once they've said yes this visit. */
  coords: Coords | null = null;

  /** The browser's location (asks once), or null if refused / not available. */
  locate(): Promise<Coords | null> {
    if (this.coords) return Promise.resolve(this.coords);
    if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
    return new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(
        p => {
          this.coords = { lat: +p.coords.latitude.toFixed(4), lng: +p.coords.longitude.toFixed(4) };
          resolve(this.coords);
        },
        () => resolve(null),
        { enableHighAccuracy: false, timeout: 12000, maximumAge: 10 * 60 * 1000 },
      );
    });
  }

  /** Whether the visitor already allowed location (so it can load without asking). */
  async locationAllowed(): Promise<boolean> {
    try {
      const p = await (navigator as any).permissions?.query({ name: 'geolocation' });
      return p?.state === 'granted';
    } catch {
      return false;
    }
  }

  photoUrl(reference: string, placeId?: string): string | null {
    if (!reference) return null;
    const url = `${this.api}/Destinations/photo?reference=${encodeURIComponent(reference)}&maxWidth=800`;
    return placeId ? `${url}&placeId=${encodeURIComponent(placeId)}` : url;
  }

  /** Sights around a point (30 km), nearest first. */
  nearby(at: Coords, all = false): Promise<NearbyPlace[]> {
    const key = `nearby:${at.lat},${at.lng}:${all}`;
    return this.once(key, async () => {
      const list = await firstValueFrom(this.http.get<any[]>(`${this.api}/Destinations/nearby`, {
        params: { lat: at.lat, lng: at.lng, radius: 30000, all, limit: 20 },
      }));
      return (list || []).map(p => ({
        ...p,
        photoUrl: this.photoUrl(p.photoReference, p.placeId),
        distanceKm: kmBetween(at, { lat: p.lat, lng: p.lng }),
      })).sort((a, b) => a.distanceKm - b.distanceKm) as NearbyPlace[];
    });
  }

  /** Places of a kind around a point, nearest first (each with distanceKm). */
  byTheme(theme: string, at: Coords): Promise<ThemePlace[]> {
    return this.once(`theme:${theme}:${at.lat},${at.lng}`, async () =>
      (await firstValueFrom(this.http.get<ThemePlace[]>(`${this.api}/Destinations/by-category`, {
        params: { theme, lat: at.lat, lng: at.lng },
      }))) || []);
  }

  /** Tours in an area. Null when they couldn't load. */
  destinationTours(name: string, at: Coords): Promise<Tours | null> {
    return this.once(`tours:${name}:${at.lat},${at.lng}`, () =>
      firstValueFrom(this.http.get<Tours>(`${this.api}/Offers/activities/destination`, {
        params: { name, lat: at.lat, lng: at.lng },
      })), true);
  }

  /** One tour, null when Viator has no such tour; throws when it couldn't load. */
  tour(code: string): Promise<TourDetail | null> {
    return this.once(`tour:${code}`, async () => {
      try {
        return await firstValueFrom(this.http.get<TourDetail>(`${this.api}/Offers/activities/${encodeURIComponent(code)}`));
      } catch (e: any) {
        if (e?.status === 404 || e?.status === 400) return null;
        throw e;
      }
    });
  }

  /** Runs a load once per key; a failure isn't kept, so the next visit tries again. */
  private once<T>(key: string, load: () => Promise<T>, nullOnError = false): Promise<T> {
    const hit = this.cache.get(key);
    if (hit) return hit;
    const p = load().catch(e => {
      this.cache.delete(key);
      if (nullOnError) return null as T;
      throw e;
    });
    this.cache.set(key, p);
    return p;
  }
}
