import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { Component, OnInit, inject } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter, switchMap } from 'rxjs/operators';
import { AuthService } from '../../../services/auth.service';
import { TripService, TripResponse, TripDestinationResponse } from '../../../services/trip.service';
import { JournalService, CreateJournalDto } from '../../../services/journal.service';
import { JournalUploadStateService } from '../../../services/journal-upload-state.service';
import { ToastrService } from 'ngx-toastr';
import { PlaceLookupService } from '../../../services/place-lookup.service';

interface PlaceTag {
  name: string;
  category: string;
  selected: boolean;
  googlePlaceId?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

@Component({
  selector: 'app-write-journal',
  templateUrl: './write-journal.component.html',
  styleUrls: ['./write-journal.component.scss'],
  standalone: false
})
export class WriteJournalComponent implements OnInit {

  // Trip selection
  userTrips: TripResponse[] = [];
  selectedTrip: TripResponse | null = null;
  tripLinked = false;
  tripDropdownOpen = false;

  // Section 1: Trip Details
  destination = '';
  startDate = '';
  endDate = '';
  travelersCount = 1;
  budget: number | null = null;
  currency = 'INR';
  coverPhotoPreview: string | null = null;
  coverPhotoFile: File | null = null;

  // Section 2: Your Story
  journalTitle = '';
  journalBody = '';
  /**
   * The story's photos in the order they'll show (the first is the cover):
   * saved ones (`id`, when editing) and new ones (`file`), mixed as arranged.
   */
  photos: { key: string; url: string; id?: string; file?: File }[] = [];
  private photoKey = 0;
  /** Editing: the saved photos' order when the story loaded. */
  private savedOrder: string[] = [];
  /** Removed on this save (they may still be listed for a moment). */
  private deletedIds = new Set<string>();
  private removedPhotoIds: string[] = [];
  /** Same as the app: up to 10 photos a story. */
  readonly MAX_PHOTOS = 10;

  get photoCount(): number {
    return this.photos.length;
  }

  // Image validation
  readonly ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
  readonly MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
  imageErrors: string[] = [];

  get hasImageError(): boolean {
    return this.imageErrors.length > 0;
  }

  // Section 3: Tag Places
  places: PlaceTag[] = [];
  manualPlaceInput = '';
  placePredictions: any[] = [];
  showPlaceDropdown = false;
  private placeSearchSubject = new Subject<string>();
  private readonly placeLookup = inject(PlaceLookupService);
  private placeSearchInitialized = false;

  // Section 4: Extras
  visibility: 'public' | 'private' = 'public';
  vibeOptions = ['Adventure', 'Relaxing', 'Foodie', 'Cultural', 'Budget', 'Luxury', 'Solo', 'Group', 'Road Trip', 'Nature'];
  selectedVibes: string[] = [];
  proTips = '';

  isSubmitting = false;
  isEditMode = false;
  editJournalId: string | null = null;
  loadingJournal = false;

  constructor(
    public authService: AuthService,
    private tripService: TripService,
    private journalService: JournalService,
    private uploadState: JournalUploadStateService,
    public router: Router,
    private route: ActivatedRoute,
    private toastr: ToastrService
  ) {}

  ngOnInit(): void {
    if (!this.authService.isLoggedIn) {
      this.router.navigate(['/community']);
      return;
    }
    this.loadTrips();

    // Check if editing an existing journal
    this.route.queryParams.subscribe(params => {
      if (params['edit']) {
        this.editJournalId = params['edit'];
        this.isEditMode = true;
        this.loadJournalForEdit(this.editJournalId!);
      } else if (params['tripId']) {
        // "How was your trip?" (a notification): start the story from that trip.
        this.onTripSelect(params['tripId']);
      }
    });
  }

  private loadTrips(): void {
    this.tripService.getAllTrips().subscribe({
      next: (trips) => { this.userTrips = trips; },
      error: () => {}
    });
  }

