import { AfterViewInit, Component, ElementRef, EventEmitter, Input, OnChanges, OnDestroy, Output, ViewChild, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import type { Map as GLMap, Marker } from 'maplibre-gl';
import { StoryPlace, stampInk, stampSvg } from '../../utils/traveller';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';

/**
 * "Where I've been": a passport stamp for each place someone has written
 * about (sideways), then a small map with a pin for each place we know the
 * spot of. Tapping a stamp or pin shows just that place's stories.
 * The map uses OpenFreeMap (free), loaded only when it scrolls into view.
 */
@Component({
  selector: 'app-where-been',
  standalone: false,
  template: `
    <div class="wb-stamps" role="list">
      <button type="button" class="wb-stamp" role="listitem" *ngFor="let p of places; let i = index"
              [class.selected]="p.key === active" [disabled]="places.length < 2"
              [attr.aria-pressed]="places.length > 1 ? p.key === active : null"
              [attr.aria-label]="p.place + ', ' + p.count + (p.count === 1 ? ' story' : ' stories') + (places.length > 1 ? '. Show these stories' : '')"
              (click)="pick(p.key)">
        <span class="wb-frame">
          <span class="wb-svg" [innerHTML]="frames[i]"></span>
          <span class="wb-city" [class.round]="ink(i).round" [style.color]="ink(i).ink">{{ p.label }}</span>
          <span class="wb-icon" aria-hidden="true">{{ p.icon }}</span>
        </span>
        <span class="wb-place">{{ p.place }}</span>
        <span class="wb-when">{{ p.when }}</span>
      </button>
    </div>
    <div class="wb-map" #mapEl *ngIf="pinned.length" aria-label="Map of the places in these stories" role="img"></div>
  `,
  styles: [`
    :host { display: block; }
    .wb-stamps { display: flex; gap: 14px; overflow-x: auto; padding: 4px 2px 8px; scrollbar-width: none; &::-webkit-scrollbar { display: none; } }
    .wb-stamp { flex-shrink: 0; width: 96px; display: flex; flex-direction: column; align-items: center; background: none; border: none; padding: 0;
      font-family: inherit; cursor: pointer; transform: rotate(-2deg); transition: transform 0.15s;
      &:nth-child(even) { transform: rotate(2deg); }
      &:disabled { cursor: default; }
      &:not(:disabled):hover { transform: rotate(0) scale(1.04); }
      &:focus-visible { outline: 2px solid #D9481C; outline-offset: 4px; border-radius: 8px; } }
    .wb-frame { position: relative; width: 96px; height: 70px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; }
    .wb-svg { position: absolute; inset: 0; line-height: 0; }
    .wb-city { position: relative; max-width: 66px; font-size: 0.74rem; font-weight: 600; letter-spacing: 0.02em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .wb-city.round { max-width: 50px; }
    .wb-icon { position: relative; font-size: 0.95rem; line-height: 1; }
    .wb-place { margin-top: 6px; max-width: 96px; font-size: 0.7rem; font-weight: 500; color: #1C2833; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .wb-when { font-size: 0.68rem; color: #7F8D99; }
    .wb-map { margin-top: 12px; height: 190px; border-radius: 18px; overflow: hidden; background: #E6EEF2; }
  `],
})
export class WhereBeenComponent implements OnChanges, AfterViewInit, OnDestroy {
  @Input() places: StoryPlace[] = [];
  @Input() active: string | null = null;
  @Output() select = new EventEmitter<string | null>();
  @ViewChild('mapEl') mapEl?: ElementRef<HTMLDivElement>;

  frames: SafeHtml[] = [];
  private sanitizer = inject(DomSanitizer);
  private map: GLMap | null = null;
  private gl: typeof import('maplibre-gl') | null = null;
  private markers: Marker[] = [];
  private observer?: IntersectionObserver;
  private dead = false;

  get pinned(): StoryPlace[] { return this.places.filter(p => p.lat != null && p.lng != null); }
  ink(i: number) { return stampInk(i); }

  ngOnChanges(): void {
    this.frames = this.places.map((p, i) => this.sanitizer.bypassSecurityTrustHtml(stampSvg(i, p.key === this.active)));
    this.drawPins();
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.watchMap());
  }

  ngOnDestroy(): void {
    this.dead = true;
    this.observer?.disconnect();
    this.map?.remove();
  }

  pick(key: string): void {
    if (this.places.length < 2) return;
    this.select.emit(key === this.active ? null : key);
  }

  /** Load the map once it's (nearly) on screen. */
  private watchMap(): void {
    const el = this.mapEl?.nativeElement;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        this.observer?.disconnect();
        this.buildMap(el);
      }
    }, { rootMargin: '200px' });
    this.observer.observe(el);
  }

  private async buildMap(el: HTMLDivElement): Promise<void> {
    try {
      const [{ default: maplibregl }, style] = await Promise.all([
        import('maplibre-gl'),
        fetch(STYLE_URL).then(r => r.json()),
      ]);
      if (this.dead) return;
      // English place names.
      (style.layers || []).forEach((l: any) => {
        if (l.type === 'symbol' && l.layout && 'text-field' in l.layout) {
          l.layout['text-field'] = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']];
        }
      });
      this.map = new maplibregl.Map({
        container: el,
        style,
        center: [78.9, 22.5],
        zoom: 2,
        attributionControl: { compact: true },
        cooperativeGestures: true,
        dragRotate: false,
        pitchWithRotate: false,
      });
      this.map.touchZoomRotate.disableRotation();
      this.gl = maplibregl;
      this.map.on('load', () => this.drawPins());
    } catch {
      // No map, just the stamps.
    }
  }

  private drawPins(): void {
    const gl = this.gl;
    if (!this.map || !gl) return;
    this.markers.forEach(m => m.remove());
    this.markers = [];
    const pins = this.pinned;
    if (!pins.length) return;
    const bounds = new gl.LngLatBounds();
    pins.forEach(p => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'wb-pin' + (p.key === this.active ? ' wb-pin--on' : '');
      dot.setAttribute('aria-label', p.place);
      dot.textContent = p.icon;
      dot.addEventListener('click', e => { e.stopPropagation(); this.pick(p.key); });
      this.markers.push(new gl.Marker({ element: dot }).setLngLat([p.lng!, p.lat!]).addTo(this.map!));
      bounds.extend([p.lng!, p.lat!]);
    });
    const one = pins.length === 1;
    this.map.fitBounds(bounds, { padding: 40, maxZoom: one ? 9 : 7, duration: 0 });
  }
}
