import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { ExploreService, TourCard, TourDetail, TourPoint, durationLabel, priceLabel } from '../../services/explore.service';
import { NavHistoryService } from '../../services/nav-history.service';
import { SeoService } from '../../services/seo.service';

/**
 * One tour (Viator), as in the app's activity page: photos, what it is,
 * what's included, the stops, where to meet, and a button that books it on
 * Viator's site (the link carries our partner tracking, kept as given).
 */
@Component({
  selector: 'app-explore-tour',
  standalone: false,
  templateUrl: './tour.component.html',
  styleUrls: ['./tour.component.scss'],
})
export class TourComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private explore = inject(ExploreService);
  private navHistory = inject(NavHistoryService);
  private seo = inject(SeoService);

  tour: TourDetail | null = null;
  /** The card it was opened from (it has the price the details don't). */
  card: TourCard | null = null;
  state: 'loading' | 'done' | 'missing' | 'failed' = 'loading';
  photo = 0;
  aboutOpen = false;
  private code = '';
  private sub?: Subscription;

  ngOnInit(): void {
    const fromCard = (typeof history !== 'undefined' ? history.state?.tour : null) as TourCard | null;
    this.sub = this.route.paramMap.subscribe(p => {
      this.code = p.get('code') || '';
      this.card = fromCard?.id === this.code ? fromCard : null;
      this.load();
    });
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  async load(): Promise<void> {
    this.state = 'loading';
    this.photo = 0;
    try {
      this.tour = await this.explore.tour(this.code);
      this.state = this.tour ? 'done' : 'missing';
      if (this.tour) this.seo.set({ title: `${this.tour.title} · Wayraa`, description: (this.tour.description || '').slice(0, 155), noindex: true });
    } catch {
      this.state = 'failed';
    }
  }

  get duration(): string { return this.tour ? durationLabel(this.tour.durationMinutes, this.tour.durationToMinutes) : ''; }
  get price(): string { return this.card?.fromPrice != null ? priceLabel(this.card.fromPrice, this.card.currency) : ''; }
  get bookingUrl(): string { return this.tour?.bookingUrl || this.card?.bookingUrl || ''; }
  get longAbout(): boolean { return (this.tour?.description?.length || 0) > 420; }

  stopDuration(m?: number | null): string { return m ? durationLabel(m) : ''; }

  mapsUrl(p: TourPoint): string {
    const q = p.latitude && p.longitude ? `${p.latitude},${p.longitude}` : [p.name, p.address].filter(Boolean).join(', ');
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  }

  go(i: number): void {
    const n = this.tour?.images.length || 0;
    if (n) this.photo = (i + n) % n;
  }

  back(): void { this.navHistory.back('/explore'); }
}