  private loadJournalForEdit(journalId: string): void {
    this.loadingJournal = true;
    this.journalService.getById(journalId).subscribe({
      next: (journal) => {
        // Check if current user is the author
        const currentUserId = this.authService.currentUser?.id;
        if (journal.author.id !== currentUserId) {
          this.toastr.error('You can only edit your own stories');
          this.router.navigate(['/community']);
          return;
        }

        // Prefill all fields
        this.journalTitle = journal.title;
        this.journalBody = journal.body;
        this.destination = journal.destination;
        this.startDate = this.formatDateForInput(journal.startDate);
        this.endDate = this.formatDateForInput(journal.endDate);
        this.travelersCount = journal.travelersCount || 1;
        this.budget = journal.budget || null;
        this.currency = journal.currency || 'INR';
        this.visibility = (journal.visibility as 'public' | 'private') || 'public';
        this.proTips = journal.proTips || '';
        this.selectedVibes = journal.vibes || [];
        this.photos = [...(journal.photos || [])]
          .sort((a, b) => a.order - b.order)
          .map(p => ({ key: `s${p.id}`, id: p.id, url: p.url }));
        this.savedOrder = this.photos.map(p => p.id!);
        this.removedPhotoIds = [];

        // Places
        this.places = (journal.places || []).map(p => ({
          name: p.placeName,
          category: p.category,
          selected: true,
          googlePlaceId: p.googlePlaceId || null,
          latitude: p.latitude || null,
          longitude: p.longitude || null
        }));

        this.loadingJournal = false;
      },
      error: () => {
        this.toastr.error('Couldn\'t load the story');
        this.router.navigate(['/community']);
      }
    });
  }

  onTripSelect(tripId: string): void {
    if (!tripId) {
      this.selectedTrip = null;
      this.tripLinked = false;
      this.places = [];
      return;
    }

    // Fetch full trip details
    this.tripService.getTrip(tripId).subscribe({
      next: (trip) => {
        this.selectedTrip = trip;
        this.tripLinked = true;
        this.prefillFromTrip(trip);
      },
      error: () => {
        this.toastr.error('Failed to load trip details');
      }
    });
  }

  private prefillFromTrip(trip: TripResponse): void {
    this.destination = trip.primaryDestination || trip.destinations?.[0]?.name || '';
    this.startDate = this.formatDateForInput(trip.startDate);
    this.endDate = this.formatDateForInput(trip.endDate);
    this.travelersCount = trip.travelersCount || 1;
    this.budget = trip.totalBudget || null;
    this.currency = trip.currency || 'INR';

    // Extract places from all destinations
    this.places = [];
    if (trip.destinations) {
      trip.destinations.forEach((dest: TripDestinationResponse) => {
        if (dest.places) {
          dest.places.forEach(place => {
            this.places.push({
              name: place.placeName,
              category: place.category,
              selected: true,
              googlePlaceId: place.placeId || null,
              latitude: place.latitude || null,
              longitude: place.longitude || null
            });
          });
        }
      });
    }
  }

  // Cover photo
  onCoverPhotoSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files || !input.files[0]) return;

    const file = input.files[0];
    const error = this.validateImageFile(file);
    if (error) {
      this.toastr.error(error, 'Cover photo rejected');
      input.value = '';
      return;
    }

