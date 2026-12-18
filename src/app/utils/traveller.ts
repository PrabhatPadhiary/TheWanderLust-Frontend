import type { StoryCard } from '../services/people.service';

/**
 * The parts of a traveller's profile built from their stories, shared by the
 * public profile and your own (as in the app's TravellerSections.js): places
 * with a passport stamp each, top travel vibes, and the photo grid.
 */

const JOURNAL_VIBES = ['Adventure', 'Relaxing', 'Foodie', 'Cultural', 'Budget', 'Luxury', 'Solo', 'Group', 'Road Trip', 'Nature'];

/** An emoji for each vibe (the app draws icons; the web keeps it light). */
const VIBE_ICONS: Record<string, string> = {
  adventure: '🥾', relaxing: '☀️', foodie: '🍜', cultural: '🏛️', budget: '💰',
  luxury: '💎', solo: '🎒', group: '👥', 'road trip': '🚗', nature: '🌿',
};

export function vibeLabel(vibe: string): string {
  const v = (vibe || '').trim().toLowerCase();
  return JOURNAL_VIBES.find(x => x.toLowerCase() === v) || v.replace(/\b\w/g, c => c.toUpperCase());
}

export function vibeIcon(vibe: string): string {
  return VIBE_ICONS[(vibe || '').trim().toLowerCase()] || '🧭';
}

/** Feed sends vibes as "a,b,c"; detail sends a list. */
function vibesOf(raw: StoryCard['vibes']): string[] {
  if (Array.isArray(raw)) return raw.filter(Boolean);
  return (raw || '').split(',').map(v => v.trim()).filter(Boolean);
}

/** A story's destinations in order (its list, else its one destination). */
export function destinationsOf(s: Pick<StoryCard, 'destination' | 'destinations'>): string[] {
  const list = Array.isArray(s.destinations) ? s.destinations.filter(Boolean) : [];
  if (list.length) return list;
  return s.destination ? [s.destination] : [];
}

/** Every destination of a story as a city name ("Jaipur", "Udaipur"). */
export function placesOf(s: StoryCard): string[] {
  return destinationsOf(s).map(d => d.split(',')[0].trim()).filter(Boolean);
}

/** "Mar 2026", from the trip's dates (else when it was posted). */
export function monthLabel(s: StoryCard): string {
  const d = new Date(s.startDate || s.publishedAt || s.createdAt);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

export interface StoryPlace {
  key: string;
  label: string;
  place: string;
  when: string;
  count: number;
  icon: string;
  lat: number | null;
  lng: number | null;
}

/**
 * From someone's stories (newest first): the places (most recent month, the
 * vibe they mostly tagged there, a map point when the server sent one) and
 * their top four vibes.
 */
export function storyPlaces(stories: StoryCard[]): { places: StoryPlace[]; vibes: string[] } {
  const byPlace = new Map<string, StoryPlace & { vibeCounts: Map<string, number> }>();
  stories.forEach(s => destinationsOf(s).forEach((full, i) => {
    const p = full.split(',')[0].trim();
    if (!p) return;
    const key = p.toLowerCase();
    const e = byPlace.get(key) || { key, label: p, place: full, when: monthLabel(s), count: 0, icon: '', lat: null, lng: null, vibeCounts: new Map() };
    e.count += 1;
    // The story's map point is its main destination's.
    if (i === 0 && e.lat == null && s.point) { e.lat = s.point.lat; e.lng = s.point.lng; }
    vibesOf(s.vibes).forEach(v => e.vibeCounts.set(v.toLowerCase(), (e.vibeCounts.get(v.toLowerCase()) || 0) + 1));
    byPlace.set(key, e);
  }));
  const places = [...byPlace.values()].map(({ vibeCounts, ...e }) => {
    const top = [...vibeCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    return { ...e, icon: top ? vibeIcon(top) : '✈️' };
  });

  const counts = new Map<string, number>();
  stories.forEach(s => vibesOf(s.vibes).forEach(v => counts.set(v.toLowerCase(), (counts.get(v.toLowerCase()) || 0) + 1)));
  const vibes = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k]) => k);
  return { places, vibes };
}

