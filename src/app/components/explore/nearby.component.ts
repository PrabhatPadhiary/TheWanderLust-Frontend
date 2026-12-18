import { Component, OnInit, inject } from '@angular/core';
import { PlaceDto } from '../../models/destination.model';
import { ExploreService, NearbyPlace, distanceLabel } from '../../services/explore.service';
import { NavHistoryService } from '../../services/nav-history.service';
import { panelPlace } from './place-panel-host.component';

/** Every sight near you (30 km), nearest first. */
@Component({
  selector: 'app-explore-nearby',
  standalone: false,
  template: `
    <app-navbar></app-navbar>
    <div class="lp">
      <header class="lp-head">
        <button class="back" type="button" (click)="back()">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
          Back
        </button>
        <h1>Near you</h1>
        <p>{{ state === 'done' ? places.length + (places.length === 1 ? ' place' : ' places') + ' within 30 km' : 'Sights within 30 km, nearest first' }}</p>
      </header>

      <div class="note" *ngIf="state === 'denied' || state === 'failed'">
        <span>{{ state === 'denied' ? 'Allow location for this site in your browser to see places near you.' : "Couldn't load places near you." }}</span>
        <button type="button" class="pill" (click)="load()">Try again</button>
      </div>

      <div class="grid" *ngIf="state === 'loading'">
        <div class="card skel" *ngFor="let i of [1,2,3,4,5,6]"><div class="ph"></div><div class="tx"><div class="l1"></div><div class="l2"></div></div></div>
      </div>

      <ng-container *ngIf="state === 'done'">
        <p class="sub-h" *ngIf="!places.length">No sights found within 30 km.</p>
        <div class="grid">
          <button type="button" class="card" *ngFor="let p of places" (click)="open(p)">
            <div class="ph">
              <img *ngIf="p.photoUrl" [src]="p.photoUrl" [alt]="p.name" loading="lazy">
              <span class="ph-empty" *ngIf="!p.photoUrl">🏞️</span>
            </div>
            <div class="tx">
              <div class="nm">{{ p.name }}</div>
              <div class="sub">{{ p.vicinity }}</div>
              <div class="meta">
                <span *ngIf="p.rating"><span class="star">★</span> {{ p.rating | number:'1.1-1' }}</span>
                <span>{{ distance(p) }}</span>
              </div>
            </div>
          </button>
        </div>
        <p class="credit" *ngIf="places.length">Places and photos from Google Maps</p>
      </ng-container>
    </div>
    <app-place-panel-host [place]="panel" [isOpen]="panelOpen" (close)="panelOpen = false"></app-place-panel-host>
  `,
  styleUrls: ['./list-page.scss'],
})
export class NearbyComponent implements OnInit {
  private explore = inject(ExploreService);
  private navHistory = inject(NavHistoryService);

  places: NearbyPlace[] = [];
  state: 'loading' | 'done' | 'denied' | 'failed' = 'loading';
  panel: PlaceDto | null = null;
  panelOpen = false;

  ngOnInit(): void { this.load(); }

  async load(): Promise<void> {
    this.state = 'loading';
    const at = await this.explore.locate();
    if (!at) { this.state = 'denied'; return; }
    try {
      this.places = await this.explore.nearby(at, true);
      this.state = 'done';
    } catch {
      this.state = 'failed';
    }
  }

  distance(p: NearbyPlace): string { return distanceLabel(p.distanceKm); }
  open(p: NearbyPlace): void { this.panel = panelPlace(p); this.panelOpen = true; }
  back(): void { this.navHistory.back('/explore'); }
}
