import { Component, OnInit, OnDestroy, HostListener, ViewChild, ElementRef } from '@angular/core';
import { Subscription } from 'rxjs';
import { AuthGateModalComponent } from '../auth-gate-modal/auth-gate-modal.component';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { AuthService, UserResponse } from '../../services/auth.service';
import { DestinationService } from '../../services/destination.service';
import { PlaceCategoriesResponse, PlaceDto, PlaceDetailsResponse } from '../../models/destination.model';
import { FavouritesService, FavouriteItem } from '../../services/favourites.service';
import { TripService, CreateTripDestinationDto, TripMemberResponse, TripPlaceDetailResponse, ItineraryItemResponse } from '../../services/trip.service';
import { tripDays, summarizePlan, nightsLabel, dayLabel, GlanceStay, GlancePlannedDay } from '../../utils/plan-summary';
import { LoaderService } from '../../services/loader.service';
import { AddPlaceModalComponent, AddPlaceModalData } from './modals/add-place-modal/add-place-modal.component';
import { ExploreModalComponent, ExploreModalData } from './modals/explore-modal/explore-modal.component';
import { AddDestinationDialogComponent, AddDestinationDialogData, AddDestinationDialogResult } from './modals/add-destination-dialog/add-destination-dialog.component';
import { DeleteTripConfirmComponent, DeleteTripConfirmData } from './modals/delete-trip-confirm/delete-trip-confirm.component';
import { DeleteDestinationConfirmComponent, DeleteDestinationConfirmData } from './modals/delete-destination-confirm/delete-destination-confirm.component';
import { InviteModalComponent, InviteModalData } from './modals/invite-modal/invite-modal.component';
import { EditTripModalComponent, EditTripModalData, EditTripModalResult } from './modals/edit-trip-modal/edit-trip-modal.component';
import { ManageDestinationsModalComponent, ManageDestinationsModalData } from './modals/manage-destinations-modal/manage-destinations-modal.component';
import { RescheduleWarningModalComponent, RescheduleWarningData } from './modals/reschedule-warning-modal/reschedule-warning-modal.component';
import { ManageMembersModalComponent, ManageMembersModalData } from './modals/manage-members-modal/manage-members-modal.component';
import { TripPlanModalComponent, TripPlanModalData } from './modals/trip-plan-modal/trip-plan-modal.component';
import { DuplicateTripComponent, DuplicateTripData, DuplicateTripResult } from './duplicate-trip/duplicate-trip.component';
import { TripExtrasService, messageFrom } from '../../services/trip-extras.service';
import { StoryActionsService } from '../../services/story-actions.service';
import { AgencyCard, AgencyService, agencyContacts } from '../../services/agency.service';
import { StayEditorComponent, StayEditorData, StayEditorResult } from './stay-editor/stay-editor.component';
import { applyStayResult, nightsOf } from './stay-editor/stays';

@Component({
  selector: 'app-trip-planner',
  templateUrl: './trip-planner.component.html',
  styleUrls: ['./trip-planner.component.scss'],
  standalone: false
})
export class TripPlannerComponent implements OnInit, OnDestroy {
  user: UserResponse | null = null;
  destination: string = '';
  placeId: string = '';
  isGuest = false;
  greeting = '';

  // Trip data from API
  tripId: string = '';
  tripName: string = '';
  tripStatus: string = '';
  fromDate: string | null = null;
  toDate: string | null = null;
  travellers: number = 0;

  // Destinations list (primary + added)
  destinations: { id?: string; googlePlaceId?: string; name: string; startDate: string | null; endDate: string | null; latitude?: number; longitude?: number; places?: TripPlaceDetailResponse[] }[] = [];
  primaryPlaceId: string = ''; // for back-to-destination nav
  /** The main stop's id (name on cards, cover photo). */
  primaryDestinationId: string | null = null;

  // Trip members
  members: TripMemberResponse[] = [];
  tripTotalBudget: number | null = null;
  tripCurrency: string = '₹';
  showMembersDropdown = false;

  // Destination data
  destinationData: PlaceCategoriesResponse | null = null;
  loading = true;
  tripLoading = true;
  deletingDestId: string | null = null;

  // Itinerary
  itinerary: PlaceDto[] = [];

  // Trip menu
  showTripMenu = false;

  // Active destination for the detail panel
  activeDestIndex: number = 0;
  activeDestTab: 'stays' | 'food' | 'activities' = 'stays';
  managingDestinations = false;
  destFading = false;

  // Place detail section
  selectedTripPlace: TripPlaceDetailResponse | null = null;
  selectedPlaceDetails: PlaceDetailsResponse | null = null;
  placeDetailLoading = false;
  // Sidebar tab
  activeTab: 'overview' | 'itinerary' | 'budget' | 'checklist' | 'travellers' = 'overview';

  // Current user's role in this trip
  currentUserRole: 'owner' | 'member' | 'viewer' = 'viewer';

  get isOwner(): boolean { return this.currentUserRole === 'owner'; }

  /** The trip's sections, shown in the navbar (like the app's tab bar). */
  get tripTabs(): { id: string; label: string; short: string; badge?: number }[] {
    // An agency trip has no budget (the package price is fixed) and its
    // checklist is the agency's "Things to carry".
    return [
      { id: 'overview', label: 'Overview', short: 'Overview' },
      { id: 'itinerary', label: 'Itinerary', short: 'Itinerary', badge: this.itinerary.length || undefined },
      ...(this.isAgencyTrip ? [] : [{ id: 'budget', label: 'Budget', short: 'Budget' }]),
      this.isAgencyTrip
        ? { id: 'checklist', label: 'Things to carry', short: 'To carry' }
        : { id: 'checklist', label: 'Checklist', short: 'Checklist' },
    ];
  }

