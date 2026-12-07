import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { environment } from '../../environments/environment';

/**
 * A place suggestion, in the shape the templates have always used
 * (Google's old autocomplete prediction).
 */
export interface PlacePrediction {
  place_id: string;
  description: string;
  structured_formatting: { main_text: string; secondary_text: string };
  types: string[];
}

/** A place found by free text (add a place to a trip, tag a place in a story). */
export interface FoundPlace {
  placeId: string;
  name: string;
  vicinity: string;
  lat: number | null;
  lng: number | null;
  rating: number | null;
  userRatingsTotal: number | null;
  types: string[];
  /** Our photo proxy link, or null. Not stored: the server finds it again by place id. */
  photoUrl: string | null;
}

/** A place's name and position. */
export interface PlaceBasics {
  placeId: string;
  name: string;
  lat: number | null;
  lng: number | null;
}

/**
 * Every Google Places lookup the website makes goes through our server, so
 * they all count against the server's own quotas in Google Cloud and the
 * website's Maps key only draws maps. A failed lookup gives an empty answer:
 * the search box just shows nothing.
 */
@Injectable({ providedIn: 'root' })
export class PlaceLookupService {
  private baseUrl = `${environment.apiUrl}/Destinations`;

  constructor(private http: HttpClient) {}

  /**
   * Suggestions for what's been typed. By default cities, regions and
   * countries; scope 'all' also gives specific places.
   */
  predictions(input: string, opts: { scope?: 'regions' | 'all' } = {}): Observable<PlacePrediction[]> {
    let params = new HttpParams().set('query', input);
    if (opts.scope === 'all') params = params.set('scope', 'all');
    return this.http
      .get<{ placeId: string; name: string; description: string; secondary: string; types: string[] }[]>(
        `${this.baseUrl}/search`, { params })
      .pipe(
        map(list => (list || []).map(p => ({
          place_id: p.placeId,
          description: p.description || p.name,
          structured_formatting: { main_text: p.name || p.description, secondary_text: p.secondary || '' },
          types: p.types || [],
        }))),
        catchError(() => of([] as PlacePrediction[])),
      );
  }

  /** A few places matching free text, optionally near a point and of one kind. */
  find(query: string, opts: { lat?: number | null; lng?: number | null; type?: 'tourist_attraction' | 'restaurant' | 'lodging' } = {}): Observable<FoundPlace[]> {
    let params = new HttpParams().set('query', query);
    if (opts.lat != null && opts.lng != null) params = params.set('lat', opts.lat).set('lng', opts.lng);
    if (opts.type) params = params.set('type', opts.type);
    return this.http.get<FoundPlace[]>(`${this.baseUrl}/find`, { params }).pipe(
      map(list => list || []),
      catchError(() => of([] as FoundPlace[])),
    );
  }

  /** A place's name and position, or null. */
  place(placeId: string): Observable<PlaceBasics | null> {
    return this.http.get<PlaceBasics>(`${this.baseUrl}/place`, { params: { placeId } }).pipe(
      catchError(() => of(null)),
    );
  }

  /** Link to a place's main photo (looked up by the server when it loads). */
  photoUrl(placeId: string): string {
    return `${this.baseUrl}/place-photo?placeId=${encodeURIComponent(placeId)}&maxWidth=800`;
  }
}
