import { Component, HostListener, OnInit, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ItineraryItemResponse, TripResponse, TripService } from '../../services/trip.service';
import { Poll, TripExtrasService } from '../../services/trip-extras.service';
import {
  BookPage, BookStory, buildTripBook, dayLabel, dayNumber, mappedStops, money, placeOf,
  plannedDays, shortRange, storyLine, yearOf,
} from '../../utils/memory-book';

export interface BookViewerData {
  trip: TripResponse;
  tint: number;
  story: BookStory | null;
  /** The cover photo: the story's first photo, else the trip's. */
  cover: string | null;
}

const TAPES = ['rgba(242,201,76,0.72)', 'rgba(159,198,228,0.75)', 'rgba(236,150,120,0.7)', 'rgba(170,200,150,0.75)'];
const PAPERS = ['kraft', 'gingham', 'grid', 'lined', 'cream'];
const ICONS = ['📷', '☀️', '🍜', '🗺️', '🧭', '🍃'];
const STICKER_COLORS = ['#E07A5F', '#3D8BB8', '#81B29A', '#F2B134', '#9C6ADE'];
// The page's design size; it's scaled to fit the screen.
const PAGE_W = 240;
const PAGE_H = 336;

interface RoutePoint { x: number; y: number; name: string }

/**
 * A finished trip's book as a story (the app's BookViewer): the cover, then
 * one scrapbook page at a time. Tap the right of the page (or swipe, or the
 * arrow keys) for the next, the left for the one before; ✕ or Esc closes.
 */
@Component({
  selector: 'app-book-viewer',
  standalone: false,
  templateUrl: './book-viewer.component.html',
  styleUrls: ['./book-viewer.component.scss'],
})
export class BookViewerComponent implements OnInit {
  private ref = inject(MatDialogRef<BookViewerComponent>);
  data: BookViewerData = inject(MAT_DIALOG_DATA);
  private tripService = inject(TripService);
  private extras = inject(TripExtrasService);

  readonly W = PAGE_W;
  readonly H = PAGE_H;
  pages: BookPage[] = [];
  index = 0;
  dir: 'next' | 'prev' = 'next';
  scale = 1;

  items: ItineraryItemResponse[] | null = null;
  polls: Poll[] | null = null;
  days: { day: number; items: ItineraryItemResponse[] }[] = [];
  route: { points: RoutePoint[]; path: string; km: number; geo: boolean; count: number; boxW: number; boxH: number } | null = null;
  vote: { question: string; answer: string } | null = null;

  private touchX: number | null = null;
  private touchY = 0;

  get trip(): TripResponse { return this.data.trip; }
  get page(): BookPage { return this.pages[this.index]; }

  ngOnInit(): void {
    loadFonts();
    this.pages = buildTripBook(this.trip, this.data.story);
    this.fit();
    this.load();
  }

  private async load(): Promise<void> {
    try {
      this.items = await firstValueFrom(this.tripService.getItinerary(this.trip.id));
    } catch {
      this.items = [];
    }
    this.days = plannedDays(this.items);
    this.route = this.makeRoute();
    if (this.pages.some(p => p.type === 'crew')) {
      try {
        this.polls = await this.extras.getPolls(this.trip.id);
        const best = (this.polls || []).filter(p => p.totalVotes > 0).sort((a, b) => b.totalVotes - a.totalVotes)[0];
        const lead = best && (best.options.find(o => best.leadingOptionIds?.includes(o.id)) || [...best.options].sort((a, b) => b.votes - a.votes)[0]);
        this.vote = best && lead ? { question: best.question, answer: lead.text } : null;
      } catch {
        this.polls = [];
      }
    }
  }

  // ── Moving through the book ──

  next(): void {
    if (this.index < this.pages.length - 1) { this.dir = 'next'; this.index += 1; } else this.close();
  }
  prev(): void {
    if (this.index > 0) { this.dir = 'prev'; this.index -= 1; }
  }
  go(i: number): void {
    this.dir = i >= this.index ? 'next' : 'prev';
    this.index = i;
  }
  close(): void { this.ref.close(); }

  tap(e: MouseEvent): void {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (e.clientX - box.left < box.width / 3) this.prev(); else this.next();
  }

  touchStart(e: TouchEvent): void { this.touchX = e.touches[0].clientX; this.touchY = e.touches[0].clientY; }
  touchEnd(e: TouchEvent): void {
    if (this.touchX == null) return;
    const dx = e.changedTouches[0].clientX - this.touchX;
    const dy = e.changedTouches[0].clientY - this.touchY;
    this.touchX = null;
    if (dy > 90 && Math.abs(dy) > Math.abs(dx)) { this.close(); return; }
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
    e.preventDefault();
    if (dx < 0) this.next(); else this.prev();
  }