// ── Passport stamps (the same shapes and inks as the app's PassportStamp) ──

const STAMP_INKS = [
  ['#23407A', '#D9481C'], ['#A8783A', '#23407A'], ['#8E3B3B', '#A8783A'],
  ['#2F6B4F', '#C98A2B'], ['#5B3A8E', '#2F6B4F'], ['#C2410C', '#23407A'],
];
const STAMP_SHAPES = ['hex', 'ring', 'octagon', 'ticket', 'oval'];

export function stampInk(index: number): { ink: string; accent: string; round: boolean } {
  const [ink, accent] = STAMP_INKS[index % STAMP_INKS.length];
  return { ink, accent, round: STAMP_SHAPES[index % STAMP_SHAPES.length] === 'ring' };
}

/** A stamp's frame (96×70), its shape and inks picked by its place in the row. */
export function stampSvg(index: number, selected: boolean): string {
  const shape = STAMP_SHAPES[index % STAMP_SHAPES.length];
  const [ink, accent] = STAMP_INKS[index % STAMP_INKS.length];
  const fill = selected ? `${accent}26` : 'none';
  const o = `stroke="${ink}" stroke-width="2.2" fill="${fill}" stroke-linejoin="round"`;
  const n = `stroke="${accent}" stroke-width="1" fill="none" stroke-linejoin="round"`;
  let body: string;
  switch (shape) {
    case 'ring': body = `<circle cx="48" cy="35" r="33" ${o}/><circle cx="48" cy="35" r="28" ${n}/>`; break;
    case 'octagon': body = `<path d="M22 2 H74 L94 18 V52 L74 68 H22 L2 52 V18 Z" ${o}/><path d="M24 7 H72 L89 20 V50 L72 63 H24 L7 50 V20 Z" ${n}/>`; break;
    case 'ticket': body = `<path d="M8 2 H88 A6 6 0 0 1 94 8 V27 A8 8 0 0 0 94 43 V62 A6 6 0 0 1 88 68 H8 A6 6 0 0 1 2 62 V43 A8 8 0 0 0 2 27 V8 A6 6 0 0 1 8 2 Z" ${o}/><rect x="12" y="8" width="72" height="54" rx="3" ${n} stroke-dasharray="3 3"/>`; break;
    case 'oval': body = `<ellipse cx="48" cy="35" rx="46" ry="33" ${o}/><ellipse cx="48" cy="35" rx="40" ry="27" ${n}/>`; break;
    default: body = `<path d="M18 2 H78 L94 35 L78 68 H18 L2 35 Z" ${o}/><path d="M21 7 H75 L88 35 L75 63 H21 L8 35 Z" ${n}/>`;
  }
  return `<svg width="96" height="70" viewBox="0 0 96 70" aria-hidden="true" focusable="false">${body}</svg>`;
}

// ── The photo grid: two columns, each story added to the shorter one ──

const TILE_HEIGHTS = [230, 180, 205, 250, 170, 220];

export function toMasonry<T>(items: T[]): { item: T; height: number }[][] {
  const cols: { item: T; height: number }[][] = [[], []];
  const heights = [0, 0];
  items.forEach((item, i) => {
    const h = TILE_HEIGHTS[i % TILE_HEIGHTS.length];
    const c = heights[0] <= heights[1] ? 0 : 1;
    cols[c].push({ item, height: h });
    heights[c] += h + 12;
  });
  return cols;
}

/** "Kyoto · Mar 2026" under a tile. */
export function storyMeta(s: StoryCard): string {
  return [placesOf(s)[0] || '', monthLabel(s)].filter(Boolean).join(' · ');
}
