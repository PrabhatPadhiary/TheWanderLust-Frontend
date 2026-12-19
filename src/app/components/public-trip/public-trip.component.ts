import { Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SeoService } from '../../services/seo.service';
import { TripWeather, freshWeather } from '../../services/trip-extras.service';
import { DaySkyView, skyForDay } from '../trip-planner/day-sky/day-sky.component';
import { AuthService } from '../../services/auth.service';
import { AgencyCard, AgencyService, agencyContacts } from '../../services/agency.service';
import { AuthGateModalComponent } from '../auth-gate-modal/auth-gate-modal.component';

declare var google: any;

/** What /api/public/trips/<id> sends: the plan, nothing private. */
export interface PublicPlace {
  id: string;
  placeId: string | null;
  placeName: string;
  photoUrl: string | null;
  category?: string;
  latitude: number | null;
  longitude: number | null;
  isCustom: boolean;
}
export interface PublicStay extends PublicPlace {
  checkIn: string | null;
  checkOut: string | null;
  checkInTime: string | null;
  checkOutTime: string | null;
}
export interface PublicStop {
  id: string;
  googlePlaceId: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
  photoUrl: string | null;
  startDate: string | null;
  endDate: string | null;
  stays: PublicStay[];
}
export interface PublicItem {
  id: string;
  destinationId: string;
  title: string;
  category: string;
  scheduledDate: string;
  startTime: string | null;
  endTime: string | null;
  notes: string | null;
  slot: string | null;
  stayRole: string | null;
  place: PublicPlace | null;
}
export interface PublicTrip {
  name: string;
  description: string | null;
  isAgencyTrip?: boolean;
  /** The agency that made it (agency trips), for the header and contact buttons. */
  agency?: AgencyCard | null;
  /** Agency trips: customers can join for live updates. */
  canJoin?: boolean;
  startDate: string | null;
  endDate: string | null;
  coverPhotoUrl: string | null;
  primaryDestinationId: string | null;
  destinations: PublicStop[];
  itinerary: PublicItem[];
}

interface DayView {
  n: number;
  date: string; // yyyy-mm-dd
  label: string; // "Mon, 12 Jan"
  stop: PublicStop | null;
  items: PublicItem[];
  sky: DaySkyView | null;
}

const CATEGORY_LABELS: Record<string, string> = {
  stay: 'Stay', food: 'Food', activity: 'Activity', transport: 'Travel', custom: 'Plan',
};

/**
 * /t/<id>: a trip's public link. Anyone with it sees the plan (cover, stops,
 * stays, the day-by-day plan, weather and a map) without signing in, like a
 * PDF itinerary but always up to date. Read-only.
 *
 * Photos cost per load (Google), so only the cover and the stays have them.
 * The map loads when scrolled to.
 */
@Component({
  selector: 'app-public-trip',
  templateUrl: './public-trip.component.html',
  styleUrls: ['./public-trip.component.scss'],
  standalone: false,
})
export class PublicTripComponent implements OnInit, OnDestroy {
  status: 'loading' | 'ready' | 'gone' | 'error' = 'loading';
  trip: PublicTrip | null = null;
  days: DayView[] = [];
  coverFailed = false;
  failedPhotos = new Set<string>();
  activeDay = 1;
  logoFailed = false;

  /** Signed in and on this trip: its id (offer "Open trip" instead of joining). */
  myTripId: string | null = null;
  joining = false;
  joinError = '';

  private shareId = '';
  private weather: TripWeather | null = null;
  private map: any = null;
  private mapObserver: IntersectionObserver | null = null;
  private dayObserver: IntersectionObserver | null = null;
  private visibleDays = new Set<number>();
  private pinnedDay: number | null = null;
  private unpinTimer: ReturnType<typeof setTimeout> | undefined;
  private mapHost: ElementRef<HTMLElement> | null = null;

  @ViewChild('mapHost') set mapHostRef(ref: ElementRef<HTMLElement> | undefined) {
    this.mapHost = ref || null;
    if (ref) this.watchMap();
  }

  constructor(
    private route: ActivatedRoute,
    private http: HttpClient,
    private seo: SeoService,
    private zone: NgZone,
    private host: ElementRef<HTMLElement>,
    private router: Router,
    private dialog: MatDialog,
    private auth: AuthService,
    private agencies: AgencyService,
  ) {}

