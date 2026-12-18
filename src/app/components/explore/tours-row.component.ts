import { Component, Input, OnChanges, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ExploreService, TourCard, Tours, durationLabel, priceLabel } from '../../services/explore.service';

/**
 * Tours and activities (Viator) in an area, as a sideways row: tap one for its
 * page. Shows nothing when the area has none or they couldn't load.
 */
@Component({
  selector: 'app-tours-row',
  standalone: false,
  template: `
    <section class="tr" *ngIf="loading || tours?.items?.length">
      <header class="tr-head">
        <div>
          <h2>{{ title }}</h2>
          <p *ngIf="tours?.areaName">In and around {{ tours!.areaName }}</p>
        </div>
        <a *ngIf="tours?.seeAllUrl" class="tr-all" [href]="tours!.seeAllUrl" target="_blank" rel="noopener sponsored">See all</a>
      </header>
      <div class="tr-rail">
        <ng-container *ngIf="loading">
          <div class="tr-card tr-skel" *ngFor="let i of [1,2,3,4]"><div class="ph"></div><div class="tx"><div class="l1"></div><div class="l2"></div></div></div>
        </ng-container>
        <button type="button" class="tr-card" *ngFor="let t of tours?.items" (click)="open(t)">
          <div class="ph">
            <img *ngIf="t.imageUrl" [src]="t.imageUrl" [alt]="t.title" loading="lazy">
            <span class="ph-empty" *ngIf="!t.imageUrl">🎟️</span>
            <span class="tr-free" *ngIf="t.freeCancellation">Free cancellation</span>
          </div>
          <div class="tx">
            <div class="nm">{{ t.title }}</div>
            <div class="meta">
              <span *ngIf="t.rating"><span class="star">★</span> {{ t.rating | number:'1.1-1' }} <span class="faint">({{ t.reviewCount | number }})</span></span>
              <span *ngIf="t.durationMinutes">{{ duration(t) }}</span>
            </div>
            <div class="price" *ngIf="t.fromPrice != null">From <b>{{ price(t) }}</b></div>
          </div>
        </button>
      </div>
      <p class="tr-credit">Tours by Viator. Booking opens their site.</p>
    </section>
  `,
  styles: [`
    @use 'explore' as *;
    :host { display: block; }
    .tr { margin-top: 28px; font-family: 'Poppins', sans-serif; color: $ink; }
    .tr-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-bottom: 12px;
      h2 { @include section-title; }
      p { margin: 2px 0 0; color: $muted; font-size: 0.82rem; } }
    .tr-all { color: $accent; font-weight: 600; font-size: 0.88rem; text-decoration: none; white-space: nowrap; &:hover { text-decoration: underline; } }
    .tr-rail { @include rail; }
    .tr-card { @include place-card; }
    .tr-free { position: absolute; left: 8px; bottom: 8px; padding: 3px 9px; border-radius: 999px; background: rgba(255,255,255,.92); color: #1E7B4F; font-size: 0.7rem; font-weight: 600; }
    .price { margin-top: 6px; font-size: 0.82rem; color: $muted; b { color: $ink; } }
    .faint { color: $faint; }
    .tr-skel { cursor: default; .ph { @include skeleton; } .l1, .l2 { height: 12px; border-radius: 6px; margin: 4px 0 8px; @include skeleton; } .l2 { width: 60%; } }
    .tr-credit { margin: 6px 0 0; font-size: 0.72rem; color: $faint; }
  `],
})
export class ToursRowComponent implements OnChanges {
  private explore = inject(ExploreService);
  private router = inject(Router);

  @Input() name = '';
  @Input() lat: number | null = null;
  @Input() lng: number | null = null;
  @Input() title = 'Tours & activities';

  tours: Tours | null = null;
  loading = false;
  private key = '';

  async ngOnChanges(): Promise<void> {
    if (!this.name || !this.lat || !this.lng) return;
    const key = `${this.name}:${this.lat}:${this.lng}`;
    if (key === this.key) return;
    this.key = key;
    this.loading = true;
    const tours = await this.explore.destinationTours(this.name, { lat: this.lat, lng: this.lng });
    if (key !== this.key) return;
    this.tours = tours;
    this.loading = false;
  }

  duration(t: TourCard): string { return durationLabel(t.durationMinutes, t.durationToMinutes); }
  price(t: TourCard): string { return priceLabel(t.fromPrice, t.currency); }

  open(t: TourCard): void {
    this.router.navigate(['/explore/tour', t.id], { state: { tour: t } });
  }
}