    this.coverPhotoFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      this.coverPhotoPreview = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  }

  removeCoverPhoto(): void {
    this.coverPhotoPreview = null;
    this.coverPhotoFile = null;
  }

  // Story photos
  onStoryPhotoSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files) return;

    // Room left (photos still reading in are counted via `pending`).
    let room = this.MAX_PHOTOS - this.photoCount - this.pendingPhotos;
    const picked = Array.from(input.files);
    if (picked.length > room) {
      this.toastr.warning(
        room > 0 ? `Only the first ${room} were added.` : 'Remove one to add another.',
        `A story can have up to ${this.MAX_PHOTOS} photos`
      );
    }

    picked.forEach(file => {
      if (room <= 0) return;
      const error = this.validateImageFile(file);
      if (error) {
        this.addImageError(`${file.name}: ${error}`);
        return;
      }
      room--;
      this.pendingPhotos++;
      const reader = new FileReader();
      reader.onload = (e) => {
        this.pendingPhotos--;
        this.photos.push({ key: `n${++this.photoKey}`, file, url: e.target?.result as string });
      };
      reader.onerror = () => { this.pendingPhotos--; };
      reader.readAsDataURL(file);
    });

    // Reset so the same file can trigger change again if user removes and re-adds
    input.value = '';
  }

  private validateImageFile(file: File): string | null {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const blockedExtensions = ['heic', 'heif', 'bmp', 'tiff', 'tif', 'gif', 'svg'];

    if (blockedExtensions.includes(ext)) {
      return `${ext.toUpperCase()} format is not supported. Convert to JPG, PNG, or WebP first.`;
    }
    if (!this.ALLOWED_TYPES.includes(file.type)) {
      return `Invalid format. Use JPG, PNG, or WebP.`;
    }
    if (file.size > this.MAX_SIZE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      return `File is ${sizeMb} MB — maximum allowed is 5 MB.`;
    }
    return null;
  }

  private addImageError(msg: string): void {
    this.imageErrors.push(msg);
    this.toastr.error(msg, 'Photo rejected');
  }

  clearImageErrors(): void {
    this.imageErrors = [];
  }

  private pendingPhotos = 0;

  removePhoto(index: number): void {
    const [photo] = this.photos.splice(index, 1);
    if (photo?.id) this.removedPhotoIds.push(photo.id);
  }

  /** Drag a photo to a new place (the first one is the cover). */
  dropPhoto(e: CdkDragDrop<unknown>): void {
    moveItemInArray(this.photos, e.previousIndex, e.currentIndex);
  }

  /** The same without dragging: one step earlier (-1) or later (+1). */
  movePhoto(index: number, by: -1 | 1): void {
    const to = index + by;
    if (to < 0 || to >= this.photos.length) return;
    moveItemInArray(this.photos, index, to);
  }

  /**
   * After saving: put the photos in the order arranged here. New photos are
   * added after the saved ones, so their ids come from the server first.
   * Only called when the order isn't already that.
   */
  private applyPhotoOrder(journalId: string, uploadedAll: boolean): void {
    const wanted = this.photos;
    const keptIds = wanted.filter(p => p.id).map(p => p.id!);
    const newCount = wanted.filter(p => p.file).length;
    const naturalOrder = keptIds.every((id, i) => wanted[i]?.id === id)
      && this.savedOrder.filter(id => keptIds.includes(id)).every((id, i) => keptIds[i] === id);
    if (naturalOrder || (newCount > 0 && !uploadedAll)) return;
    const send = (newIds: string[]) => {
      let n = 0;
      const ids = wanted.map(p => p.id || newIds[n++]).filter(Boolean) as string[];
      this.journalService.reorderPhotos(journalId, ids).subscribe({ error: () => {} });
    };
    if (!newCount) { send([]); return; }
    this.journalService.getPhotos(journalId).subscribe({
      next: list => {
        const added = [...list].sort((a, b) => a.order - b.order).map(p => p.id).filter(id => !keptIds.includes(id) && !this.deletedIds.has(id));
        if (added.length === newCount) send(added);
      },
      error: () => {},
    });
  }

  // Places
  togglePlace(index: number): void {
    this.places[index].selected = !this.places[index].selected;
  }

  addManualPlace(): void {
    if (!this.manualPlaceInput.trim()) return;
    this.places.push({
      name: this.manualPlaceInput.trim(),
      category: 'other',
      selected: true,
      googlePlaceId: null,
      latitude: null,
      longitude: null
    });
    this.manualPlaceInput = '';
    this.placePredictions = [];
    this.showPlaceDropdown = false;
  }

  onPlaceSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.manualPlaceInput = value;
    if (value.length < 2) {
      this.placePredictions = [];
      this.showPlaceDropdown = false;
      return;
    }
    this.initPlaceSearch();
    this.placeSearchSubject.next(value);
  }

  onPlaceSearchBlur(): void {
    setTimeout(() => { this.showPlaceDropdown = false; }, 200);
  }

  selectPlacePrediction(prediction: any): void {
    this.places.push({
      name: prediction.name,
      category: this.inferCategory(prediction.types),
      selected: true,
      googlePlaceId: prediction.place_id,
      latitude: prediction.latitude,
      longitude: prediction.longitude
    });
    this.manualPlaceInput = '';
    this.placePredictions = [];
    this.showPlaceDropdown = false;
  }

  private initPlaceSearch(): void {
    if (this.placeSearchInitialized) return;
    this.placeSearchInitialized = true;

    this.placeSearchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      filter(v => v.length >= 2),
      switchMap(value => this.placeLookup.find(value))
    ).subscribe(results => {
      this.placePredictions = results.slice(0, 5).map(r => ({
        place_id: r.placeId,
        name: r.name,
        vicinity: r.vicinity || '',
        latitude: r.lat,
        longitude: r.lng,
        types: r.types || []
      }));
      this.showPlaceDropdown = this.placePredictions.length > 0;
    });
  }

  private inferCategory(types: string[]): string {
    if (!types) return 'other';
    if (types.includes('restaurant') || types.includes('cafe') || types.includes('food') || types.includes('bakery')) return 'food';
    if (types.includes('lodging') || types.includes('hotel')) return 'stay';
    if (types.includes('tourist_attraction') || types.includes('museum') || types.includes('park')) return 'attraction';
    return 'other';
  }

  removePlace(index: number): void {
    this.places.splice(index, 1);
  }

  // Vibes
  toggleVibe(vibe: string): void {
    const idx = this.selectedVibes.indexOf(vibe);
    if (idx > -1) {
      this.selectedVibes.splice(idx, 1);
    } else {
      this.selectedVibes.push(vibe);
    }
  }

  // Publish / Draft
  onPublish(): void {
    if (!this.journalTitle.trim()) {
      this.toastr.error('Please add a title for your story');
      return;
    }
    if (!this.journalBody.trim()) {
      this.toastr.error('Please write your story');
      return;
    }
    if (!this.destination.trim()) {
      this.toastr.error('Please add a destination');
      return;
    }
    if (this.hasImageError) {
      this.toastr.error('Fix photo errors before publishing');
      return;
    }
    this.submitJournal('published');
  }

  onSaveDraft(): void {
    if (!this.journalTitle.trim()) {
      this.toastr.error('Please add at least a title to save a draft');
      return;
    }
    this.submitJournal('draft');
  }

  private submitJournal(status: 'published' | 'draft'): void {
    this.isSubmitting = true;
    const dto: CreateJournalDto = {
      title: this.journalTitle.trim(),
      body: this.journalBody.trim(),
      tripId: this.selectedTrip?.id || null,
      destination: this.destination.trim(),
      startDate: this.startDate || null,
      endDate: this.endDate || null,
      travelersCount: this.travelersCount || null,
      budget: this.budget || null,
      currency: this.currency || null,
      visibility: this.visibility,
      vibes: this.selectedVibes.length > 0 ? this.selectedVibes : undefined,
      proTips: this.proTips.trim() || null,
      status: status,
      places: this.places
        .filter(p => p.selected)
        .map(p => ({
          placeName: p.name,
          category: p.category,
          googlePlaceId: p.googlePlaceId || null,
          latitude: p.latitude || null,
          longitude: p.longitude || null
        }))
    };

    const apiCall = this.isEditMode
      ? this.journalService.updateJournal(this.editJournalId!, dto)
      : this.journalService.createJournal(dto);

    apiCall.subscribe({
      next: (res) => {
        const journalId = res.id || this.editJournalId;

        // Photos removed while editing go now (failures just leave them).
        if (journalId) {
          this.removedPhotoIds.forEach(photoId => {
            this.deletedIds.add(photoId);
            this.journalService.deletePhoto(journalId, photoId).subscribe({ error: () => {} });
          });
          this.removedPhotoIds = [];
        }

        const newFiles = this.photos.filter(p => p.file).map(p => p.file!);
        if (newFiles.length > 0 && journalId) {
          // Signal uploading state → navigate → upload in background
          this.uploadState.setUploading(journalId, this.journalTitle.trim());
          this.router.navigate(['/community']);

          const files = newFiles;
          this.journalService.uploadPhotos(journalId, files).subscribe({
            next: ({ failed }) => {
              if (failed === 0) {
                this.applyPhotoOrder(journalId, true);
                this.uploadState.setDone();
                return;
              }
              this.uploadState.setError();
              this.toastr.warning(
                failed === files.length
                  ? 'Story saved, but the photos didn\'t upload. Edit the story to try again.'
                  : `Story saved, but ${failed} of ${files.length} photos didn't upload. Edit the story to try again.`
              );
            },
            error: () => {
              this.uploadState.setError();
              this.toastr.warning('Story saved, but some photos failed to upload');
            }
          });
        } else {
          // No new photos — navigate immediately (saved ones may have moved)
          if (journalId) this.applyPhotoOrder(journalId, true);
          if (this.isEditMode) {
            this.toastr.success('Story updated!');
          } else {
            this.uploadState.setUploading(journalId || '', this.journalTitle.trim());
            this.uploadState.setDone();
          }
          this.router.navigate(['/community']);
        }
      },
      error: (err) => {
        this.isSubmitting = false;
        const message = err?.error || err?.message || 'Something went wrong';
        this.toastr.error(typeof message === 'string' ? message : 'Couldn\'t save the story');
      }
    });
  }

  getCategoryIcon(category: string): string {
    switch (category) {
      case 'food': return 'food';
      case 'stay': return 'stay';
      case 'attraction': return 'attraction';
      default: return 'other';
    }
  }

  formatDateForInput(dateStr: string | null | undefined): string {
    if (!dateStr) return '';
    // Handle ISO date strings — extract YYYY-MM-DD for input[type=date]
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return d.toISOString().split('T')[0];
  }
}