  /** Made by a travel agency for its customers (see AgencyController). */
  isAgencyTrip = false;
  /** The agency that made it, for the contact card. */
  agency: AgencyCard | null = null;
  get agencyContacts() { return agencyContacts(this.agency, this.tripName); }
  get agencyInitials(): string {
    return (this.agency?.name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }
  get canEdit(): boolean { return this.currentUserRole === 'owner' || this.currentUserRole === 'member'; }
  get canInvite(): boolean { return this.currentUserRole === 'owner' || this.currentUserRole === 'member'; }  expandedFavId: string | null = null;

  favStackIndex: number = 0;
  isFavAnimating: boolean = false;

  advanceFavStack(): void {
    const total = this.favouritesService.favourites.length;
    if (total === 0 || this.isFavAnimating) return;
    this.isFavAnimating = true;
    setTimeout(() => {
      this.favStackIndex = (this.favStackIndex + 1) % total;
      this.isFavAnimating = false;
    }, 350);
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private dialog: MatDialog,
    private toastr: ToastrService,
    private destinationService: DestinationService,
    private authService: AuthService,
    public favouritesService: FavouritesService,
    private tripService: TripService,
    private loaderService: LoaderService,
    private extras: TripExtrasService,
    private actions: StoryActionsService,
    private agencies: AgencyService,
  ) {}

  ngOnInit(): void {
    const state = history.state;
    const routeTripId = this.route.snapshot.paramMap.get('tripId');

    // Restore active tab from query param
    const tabParam = this.route.snapshot.queryParamMap.get('tab');
    if (tabParam && ['overview', 'itinerary', 'budget', 'checklist', 'travellers'].includes(tabParam)) {
      this.activeTab = tabParam as any;
    }
    // Opened from a notification: that day, or that expense / poll / stop.
    this.readFocus(this.route.snapshot.queryParamMap);
    this.focusSub = this.route.queryParamMap.subscribe(q => {
      // Same trip, another notification: move there too.
      if (q.get('at') && q.get('at') !== this.focusAt) {
        const tab = q.get('tab');
        if (tab && ['overview', 'itinerary', 'budget', 'checklist'].includes(tab)) {
          if (tab === 'itinerary' && q.get('day')) this.itineraryStartDate = q.get('day');
          this.activeTab = tab as any;
        }
        this.readFocus(q);
      }
    });

    this.user = state?.user || this.authService.currentUser;
    this.destination = state?.destination || '';
    this.placeId = state?.placeId || '';
    this.primaryPlaceId = this.placeId;
    this.isGuest = state?.isGuest || false;
    this.greeting = this.getGreeting();

    // If tripId in URL, load from API (handles back navigation / bookmarks)
    const tripId = routeTripId || state?.tripId;
    if (tripId) {
      this.tripId = tripId;

      // Always load from API — handles fresh nav, back nav, refresh, and My Trips
      const load = () => {
        this.loaderService.show('Loading your trip...');
        this.tripService.getTrip(tripId).subscribe({
          next: (trip) => {
            this.tripName = trip.name;
            this.isAgencyTrip = !!trip.isAgencyTrip;
            this.agency = trip.agency || null;
            if (this.isAgencyTrip && this.activeTab === 'budget') this.activeTab = 'overview';
            this.tripStatus = this.mapStatus(trip.status);
            this.fromDate = trip.startDate || null;
            this.toDate = trip.endDate || null;
            this.travellers = trip.travelersCount || 0;
            this.members = trip.members || [];
            this.tripTotalBudget = trip.totalBudget ?? null;
            this.tripCurrency = trip.currency || localStorage.getItem(`trip_currency_${tripId}`) || '₹';
            this.destination = this.destination || trip.primaryDestination || '';

            // Determine current user's role
            const currentUserId = this.authService.currentUser?.id;
            if (currentUserId && this.members.length > 0) {
              const me = this.members.find(m => m.userId === currentUserId);
              this.currentUserRole = (me?.role as any) || 'viewer';
            }

            this.primaryDestinationId = trip.primaryDestinationId || trip.destinations?.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0))[0]?.id || null;
            if (trip.destinations && trip.destinations.length > 0) {
              this.destinations = trip.destinations
                .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
                .map((d, i) => ({
                  id: d.id,
                  googlePlaceId: d.googlePlaceId,
                  name: d.name,
                  latitude: d.latitude,
                  longitude: d.longitude,
                  startDate: d.startDate || (i === 0 ? (trip.startDate || null) : null),
                  endDate: d.endDate || (i === 0 ? (trip.endDate || null) : null),
                  places: d.places || []
                }));
              // Capture primary destination placeId for back navigation
              if (!this.primaryPlaceId && trip.destinations[0]?.googlePlaceId) {
                this.primaryPlaceId = trip.destinations[0].googlePlaceId;
              }
            } else {
              this.destinations = [{ name: this.destination, startDate: this.fromDate, endDate: this.toDate }];
            }
            this.tripLoading = false;
            this.loaderService.hide();
            this.loadGlance();
          },
          error: () => {
            if (!this.destinations.length && this.destination) {
              this.destinations = [{ name: this.destination, startDate: this.fromDate, endDate: this.toDate }];
            }
            this.tripLoading = false;
            this.loaderService.hide();
          }
        });
      };

      // If state has tripName, we can paint the header immediately from state
      // while the full API call runs in the background
      if (state?.tripName) {
        this.tripName = state.tripName;
        this.tripStatus = this.mapStatus(state.status || '');
        this.fromDate = state.fromDate || null;
        this.toDate = state.toDate || null;
        this.travellers = state.travellers || 0;
        this.tripLoading = false; // header data available from state immediately
        window.history.replaceState(state, '', `/trip-planner/${tripId}`);
        this.whenSignedIn(load); // still fetch full destinations in background
      } else {
        this.whenSignedIn(load);
      }
      this.watchSignOut();
    }

