import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Sky, StopWeather, TripWeather, parseTime } from '../../../services/trip-extras.service';

export type SkyPhase = 'dawn' | 'day' | 'dusk' | 'night';

export interface DaySkyView {
  phase: SkyPhase;
  sky: Sky;
  temp: number | null;
  high: number | null;
  low: number | null;
  text: string | null;
  rainChance: number | null;
  isToday: boolean;
}

const MIN = 60 * 1000;

/** dawn | day | dusk | night, now, from the day's sunrise and sunset (as the app). */
function phaseNow(rise: string | null | undefined, set: string | null | undefined, isDaytime: boolean | null): SkyPhase {
  const t = Date.now();
  const r = parseTime(rise);
  const s = parseTime(set);
  if (Number.isFinite(r) && Number.isFinite(s)) {
    if (t < r - 40 * MIN) return 'night';
    if (t < r + 50 * MIN) return 'dawn';
    if (t < s - 80 * MIN) return 'day';
    if (t < s + 25 * MIN) return 'dusk';
    return 'night';
  }
  if (isDaytime != null) return isDaytime ? 'day' : 'night';
  return 'day';
}

/** What the day's banner shows, or null for no weather (as the app's skyForDay). */
export function skyForDay(weather: TripWeather | null, stopId: string | null | undefined, date: string, isToday: boolean): DaySkyView | null {
  const dest: StopWeather | undefined = weather?.destinations.find(d => d.destinationId === stopId);
  if (!dest) return null;
  const fc = dest.days.find(d => d.date === date) || null;
  const now = isToday ? dest.now : null;
  if (!fc && !now) return null;
  const phase = isToday ? phaseNow(fc?.sunrise, fc?.sunset, now ? now.isDaytime : null) : 'day';
  return {
    phase,
    sky: now?.sky || (phase === 'night' ? fc?.nightSky : fc?.sky) || 'partly',
    temp: now?.temp ?? null,
    high: fc?.high ?? null,
    low: fc?.low ?? null,
    text: now?.text || fc?.text || null,
    rainChance: fc?.rainChance ?? null,
    isToday,
  };
}

const GREY = new Set<Sky>(['cloudy', 'rain', 'storm', 'snow', 'fog']);
const DAY_COLORS: Record<Sky, [string, string]> = {
  clear: ['#2C7BCB', '#6CB2E8'],
  partly: ['#3878BA', '#80B2DA'],
  cloudy: ['#5A7694', '#9AB2C8'],
  fog: ['#6A8098', '#A6B8C8'],
  rain: ['#405468', '#6B8095'],
  storm: ['#232C3B', '#465264'],
  snow: ['#527090', '#8CA6C0'],
};

/**
 * The weather above a day in the Itinerary, like the app's day card sky:
 * a gradient for the time of day and the weather, the icon and the big
 * temperature (now today, else the day's high), one detail line, and
 * Google's credit beside the data (their terms: always visible with it).
 */
@Component({
  selector: 'app-day-sky',
  templateUrl: './day-sky.component.html',
  styleUrls: ['./day-sky.component.scss'],
  // Standalone: the public trip page (/t/<id>) uses it without the planner.
  standalone: true,
  imports: [CommonModule],
})
export class DaySkyComponent {
  @Input({ required: true }) sky!: DaySkyView;
  @Input() place = '';

  get background(): string {
    const s = this.sky;
    const grey = GREY.has(s.sky);
    let c: [string, string];
    if (s.phase === 'night') c = grey ? ['#141C2A', '#344257'] : ['#0B1430', '#25376A'];
    else if (s.phase === 'dawn') c = grey ? ['#56647A', '#B0938A'] : ['#4F74B0', '#EBA07A'];
    else if (s.phase === 'dusk') c = grey ? ['#3C445E', '#9A7672'] : ['#36437E', '#DD7B57'];
    else c = DAY_COLORS[s.sky] || DAY_COLORS.partly;
    return `linear-gradient(120deg, ${c[0]}, ${c[1]})`;
  }

  /** sun | moon | partly | partly-night | cloud | rain | storm | snow | fog */
  get icon(): string {
    const night = this.sky.phase === 'night';
    switch (this.sky.sky) {
      case 'clear': return night ? 'moon' : 'sun';
      case 'partly': return night ? 'partly-night' : 'partly';
      case 'rain': return 'rain';
      case 'storm': return 'storm';
      case 'snow': return 'snow';
      case 'fog': return 'fog';
      default: return 'cloud';
    }
  }

  private deg(v: number): string { return `${Math.round(v)}°`; }

  get isNow(): boolean { return this.sky.isToday && this.sky.temp != null; }

  get big(): string | null {
    const v = this.isNow ? this.sky.temp : this.sky.high;
    return v == null ? null : this.deg(v);
  }

  get kicker(): string {
    if (this.isNow) return this.place ? `Now in ${this.place}` : 'Now';
    return this.place ? `Forecast for ${this.place}` : 'Forecast';
  }

  private get rainy(): boolean {
    const s = this.sky;
    return s.rainChance != null && s.rainChance >= 30 && ['rain', 'storm', 'partly', 'cloudy'].includes(s.sky);
  }

  /** "H 31° L 24° · 40% rain", "24° low · Sunny". */
  get detail(): string {
    const s = this.sky;
    const parts: string[] = [];
    if (this.isNow && s.high != null && s.low != null) parts.push(`H ${this.deg(s.high)} L ${this.deg(s.low)}`);
    else if (s.low != null) parts.push(`${this.deg(s.low)} low`);
    if (this.rainy) parts.push(`${s.rainChance}% rain`);
    else if (s.text) parts.push(s.text);
    return parts.join(' · ');
  }

  get label(): string {
    return [this.kicker, this.big ? `${this.isNow ? 'now' : 'high'} ${this.big}` : null, this.detail].filter(Boolean).join(', ');
  }
}
