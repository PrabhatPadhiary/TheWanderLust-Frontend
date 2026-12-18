/** The trip's days as YYYY-MM-DD, from its start and end (dates only: no time-zone shifts). */
export function tripDayKeys(from: string | null, to: string | null): string[] {
  if (!from) return [];
  const start = Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10));
  const endKey = (to || from).slice(0, 10);
  const end = Date.UTC(+endKey.slice(0, 4), +endKey.slice(5, 7) - 1, +endKey.slice(8, 10));
  const out: string[] = [];
  for (let t = start; t <= end && out.length < 120; t += 86400000) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}

/** "Sat 13 Jun" for a YYYY-MM-DD. */
export function dayLabel(key: string): string {
  const d = new Date(`${key}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export const DAY_SLOTS = [
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
  { key: 'anytime', label: 'Anytime' },
];