    if (this.placeId) {
      this.loadDestinationData();
    } else {
      this.loading = false;
    }
  }

  // ── Signed in only: a trip is private to the people on it ──

  private authSub?: Subscription;

  /** Load the trip once signed in; signed out, ask (or leave if they don't). */
  private whenSignedIn(load: () => void): void {
    this.authService.authReady.then(() => {
      if (this.authService.currentUser) { load(); return; }
      this.loaderService.hide();
      this.dialog.open(AuthGateModalComponent, {
        data: { heading: 'Sign in to open this trip' },
        panelClass: 'auth-gate-dialog',
        maxWidth: '420px',
        width: '400px',
      }).afterClosed().subscribe(result => {
        if (result?.type === 'authenticated' && this.authService.currentUser) {
          this.user = this.authService.currentUser;
          load();
        } else {
          this.router.navigate(['/'], { replaceUrl: true });
        }
      });
    });
  }

  /**
   * Signing out leaves the trip: nothing of it
   * stays on screen, and nothing can be changed as someone who's gone.
   */
  private watchSignOut(): void {
    let signedIn = !!this.authService.currentUser;
    this.authSub = this.authService.currentUser$.subscribe(user => {
      if (user) { signedIn = true; return; }
      if (!signedIn) return;
      signedIn = false;
      this.dialog.closeAll();
      this.loaderService.hide();
      this.router.navigate(['/'], { replaceUrl: true });
    });
  }

  ngOnDestroy(): void {
    this.authSub?.unsubscribe();
    this.focusSub?.unsubscribe();
    if (this.focusTimer) clearTimeout(this.focusTimer);
  }

  // ── Opened from a notification: go to its exact spot ──

  focus: string | null = null;
  focusId: string | null = null;
  /** Kept after the scroll, so the Polls card can open its ended polls when they load. */
  focusPollId: string | null = null;
  private focusStarted = 0;
  private focusAt: string | null = null;
  private focusSub?: Subscription;
  private focusTimer: ReturnType<typeof setTimeout> | null = null;

  private readFocus(q: import('@angular/router').ParamMap): void {
    this.focusAt = q.get('at');
    const day = q.get('day');
    if (q.get('tab') === 'itinerary' && day && /^\d{4}-\d{2}-\d{2}$/.test(day)) this.itineraryStartDate = day;
    this.focus = q.get('focus');
    this.focusId = q.get('focusId');
    if (this.focus === 'poll') this.focusPollId = this.focusId;
    this.focusStarted = Date.now();
    if (this.focus) this.seekFocus(this.focusStarted);
  }

  /** The element for the focus, once it's on the page. */
  private focusElement(): HTMLElement | null {
    const id = this.focusId || '';
    switch (this.focus) {
      case 'expense': return id ? document.querySelector<HTMLElement>(`[data-focus="expense-${CSS.escape(id)}"]`) : null;
      case 'poll': {
        // That poll; the Polls card only if it never shows up (deleted).
        const poll = id ? document.querySelector<HTMLElement>(`[data-focus="poll-${CSS.escape(id)}"]`) : null;
        return poll || (!id || Date.now() - this.focusStarted > 4000 ? document.querySelector<HTMLElement>('.polls-card') : null);
      }
      case 'announcements': return document.querySelector<HTMLElement>('.ann-card');
      case 'spots': return document.querySelector<HTMLElement>('.dest-detail-panel');
      case 'travellers': return document.querySelector<HTMLElement>('.members-row');
      default: return null;
    }
  }

  /** Wait (up to 10s) for the trip and the card to load, then scroll to it and flash it. */
  private seekFocus(startedAt: number): void {
    if (typeof document === 'undefined') return;
    if (this.focusTimer) clearTimeout(this.focusTimer);
    const ready = !this.tripLoading && !this.loading;
    // A stop's saved spots: pick that stop first.
    if (ready && this.focus === 'spots' && this.focusId) {
      const i = this.destinations.findIndex(d => d.id === this.focusId);
      if (i >= 0 && i !== this.activeDestIndex) this.selectDest(i);
    }
    const el = ready ? this.focusElement() : null;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('wl-focus-flash');
      void el.offsetWidth; // restart the flash
      el.classList.add('wl-focus-flash');
      setTimeout(() => el.classList.remove('wl-focus-flash'), 2400);
      if (this.focus === 'travellers' && this.members.length) this.showMembersDropdown = true;
      this.focus = null;
      return;
    }
    if (Date.now() - startedAt > 10_000) { this.focus = null; return; }
    this.focusTimer = setTimeout(() => this.seekFocus(startedAt), 250);
  }

  mapStatus(status: string): string {
    const map: Record<string, string> = {
      draft: 'Draft',
      planning: 'Planning',
      in_progress: 'In Progress',
      completed: 'Completed'
    };
    return map[status?.toLowerCase()] || 'Planning';
  }

  getStatusClass(status: string): string {
    return status.toLowerCase().replace(' ', '-');
  }

  private getGreeting(): string {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  }

  private loadDestinationData(): void {
    this.loading = true;
    this.destinationService.search(this.placeId).subscribe({
      next: (data) => {
        this.destinationData = data;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  getUserName(): string {
    if (this.user?.name) return this.user.name.split(' ')[0];
    return 'Traveller';
  }

  getUserInitial(): string {
    return this.getUserName().charAt(0).toUpperCase();
  }

  getMemberInitial(name: string): string {
    if (!name) return '?';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return parts[0][0].toUpperCase();
  }

  addToItinerary(place: PlaceDto): void {
    if (!this.itinerary.find(p => p.placeId === place.placeId)) {
      this.itinerary.push(place);
    }
  }

  removeFromItinerary(placeId: string): void {
    this.itinerary = this.itinerary.filter(p => p.placeId !== placeId);
  }

  isInItinerary(placeId: string): boolean {
    return this.itinerary.some(p => p.placeId === placeId);
  }

  getRatingStars(rating: number | null): string {
    if (!rating) return '—';
    return '⭐'.repeat(Math.round(rating));
  }

  // ── Trip at a glance (Overview): where you sleep and what each day holds ──
  glanceItems: ItineraryItemResponse[] | null = null;
  glanceAll = false;
  itineraryStartDate: string | null = null;
  readonly glanceCollapsed = 3;
  readonly nightsLabel = nightsLabel;
  readonly dayLabel = dayLabel;

  loadGlance(): void {
    if (!this.tripId) return;
    this.tripService.getItinerary(this.tripId).subscribe({
      next: (items) => { this.glanceItems = items || []; },
      error: () => { this.glanceItems = null; }
    });
  }

  // Recomputed only when the items, dates or stops change.
  private glanceMemo: { key: unknown[]; value: { stays: GlanceStay[]; days: GlancePlannedDay[] } | null } | null = null;

  get glance(): { stays: GlanceStay[]; days: GlancePlannedDay[] } | null {
    const key = [this.glanceItems, this.fromDate, this.toDate, this.destinations, this.canEdit];
    if (this.glanceMemo && this.glanceMemo.key.every((k, i) => k === key[i])) return this.glanceMemo.value;
    let value: { stays: GlanceStay[]; days: GlancePlannedDay[] } | null = null;
    if (this.glanceItems != null) {
      const days = tripDays(this.fromDate, this.toDate, this.destinations);
      if (days.length) {
        const summary = summarizePlan(this.glanceItems, days);
        if (summary.stays.length || summary.days.length || this.canEdit) value = summary;
      }
    }
    this.glanceMemo = { key, value };
    return value;
  }

  glanceIcon(category: string): string {
    return category === 'food' ? '🍽' : category === 'transport' ? '🚗' : category === 'activity' ? '📍' : '•';
  }

  openGlanceDay(date: string): void {
    this.itineraryStartDate = date;
    this.setActiveTab('itinerary');
  }

  setActiveTab(tab: 'overview' | 'itinerary' | 'budget' | 'checklist' | 'travellers'): void {
    if (tab !== 'itinerary') this.itineraryStartDate = null;
    if (tab === 'overview' && this.activeTab !== 'overview') this.loadGlance();
    this.activeTab = tab;
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { tab },
      queryParamsHandling: 'merge',
      replaceUrl: true
    });
  }

  getActivityCount(): number {
    return this.getAllPlaces().filter(p => p.category === 'activity').length;
  }

  get activeDest(): typeof this.destinations[0] | undefined {
    return this.destinations[this.activeDestIndex];
  }

  selectDest(index: number): void {
    if (index === this.activeDestIndex) return;
    this.destFading = true;
    setTimeout(() => {
      this.activeDestIndex = index;
      this.activeDestTab = 'stays';
      this.destFading = false;
    }, 150);
  }

  switchDestTab(tab: 'stays' | 'food' | 'activities'): void {
    if (tab === this.activeDestTab) return;
    this.destFading = true;
    setTimeout(() => {
      this.activeDestTab = tab;
      this.destFading = false;
    }, 150);
  }

  getDestTabIndex(): number {
    return ['stays', 'food', 'activities'].indexOf(this.activeDestTab);
  }

  getDestColor(): string {
    const colors = ['#67C194', '#8CAAC6', '#769ABB', '#E64A1A', '#EB6F49'];
    return colors[this.activeDestIndex % colors.length];
  }

  @ViewChild('placeDetailSection') placeDetailSection!: ElementRef;

  // ── The trip's menu (⋯ in the top bar), by role ──

  async openTripMenu(anchor?: HTMLElement): Promise<void> {
    if (!this.tripId || !this.currentUserRole) return;
    // Agency accounts can switch a trip between an agency trip and a normal one.
    const myAgency = this.isOwner ? await this.agencies.getMine().catch(() => null) : null;
    const options = [
      ...(this.isOwner ? [{ key: 'edit', label: 'Edit trip' }] : []),
      ...(this.canInvite ? [{ key: 'invite', label: this.isAgencyTrip ? 'Send to customers' : 'Invite people' }] : []),
      ...(myAgency && !this.isAgencyTrip ? [{ key: 'agency-on', label: 'Make it an agency trip' }] : []),
      ...(this.isOwner && this.isAgencyTrip ? [{ key: 'agency-off', label: 'Make it a personal trip' }] : []),
      { key: 'copy', label: 'Use this plan again' },
      ...(!this.isOwner ? [{ key: 'leave', label: 'Leave trip', danger: true }] : []),
      ...(this.isOwner ? [{ key: 'delete', label: 'Delete trip', danger: true }] : []),
    ];
    const key = await this.actions.choose({ title: this.tripName || 'This trip', options }, anchor);
    if (key === 'edit') this.openEditTripModal();
    if (key === 'invite') this.openInviteModal();
    if (key === 'agency-on' || key === 'agency-off') this.setAgencyTrip(key === 'agency-on', myAgency);
    if (key === 'copy') this.openDuplicate();
    if (key === 'leave') this.confirmLeave();
    if (key === 'delete') this.openDeleteTripConfirm();
  }

  openDuplicate(): void {
    const data: DuplicateTripData = { tripId: this.tripId, tripName: this.tripName || this.destination, fromDate: this.fromDate, toDate: this.toDate };
    this.dialog.open<DuplicateTripComponent, DuplicateTripData, DuplicateTripResult>(DuplicateTripComponent,
      { data, panelClass: 'custom-dialog-container', maxWidth: '460px', width: '100%' })
      .afterClosed().subscribe(created => {
        if (!created?.id) return;
        this.toastr.success(`"${created.name}" is ready`);
        this.router.navigate(['/trip-planner', created.id]);
      });
  }

  /** Leave a trip you joined. Not while money's owed either way: settle up first. */
  async confirmLeave(): Promise<void> {
    const name = this.tripName || 'this trip';
    const balances = await this.extras.getBalances(this.tripId).catch(() => null);
    const me = balances?.people.find(p => p.userId === this.authService.currentUser?.id);
    if (me && Math.abs(me.net) >= 0.5) {
      const amount = `${this.tripCurrency}${Math.abs(me.net).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
      const go = await this.actions.choose({
        title: 'Settle up first',
        message: me.net < 0
          ? `You still owe ${amount} on this trip. Settle up before you leave.`
          : `You're still owed ${amount} on this trip. Settle up before you leave.`,
        options: [{ key: 'budget', label: 'Go to Budget' }],
      });
      if (go === 'budget') this.setActiveTab('budget');
      return;
    }
    const ok = await this.actions.choose({
      title: `Leave "${name}"?`,
      message: 'You won\'t see the plan any more. Expenses you paid or shared stay on the trip. Someone can invite you back.',
      options: [{ key: 'leave', label: 'Leave trip', danger: true }],
    });
    if (ok !== 'leave') return;
    try {
      await this.extras.leaveTrip(this.tripId);
      this.toastr.success(`You left "${name}"`);
      this.router.navigate(['/my-trips']);
    } catch (err: any) {
      const conflict = err?.status === 409 && err?.error?.message;
      this.toastr.error(conflict || messageFrom(err, 'Couldn\'t leave the trip. Please try again.'));
    }
  }

  /** Make a stop the main destination: its name on cards, its photo. */
  async makePrimary(dest: { id?: string; name: string; googlePlaceId?: string }): Promise<void> {
    if (!dest.id || !this.canEdit) return;
    try {
      const res = await this.extras.setPrimaryDestination(this.tripId, dest.id);
      this.primaryDestinationId = res.primaryDestinationId || dest.id;
      this.destination = res.primaryDestination || dest.name;
      if (dest.googlePlaceId) this.primaryPlaceId = dest.googlePlaceId;
      this.toastr.success(`${dest.name} is now the main destination`);
    } catch (err) {
      this.toastr.error(messageFrom(err, 'Couldn\'t change it. Please try again.'));
    }
  }

  isPrimaryDest(dest: { id?: string } | null | undefined, index: number): boolean {
    return this.primaryDestinationId ? dest?.id === this.primaryDestinationId : index === 0;
  }

  // ── Stays ──

  /** A stay's nights for its card: "3 nights · Sat 10 Jan → Tue 13 Jan". */
  /** "3 nights · 10–13 Jan" (or "10 Jan–2 Feb" across months): short enough for the card. */
  stayNightsText(place: TripPlaceDetailResponse): string {
    const n = nightsOf(place);
    if (!n) return '';
    const c = Math.round((Date.parse(n.to) - Date.parse(n.from)) / 86400000);
    const fmt = (k: string, month: boolean) => new Date(`${k}T00:00:00Z`)
      .toLocaleDateString('en-GB', month ? { day: 'numeric', month: 'short', timeZone: 'UTC' } : { day: 'numeric', timeZone: 'UTC' });
    const sameMonth = n.from.slice(0, 7) === n.to.slice(0, 7);
    return `${c} ${c === 1 ? 'night' : 'nights'} · ${fmt(n.from, !sameMonth)}–${fmt(n.to, true)}`;
  }

  /** Open a stay (or, with none, add one made by hand on the open stop). */
  openStay(place: TripPlaceDetailResponse | null, event?: Event, night?: string | null): void {
    event?.stopPropagation();
    if (!this.tripId) return;
    const stop = place
      ? this.destinations.find(d => (d.places || []).some(p => p.id === place.id))
      : this.destinations[this.activeDestIndex];
    const data: StayEditorData = {
      tripId: this.tripId,
      stay: place,
      destinationId: stop?.id || null,
      destinations: this.destinations,
      fromDate: this.fromDate,
      toDate: this.toDate,
      canEdit: this.canEdit,
      night: night || null,
    };
    this.dialog.open<StayEditorComponent, StayEditorData, StayEditorResult>(StayEditorComponent,
      { data, panelClass: 'custom-dialog-container', maxWidth: '520px', width: '100%' })
      .afterClosed().subscribe(result => this.stayChanged(result));
  }

  /** A stay saved or removed (here or from the plan): the lists and the glance follow. */
  stayChanged(result: StayEditorResult): void {
    if (!result) return;
    this.destinations = applyStayResult(this.destinations as any, result as any) as any;
    if ('removed' in result && this.selectedTripPlace?.id === result.removed) this.closePlaceDetail();
    this.toastr.success('removed' in result ? 'Stay removed' : 'Stay saved');
    // The server adds or moves the check-in and check-out in the plan.
    this.loadGlance();
  }

  openPlaceDetail(place: TripPlaceDetailResponse): void {
    // A stay made by hand isn't on Google: open the stay itself.
    if (place.isCustom) { this.openStay(place); return; }
    // If same place clicked, close it
    if (this.selectedTripPlace?.placeId === place.placeId) {
      this.closePlaceDetail();
      return;
    }

    this.selectedTripPlace = place;
    this.selectedPlaceDetails = null;
    this.placeDetailLoading = true;

    // Scroll to the skeleton section immediately (it has fixed height, so no layout shift)
    setTimeout(() => {
      this.placeDetailSection?.nativeElement?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);

    // Fetch full details — content fades in when ready
    this.destinationService.getDetails(place.placeId).subscribe({
      next: (details) => {
        this.selectedPlaceDetails = details;
        this.placeDetailLoading = false;
      },
      error: () => {
        this.placeDetailLoading = false;
      }
    });
  }

  closePlaceDetail(): void {
    this.selectedTripPlace = null;
    this.selectedPlaceDetails = null;
    this.placeDetailLoading = false;
  }

  getPlacesForActiveTab(): TripPlaceDetailResponse[] {
    const dest = this.destinations[this.activeDestIndex];
    if (!dest?.places) return [];
    const categoryMap: Record<string, string> = { stays: 'stay', food: 'food', activities: 'activity' };
    const cat = categoryMap[this.activeDestTab];
    return dest.places.filter(p => p.category === cat);
  }

  getPlacesForActiveDest(): TripPlaceDetailResponse[] {
    const dest = this.destinations[this.activeDestIndex];
    return dest?.places || [];
  }

  getExistingPlaceIds(): string[] {
    const dest = this.destinations[this.activeDestIndex];
    if (!dest?.places) return [];
    return dest.places.map(p => p.placeId);
  }

  getAllPlaces(): TripPlaceDetailResponse[] {
    return this.destinations.reduce((acc, dest) => {
      if (dest.places) acc.push(...dest.places);
      return acc;
    }, [] as TripPlaceDetailResponse[]);
  }

  removePlace(place: TripPlaceDetailResponse): void {
    const dest = this.destinations[this.activeDestIndex];
    if (!place.id) return;

    // Remove from local immediately
    if (dest?.places) {
      dest.places = dest.places.filter(p => p.id !== place.id);
    }

    // Call backend to delete
    this.tripService.deletePlace(place.id).subscribe();
    this.toastr.success(`${place.placeName} removed`);
  }

  openAddPlaceModal(): void {
    const dest = this.destinations[this.activeDestIndex];
    if (!dest?.id || !this.tripId) return;

    const dialogRef = this.dialog.open(ExploreModalComponent, {
      panelClass: 'explore-dialog-container',
      width: '95vw',
      maxWidth: '1200px',
      height: '88vh',
      data: {
        tripId: this.tripId,
        destinationId: dest.id,
        destinationName: dest.name || '',
        googlePlaceId: dest.googlePlaceId || '',
        activeTab: this.activeDestTab,
        existingPlaceIds: (dest.places || []).map(p => p.placeId),
        latitude: dest.latitude,
        longitude: dest.longitude
      } as ExploreModalData
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result?.addedPlaces?.length) {
        if (!dest.places) dest.places = [];
        dest.places.push(...result.addedPlaces);
      }
    });
  }

  toggleFavExpand(placeId: string): void {
    this.expandedFavId = this.expandedFavId === placeId ? null : placeId;
  }

  addFavToItinerary(item: FavouriteItem): void {
    const place: PlaceDto = {
      placeId: item.placeId,
      name: item.placeName,
      vicinity: item.vicinity,
      rating: item.rating,
      userRatingsTotal: item.userRatingsTotal,
      photos: item.photoUrl ? [{ url: item.photoUrl }] : [],
      types: [item.category],
      priceLevel: null,
      geometry: { latitude: 0, longitude: 0 }
    };
    this.addToItinerary(place);
  }

  openAddDestDialog(): void {
    // Calculate last destination's end date for pre-fill
    const lastDest = this.destinations[this.destinations.length - 1];
    const lastDestEndDate = lastDest?.endDate || null;

    const dialogRef = this.dialog.open(AddDestinationDialogComponent, {
      panelClass: 'custom-dialog-container',
      data: {
        editMode: false,
        fromDate: this.fromDate,
        toDate: this.toDate,
        lastDestEndDate,
        existingDestinations: this.destinations.map(d => ({
          name: d.name,
          startDate: d.startDate,
          endDate: d.endDate
        }))
      } as AddDestinationDialogData
    });

    dialogRef.afterClosed().subscribe((result: AddDestinationDialogResult | null) => {
      if (result) {
        this.handleAddDest(result);
      }
    });
  }

  openManageDestModal(): void {
    const dialogRef = this.dialog.open(ManageDestinationsModalComponent, {
      panelClass: 'custom-dialog-container',
      disableClose: true,
      data: {
        tripId: this.tripId,
        fromDate: this.fromDate,
        toDate: this.toDate,
        destinations: this.destinations.map(d => ({
          id: d.id,
          googlePlaceId: d.googlePlaceId,
          name: d.name,
          startDate: d.startDate,
          endDate: d.endDate
        })),
        primaryDestinationId: this.primaryDestinationId,
      } as ManageDestinationsModalData
    });

    dialogRef.afterClosed().subscribe((result: any) => {
      if (result) {
        // Sync local state from the modal's current state
        this.destinations = result.destinations.map((d: any) => {
          // Preserve local data (places, etc.) for existing destinations
          const existing = this.destinations.find(ed => ed.id === d.id);
          if (existing) {
            return { ...existing, name: d.name, startDate: d.startDate, endDate: d.endDate };
          }
          return { ...d, places: [] };
        });

        // Update trip dates
        if (result.tripFromDate) this.fromDate = result.tripFromDate;
        if (result.tripToDate) this.toDate = result.tripToDate;

        // Sync trip dates to backend
        this.tripService.updateTrip(this.tripId, {
          startDate: this.fromDate,
          endDate: this.toDate
        }).subscribe();

        // Reset active dest index if needed
        if (this.activeDestIndex >= this.destinations.length) {
          this.activeDestIndex = 0;
        }
      }
    });
  }

  openManageMembersModal(): void {
    const dialogRef = this.dialog.open(ManageMembersModalComponent, {
      panelClass: 'custom-dialog-container',
      disableClose: true,
      data: {
        tripId: this.tripId,
        tripName: this.tripName,
        members: this.members,
        userRole: this.currentUserRole
      } as ManageMembersModalData
    });

    dialogRef.afterClosed().subscribe((result: any) => {
      if (result && result.members) {
        this.members = result.members;
      }
    });
  }

  openEditDestDialog(index: number): void {
    const dest = this.destinations[index];
    const dialogRef = this.dialog.open(AddDestinationDialogComponent, {
      panelClass: 'custom-dialog-container',
      data: {
        editMode: true,
        name: dest.name,
        startDate: dest.startDate ? new Date(dest.startDate) : null,
        endDate: dest.endDate ? new Date(dest.endDate) : null,
        fromDate: this.fromDate,
        toDate: this.toDate,
        existingDestinations: this.destinations
          .filter((_, i) => i !== index)
          .map(d => ({ name: d.name, startDate: d.startDate, endDate: d.endDate }))
      } as AddDestinationDialogData
    });

    dialogRef.afterClosed().subscribe((result: AddDestinationDialogResult | null) => {
      if (result) {
        this.handleEditDest(index, result);
      }
    });
  }

  private handleAddDest(result: AddDestinationDialogResult): void {
    const fmt = (d: Date) => d.toISOString().split('T')[0];
    const entry = {
      name: result.prediction.structured_formatting.main_text,
      startDate: result.startDate ? fmt(result.startDate) : null,
      endDate: result.endDate ? fmt(result.endDate) : null
    };

    this.loaderService.show('Adding destination...');
    const dto: CreateTripDestinationDto = {
      googlePlaceId: result.prediction.place_id,
      name: entry.name,
      latitude: result.prediction.latitude ?? undefined,
      longitude: result.prediction.longitude ?? undefined,
      photoUrl: result.prediction.photoUrl ?? null,
      order: this.destinations.length,
      startDate: entry.startDate,
      endDate: entry.endDate
    };
    this.tripService.addDestination(this.tripId, dto).subscribe({
      next: (res) => {
        this.destinations.push({ id: res.id, googlePlaceId: res.googlePlaceId, ...entry, latitude: res.latitude, longitude: res.longitude });
        this.loaderService.hide();
        this.toastr.success(`${entry.name} added to trip`);
        // Auto-update trip dates to span all destinations
        this.autoUpdateTripDates();
      },
      error: () => {
        this.destinations.push(entry);
        this.loaderService.hide();
      }
    });
  }

  private autoUpdateTripDates(): void {
    let minDate: string | null = null;
    let maxDate: string | null = null;
    for (const dest of this.destinations) {
      if (dest.startDate && (!minDate || dest.startDate < minDate)) {
        minDate = dest.startDate;
      }
      if (dest.endDate && (!maxDate || dest.endDate > maxDate)) {
        maxDate = dest.endDate;
      }
    }
    // Only update if dates actually changed
    if ((minDate && minDate !== this.fromDate) || (maxDate && maxDate !== this.toDate)) {
      this.fromDate = minDate || this.fromDate;
      this.toDate = maxDate || this.toDate;
      // Sync with backend
      this.tripService.updateTrip(this.tripId, {
        startDate: this.fromDate,
        endDate: this.toDate
      }).subscribe();
    }
  }

  private handleEditDest(index: number, result: AddDestinationDialogResult): void {
    const fmt = (d: Date) => d.toISOString().split('T')[0];
    const newStartDate = result.startDate ? fmt(result.startDate) : null;
    const newEndDate = result.endDate ? fmt(result.endDate) : null;

    // Check if the destination's own date range is shrinking
    const oldDest = this.destinations[index];
    const oldDestStart = oldDest.startDate;
    const oldDestEnd = oldDest.endDate;

    // A destination's range shrank if:
    // - new start is later than old start, OR
    // - new end is earlier than old end
    const destRangeShrank = (newStartDate && oldDestStart && newStartDate > oldDestStart) ||
                            (newEndDate && oldDestEnd && newEndDate < oldDestEnd);

    // Compute what the new trip-wide date range would be (for the cleanup call)
    const tempDestinations = this.destinations.map((d, i) => {
      if (i === index) return { ...d, startDate: newStartDate, endDate: newEndDate };
      return d;
    });
    let newTripStart: string | null = null;
    let newTripEnd: string | null = null;
    for (const dest of tempDestinations) {
      if (dest.startDate && (!newTripStart || dest.startDate < newTripStart)) newTripStart = dest.startDate;
      if (dest.endDate && (!newTripEnd || dest.endDate > newTripEnd)) newTripEnd = dest.endDate;
    }

    if (destRangeShrank && newTripStart && newTripEnd) {
      // Show warning modal before proceeding
      const destName = result.prediction.structured_formatting.main_text;
      const warnRef = this.dialog.open(RescheduleWarningModalComponent, {
        panelClass: 'custom-dialog-container',
        data: { destinationName: destName } as RescheduleWarningData
      });

      warnRef.afterClosed().subscribe((confirmed: boolean) => {
        if (!confirmed) return;

        // Apply the edit
        this.destinations[index] = {
          ...this.destinations[index],
          name: destName,
          startDate: newStartDate,
          endDate: newEndDate
        };
        this.autoUpdateTripDates();

        // Clean up orphaned items using the new trip-wide range
        this.tripService.deleteItineraryOutsideRange(this.tripId, newTripStart!, newTripEnd!).subscribe({
          next: (res) => {
            if (res.deleted > 0) {
              this.toastr.info(`${res.deleted} item(s) removed from itinerary (outside new dates)`);
            }
          },
          error: () => {}
        });
      });
    } else {
      // No risk of orphaning — just apply the edit
      this.destinations[index] = {
        ...this.destinations[index],
        name: result.prediction.structured_formatting.main_text,
        startDate: newStartDate,
        endDate: newEndDate
      };
      this.autoUpdateTripDates();
    }
  }

  openDeleteDestConfirm(index: number): void {
    const dest = this.destinations[index];
    const dialogRef = this.dialog.open(DeleteDestinationConfirmComponent, {
      panelClass: 'custom-dialog-container',
      data: { destinationName: dest.name } as DeleteDestinationConfirmData
    });

    dialogRef.afterClosed().subscribe(confirmed => {
      if (confirmed) {
        this.performDeleteDest(index);
      }
    });
  }

  private performDeleteDest(index: number): void {
    const dest = this.destinations[index];
    const destName = dest.name;
    if (dest.id && this.tripId) {
      this.deletingDestId = dest.id;
      this.loaderService.show('Removing destination...');
      this.tripService.deleteDestination(this.tripId, dest.id).subscribe({
        next: () => {
          this.destinations.splice(index, 1);
          this.deletingDestId = null;
          this.loaderService.hide();
          this.toastr.success(`${destName} removed`);
        },
        error: () => {
          this.destinations.splice(index, 1);
          this.deletingDestId = null;
          this.loaderService.hide();
        }
      });
    } else {
      this.destinations.splice(index, 1);
      this.toastr.success(`${destName} removed`);
    }
  }



  getTripDuration(): string {
    if (!this.fromDate || !this.toDate) return '';
    const start = new Date(this.fromDate);
    const end = new Date(this.toDate);
    const diffMs = end.getTime() - start.getTime();
    const nights = Math.round(diffMs / (1000 * 60 * 60 * 24));
    if (nights <= 0) return '';
    const days = nights + 1;
    return `${nights} night${nights !== 1 ? 's' : ''} · ${days} day${days !== 1 ? 's' : ''}`;
  }

  getDaysLeft(): number | null {
    if (!this.fromDate) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(this.fromDate);
    start.setHours(0, 0, 0, 0);
    const diff = Math.ceil((start.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return diff;
  }

  async logout(): Promise<void> {
    await this.authService.logout();
  }

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.showTripMenu) this.showTripMenu = false;
    if (this.showMembersDropdown) this.showMembersDropdown = false;
    if (this.managingDestinations) this.managingDestinations = false;
  }

  openDeleteTripConfirm(): void {
    const dialogRef = this.dialog.open(DeleteTripConfirmComponent, {
      panelClass: 'custom-dialog-container',
      data: { tripName: this.tripName } as DeleteTripConfirmData
    });

    dialogRef.afterClosed().subscribe(confirmed => {
      if (confirmed) {
        this.performDeleteTrip();
      }
    });
  }

  openInviteModal(): void {
    this.dialog.open(InviteModalComponent, {
      panelClass: 'custom-dialog-container',
      data: { tripId: this.tripId, tripName: this.tripName || this.destination, isOwner: this.isOwner, isAgencyTrip: this.isAgencyTrip } as InviteModalData
    });
  }

  /** Switch to an agency trip (branded, simpler, link on) or back. Owner only. */
  private async setAgencyTrip(on: boolean, myAgency: AgencyCard | null): Promise<void> {
    if (!on) {
      const ok = await this.actions.choose({
        title: 'Make it a personal trip?',
        message: 'Your agency stops showing on it, and Budget and Polls come back. People on it stay.',
        options: [{ key: 'yes', label: 'Make it personal' }],
      });
      if (ok !== 'yes') return;
    }
    try {
      const res = await this.agencies.setAgencyTrip(this.tripId, on);
      this.isAgencyTrip = res.isAgencyTrip;
      this.agency = res.isAgencyTrip ? myAgency : null;
      if (this.isAgencyTrip && this.activeTab === 'budget') this.activeTab = 'overview';
      this.toastr.success(on ? 'It\'s an agency trip. Send it to your customers from Invite.' : 'It\'s a personal trip again.');
    } catch (err) {
      this.toastr.error(messageFrom(err, 'Couldn\'t change the trip. Please try again.'));
    }
  }

  openEditTripModal(): void {
    const dialogRef = this.dialog.open(EditTripModalComponent, {
      panelClass: 'custom-dialog-container',
      data: {
        tripId: this.tripId,
        name: this.tripName,
        startDate: this.fromDate,
        endDate: this.toDate,
        travelersCount: this.travellers,
        status: this.tripStatus
      } as EditTripModalData
    });

    dialogRef.afterClosed().subscribe((result: EditTripModalResult | null) => {
      if (result) {
        this.tripName = result.name;
        this.fromDate = result.startDate;
        this.toDate = result.endDate;
        this.travellers = result.travelersCount;
        this.tripStatus = result.status;
      }
    });
  }

  private performDeleteTrip(): void {
    if (!this.tripId) return;
    this.loaderService.show('Deleting trip...');
    this.tripService.deleteTrip(this.tripId).subscribe({
      next: () => {
        this.loaderService.hide();
        if (this.primaryPlaceId) {
          this.router.navigate(['/destination', this.primaryPlaceId]);
        } else {
          this.router.navigate(['/my-trips']);
        }
      },
      error: () => {
        this.loaderService.hide();
      }
    });
  }

  goBackToDestination(): void {
    if (this.primaryPlaceId) {
      this.router.navigate(['/destination', this.primaryPlaceId]);
    } else {
      this.router.navigate(['/my-trips']);
    }
  }

  goToMyTrips(): void {
    this.router.navigate(['/my-trips']);
  }

  openNewTripFlow(): void {
    const dialogRef = this.dialog.open(AddDestinationDialogComponent, {
      panelClass: 'custom-dialog-container',
      data: {
        editMode: false,
        fromDate: null,
        toDate: null
      } as AddDestinationDialogData
    });

    dialogRef.afterClosed().subscribe((result: AddDestinationDialogResult | null) => {
      if (!result) return;
      const destName = result.prediction.structured_formatting.main_text;
      this.dialog.open(TripPlanModalComponent, {
        panelClass: 'custom-dialog-container',
        data: {
          destination: destName,
          placeId: result.prediction.place_id,
          latitude: result.prediction.latitude ?? null,
          longitude: result.prediction.longitude ?? null,
          photoUrl: result.prediction.photoUrl ?? null
        } as TripPlanModalData
      });
    });
  }
}
