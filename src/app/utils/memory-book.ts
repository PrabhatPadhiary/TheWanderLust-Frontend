import { TripResponse, ItineraryItemResponse } from '../services/trip.service';

/**
 * Memories: each finished trip is a book (the same as the app's
 * Wayraa-Mobile/src/utils/memoryBook.js). The website shows it as a story,
 * one page at a time: the cover, the title page, a collage, a page per
 * planned day (or the story's photos), the crew, the route and the end.
 * Day pages use only the story's photos and the trip's cover photo, never
 * stop photos (Google photos cost money).
 */

export type PageType = 'cover' | 'title' | 'collage' | 'day' | 'photos' | 'crew' | 'route' | 'theend';

export interface BookStory { id: string; title: string; body: string; photos: string[] }

export interface BookPage {
  type: PageType;
  key: string;
  /** Which day / photo page this is (0 up). */
  slot: number;
  photos: string[];
  /** Its page number between the covers, or null. */
  number: number | null;
  /** A number from the trip and page, so a page always looks the same. */
  seed: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_DAY_PAGES = 12;
const MAX_PHOTO_PAGES = 3;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Book cloth colours, one per book on the shelf. */
export const BOOK_COLORS = ['#2F5D50', '#8E3B3B', '#23407A', '#B5762E', '#5B3A8E', '#3F5A73'];
export const bookColor = (tint: number) => BOOK_COLORS[((tint % BOOK_COLORS.length) + BOOK_COLORS.length) % BOOK_COLORS.length];

export function hashOf(text: string): number {
  let h = 7;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** A date as its UTC-midnight timestamp, or null. */
export function utcDayOf(value: string | Date | null | undefined): number | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

/** A trip that's over (its last day is before today). */
export function isFinished(trip: TripResponse, now = new Date()): boolean {
  const end = utcDayOf(trip.endDate || trip.startDate);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return end != null && end < today;
}

export function yearOf(iso?: string | null): string {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime()) ? String(d.getUTCFullYear()) : '';
}

/** "28 Nov – 2 Dec", or "3–7 Dec". */
export function shortRange(trip: TripResponse): string {
  const s = trip.startDate ? new Date(trip.startDate) : null;
  const e = trip.endDate ? new Date(trip.endDate) : null;
  if (!s || Number.isNaN(s.getTime())) return '';
  if (!e || Number.isNaN(e.getTime())) return `${s.getUTCDate()} ${MONTHS[s.getUTCMonth()]}`;
  return s.getUTCMonth() === e.getUTCMonth()
    ? `${s.getUTCDate()}–${e.getUTCDate()} ${MONTHS[e.getUTCMonth()]}`
    : `${s.getUTCDate()} ${MONTHS[s.getUTCMonth()]} – ${e.getUTCDate()} ${MONTHS[e.getUTCMonth()]}`;
}

/** "SAT 6 DEC" */
export function dayLabel(day: number): string {
  const d = new Date(day);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`.toUpperCase();
}

/** The trip's main place name ("Goa"), else its name. */
export function placeOf(trip: TripResponse): string {
  const raw = trip.primaryDestination || trip.stops?.find(s => s.name)?.name || trip.name || '';
  return raw.split(',')[0].trim();
}

/** "Day 3" for a planned day, counted from the trip's first day. */
export function dayNumber(trip: TripResponse, day: number | null): number | null {
  const start = utcDayOf(trip.startDate);
  if (start == null || day == null) return null;
  const n = Math.round((day - start) / DAY_MS) + 1;
  return n > 0 ? n : null;
}

/** Stops with a position, in route order. */
export function mappedStops(trip: TripResponse) {
  return (trip.stops || []).filter(s => s && s.latitude != null && s.longitude != null) as
    { latitude: number; longitude: number; name?: string | null }[];
}

/** The planned days in order: [{ day, items }]. */
export function plannedDays(items: ItineraryItemResponse[] | null | undefined): { day: number; items: ItineraryItemResponse[] }[] {
  const byDay = new Map<number, ItineraryItemResponse[]>();
  (items || []).forEach(it => {
    const day = utcDayOf(it.scheduledDate);
    if (day == null) return;
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day)!.push(it);
  });
  return [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([day, list]) => ({
    day,
    items: list.sort((a, b) => (a.startTime || '99').localeCompare(b.startTime || '99') || (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
  }));
}

/** Your own stories by trip id; a trip with several keeps the one with the most photos. */
export function storiesByTrip(journals: { id: string; tripId?: string | null; title?: string; body?: string; photos?: { url: string; order: number }[] }[]): Map<string, BookStory> {
  const map = new Map<string, BookStory>();
  (journals || []).forEach(j => {
    if (!j?.tripId) return;
    const photos = [...(j.photos || [])].sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0)).map(p => p?.url).filter(Boolean) as string[];
    const key = String(j.tripId);
    const had = map.get(key);
    if (!had || photos.length > had.photos.length) map.set(key, { id: j.id, title: j.title || '', body: j.body || '', photos });
  });
  return map;
}

/** A short line from the story, or ''. */
export function storyLine(story: BookStory | null | undefined, tripName: string): string {
  if (!story) return '';
  const title = (story.title || '').trim();
  if (title && title.toLowerCase() !== (tripName || '').trim().toLowerCase()) return title;
  const body = (story.body || '').replace(/\s+/g, ' ').trim();
  const first = (body.match(/^.*?[.!?](?=\s|$)/) || [body])[0];
  return first.length > 80 ? `${first.slice(0, 77).trimEnd()}…` : first;
}

/** One trip's book, in reading order. */
export function buildTripBook(trip: TripResponse, story: BookStory | null | undefined): BookPage[] {
  const photos = story?.photos || [];
  const rest = photos.slice(1);
  const pages: Omit<BookPage, 'key' | 'number' | 'seed'>[] = [
    { type: 'cover', slot: 0, photos: photos.slice(0, 1) },
    { type: 'title', slot: 0, photos: [] },
    { type: 'collage', slot: 0, photos: photos.slice(0, 3) },
  ];
  const days = Math.min(MAX_DAY_PAGES, trip.summary?.plannedDays || 0);
  if (days > 0) {
    for (let i = 0; i < days; i += 1) pages.push({ type: 'day', slot: i, photos: rest.slice(i * 2, i * 2 + 2) });
  } else {
    const n = Math.min(MAX_PHOTO_PAGES, Math.ceil(rest.length / 2));
    for (let i = 0; i < n; i += 1) pages.push({ type: 'photos', slot: i, photos: rest.slice(i * 2, i * 2 + 2) });
  }
  if ((trip.memberCount || trip.members?.length || 0) > 1) pages.push({ type: 'crew', slot: 0, photos: [] });
  if (mappedStops(trip).length >= 2 || (trip.summary?.itineraryItems || 0) >= 2) pages.push({ type: 'route', slot: 0, photos: [] });
  pages.push({ type: 'theend', slot: 0, photos: [] });
  let n = 0;
  return pages.map((p, i) => {
    const inside = i > 0;
    if (inside) n += 1;
    return { ...p, key: `${trip.id}:${i}`, number: inside ? n : null, seed: hashOf(`${trip.id}:${i}`) };
  });
}

/** "₹12,400" */
export function money(amount: number, currency?: string | null): string {
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: currency || 'INR', maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${currency || ''} ${Math.round(amount)}`.trim();
  }
}
