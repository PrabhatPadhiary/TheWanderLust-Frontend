import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { PlaceDto } from '../../models/destination.model';
import { ExploreService, ThemePlace, distanceLabel } from '../../services/explore.service';
import { NavHistoryService } from '../../services/nav-history.service';
import { SeoService } from '../../services/seo.service';
import { CATEGORIES, CURATED_DESTINATIONS, CuratedPlace } from './explore-data';
import { panelPlace } from './place-panel-host.component';

/**
 * One kind of trip (beaches, mountains…): famous picks around the world
 * (free photos), and on request the real places of that kind near you.
 */
@Component({
  selector: 'app-explore-category',
  standalone: false,
  template: `
    <app-navbar></app-navbar>
    <div class="lp" *ngIf="category">
      <header class="lp-head">
        <button class="back" type="button" (click)="back()">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
          Back
        </button>
        <h1><span aria-hidden="true">{{ category.icon }}</span> {{ category.name }}</h1>
        <p>Famous {{ category.name.toLowerCase() }} around the world, and the ones near you.</p>
      </header>

      <h2>Near you</h2>
      <p class="sub-h">{{ category.name }} closest to you, nearest first.</p>
      <div class="note" *ngIf="state !== 'loading' && state !== 'done'">
        <span>{{ state === 'denied' ? 'Allow location for this site in your browser, then try again.'
               : state === 'failed' ? "Couldn't load places near you."
               : 'Share your location to see ' + category.name.toLowerCase() + ' near you.' }}</span>
        <button type="button" class="pill" (click)="loadNear()" [disabled]="state === 'locating'">
          {{ state === 'locating' ? 'Finding you…' : state === 'ask' ? 'Show ' + category.name.toLowerCase() + ' near me' : 'Try again' }}
        </button>
      </div>
      <div class="grid" *ngIf="state === 'loading'">
        <div class="card skel" *ngFor="let i of [1,2,3,4]"><div class="ph"></div><div class="tx"><div class="l1"></div><div class="l2"></div></div></div>
      </div>
      <ng-container *ngIf="state === 'done'">
        <p class="sub-h" *ngIf="!near.length">None found near you.</p>
        <div class="grid">
          <button type="button" class="card" *ngFor="let p of near" (click)="openNear(p)">
            <div class="ph">
              <img *ngIf="p.photos?.[0]?.url" [src]="p.photos[0].url" [alt]="p.name" loading="lazy">
              <span class="ph-empty" *ngIf="!p.photos?.[0]?.url">{{ category.icon }}</span>
            </div>
            <div class="tx">
              <div class="nm">{{ p.name }}</div>
              <div class="sub">{{ p.vicinity }}</div>
              <div class="meta">
                <span *ngIf="p.rating"><span class="star">★</span> {{ p.rating | number:'1.1-1' }}</span>
                <span *ngIf="p.distanceKm != null">{{ distance(p) }}</span>
              </div>
            </div>
          </button>
        </div>
        <p class="credit" *ngIf="near.length">Places and photos from Google Maps</p>
      </ng-container>

      <h2>Around the world</h2>
      <p class="sub-h">Always a good idea.</p>
      <div class="grid">
        <button type="button" class="card" *ngFor="let p of picks" (click)="openPick(p)">
          <div class="ph"><img [src]="p.image" [alt]="p.name" loading="lazy"></div>
          <div class="tx">
            <div class="nm">{{ p.name }}</div>
            <div class="sub">{{ p.country }}</div>
          </div>
        </button>
      </div>
    </div>
    <app-place-panel-host [place]="panel" [isOpen]="panelOpen" (close)="panelOpen = false"></app-place-panel-host>
  `,
  styleUrls: ['./list-page.scss'],
})
export class CategoryComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private explore = inject(ExploreService);
  private navHistory = inject(NavHistoryService);
  private seo = inject(SeoService);

  category: (typeof CATEGORIES)[number] | null = null;
  picks: CuratedPlace[] = [];
  near: ThemePlace[] = [];
  state: 'ask' | 'locating' | 'loading' | 'done' | 'denied' | 'failed' = 'ask';
  panel: PlaceDto | null = null;
  panelOpen = false;
  private sub?: Subscription;

  ngOnInit(): void {
    this.sub = this.route.paramMap.subscribe(async params => {
      const theme = params.get('theme') || '';
      this.category = CATEGORIES.find(c => c.theme === theme) || null;
      if (!this.category) { this.router.navigate(['/explore'], { replaceUrl: true }); return; }
      this.seo.set({ title: `${this.category.name} · Explore · Wayraa`, description: `Famous ${this.category.name.toLowerCase()} around the world, and the ones near you.` });
      this.picks = CURATED_DESTINATIONS[theme] || [];
      this.near = [];
      this.state = 'ask';
      if (this.explore.coords || await this.explore.locationAllowed()) this.loadNear();
    });
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  async loadNear(): Promise<void> {
    const theme = this.category?.theme;
    if (!theme) return;
    this.state = 'locating';
    const at = await this.explore.locate();
    if (!at) { this.state = 'denied'; return; }
    this.state = 'loading';
    try {
      const list = await this.explore.byTheme(theme, at);
      if (theme !== this.category?.theme) return;
      this.near = list;
      this.state = 'done';
    } catch {
      this.state = 'failed';
    }
  }

  distance(p: ThemePlace): string { return distanceLabel(p.distanceKm); }
  openNear(p: ThemePlace): void { this.panel = p; this.panelOpen = true; }

  openPick(p: CuratedPlace): void {
    if (p.kind === 'place') {
      this.panel = panelPlace({ placeId: p.placeId, name: p.name, vicinity: p.country });
      this.panelOpen = true;
    } else {
      this.router.navigate(['/destination', p.placeId]);
    }
  }

  back(): void { this.navHistory.back('/explore'); }
}
