import type { RankStep, ServerRank } from '../services/account.service';

/**
 * Traveller ranks, as in the app (Wayraa-Mobile/src/utils/ranks.js and
 * components/RankBadge.js): what each rank looks like and says, your progress,
 * and its emblem drawn as SVG. The rules come from the server with your
 * profile; the ladder here is only a fallback and must match TravellerRanks.cs.
 */

export interface RankLook {
  name: string;
  shape: 'circle' | 'coin' | 'hex' | 'shield' | 'rosette' | 'star';
  icon: 'trail' | 'compass' | 'peak' | 'sail' | 'globe' | 'crown';
  palette: [string, string, string, string];
  tag: string;
  cheer: string;
}

export const RANK_LOOKS: RankLook[] = [
  { name: 'Wanderer', shape: 'circle', icon: 'trail', palette: ['#E3EBF1', '#8FA4B6', '#4B6378', '#2B3F51'],
    tag: 'Where everyone starts. Save a place, plan a first trip.', cheer: 'Every journey starts somewhere.' },
  { name: 'Explorer', shape: 'coin', icon: 'compass', palette: ['#FFE0C2', '#D58B52', '#8F4E22', '#5A2E10'],
    tag: 'You plan trips and keep coming back for more.', cheer: 'Trips planned and already thinking about the next. Keep going.' },
  { name: 'Pathfinder', shape: 'hex', icon: 'peak', palette: ['#C8F5DC', '#3DB37A', '#16734A', '#0B4229'],
    tag: 'You go places and start sharing what you found.', cheer: 'You went, you saw, you shared. The trail is yours.' },
  { name: 'Voyager', shape: 'shield', icon: 'sail', palette: ['#D4E7FF', '#3F82E0', '#1D4E9E', '#0F2C5E'],
    tag: 'A real traveller, with stories other people read.', cheer: 'Stories shared, cities seen. The open sea is yours.' },
  { name: 'Globetrotter', shape: 'rosette', icon: 'globe', palette: ['#EEDDFF', '#9A5FE6', '#5B2BA6', '#341460'],
    tag: 'Cities on every map. People plan trips from your stories.', cheer: 'Cities on every map. People plan trips from your stories.' },
  { name: 'Legend', shape: 'star', icon: 'crown', palette: ['#FFF3C4', '#F0B840', '#A86E10', '#5E3A04'],
    tag: 'The few who have seen it all, and shared it all.', cheer: 'Few travellers ever get here. Welcome to the top.' },
];

const LOCKED_PALETTE: [string, string, string, string] = ['#EEF1F4', '#C3CCD4', '#9AA6B1', '#7D8994'];

const FALLBACK_LADDER: RankStep[] = [
  { name: 'Wanderer', points: 0, stories: 0, cities: 0, tripsTaken: 0 },
  { name: 'Explorer', points: 100, stories: 0, cities: 0, tripsTaken: 0 },
  { name: 'Pathfinder', points: 300, stories: 1, cities: 0, tripsTaken: 0 },
  { name: 'Voyager', points: 750, stories: 3, cities: 5, tripsTaken: 0 },
  { name: 'Globetrotter', points: 1500, stories: 8, cities: 12, tripsTaken: 5 },
  { name: 'Legend', points: 3000, stories: 15, cities: 25, tripsTaken: 10 },
];

const FALLBACK_EARN = { story: 50, tripTaken: 30, tripPlanned: 20, city: 10, like: 2, likeCap: 500, place: 1, placeCap: 100 };

export interface RankCheck { key: string; label: string; done: boolean }

