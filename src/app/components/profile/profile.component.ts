import { Component, ElementRef, OnInit, ViewChild, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { NavHistoryService } from '../../services/nav-history.service';
import { AccountService, BIO_MAX, MyProfile } from '../../services/account.service';
import { AuthService } from '../../services/auth.service';
import { TripService, TripResponse } from '../../services/trip.service';
import { PeopleService, StoryCard } from '../../services/people.service';
import { StoryActionsService } from '../../services/story-actions.service';
import { Rank, rankFromProfile } from '../../utils/ranks';
import { StoryPlace, placesOf, storyPlaces, vibeIcon, vibeLabel } from '../../utils/traveller';
import { RankSheetComponent } from '../people/rank-sheet.component';
import { AgencyCard, AgencyService } from '../../services/agency.service';

const PROFILE_STORIES = 6;

/**
 * Profile: about you, like the app's. Your cover photo (else the drawn
 * countryside), photo, name, rank, email, "exploring since" and bio; travel
 * stats; your journey through the ranks; the next trip; then what others see
 * on your public profile: travel style, where you've been and your stories.
 * Account and the rest are in Settings.
 */
@Component({
  selector: 'app-profile',
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss'],
  standalone: false,
})
export class ProfileComponent implements OnInit {
  private account = inject(AccountService);
  auth = inject(AuthService);
  private trips = inject(TripService);
  private people = inject(PeopleService);
  private actions = inject(StoryActionsService);
  private router = inject(Router);
  private toastr = inject(ToastrService);
  private dialog = inject(MatDialog);
  private navHistory = inject(NavHistoryService);
  private agencies = inject(AgencyService);

  @ViewChild('photoInput') photoInput?: ElementRef<HTMLInputElement>;
  @ViewChild('coverInput') coverInput?: ElementRef<HTMLInputElement>;
  @ViewChild('journey') journey?: ElementRef<HTMLElement>;

  me: MyProfile | null = null;
  rank: Rank | null = null;
  nextTrip: TripResponse | null = null;
  /** Your travel agency: the profile, null (personal) or undefined (not known yet). */
  agency: AgencyCard | null | undefined = undefined;
  stories: StoryCard[] = [];
  places: StoryPlace[] = [];
  vibes: string[] = [];
  active: string | null = null;
  loading = true;
  error = '';

  photoBusy = false;
  coverBusy = false;
  coverFailed = false;
  editingName = false;
  nameDraft = '';
  savingName = false;
  editingBio = false;
  bioDraft = '';
  savingBio = false;
  readonly bioMax = BIO_MAX;

  back(): void { this.navHistory.back('/'); }

  agencyInitials(name: string): string {
    return String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }

  async ngOnInit(): Promise<void> {
    await this.auth.authReady;
    if (!this.auth.isLoggedIn) {
      this.router.navigate(['/']);
      return;
    }
    this.load();
  }

  load(): void {
    this.loading = !this.me;
    this.error = '';
    if (this.agency === undefined) this.agency = this.agencies.peekMine();
    this.agencies.getMine().then(a => { this.agency = a; }).catch(() => {});
    this.account.getMe().subscribe({
      next: (me) => {
        this.me = me;
        this.rank = rankFromProfile(me.rank);
        this.loading = false;
        // What others see: your public stories, stamps and travel style.
        this.people.traveller(me.id).then(p => {
          this.stories = p?.stories || [];
          const s = storyPlaces(this.stories);
          this.places = s.places;
          this.vibes = s.vibes;
        }).catch(() => {});
      },
      error: () => { this.error = 'Couldn\'t load your profile. Please try again.'; this.loading = false; },
    });
    this.trips.getAllTrips(true).subscribe({
      next: (list) => { this.nextTrip = this.pickNext(list || []); },
      error: () => { this.nextTrip = null; },
    });
  }

  /** The trip happening now, else the soonest upcoming one. */
  private pickNext(list: TripResponse[]): TripResponse | null {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const live = list.filter(t => (t.status || '').toLowerCase() !== 'completed' && t.startDate);
    const ongoing = live.find(t => new Date(t.startDate!) <= today && (!t.endDate || new Date(t.endDate) >= today));
    if (ongoing) return ongoing;
    return live
      .filter(t => new Date(t.startDate!) > today)
      .sort((a, b) => +new Date(a.startDate!) - +new Date(b.startDate!))[0] || null;
  }

  get name(): string { return this.me?.name || this.auth.currentUser?.name || 'Traveller'; }
  get initials(): string {
    return this.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'T';
  }
  get photo(): string | null { return this.me?.photoUrl || this.auth.currentUser?.photoUrl || null; }
  get since(): string {
    return this.me?.createdAt
      ? new Date(this.me.createdAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
      : '';
  }
  get statTiles() {
    const s = this.me?.stats;
    if (!s) return [];
    return [
      { icon: '🗺️', value: s.trips, label: s.trips === 1 ? 'Trip' : 'Trips' },
      { icon: '🧭', value: s.destinations, label: s.destinations === 1 ? 'Destination' : 'Destinations' },
      { icon: '🔖', value: s.placesSaved, label: 'Saved spots' },
      { icon: '♥', value: s.favourites, label: s.favourites === 1 ? 'Favourite' : 'Favourites' },
    ];
  }
  get shownStories(): StoryCard[] {
    const a = this.active;
    const list = a ? this.stories.filter(s => placesOf(s).some(p => p.toLowerCase() === a)) : this.stories;
    return list.slice(0, PROFILE_STORIES);
  }
  get activeLabel(): string { return this.places.find(p => p.key === this.active)?.label || ''; }
  vibeIcon(v: string): string { return vibeIcon(v); }
  vibeLabel(v: string): string { return vibeLabel(v); }

  get nextLabel(): string {
    const t = this.nextTrip;
    if (!t?.startDate) return '';
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const days = Math.round((+new Date(t.startDate) - +today) / 86400000);
    if (days <= 0 || (t.status || '').toLowerCase() === 'in_progress') return 'Happening now';
    return days === 1 ? 'Tomorrow' : `In ${days} days`;
  }
  get nextDates(): string {
    const t = this.nextTrip;
    if (!t?.startDate) return '';
    const f = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
    return t.endDate ? `${f(t.startDate)} – ${f(t.endDate)}` : f(t.startDate);
  }

  // ── Ranks ──
  openRank(show: number | 'how'): void {
    if (!this.rank) return;
    this.dialog.open(RankSheetComponent, { data: { rank: this.rank, show }, maxWidth: '440px', width: '440px', panelClass: 'rank-sheet-dialog' });
  }
  scrollToJourney(): void {
    this.journey?.nativeElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ── Photo ──
  async photoMenu(anchor: HTMLElement): Promise<void> {
    if (!this.photo) { this.photoInput?.nativeElement.click(); return; }
    const key = await this.actions.choose({
      title: 'Profile photo',
      options: [{ key: 'change', label: 'Change photo' }, { key: 'remove', label: 'Remove photo', danger: true }],
    }, anchor);
    if (key === 'change') this.photoInput?.nativeElement.click();
    if (key === 'remove') this.removePhoto();
  }
  onPhotoPicked(e: Event): void {
    const file = this.pickedImage(e, 8);
    if (!file) return;
    this.photoBusy = true;
    this.account.uploadPhoto(file).subscribe({
      next: (r) => { if (this.me) this.me.photoUrl = r.photoUrl; this.photoBusy = false; },
      error: (err) => { this.photoBusy = false; this.toastr.error(typeof err?.error === 'string' ? err.error : 'Couldn\'t update your photo.'); },
    });
  }
  private removePhoto(): void {
    this.photoBusy = true;
    this.account.removePhoto().subscribe({
      next: () => { if (this.me) this.me.photoUrl = null; this.photoBusy = false; },
      error: () => { this.photoBusy = false; this.toastr.error('Couldn\'t remove your photo.'); },
    });
  }

  // ── Cover ──
  async coverMenu(anchor: HTMLElement): Promise<void> {
    if (!this.me?.coverPhotoUrl) { this.coverInput?.nativeElement.click(); return; }
    const key = await this.actions.choose({
      title: 'Cover photo',
      options: [{ key: 'change', label: 'Change cover photo' }, { key: 'remove', label: 'Remove cover photo', danger: true }],
    }, anchor);
    if (key === 'change') this.coverInput?.nativeElement.click();
    if (key === 'remove') {
      this.coverBusy = true;
      this.account.removeCover().subscribe({
        next: () => { if (this.me) this.me.coverPhotoUrl = null; this.coverBusy = false; },
        error: () => { this.coverBusy = false; this.toastr.error('Couldn\'t remove your cover photo.'); },
      });
    }
  }
  onCoverPicked(e: Event): void {
    const file = this.pickedImage(e, 10);
    if (!file) return;
    this.coverBusy = true;
    this.account.uploadCover(file).subscribe({
      next: (r) => { if (this.me) this.me.coverPhotoUrl = r.coverPhotoUrl; this.coverFailed = false; this.coverBusy = false; },
      error: (err) => { this.coverBusy = false; this.toastr.error(typeof err?.error === 'string' ? err.error : 'Couldn\'t update your cover photo.'); },
    });
  }

  private pickedImage(e: Event, maxMb: number): File | null {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    input.value = '';
    if (!file) return null;
    if (!file.type.startsWith('image/')) { this.toastr.error('Please choose an image.'); return null; }
    if (file.size > maxMb * 1024 * 1024) { this.toastr.error(`That photo is too big (${maxMb} MB max).`); return null; }
    return file;
  }

  // ── Name ──
  startEditName(): void { this.nameDraft = this.name === 'Traveller' ? '' : this.name; this.editingName = true; }
  saveName(): void {
    const name = this.nameDraft.trim();
    if (!name || this.savingName) return;
    this.savingName = true;
    this.account.updateName(name).subscribe({
      next: (u) => { if (this.me) this.me.name = u.name; this.editingName = false; this.savingName = false; },
      error: (err) => { this.savingName = false; this.toastr.error(typeof err?.error === 'string' ? err.error : 'Couldn\'t save your name.'); },
    });
  }

  // ── Bio ──
  startEditBio(): void { this.bioDraft = this.me?.bio || ''; this.editingBio = true; }
  saveBio(): void {
    if (this.savingBio) return;
    this.savingBio = true;
    this.account.updateBio(this.bioDraft.trim()).subscribe({
      next: (r) => { if (this.me) this.me.bio = r.bio; this.editingBio = false; this.savingBio = false; },
      error: (err) => { this.savingBio = false; this.toastr.error(typeof err?.error === 'string' ? err.error : 'Couldn\'t save your bio.'); },
    });
  }

  go(path: string): void { this.router.navigate([path]); }
  openTrip(): void { if (this.nextTrip) this.router.navigate(['/trip-planner', this.nextTrip.id]); }
}