  ngOnInit(): void {
    this.shareId = this.route.snapshot.paramMap.get('shareId') || '';
    this.seo.set({ title: 'Trip plan · Wayraa', noindex: true });
    this.load();
  }

  ngOnDestroy(): void {
    this.mapObserver?.disconnect();
    this.dayObserver?.disconnect();
    clearTimeout(this.unpinTimer);
  }

  private async load(): Promise<void> {
    const base = `${environment.apiUrl}/public/trips/${encodeURIComponent(this.shareId)}`;
    try {
      this.trip = await firstValueFrom(this.http.get<PublicTrip>(base));
    } catch (err) {
      const status = (err as HttpErrorResponse)?.status;
      this.status = status === 404 || status === 400 ? 'gone' : 'error';
      return;
    }
    this.seo.set({
      title: `${this.trip.name} · ${this.trip.agency?.name || 'Wayraa'}`,
      description: this.summary,
      noindex: true,
    });
    this.days = this.buildDays();
    this.status = 'ready';
    if (this.trip.canJoin) this.checkMembership();
    setTimeout(() => this.watchDays());

    // Weather after the plan: it only adds the day cards' sky.
    try {
      this.weather = freshWeather(await firstValueFrom(this.http.get<TripWeather>(`${base}/weather`)));
      const today = new Date().toISOString().slice(0, 10);
      this.days = this.days.map(d => ({ ...d, sky: skyForDay(this.weather, d.stop?.id, d.date, d.date === today) }));
    } catch { /* no weather, no sky */ }
  }

  // ── Live updates: join an agency trip from its link ──

  private async checkMembership(): Promise<void> {
    await this.auth.authReady;
    if (!this.auth.isLoggedIn) return;
    try { this.myTripId = await this.agencies.myTripFromLink(this.shareId); } catch { /* offer joining */ }
  }

  async getLiveUpdates(): Promise<void> {
    if (this.joining) return;
    this.joinError = '';
    await this.auth.authReady;
    if (!this.auth.isLoggedIn) {
      const ref = this.dialog.open(AuthGateModalComponent, {
        data: { heading: 'Sign in to get live updates for this trip' },
        panelClass: 'auth-gate-dialog',
        maxWidth: '420px',
        width: '400px',
      });
      const result = await firstValueFrom(ref.afterClosed());
      if (result?.type !== 'authenticated') return;
    }
    this.joining = true;
    try {
      const { tripId } = await this.agencies.joinFromLink(this.shareId);
      this.myTripId = tripId;
      this.router.navigate(['/trip-planner', tripId]);
    } catch (err) {
      const e = (err as HttpErrorResponse)?.error;
      this.joinError = typeof e === 'string' && e.length < 200 ? e : 'Couldn\'t join. Please try again.';
    } finally {
      this.joining = false;
    }
  }

  // ── Report this agency (signed in) ──

  readonly reportReasons = [
    { key: 'fake', label: 'Not a real agency' },
    { key: 'impersonation', label: 'Using another company\'s name' },
    { key: 'scam', label: 'Scam or asked for money' },
    { key: 'other', label: 'Something else' },
  ];
  reportOpen = false;
  reporting = false;
  reported = false;
  reportError = '';

  async reportAgency(reason: string): Promise<void> {
    if (this.reporting) return;
    this.reportError = '';
    await this.auth.authReady;
    if (!this.auth.isLoggedIn) {
      const ref = this.dialog.open(AuthGateModalComponent, {
        data: { heading: 'Sign in to report this agency' },
        panelClass: 'auth-gate-dialog',
        maxWidth: '420px',
        width: '400px',
      });
      const result = await firstValueFrom(ref.afterClosed());
      if (result?.type !== 'authenticated') return;
    }
    this.reporting = true;
    try {
      await this.agencies.reportAgency(this.shareId, reason);
      this.reported = true;
      this.reportOpen = false;
    } catch (err) {
      const e = (err as HttpErrorResponse)?.error;
      this.reportError = typeof e === 'string' && e.length < 200 ? e : 'Couldn\'t send the report. Please try again.';
    } finally {
      this.reporting = false;
    }
  }

  openMyTrip(): void {
    if (this.myTripId) this.router.navigate(['/trip-planner', this.myTripId]);
  }

  get contacts() {
    return agencyContacts(this.trip?.agency, this.trip?.name);
  }

