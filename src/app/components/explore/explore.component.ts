import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { PlaceDto } from '../../models/destination.model';
import { ExploreService, NearbyPlace, distanceLabel } from '../../services/explore.service';
import { CATEGORIES, CURATED_DESTINATIONS, CuratedPlace } from './explore-data';
import { panelPlace } from './place-panel-host.component';

/**
 * Explore, as in the app: search, browse by kind of trip, sights near you
 * and famous picks around the world. Near you only loads once the visitor
 * shares their location (it costs Google photo calls); the rest is free.
 */
@Component({
  selector: 'app-explore',
  standalone: false,
  templateUrl: './explore.component.html',
  styleUrls: ['./explore.component.scss'],
})
export class ExploreComponent implements OnInit {
  private explore = inject(ExploreService);
  private router = inject(Router);

  categories = CATEGORIES;
  /** Two famous picks from each kind of trip. */
  picks: CuratedPlace[] = Object.values(CURATED_DESTINATIONS).flatMap(list => list.slice(0, 2));

  nearby: NearbyPlace[] = [];
  nearState: 'ask' | 'locating' | 'loading' | 'done' | 'denied' | 'failed' = 'ask';

  panel: PlaceDto | null = null;
  panelOpen = false;

  async ngOnInit(): Promise<void> {
    // Load without asking when they already allowed location (this visit or before).
    if (this.explore.coords || await this.explore.locationAllowed()) this.loadNearby();
  }

  async loadNearby(): Promise<void> {
    this.nearState = 'locating';
    const at = await this.explore.locate();
    if (!at) { this.nearState = 'denied'; return; }
    this.nearState = 'loading';
    try {
      this.nearby = (await this.explore.nearby(at)).slice(0, 10);
      this.nearState = 'done';
    } catch {
      this.nearState = 'failed';
    }
  }

  distance(p: NearbyPlace): string { return distanceLabel(p.distanceKm); }

  openNearby(p: NearbyPlace): void {
    this.panel = panelPlace(p);
    this.panelOpen = true;
  }

  openPick(p: CuratedPlace): void {
    if (p.kind === 'place') {
      this.panel = panelPlace({ placeId: p.placeId, name: p.name, vicinity: p.country });
      this.panelOpen = true;
    } else {
      this.router.navigate(['/destination', p.placeId]);
    }
  }
}