export interface Rank {
  level: number;
  look: RankLook;
  points: number;
  ladder: RankStep[];
  earn: typeof FALLBACK_EARN;
  next: RankStep | null;
  nextLook: RankLook | null;
  checks: RankCheck[];
  /** 0–1, points toward the next rank (1 at the top). */
  percent: number;
  total: number;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const num = (n: number) => n.toLocaleString('en');

/** Your rank from the profile, ready to show (null when the server sent none). */
export function rankFromProfile(r: ServerRank | null | undefined): Rank | null {
  if (!r) return null;
  const ladder = Array.isArray(r.ladder) && r.ladder.length ? r.ladder : FALLBACK_LADDER;
  const level = Math.max(0, Math.min(r.level ?? 0, ladder.length - 1, RANK_LOOKS.length - 1));
  const counts = r.counts || {};
  const points = r.points || 0;
  const next = ladder[level + 1] || null;

  const checks: RankCheck[] = [];
  if (next) {
    const left = next.points - points;
    checks.push({ key: 'points', label: left > 0 ? `${num(left)} more points` : `${num(next.points)} points`, done: left <= 0 });
    const need = (key: string, have: number, want: number, one: string, many: string, verb: string) => {
      if (!want) return;
      checks.push({ key, label: `${verb} ${plural(want, one, many)} · ${Math.min(have, want)} of ${want}`, done: have >= want });
    };
    need('stories', counts.stories || 0, next.stories, 'story', 'stories', 'Share');
    // Only cities on trips you've taken count (not ones you've just planned).
    need('cities', counts.cities || 0, next.cities, 'city', 'cities', 'Take trips to');
    need('trips', counts.tripsTaken || 0, next.tripsTaken, 'trip', 'trips', 'Take');
  }
  return {
    level,
    look: RANK_LOOKS[level],
    points,
    ladder,
    earn: { ...FALLBACK_EARN, ...(r.earn || {}) } as typeof FALLBACK_EARN,
    next,
    nextLook: next ? RANK_LOOKS[level + 1] : null,
    checks,
    percent: next ? Math.max(0, Math.min(1, points / next.points)) : 1,
    total: Math.min(ladder.length, RANK_LOOKS.length),
  };
}

/** What a rank needs, as short phrases: ["750 points", "3 stories", "5 cities"]. */
export function rankNeeds(step: RankStep | undefined): string[] {
  if (!step) return [];
  const out = [step.points ? `${num(step.points)} points` : 'Where you start'];
  if (step.stories) out.push(plural(step.stories, 'story', 'stories'));
  if (step.cities) out.push(plural(step.cities, 'city', 'cities'));
  if (step.tripsTaken) out.push(`${plural(step.tripsTaken, 'trip', 'trips')} taken`);
  return out;
}

// ── The emblem (SVG), the same drawing as the app's RankBadge ──

let nextId = 0;
const f2 = (n: number) => n.toFixed(2);

function poly(n: number, r: number, rot = -90): string {
  return Array.from({ length: n }, (_, i) => {
    const a = ((rot + (360 / n) * i) * Math.PI) / 180;
    return `${f2(r * Math.cos(a))},${f2(r * Math.sin(a))}`;
  }).join(' ');
}

function star(n: number, ro: number, ri: number, rot = -90): string {
  return Array.from({ length: n * 2 }, (_, i) => {
    const r = i % 2 ? ri : ro;
    const a = ((rot + (180 / n) * i) * Math.PI) / 180;
    return `${f2(r * Math.cos(a))},${f2(r * Math.sin(a))}`;
  }).join(' ');
}

const shield = (s: number) => `M0 ${-52 * s} C ${18 * s} ${-44 * s}, ${34 * s} ${-44 * s}, ${46 * s} ${-46 * s} `
  + `C ${48 * s} ${-6 * s}, ${38 * s} ${28 * s}, 0 ${54 * s} `
  + `C ${-38 * s} ${28 * s}, ${-48 * s} ${-6 * s}, ${-46 * s} ${-46 * s} `
  + `C ${-34 * s} ${-44 * s}, ${-18 * s} ${-44 * s}, 0 ${-52 * s} Z`;

function frame(shape: RankLook['shape'], fill: string, inner = false): string {
  switch (shape) {
    case 'coin': return inner ? `<circle r="39" fill="${fill}"/>` : `<polygon points="${star(18, 54, 49)}" fill="${fill}"/>`;
    case 'hex': return `<polygon points="${poly(6, inner ? 41 : 56)}" fill="${fill}" stroke-linejoin="round"/>`;
    case 'shield': return `<path d="${shield(inner ? 0.78 : 1.06)}" fill="${fill}"${inner ? ' transform="translate(0 2)"' : ''}/>`;
    case 'rosette': return inner ? `<circle r="38" fill="${fill}"/>` : `<polygon points="${star(10, 57, 47)}" fill="${fill}"/>`;
    case 'star': return inner ? `<circle r="37" fill="${fill}"/>` : `<polygon points="${star(12, 58, 46)}" fill="${fill}"/>`;
    default: return `<circle r="${inner ? 40 : 52}" fill="${fill}"/>`;
  }
}

function icon(kind: RankLook['icon'], c: string[], gold: string): string {
  const w = '#FFFFFF';
  switch (kind) {
    case 'trail':
      return `<path d="M-19 17 C -6 13, -18 1, -5 -2 S 9 -6 9 -13" fill="none" stroke="${w}" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="0.1 7"/>`
        + `<circle cx="-19" cy="17" r="3.4" fill="${w}"/>`
        + `<path d="M11 -29 a8 8 0 0 1 8 8 c0 6 -8 13 -8 13 s-8 -7 -8 -13 a8 8 0 0 1 8 -8z" fill="${w}"/>`
        + `<circle cx="11" cy="-21" r="3" fill="${c[2]}"/>`;
    case 'compass':
      return `<circle r="21" fill="none" stroke="${w}" stroke-width="3"/>`
        + `<path d="M0 -21v5M0 21v-5M-21 0h5M21 0h-5" stroke="${w}" stroke-width="2.6" stroke-linecap="round"/>`
        + `<polygon points="0,-15 5.5,0 -5.5,0" fill="${w}"/><polygon points="0,15 5.5,0 -5.5,0" fill="${w}" opacity="0.45"/>`
        + `<circle r="2.6" fill="${c[3]}"/>`;
    case 'peak':
      return `<path d="M-26 18 L-9 -6 L-1 4 L9 -14 L26 18 Z" fill="${w}"/>`
        + `<path d="M9 -14 L4 -5 L9 -8 L13 -4 Z M-9 -6 L-13 0 L-9 -2 L-6 1 Z" fill="${c[1]}" opacity="0.55"/>`
        + `<path d="M9 -14 V -30" stroke="${w}" stroke-width="2.6" stroke-linecap="round"/>`
        + `<path d="M9 -30 L21 -26 L9 -21 Z" fill="${gold}"/>`;
    case 'sail':
      return `<path d="M1 -27 L1 7" stroke="${w}" stroke-width="2.6" stroke-linecap="round"/>`
        + `<path d="M4 -25 L22 4 H4 Z" fill="${w}"/><path d="M-2 -17 L-17 4 H-2 Z" fill="${w}" opacity="0.8"/>`
        + `<path d="M-22 9 H22 L14 19 H-14 Z" fill="${w}"/>`
        + `<path d="M-24 25 q6 -4 12 0 t12 0 t12 0 t12 0" fill="none" stroke="${w}" stroke-width="2.4" stroke-linecap="round" opacity="0.75"/>`;
    case 'globe':
      return `<circle r="19" fill="none" stroke="${w}" stroke-width="3"/>`
        + `<ellipse rx="8" ry="19" fill="none" stroke="${w}" stroke-width="2.4"/>`
        + `<path d="M-19 0 H19 M-16 -10 Q0 -6 16 -10 M-16 10 Q0 6 16 10" fill="none" stroke="${w}" stroke-width="2.2"/>`
        + `<ellipse rx="31" ry="10" fill="none" stroke="${gold}" stroke-width="2.4" stroke-dasharray="5 4" transform="rotate(-22)"/>`
        + `<path d="M0 -4 L9 0 L0 4 L2 0 Z" fill="${gold}" transform="rotate(-22) translate(27 -5) rotate(-15)"/>`;
    default:
      return `<path d="M-22 10 L-25 -14 L-11 -3 L0 -21 L11 -3 L25 -14 L22 10 Z" fill="${w}" stroke="${w}" stroke-width="2" stroke-linejoin="round"/>`
        + `<rect x="-22" y="13" width="44" height="7" rx="3" fill="${w}"/>`
        + `<circle cx="-25" cy="-14" r="3.4" fill="${w}"/><circle cx="25" cy="-14" r="3.4" fill="${w}"/><circle cx="0" cy="-22" r="3.6" fill="${w}"/>`
        + `<polygon points="${star(5, 7, 3)}" fill="${c[2]}" transform="translate(0 2)"/>`;
  }
}

function ribbon(c: string[]): string {
  return `<polygon points="-30,26 -13,30 -9,64 -20,56 -31,63" fill="${c[2]}"/>`
    + `<polygon points="30,26 13,30 9,64 20,56 31,63" fill="${c[2]}"/>`
    + `<polygon points="-30,26 -13,30 -12,40 -29,36" fill="${c[3]}" opacity="0.5"/>`
    + `<polygon points="30,26 13,30 12,40 29,36" fill="${c[3]}" opacity="0.5"/>`;
}

const LAUREL = (() => {
  const leaves: { x: number; y: number; rot: number; alt: boolean }[] = [];
  [-1, 1].forEach(side => {
    for (let i = 0; i < 7; i++) {
      const a = ((side < 0 ? 118 + i * 17 : 62 - i * 17) * Math.PI) / 180;
      const x = 61 * Math.cos(a);
      const y = 61 * Math.sin(a);
      const rot = (Math.atan2(y, x) * 180) / Math.PI + (side < 0 ? -90 : 90) + side * 30;
      leaves.push({ x, y, rot, alt: i % 2 === 1 });
    }
  });
  return leaves;
})();

function laurel(c: string[]): string {
  return LAUREL.map(l => `<ellipse cx="${f2(l.x)}" cy="${f2(l.y)}" rx="7.5" ry="3.4" fill="${l.alt ? c[1] : c[0]}" transform="rotate(${f2(l.rot)} ${f2(l.x)} ${f2(l.y)})"/>`).join('');
}

/** A rank's emblem as an SVG string (locked: greyed out with a lock). */
export function rankBadgeSvg(level: number, size: number, locked = false): string {
  const look = RANK_LOOKS[Math.max(0, Math.min(level, RANK_LOOKS.length - 1))];
  const c = locked ? LOCKED_PALETTE : look.palette;
  const gold = locked ? '#E4E8EC' : '#FFD36B';
  const id = `rb${++nextId}`;
  const tier = level;
  return `<svg width="${size}" height="${size}" viewBox="-66 -66 132 132" aria-hidden="true" focusable="false">`
    + `<defs>`
    + `<linearGradient id="${id}m" x1="0" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="${c[0]}"/><stop offset="0.45" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[2]}"/></linearGradient>`
    + `<radialGradient id="${id}f" cx="0.35" cy="0.3" r="0.85"><stop offset="0" stop-color="${c[1]}"/><stop offset="0.7" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[3]}"/></radialGradient>`
    + `<linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF" stop-opacity="0.55"/><stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/></linearGradient>`
    + `</defs>`
    + `<g opacity="${locked ? 0.75 : 1}">`
    + (tier >= 4 ? ribbon(c) : '')
    + (tier >= 5 ? laurel(c) : '')
    + `<g transform="translate(0 3)" opacity="0.25">${frame(look.shape, c[3])}</g>`
    + frame(look.shape, `url(#${id}m)`)
    + `<g transform="scale(1.08)" opacity="0.9">${frame(look.shape, c[3], true)}</g>`
    + frame(look.shape, `url(#${id}f)`, true)
    + `<g${tier >= 4 ? ' transform="translate(0 -1)"' : ''}>${icon(look.icon, c, gold)}</g>`
    + `<ellipse cx="-6" cy="-30" rx="30" ry="12" fill="url(#${id}s)" transform="rotate(-18)"/>`
    + (tier >= 5 && !locked
      ? `<g fill="#FFF7D6"><polygon points="${star(4, 7, 1.6)}" transform="translate(-48 -46)"/><polygon points="${star(4, 5, 1.2)}" transform="translate(50 -40)"/><polygon points="${star(4, 4, 1)}" transform="translate(44 -56)"/></g>`
      : '')
    + `</g>`
    + (locked
      ? `<g transform="translate(30 32)"><circle r="15" fill="#2B3F51" stroke="#FFFFFF" stroke-width="3"/><rect x="-6.5" y="-2" width="13" height="10" rx="2" fill="#FFFFFF"/><path d="M-4 -2 v-3.5 a4 4 0 0 1 8 0 v3.5" fill="none" stroke="#FFFFFF" stroke-width="2.4"/></g>`
      : '')
    + `</svg>`;
}