  @HostListener('document:keydown', ['$event'])
  key(e: KeyboardEvent): void {
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); this.next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); this.prev(); }
  }

  @HostListener('window:resize')
  fit(): void {
    if (typeof window === 'undefined') return;
    const w = window.innerWidth - 28;
    const h = window.innerHeight - 110;
    this.scale = Math.max(0.8, Math.min(w / PAGE_W, h / PAGE_H, 2.6));
  }

  // ── What the pages show ──

  get place(): string { return placeOf(this.trip); }
  get year(): string { return yearOf(this.trip.startDate); }
  get when(): string { return `${shortRange(this.trip)} ${this.year}`.trim().toUpperCase(); }
  get line(): string { return storyLine(this.data.story, this.trip.name); }
  get cover(): string | null { return this.data.cover; }
  get tint(): number { return this.data.tint; }

  /** Title page lines: places two to a line, up to three lines. */
  pairs(list: string[]): string[] {
    const out: string[] = [];
    for (let i = 0; i < list.length && out.length < 3; i += 2) out.push(list.slice(i, i + 2).join(', '));
    return out;
  }
  get whereWent(): string[] {
    const places = mappedStops(this.trip).map(p => (p.name || '').split(',')[0].trim()).filter(Boolean);
    return this.pairs(places.length ? places : [this.place || this.trip.name]);
  }
  get whatDid(): string[] {
    const did = (this.items || []).map(it => it.title).filter(Boolean);
    return did.length ? did.slice(0, 3) : [this.items ? 'Took it easy' : ''];
  }
  get crew(): { name: string; photoUrl?: string | null }[] {
    return (this.trip.members || []).slice(0, 4).map(m => ({ name: (m.name || '').split(' ')[0], photoUrl: m.photoUrl }));
  }
  get crewMore(): number { return Math.max(0, (this.trip.memberCount || 0) - this.crew.length); }
  get whoCame(): string[] {
    const names = this.crew.map(c => c.name).filter(Boolean);
    return names.length ? this.pairs(names) : ['Just me'];
  }
  get spent(): number { return Number(this.trip.summary?.spent) || 0; }
  get total(): string { return money(Math.round(this.spent), this.trip.currency); }
  get each(): string | null {
    const people = this.trip.memberCount || this.crew.length || 1;
    return people > 1 ? money(Math.round(this.spent / people), this.trip.currency) : null;
  }

  paperOf(p: BookPage): string { return PAPERS[(this.pages.indexOf(p) + this.tint * 3) % PAPERS.length]; }
  tape(p: BookPage, k = 0): string { return TAPES[(p.seed + k) % TAPES.length]; }
  icon(p: BookPage): string { return ICONS[p.seed % ICONS.length]; }
  stickerColor(p: BookPage): string { return STICKER_COLORS[p.seed % STICKER_COLORS.length]; }

  dayOf(p: BookPage) { return this.days[p.slot] || null; }
  dayN(p: BookPage): number {
    const d = this.dayOf(p);
    return (d ? dayNumber(this.trip, d.day) : null) || p.slot + 1;
  }
  daySub(p: BookPage): string { const d = this.dayOf(p); return d ? dayLabel(d.day) : ''; }
  dayNames(p: BookPage): string[] { return (this.dayOf(p)?.items || []).map(i => i.title).filter(Boolean); }
  dayPath(p: BookPage): string {
    const odd = p.seed % 2;
    return `M16 40 C 70 ${odd ? 0 : 56}, 140 ${odd ? 60 : 4}, 206 22`;
  }

  /** A torn edge for a photo across the page: a jagged clip at the bottom (or top). */
  torn(p: BookPage, edge: 'bottom' | 'top' = 'bottom'): string {
    let x = p.seed;
    const rand = () => { x = (x * 16807 + 11) % 2147483647; return (x % 1000) / 1000; };
    const pts: string[] = [];
    for (let i = 0; i <= 24; i += 1) {
      const px = (i / 24) * 100;
      const py = edge === 'bottom' ? 100 - rand() * 5 : rand() * 5;
      pts.push(`${px.toFixed(1)}% ${py.toFixed(1)}%`);
    }
    return edge === 'bottom'
      ? `polygon(0 0, 100% 0, ${pts.reverse().join(', ')})`
      : `polygon(${pts.join(', ')}, 100% 100%, 0 100%)`;
  }

  private makeRoute() {
    const stops = mappedStops(this.trip);
    const boxW = PAGE_W - 36, boxH = PAGE_H - 140, M = 22;
    const w = boxW - 2 * M, h = boxH - 2 * M;
    let points: RoutePoint[] = [];
    let km = 0;
    const geo = stops.length >= 2;
    if (geo) {
      const midLat = stops.reduce((s, p) => s + p.latitude, 0) / stops.length;
      const k = Math.cos(midLat * Math.PI / 180);
      const xs = stops.map(p => p.longitude * k), ys = stops.map(p => -p.latitude);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const span = Math.max(x1 - x0, y1 - y0) || 1;
      const scale = Math.min(w / (x1 - x0 || span), h / (y1 - y0 || span));
      const ox = (w - (x1 - x0) * scale) / 2, oy = (h - (y1 - y0) * scale) / 2;
      for (let i = 1; i < stops.length; i += 1) km += kmBetween(stops[i - 1], stops[i]);
      points = stops.map((p, i) => ({ x: M + ox + (xs[i] - x0) * scale, y: M + oy + (ys[i] - y0) * scale, name: (p.name || '').split(',')[0].trim() }));
    } else {
      const names = this.days.flatMap(d => d.items).map(it => it.title).filter(Boolean).slice(0, 7);
      const step = names.length > 1 ? h / (names.length - 1) : 0;
      points = names.map((name, i) => ({ x: M + (i % 2 ? w * 0.72 : w * 0.28), y: M + i * step, name }));
    }
    const path = points.map((p, i) => {
      if (i === 0) return `M${p.x} ${p.y}`;
      const a = points[i - 1];
      return `Q${(a.x + p.x) / 2 + (i % 2 ? 18 : -18)} ${(a.y + p.y) / 2} ${p.x} ${p.y}`;
    }).join(' ');
    const count = geo ? points.length : (this.trip.summary?.itineraryItems || points.length);
    return { points, path, km, geo, count, boxW, boxH };
  }
}

function kmBetween(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = (d: number) => d * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude), dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

/** The handwriting and typewriter fonts, only once a book is opened. */
function loadFonts(): void {
  if (typeof document === 'undefined' || document.getElementById('wl-book-fonts')) return;
  const link = document.createElement('link');
  link.id = 'wl-book-fonts';
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=DM+Mono:wght@500&display=swap';
  document.head.appendChild(link);
}
