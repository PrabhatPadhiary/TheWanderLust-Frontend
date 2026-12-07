import { Component, Inject, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter, switchMap } from 'rxjs/operators';
import { TripService, CreateTripPlaceDto, TripPlaceDetailResponse } from '../../../../services/trip.service';
import { suggestionKeys } from '../../../../utils/suggestion-keys';
import { PlaceLookupService, FoundPlace } from '../../../../services/place-lookup.service';

export interface AddPlaceModalData {
  tripId: string;
  destinationId: string;
  destinationName: string;
  activeTab: 'stays' | 'food' | 'activities';
  latitude?: number;
  longitude?: number;
}

export interface AddPlaceModalResult {
  place: TripPlaceDetailResponse;
}

@Component({
  selector: 'app-add-place-modal',
  templateUrl: './add-place-modal.component.html',
  styleUrls: ['./add-place-modal.component.scss'],
  standalone: false
})
export class AddPlaceModalComponent {
  addPlaceSearch = '';
  addPlacePredictions: any[] = [];
  addPlaceShowDropdown = false;
  addingPlaceId: string | null = null;
  activeIndex = -1;

  private addPlaceSubject = new Subject<string>();
  private readonly placeLookup = inject(PlaceLookupService);
  private initialized = false;

  constructor(
    public dialogRef: MatDialogRef<AddPlaceModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: AddPlaceModalData,
    private tripService: TripService
  ) {
    this.initAutocomplete();
  }

  private initAutocomplete(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.addPlaceSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      filter(v => v.length >= 2),
      switchMap(value => this.placeLookup.find(value, {
        lat: this.data.latitude, lng: this.data.longitude, type: this.getPlaceTypeForTab()
      }))
    ).subscribe(results => this.showResults(results));
  }

  private getCategoryForTab(): string {
    if (this.data.activeTab === 'stays') return 'stay';
    if (this.data.activeTab === 'food') return 'food';
    return 'activity';
  }

  private getPlaceTypeForTab(): 'lodging' | 'restaurant' | 'tourist_attraction' {
    if (this.data.activeTab === 'stays') return 'lodging';
    if (this.data.activeTab === 'food') return 'restaurant';
    return 'tourist_attraction';
  }

  private showResults(results: FoundPlace[]): void {
    this.addPlacePredictions = results.slice(0, 5).map(r => ({
      place_id: r.placeId,
      name: r.name,
      rating: r.rating,
      user_ratings_total: r.userRatingsTotal,
      vicinity: r.vicinity || '',
      latitude: r.lat,
      longitude: r.lng,
      photoUrl: r.photoUrl,
      types: r.types,
      structured_formatting: {
        main_text: r.name,
        secondary_text: r.vicinity || ''
      }
    }));
    this.addPlaceShowDropdown = this.addPlacePredictions.length > 0;
    this.activeIndex = -1;
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.addPlaceSearch = value;
    this.activeIndex = -1;
    if (value.length < 2) {
      this.addPlacePredictions = [];
      this.addPlaceShowDropdown = false;
      return;
    }
    this.addPlaceSubject.next(value);
  }

  onSearchKeydown(e: KeyboardEvent): void {
    this.activeIndex = suggestionKeys(e, this.activeIndex, this.addPlacePredictions.length, {
      pick: i => this.addPlace(this.addPlacePredictions[i]),
      close: () => { this.addPlacePredictions = []; this.addPlaceShowDropdown = false; },
    });
  }

  onBlur(): void {
    setTimeout(() => { this.addPlaceShowDropdown = false; }, 200);
  }

  addPlace(prediction: any): void {
    if (this.addingPlaceId) return;
    this.addingPlaceId = prediction.place_id;

    const photoUrl = prediction.photoUrl || null;

    const dto: CreateTripPlaceDto = {
      placeId: prediction.place_id,
      placeName: prediction.name,
      vicinity: prediction.vicinity || prediction.structured_formatting.secondary_text || null,
      rating: prediction.rating || null,
      userRatingsTotal: prediction.user_ratings_total || null,
      photoUrl,
      category: this.getCategoryForTab(),
      notes: null,
      latitude: prediction.latitude || null,
      longitude: prediction.longitude || null
    };

    this.tripService.addPlace(this.data.tripId, this.data.destinationId, dto).subscribe({
      next: (res) => {
        this.addingPlaceId = null;
        // Return the added place so the parent can update the list
        const addedPlace: TripPlaceDetailResponse = {
          id: res.id,
          placeId: dto.placeId,
          placeName: dto.placeName,
          vicinity: dto.vicinity,
          rating: dto.rating,
          userRatingsTotal: dto.userRatingsTotal,
          photoUrl: dto.photoUrl,
          category: dto.category,
          notes: null,
          latitude: dto.latitude,
          longitude: dto.longitude
        };
        this.dialogRef.close({ place: addedPlace } as AddPlaceModalResult);
      },
      error: () => {
        this.addingPlaceId = null;
      }
    });
  }

  cancel(): void {
    this.dialogRef.close(null);
  }
}
