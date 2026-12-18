import { TripPlaceDetailResponse } from '../../../services/trip.service';

/**
 * Stays on the website, as in the app's utils/stays.js: saved places of the
 * "stay" kind, with nights booked (check-in → check-out, whole days). Days
 * are YYYY-MM-DD strings throughout (they sort and compare as text).
 */

export interface StopLike {
  id?: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  latitude?: number | null;
  longitude?: number | null;
  places?: TripPlaceDetailResponse[];
}

export const dayKey = (iso: string | null | undefined): string | null =>
  iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null;

export function addDays(key: string, n: number): string {
  const t = Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10)) + n * 86400000;
  return new Date(t).toISOString().slice(0, 10);
}

export const isStay = (p: TripPlaceDetailResponse | null | undefined) => p?.category === 'stay';

/** { from, to } (to = the day you leave), or null without nights. */
export function nightsOf(p: TripPlaceDetailResponse | null | undefined): { from: string; to: string } | null {
  const from = dayKey(p?.checkIn);
  const to = dayKey(p?.checkOut);
  return from && to && to > from ? { from, to } : null;
}

export function nightCount(p: TripPlaceDetailResponse): number {
  const n = nightsOf(p);
  return n ? Math.round((Date.parse(n.to) - Date.parse(n.from)) / 86400000) : 0;
}

/** Every stay on the trip, each with its stop's id. */
export function tripStays(stops: StopLike[]): (TripPlaceDetailResponse & { destId?: string })[] {
  return (stops || []).flatMap(d => (d.places || []).filter(isStay).map(p => ({ ...p, destId: d.id })));
}

/** The stay you sleep at on the night of `day` (checked in, not yet out). */
export function stayForNight<T extends TripPlaceDetailResponse>(stays: T[], day: string): T | null {
  return stays.find(s => { const n = nightsOf(s); return !!n && n.from <= day && day < n.to; }) || null;
}

/** The stop you're at on `day`, by its dates. */
export function stopForDay(day: string, stops: StopLike[]): StopLike | null {
  return stops.find(s => {
    const a = dayKey(s.startDate); const b = dayKey(s.endDate);
    return !!a && a <= day && (!b || day < b);
  }) || stops.find(s => dayKey(s.endDate) === day) || null;
}

/**
 * The trip's stops with a stay saved, changed or removed (new arrays, so
 * anything keyed on them recomputes). A saved stay keeps what Google gave it
 * (vicinity, rating) and moves to the stop the server put it on.
 */
export function applyStayResult<T extends StopLike>(
  stops: T[],
  result: { saved: TripPlaceDetailResponse & { destinationId?: string }; destinationId: string } | { removed: string },
): T[] {
  if ('removed' in result) {
    return stops.map(d => ({ ...d, places: (d.places || []).filter(p => p.id !== result.removed) }));
  }
  const saved = result.saved;
  const old = stops.flatMap(d => d.places || []).find(p => p.id === saved.id);
  const merged: TripPlaceDetailResponse = { ...(old || {}), ...saved, photoUrl: saved.photoUrl ?? old?.photoUrl ?? null };
  return stops.map(d => {
    const list = d.places || [];
    if (d.id !== result.destinationId) return { ...d, places: list.filter(p => p.id !== saved.id) };
    // Same stop: in its place; new here: at the end.
    return { ...d, places: list.some(p => p.id === saved.id) ? list.map(p => p.id === saved.id ? merged : p) : [...list, merged] };
  });
}

/** "3 nights · Sat 10 Jan → Tue 13 Jan", or "" without nights. */
export function nightsText(p: TripPlaceDetailResponse, label: (k: string) => string): string {
  const n = nightsOf(p);
  if (!n) return '';
  const c = nightCount(p);
  return `${c} ${c === 1 ? 'night' : 'nights'} · ${label(n.from)} → ${label(n.to)}`;
}
