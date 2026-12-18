import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { Subscription, firstValueFrom } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { AuthService } from '../../../services/auth.service';
import { JournalService } from '../../../services/journal.service';
import { NavHistoryService } from '../../../services/nav-history.service';
import { PeopleService, StoryCard, TravellerProfile } from '../../../services/people.service';
import { StoryActionsService } from '../../../services/story-actions.service';
import { StoryPlace, placesOf, storyPlaces, vibeIcon, vibeLabel } from '../../../utils/traveller';

/**
 * Another traveller's public profile (tap a story's author): only what they
 * chose to publish. Name, photo, cover, bio, when they joined, their rank,
 * where their stories are from (stamps and a map), travel style and their
 * public stories. Never trips or email. You and them: trips you share and
 * places you've both been. Someone you blocked shows Unblock instead.
 * Your own id opens your Profile.
 */
@Component({
  selector: 'app-traveller-profile',
  templateUrl: './traveller-profile.component.html',
  styleUrls: ['./traveller-profile.component.scss'],
  standalone: false,
})
export class TravellerProfileComponent implements OnInit, OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private people = inject(PeopleService);
  private auth = inject(AuthService);
  private journals = inject(JournalService);
  private actions = inject(StoryActionsService);
  private toastr = inject(ToastrService);
  private navHistory = inject(NavHistoryService);
  private title = inject(Title);

  userId = '';
  profile: TravellerProfile | null = null;
  loading = true;
  missing = false;
  error = '';
  busy = false;
  coverFailed = false;
  photoFailed = false;

  places: StoryPlace[] = [];
  vibes: string[] = [];
  active: string | null = null;
  private sub?: Subscription;

  ngOnInit(): void {
    this.sub = this.route.paramMap.subscribe(p => {
      this.userId = p.get('id') || '';
      this.active = null;
      this.load();
    });
  }

  ngOnDestroy(): void { this.sub?.unsubscribe(); }

  async load(): Promise<void> {
    await this.auth.authReady;
    if (this.auth.currentUser?.id && this.auth.currentUser.id === this.userId) {
      this.router.navigate(['/profile'], { replaceUrl: true });
      return;
    }
    this.loading = !this.profile || this.profile.author.id !== this.userId;
    this.error = '';
    try {
      const p = await this.people.traveller(this.userId);
      this.missing = !p;
      this.profile = p;
      const s = storyPlaces(p && !p.isBlocked ? p.stories : []);
      this.places = s.places;
      this.vibes = s.vibes;
      if (p) this.title.setTitle(`${p.author.name || 'Traveller'} · Wayraa`);
    } catch {
      this.error = 'Couldn\'t load this profile.';
    } finally {
      this.loading = false;
    }
  }

  get name(): string { return this.profile?.author.name || 'Traveller'; }
  get initials(): string {
    return this.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'T';
  }
  get signedIn(): boolean { return !!this.auth.currentUser; }
  get blocked(): boolean { return !!this.profile?.isBlocked; }
  get stories(): StoryCard[] { return this.blocked ? [] : this.profile?.stories || []; }
  get shown(): StoryCard[] {
    const a = this.active;
    return a ? this.stories.filter(s => placesOf(s).some(p => p.toLowerCase() === a)) : this.stories;
  }
  get activeLabel(): string { return this.places.find(p => p.key === this.active)?.label || ''; }
  get joined(): string {
    const d = this.profile?.author.joinedAt ? new Date(this.profile.author.joinedAt) : null;
    return d && !Number.isNaN(d.getTime()) ? `Joined ${d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` : '';
  }
  get counts(): { value: number; label: string }[] {
    const p = this.profile;
    if (!p) return [];
    return [
      { value: p.storyCount || 0, label: p.storyCount === 1 ? 'story' : 'stories' },
      { value: this.places.length, label: this.places.length === 1 ? 'destination' : 'destinations' },
      { value: p.photosCount || 0, label: p.photosCount === 1 ? 'photo' : 'photos' },
    ];
  }
  get sharedPlaces(): string {
    const list = this.profile?.sharedPlaces || [];
    if (list.length <= 1) return list[0] || '';
    if (list.length === 2) return `${list[0]} and ${list[1]}`;
    if (list.length === 3) return `${list[0]}, ${list[1]} and ${list[2]}`;
    return `${list[0]}, ${list[1]} and ${list.length - 2} more`;
  }
  vibeIcon(v: string): string { return vibeIcon(v); }
  vibeLabel(v: string): string { return vibeLabel(v); }

  back(): void { this.navHistory.back('/community'); }

  async openMenu(anchor: HTMLElement): Promise<void> {
    const person = { id: this.userId, name: this.name };
    const key = await this.actions.choose({
      title: this.name,
      options: [
        { key: 'report', label: `Report ${this.name}` },
        this.blocked ? { key: 'unblock', label: `Unblock ${this.name}` } : { key: 'block', label: `Block ${this.name}`, danger: true },
      ],
    }, anchor);
    if (key === 'report') this.actions.reportProfile(person);
    if (key === 'block' && await this.actions.confirmBlock(person)) this.load();
    if (key === 'unblock') this.unblock();
  }

  async unblock(): Promise<void> {
    this.busy = true;
    try {
      await firstValueFrom(this.journals.unblockUser(this.userId));
      this.toastr.success(`${this.name} is unblocked`);
      await this.load();
    } catch {
      this.toastr.error('Couldn\'t unblock them. Please try again.');
    } finally {
      this.busy = false;
    }
  }
}