  get agencyInitials(): string {
    return (this.trip?.agency?.name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }

  retry(): void {
    this.status = 'loading';
    this.load();
  }

  // ── The plan, by day ──

  private buildDays(): DayView[] {
    const t = this.trip!;
    const byDate = new Map<string, PublicItem[]>();
    for (const item of t.itinerary) {
      const d = item.scheduledDate.slice(0, 10);
      if (!byDate.has(d)) byDate.set(d, []);
      byDate.get(d)!.push(item);
    }

    // Every day of the trip (empty ones too, so "Day 3" is always day 3);
    // a trip without dates shows the days its plan has.
    let dates: string[];
    if (t.startDate && t.endDate) {
      dates = [];
      const end = Date.parse(t.endDate.slice(0, 10));
      for (let at = Date.parse(t.startDate.slice(0, 10)); at <= end && dates.length < 120; at += 86400000) {
        dates.push(new Date(at).toISOString().slice(0, 10));
      }
      // Plans outside the dates (shouldn't happen) still show.
      for (const d of byDate.keys()) if (!dates.includes(d)) dates.push(d);
      dates.sort();
    } else {
      dates = [...byDate.keys()].sort();
    }

    return dates.map((date, i) => {
      const items = (byDate.get(date) || []).slice().sort((a, b) =>
        slotRank(a) - slotRank(b) || (a.startTime || '99').localeCompare(b.startTime || '99'));
      return {
        n: i + 1,
        date,
        label: new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }),
        stop: this.stopFor(date, items),
        items,
        sky: null,
      };
    });
  }

  /** Where you are that day: the stop whose dates hold it, else its plans' stop. */
  private stopFor(date: string, items: PublicItem[]): PublicStop | null {
    const stops = this.trip!.destinations;
    const dated = stops.find(s => s.startDate && s.endDate
      && s.startDate.slice(0, 10) <= date && date <= s.endDate.slice(0, 10));
    if (dated) return dated;
    const id = items.find(i => !i.stayRole)?.destinationId || items[0]?.destinationId;
    return stops.find(s => s.id === id) || (stops.length === 1 ? stops[0] : null);
  }

  // ── What the page shows ──

  get coverUrl(): string | null {
    return this.coverFailed ? null : this.trip?.coverPhotoUrl || null;
  }

  get stopNames(): string[] {
    return (this.trip?.destinations || []).map(d => d.name);
  }

  get stays(): (PublicStay & { stopName: string })[] {
    return (this.trip?.destinations || []).flatMap(d => d.stays.map(s => ({ ...s, stopName: d.name })));
  }

  get dayCount(): number {
    return this.days.length;
  }

  get lengthLabel(): string {
    const t = this.trip;
    if (!t?.startDate || !t.endDate) return this.days.length ? `${this.days.length} day${this.days.length === 1 ? '' : 's'}` : '';
    const days = Math.round((Date.parse(t.endDate.slice(0, 10)) - Date.parse(t.startDate.slice(0, 10))) / 86400000) + 1;
    if (days <= 1) return '1 day';
    return `${days} days, ${days - 1} night${days - 1 === 1 ? '' : 's'}`;
  }

  get dateLabel(): string {
    const t = this.trip;
    if (!t?.startDate) return '';
    const fmt = (iso: string, year: boolean) => new Date(iso.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', {
      day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC',
    });
    if (!t.endDate || t.endDate.slice(0, 10) === t.startDate.slice(0, 10)) return fmt(t.startDate, true);
    const sameYear = t.startDate.slice(0, 4) === t.endDate.slice(0, 4);
    return `${fmt(t.startDate, !sameYear)} – ${fmt(t.endDate, true)}`;
  }

  get summary(): string {
    const parts = [this.lengthLabel, this.stopNames.slice(0, 4).join(' → '), this.dateLabel].filter(Boolean);
    return (parts.length ? parts.join(' · ') + '. ' : '') + 'See the day-by-day plan, stays and map.';
  }

  categoryLabel(c: string): string {
    return CATEGORY_LABELS[c] || 'Plan';
  }

  categoryClass(c: string): string {
    return 'cat--' + (CATEGORY_LABELS[c] ? c : 'custom');
  }

  /** "9:00 AM", else the part of the day ("Morning"). The end time is shown under it. */
  timeLabel(item: PublicItem): string {
    if (item.startTime) return clock(item.startTime);
    const s = (item.slot || '').toLowerCase();
    return s === 'morning' ? 'Morning' : s === 'afternoon' ? 'Afternoon' : s === 'evening' ? 'Evening' : 'Any time';
  }

  nights(stay: PublicStay): number | null {
    if (!stay.checkIn || !stay.checkOut) return null;
    const n = Math.round((Date.parse(stay.checkOut.slice(0, 10)) - Date.parse(stay.checkIn.slice(0, 10))) / 86400000);
    return n > 0 ? n : null;
  }

  shortDate(iso: string | null): string {
    if (!iso) return '';
    return new Date(iso.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  }

  clock(t: string | null): string {
    return t ? clock(t) : '';
  }

  photoOf(p: PublicPlace): string | null {
    return p.photoUrl && !this.failedPhotos.has(p.id) ? p.photoUrl : null;
  }

  /** Google Maps for a place: its Google id when it has one, else its spot or name. */
  mapsLink(p: PublicPlace | null, fallbackName?: string): string | null {
    if (p?.placeId) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.placeName)}&query_place_id=${encodeURIComponent(p.placeId)}`;
    }
    if (p?.latitude != null && p?.longitude != null) {
      return `https://www.google.com/maps/search/?api=1&query=${p.latitude},${p.longitude}`;
    }
    const name = p?.placeName || fallbackName;
    return name ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}` : null;
  }

  goToDay(n: number): void {
    const el = this.host.nativeElement.querySelector(`#day-${n}`);
    if (!el) return;
    // The tapped day stays chosen while the page scrolls past the others.
    this.pinnedDay = n;
    this.setActiveDay(n);
    clearTimeout(this.unpinTimer);
    // Let go when the scroll ends (or after 2 s where 'scrollend' isn't supported).
    const unpin = () => { this.pinnedDay = null; clearTimeout(this.unpinTimer); window.removeEventListener('scrollend', unpin); };
    window.addEventListener('scrollend', unpin, { once: true });
    this.unpinTimer = setTimeout(unpin, 2000);
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  trackById(_: number, x: { id: string }): string { return x.id; }
  trackByDay(_: number, d: DayView): number { return d.n; }

  // ── The day chips follow the scroll ──

  private watchDays(): void {
    if (typeof IntersectionObserver === 'undefined') return;
    this.dayObserver?.disconnect();
    this.visibleDays.clear();
    // Each callback lists only the days that changed, so keep the whole set:
    // the top-most day showing is the one chosen.
    this.dayObserver = new IntersectionObserver(entries => {
      for (const e of entries) {
        const n = Number((e.target as HTMLElement).dataset['day']);
        if (e.isIntersecting) this.visibleDays.add(n); else this.visibleDays.delete(n);
      }
      if (this.pinnedDay != null || !this.visibleDays.size) return;
      this.zone.run(() => this.setActiveDay(Math.min(...this.visibleDays)));
    }, { rootMargin: '-120px 0px -60% 0px' });
    this.host.nativeElement.querySelectorAll('[data-day]').forEach(el => this.dayObserver!.observe(el));
  }

  /** Highlight a day's chip and slide the chip bar (only the bar: scrolling
   *  the chip into view would stop the page's own scroll halfway). */
  private setActiveDay(n: number): void {
    if (this.activeDay === n) return;
    this.activeDay = n;
    const bar = this.host.nativeElement.querySelector('.pt-daybar') as HTMLElement | null;
    const chip = bar?.querySelector(`[data-chip="${n}"]`) as HTMLElement | null;
    if (!bar || !chip) return;
    const left = chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2;
    bar.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
  }


  // ── Map: made when scrolled to (each map load is billed by Google) ──

  private watchMap(): void {
    if (this.map || !this.mapHost || typeof IntersectionObserver === 'undefined') return;
    this.mapObserver?.disconnect();
    this.mapObserver = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        this.mapObserver?.disconnect();
        this.zone.runOutsideAngular(() => this.makeMap());
      }
    }, { rootMargin: '200px 0px' });
    this.mapObserver.observe(this.mapHost.nativeElement);
  }

  get hasMap(): boolean {
    return this.mapPoints.length > 0;
  }

  /** Stops (numbered, in order) and the places in the plan. */
  private get mapPoints(): { lat: number; lng: number; title: string; kind: 'stop' | string; label?: string }[] {
    const t = this.trip;
    if (!t) return [];
    const points: { lat: number; lng: number; title: string; kind: string; label?: string }[] = [];
    t.destinations.forEach((d, i) => {
      if (d.latitude != null && d.longitude != null) points.push({ lat: d.latitude, lng: d.longitude, title: d.name, kind: 'stop', label: String(i + 1) });
    });
    const seen = new Set<string>();
    const add = (p: PublicPlace | null, kind: string) => {
      if (!p || p.latitude == null || p.longitude == null || seen.has(p.id)) return;
      seen.add(p.id);
      points.push({ lat: p.latitude, lng: p.longitude, title: p.placeName, kind });
    };
    t.destinations.forEach(d => d.stays.forEach(s => add(s, 'stay')));
    t.itinerary.forEach(i => add(i.place, i.category));
    return points;
  }

  private makeMap(): void {
    if (typeof google === 'undefined' || !google.maps || !this.mapHost) return;
    const points = this.mapPoints;
    if (!points.length) return;
    this.map = new google.maps.Map(this.mapHost.nativeElement, {
      center: { lat: points[0].lat, lng: points[0].lng },
      zoom: 11,
      disableDefaultUI: true,
      zoomControl: true,
      gestureHandling: 'cooperative',
      styles: [
        { featureType: 'poi', stylers: [{ visibility: 'off' }] },
        { featureType: 'transit', stylers: [{ visibility: 'off' }] },
      ],
    });
    const info = new google.maps.InfoWindow({ disableAutoPan: true });
    const bounds = new google.maps.LatLngBounds();
    const colors: Record<string, string> = { stay: '#3F5A73', food: '#C8352B', activity: '#3E8E63', transport: '#5E7A93' };
    // Stops' route, in order.
    const stops = points.filter(p => p.kind === 'stop');
    if (stops.length > 1) {
      new google.maps.Polyline({
        map: this.map,
        path: stops.map(p => ({ lat: p.lat, lng: p.lng })),
        strokeOpacity: 0,
        icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.9, strokeColor: '#C9431A', scale: 2.5 }, offset: '0', repeat: '12px' }],
      });
    }
    for (const p of points) {
      const isStop = p.kind === 'stop';
      const color = isStop ? '#C9431A' : colors[p.kind] || '#7F8D99';
      const svg = isStop
        ? `<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34"><circle cx="17" cy="17" r="15" fill="${color}" stroke="white" stroke-width="3"/><text x="17" y="22" text-anchor="middle" font-family="Poppins,Arial" font-size="14" font-weight="700" fill="white">${p.label}</text></svg>`
        : `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"><circle cx="9" cy="9" r="7" fill="${color}" stroke="white" stroke-width="2.5"/></svg>`;
      const size = isStop ? 34 : 18;
      const marker = new google.maps.Marker({
        map: this.map,
        position: { lat: p.lat, lng: p.lng },
        title: p.title,
        zIndex: isStop ? 10 : 1,
        icon: {
          url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg),
          scaledSize: new google.maps.Size(size, size),
          anchor: new google.maps.Point(size / 2, size / 2),
        },
      });
      marker.addListener('click', () => {
        const box = document.createElement('div');
        box.style.cssText = 'font:600 13px Poppins,sans-serif;color:#1C2833;padding:2px 0';
        box.textContent = p.title;
        info.setContent(box);
        info.open(this.map, marker);
      });
      bounds.extend({ lat: p.lat, lng: p.lng });
    }
    if (points.length > 1) {
      this.map.fitBounds(bounds, 48);
      google.maps.event.addListenerOnce(this.map, 'idle', () => {
        if (this.map.getZoom() > 14) this.map.setZoom(14);
      });
    } else {
      this.map.setZoom(12);
    }
  }
}

function clock(t: string): string {
  const [h, m] = t.split(':').map(Number);
  if (!Number.isFinite(h)) return t;
  const suffix = h < 12 ? 'AM' : 'PM';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m || 0).padStart(2, '0')} ${suffix}`;
}

/** Check-out first, then morning, afternoon, evening, then "any time". */
function slotRank(i: PublicItem): number {
  if (i.stayRole === 'checkout') return -1;
  const s = (i.slot || '').toLowerCase();
  let slot = s;
  if (!['morning', 'afternoon', 'evening', 'anytime'].includes(s)) {
    if (i.startTime) {
      const h = Number(i.startTime.split(':')[0]);
      slot = h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
    } else slot = 'anytime';
  }
  return { morning: 0, afternoon: 1, evening: 2, anytime: 3 }[slot] ?? 3;
}
