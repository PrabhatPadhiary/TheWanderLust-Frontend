import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

/**
 * The trip features the app has had and the website is catching up on:
 * announcements, polls, settling up, stays, weather and the trip actions.
 * Same server endpoints as the app (Wayraa-Mobile/src/services).
 */

export const ANNOUNCEMENT_MAX_LENGTH = 500;

export interface Announcement {
  id: string;
  text: string;
  createdAt: string;
  editedAt: string | null;
  author: { id: string; name: string; photoUrl: string | null } | null;
}

export const POLL_QUESTION_MAX = 140;
export const POLL_OPTION_MAX = 120;
export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 6;

export interface PollPerson { id: string; name: string; photoUrl: string | null; }

export interface PollOption {
  id: string;
  text: string;
  tripPlaceId: string | null;
  photoUrl: string | null;
  category: string | null;
  votes: number;
  voters: PollPerson[];
}

/** "Dinner on Day 2: where?" with 2–6 options. One vote each, changeable while open. */
export interface Poll {
  id: string;
  question: string;
  scheduledDate: string | null;
  slot: string | null;
  closesAt: string | null;
  closedAt: string | null;
  isClosed: boolean;
  itineraryItemId: string | null;
  createdAt: string;
  createdBy: PollPerson | null;
  totalVotes: number;
  myOptionId: string | null;
  leadingOptionIds: string[];
  /** Owners and members vote; viewers only see. */
  canVote: boolean;
  /** The poll's creator or the trip owner can end or delete it. */
  canManage: boolean;
  options: PollOption[];
}

export interface NewPoll {
  question: string;
  options: { text?: string; tripPlaceId?: string }[];
  scheduledDate?: string | null;
  slot?: string | null;
  closesAt?: string | null;
}

// ── Money: who owes whom, worked out by the server (splits included) ──

export interface BalancePerson {
  userId: string;
  name: string;
  photoUrl: string | null;
  /** Only for people still on the trip, so friends can pay them back. */
  upiId: string | null;
  onTrip: boolean;
  paid: number;
  share: number;
  /** Owed to them (positive) or owed by them (negative), after repayments. */
  net: number;
}

export interface BalanceTransfer { fromUserId: string; toUserId: string; amount: number; }

export interface Settlement {
  id: string;
  fromUserId: string;
  toUserId: string;
  amount: number;
  date: string;
  createdByUserId: string;
  createdAt: string;
}

export interface Balances { people: BalancePerson[]; transfers: BalanceTransfer[]; settlements: Settlement[]; }

/** "name@bank": letters, digits, . _ - before the @, a bank handle after. */
const UPI_ID_RE = /^[a-z0-9._-]{2,}@[a-z][a-z0-9.-]{1,}$/;
export const normalizeUpiId = (v: string | null | undefined) => (v || '').trim().toLowerCase();
export const isValidUpiId = (v: string) => { const id = normalizeUpiId(v); return id.length <= 100 && UPI_ID_RE.test(id); };
/** UPI only moves rupees. */
export const isRupee = (currency: string | null | undefined) => currency === '₹' || currency === 'INR';

