import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { PlaceDetailsResponse, PlaceDto } from '../../models/destination.model';
import { FavouritesService } from '../../services/favourites.service';
import { StoryActionsService } from '../../services/story-actions.service';
import { favouriteCategoryFromTypes, tripCategoryFromTypes } from '../../utils/place-category';
import { AddToTripModalComponent, AddToTripModalData } from '../add-to-trip-modal/add-to-trip-modal.component';

/**
 * The place panel with its buttons wired up (favourite, add to a trip), for
 * pages that just list places (Explore). Give it a place (only placeId and
 * name are needed: the panel loads the rest).
 */
@Component({
  selector: 'app-place-panel-host',
  standalone: false,
  template: `
    <app-place-detail-panel
      [place]="place"
      [isOpen]="isOpen"
      (close)="close.emit()"
      (detailsLoaded)="details = $event"
      (addToItinerary)="addToTrip()"
      (toggleFav)="toggleFavourite()">
    </app-place-detail-panel>
  `,
})
export class PlacePanelHostComponent {
  private dialog = inject(MatDialog);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private favourites = inject(FavouritesService);
  private storyActions = inject(StoryActionsService);

  @Input() set place(p: PlaceDto | null) { this._place = p; this.details = null; }
  get place(): PlaceDto | null { return this._place; }
  @Input() isOpen = false;
  @Output() close = new EventEmitter<void>();

  private _place: PlaceDto | null = null;
  details: PlaceDetailsResponse | null = null;

  /** The place with whatever the panel has loaded (address, rating, photos). */
  private get full(): PlaceDto | null {
    const p = this._place, d = this.details;
    if (!p) return null;
    return d ? {
      ...p,
      name: d.name || p.name,
      vicinity: d.formattedAddress || p.vicinity || '',
      rating: d.rating,
      userRatingsTotal: d.userRatingsTotal,
      priceLevel: d.priceLevel,
      geometry: d.geometry || p.geometry,
      photos: d.photos || p.photos || [],
      types: (d as any).types || p.types || [],
    } : p;
  }

  async addToTrip(): Promise<void> {
    const place = this.full;
    if (!place || !(await this.storyActions.signedIn())) return;
    const ref = this.dialog.open(AddToTripModalComponent, {
      panelClass: 'custom-dialog-container',
      data: { place, category: tripCategoryFromTypes(place.types), destinationName: '' } as AddToTripModalData,
    });
    ref.afterClosed().subscribe(result => {
      if (result === 'create-new') {
        this.close.emit();
        this.router.navigate(['/']);
        this.toastr.info('Search for your destination to start a new trip');
      }
    });
  }

  toggleFavourite(): void {
    const place = this.full;
    if (!place) return;
    if (this.favourites.isFavourite(place.placeId)) {
      this.favourites.remove(place.placeId);
      return;
    }
    this.favourites.add({
      placeId: place.placeId,
      placeName: place.name,
      vicinity: place.vicinity,
      rating: place.rating,
      userRatingsTotal: place.userRatingsTotal,
      photoUrl: place.photos?.[0]?.url || null,
      category: favouriteCategoryFromTypes(place.types),
    });
  }
}

/** A bare place for the panel, from what a list knows. */
export function panelPlace(p: { placeId: string; name: string; vicinity?: string; rating?: number | null; userRatingsTotal?: number | null; lat?: number; lng?: number; photoUrl?: string | null; types?: string[] }): PlaceDto {
  return {
    placeId: p.placeId,
    name: p.name,
    vicinity: p.vicinity || '',
    rating: p.rating ?? null,
    userRatingsTotal: p.userRatingsTotal ?? null,
    priceLevel: null,
    geometry: { latitude: p.lat ?? 0, longitude: p.lng ?? 0 },
    photos: p.photoUrl ? [{ url: p.photoUrl }] : [],
    types: p.types || ['tourist_attraction'],
  };
}