/** upi://pay link for a person-to-person payment (as the app builds it). */
export function upiPayLink(p: { upiId: string; name?: string; amount: number; note?: string }): string {
  const params: [string, string][] = ([
    ['pa', normalizeUpiId(p.upiId)],
    ['pn', (p.name || '').trim().slice(0, 40)],
    ['am', (Math.round(Number(p.amount) * 100) / 100).toFixed(2)],
    ['cu', 'INR'],
    ['tn', (p.note || '').trim().slice(0, 50)],
  ] as [string, string][]).filter(([, v]) => v);
  return `upi://pay?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

// ── Trip actions ──

export interface ShareLinks { member: { id: string } | null; viewer: { id: string } | null; }
export interface OtherTripChecklistItem { title: string; category: string; tripName: string; }

// ── Stays ──

export interface StayBody {
  placeName?: string | null;
  placeId?: string | null;
  /** YYYY-MM-DD, or null for no nights. */
  checkIn: string | null;
  checkOut: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  bookingUrl?: string | null;
  confirmationCode?: string | null;
  notes?: string | null;
}

export interface SavedStay {
  id: string;
  destinationId: string;
  placeId: string;
  placeName: string;
  category: string;
  notes: string | null;
  isCustom: boolean;
  checkIn: string | null;
  checkOut: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
  bookingUrl: string | null;
  confirmationCode: string | null;
  photoUrl: string | null;
}

// ── Weather (Google, through our server) ──

export type Sky = 'clear' | 'partly' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog';
export interface WeatherNow { sky: Sky; text: string | null; temp: number | null; isDaytime: boolean; at: string; fetchedAt: string; }
export interface WeatherDay {
  date: string; sky: Sky; text: string | null; nightSky: Sky | null;
  high: number | null; low: number | null; rainChance: number | null; sunrise: string | null; sunset: string | null;
}
export interface StopWeather { destinationId: string; timeZone: string | null; forecastAt: string; now: WeatherNow | null; days: WeatherDay[]; }
export interface TripWeather { destinations: StopWeather[]; }

/** An ISO time in ms (Google and .NET write up to 9 decimals of a second). */
export function parseTime(iso: string | null | undefined): number {
  return iso ? Date.parse(String(iso).replace(/(\.\d{3})\d+/, '$1')) : NaN;
}

const WEATHER_ASK_AGAIN_MS = 20 * 60 * 1000;
const WEATHER_NOW_MAX_MS = 55 * 60 * 1000;          // Google: keep current conditions ≤ 1 hour
const WEATHER_FORECAST_MAX_MS = 23 * 60 * 60 * 1000; // Google: keep daily forecasts ≤ 24 hours

/** Only what may still be kept and shown. */
export function freshWeather(data: TripWeather | null | undefined): TripWeather {
  const age = (iso: string | null | undefined) => { const t = parseTime(iso); return Number.isFinite(t) ? Date.now() - t : Infinity; };
  return {
    destinations: (data?.destinations || [])
      .map(d => ({
        ...d,
        now: d.now && age(d.now.fetchedAt) < WEATHER_NOW_MAX_MS ? d.now : null,
        days: age(d.forecastAt) < WEATHER_FORECAST_MAX_MS ? d.days || [] : [],
      }))
      .filter(d => d.now || d.days.length),
  };
}

/** A server refusal worth showing as is ("Keep it under 500 characters."). */
export function messageFrom(err: unknown, fallback: string): string {
  const e = err as HttpErrorResponse;
  if (e?.status === 400 && typeof e.error === 'string' && e.error.length < 200) return e.error.replace(/^"|"$/g, '');
  if (e?.status === 403) return 'Only the trip owner can do that.';
  if (e?.status === 0) return 'No connection. Check your internet and try again.';
  return fallback;
}

@Injectable({ providedIn: 'root' })
export class TripExtrasService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  /** A signed-in call to /api/trips/{tripId}/... */
  private request<T>(method: string, tripId: string, path: string, body?: unknown): Promise<T> {
    return this.call<T>(method, `/trips/${encodeURIComponent(tripId)}${path}`, body);
  }

  /** A signed-in call to /api/... */
  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    await this.auth.authReady;
    const token = await this.auth.getFirebaseToken();
    if (!token) throw new HttpErrorResponse({ status: 401, error: 'Not signed in' });
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return firstValueFrom(this.http.request<T>(method, `${environment.apiUrl}${path}`, { headers, body }));
  }

  // ── Announcements: everyone reads; only the owner posts, edits, deletes ──

  getAnnouncements(tripId: string): Promise<Announcement[]> {
    return this.request<Announcement[]>('GET', tripId, '/announcements').then(r => Array.isArray(r) ? r : []);
  }

  postAnnouncement(tripId: string, text: string): Promise<Announcement> {
    return this.request('POST', tripId, '/announcements', { text });
  }

  updateAnnouncement(tripId: string, id: string, text: string): Promise<Announcement> {
    return this.request('PUT', tripId, `/announcements/${encodeURIComponent(id)}`, { text });
  }

  deleteAnnouncement(tripId: string, id: string): Promise<unknown> {
    return this.request('DELETE', tripId, `/announcements/${encodeURIComponent(id)}`);
  }

  // ── Polls: owners and members start and vote; viewers only see ──

  getPolls(tripId: string): Promise<Poll[]> {
    return this.request<Poll[]>('GET', tripId, '/polls').then(r => Array.isArray(r) ? r : []);
  }

  createPoll(tripId: string, poll: NewPoll): Promise<Poll> {
    return this.request('POST', tripId, '/polls', poll);
  }

  vote(tripId: string, pollId: string, optionId: string): Promise<Poll> {
    return this.request('PUT', tripId, `/polls/${encodeURIComponent(pollId)}/vote`, { optionId });
  }

  unvote(tripId: string, pollId: string): Promise<Poll> {
    return this.request('DELETE', tripId, `/polls/${encodeURIComponent(pollId)}/vote`);
  }

  closePoll(tripId: string, pollId: string): Promise<Poll> {
    return this.request('POST', tripId, `/polls/${encodeURIComponent(pollId)}/close`);
  }

  /** After the winner was added to the plan: remember which stop it became. */
  linkPollToItinerary(tripId: string, pollId: string, itineraryItemId: string): Promise<unknown> {
    return this.request('PUT', tripId, `/polls/${encodeURIComponent(pollId)}/itinerary`, { itineraryItemId });
  }

  deletePoll(tripId: string, pollId: string): Promise<unknown> {
    return this.request('DELETE', tripId, `/polls/${encodeURIComponent(pollId)}`);
  }

  // ── Settling up ──

  getBalances(tripId: string): Promise<Balances> {
    return this.request('GET', tripId, '/expenses/balances');
  }

  /** "I paid Arjun back": returns the new balances. */
  settleUp(tripId: string, t: BalanceTransfer): Promise<Balances> {
    return this.request('POST', tripId, '/expenses/settlements', {
      fromUserId: t.fromUserId, toUserId: t.toUserId, amount: t.amount,
    });
  }

  deleteSettlement(tripId: string, settlementId: string): Promise<Balances> {
    return this.request('DELETE', tripId, `/expenses/settlements/${encodeURIComponent(settlementId)}`);
  }

  /** Your UPI ID, so friends can pay you back (empty clears it). */
  async updateMyUpiId(upiId: string): Promise<string | null> {
    const res = await this.call<{ upiId: string | null }>('PUT', '/users/me/upi', { upiId: normalizeUpiId(upiId) });
    return res?.upiId ?? null;
  }

  // ── Weather: kept in memory only, asked again after 20 minutes ──

  private weatherCache = new Map<string, { at: number; data: TripWeather }>();
  private weatherInflight = new Map<string, Promise<TripWeather>>();

  /** The trip's weather (stops visited now or in the next ~10 days). Never throws. */
  getTripWeather(tripId: string): Promise<TripWeather> {
    const saved = this.weatherCache.get(tripId);
    if (saved && Date.now() - saved.at < WEATHER_ASK_AGAIN_MS) return Promise.resolve(freshWeather(saved.data));
    const going = this.weatherInflight.get(tripId);
    if (going) return going;
    const req = this.request<TripWeather>('GET', tripId, '/weather')
      .then(data => { this.weatherCache.set(tripId, { at: Date.now(), data }); return freshWeather(data); })
      .catch(() => freshWeather(saved?.data))
      .finally(() => this.weatherInflight.delete(tripId));
    this.weatherInflight.set(tripId, req);
    return req;
  }

  // ── Trip actions ──

  /** The trip's lasting invite links, one per role (made the first time). */
  getShareLinks(tripId: string): Promise<ShareLinks> {
    return this.call('GET', `/trips/${encodeURIComponent(tripId)}/share-links`);
  }

  /** A new link for a role; the old one stops working (owner only). */
  resetShareLink(tripId: string, role: 'member' | 'viewer'): Promise<ShareLinks> {
    return this.call('POST', `/trips/${encodeURIComponent(tripId)}/share-links/reset`, { role });
  }

  /** The trip's public link id (wayraa.com/t/<id>), or null when it's off. Owner and editors. */
  async getPublicLink(tripId: string): Promise<string | null> {
    const res = await this.call<{ id: string | null }>('GET', `/trips/${encodeURIComponent(tripId)}/public-link`);
    return res?.id || null;
  }

  /** Turn the public link on, or replace it (the old one stops working). Owner only. */
  async createPublicLink(tripId: string): Promise<string | null> {
    const res = await this.call<{ id: string | null }>('POST', `/trips/${encodeURIComponent(tripId)}/public-link`);
    return res?.id || null;
  }

  /** Turn the public link off. Owner only. */
  async deletePublicLink(tripId: string): Promise<void> {
    await this.call('DELETE', `/trips/${encodeURIComponent(tripId)}/public-link`);
  }

  /** "Use this plan again": a copy you own; with a start date, the day plans move to it. */
  duplicateTrip(tripId: string, name: string, startDate: string | null): Promise<{ id: string; name: string }> {
    return this.call('POST', `/Trips/${encodeURIComponent(tripId)}/duplicate`, { name: name || null, startDate: startDate || null });
  }

  /** Leave a trip you joined (refused while you owe or are owed money on it). */
  leaveTrip(tripId: string): Promise<unknown> {
    return this.request('POST', tripId, '/members/leave');
  }

  setPrimaryDestination(tripId: string, destinationId: string): Promise<{ primaryDestinationId: string; primaryDestination: string }> {
    return this.call('PUT', `/Trips/${encodeURIComponent(tripId)}/primary-destination`, { destinationId });
  }

  /** What you've had on your other trips' checklists, newest first, one per name. */
  checklistFromOtherTrips(tripId: string): Promise<OtherTripChecklistItem[]> {
    return this.request<OtherTripChecklistItem[]>('GET', tripId, '/checklist/from-other-trips').then(r => Array.isArray(r) ? r : []);
  }

  // ── Stays: a saved place of the stay kind, with nights ──

  /** A stay made by hand (an Airbnb, a friend's flat) on a stop. */
  addCustomStay(tripId: string, destinationId: string, body: StayBody): Promise<SavedStay> {
    return this.request('POST', tripId, `/destinations/${encodeURIComponent(destinationId)}/places`, {
      ...body, isCustom: true, category: 'stay', placeId: body.placeId || '', placeName: body.placeName || '',
    });
  }

  /** All of a stay's details at once (what's left out is cleared). */
  updateStay(tripPlaceId: string, body: StayBody): Promise<SavedStay> {
    return this.call('PUT', `/trip-places/${encodeURIComponent(tripPlaceId)}/stay`, body);
  }

  removeTripPlace(tripPlaceId: string): Promise<unknown> {
    return this.call('DELETE', `/trip-places/${encodeURIComponent(tripPlaceId)}`);
  }
}
