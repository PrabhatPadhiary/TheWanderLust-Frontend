import { Component, OnInit, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { AuthService } from '../../../services/auth.service';
import { JournalService } from '../../../services/journal.service';
import { NavHistoryService } from '../../../services/nav-history.service';
import { PeopleService, StoryCard } from '../../../services/people.service';
import { AuthGateModalComponent } from '../../auth-gate-modal/auth-gate-modal.component';
import { storyMeta } from '../../../utils/traveller';

/**
 * Liked stories: the stories you hearted, most recently liked first.
 * Unliking one keeps it on the list until you come back, so a slip can be undone.
 */
@Component({
  selector: 'app-liked-stories',
  standalone: false,
  template: `
    <app-navbar></app-navbar>
    <div class="ls">
      <header class="ls-head">
        <button class="ls-back" type="button" (click)="back()">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
          Back
        </button>
        <h1>Liked stories</h1>
        <p>{{ stories.length ? stories.length + (stories.length === 1 ? ' story' : ' stories') : 'Stories you hearted' }}</p>
      </header>

      <div class="ls-state" *ngIf="signedOut">
        <span class="ls-icon" aria-hidden="true">♥</span>
        <strong>Sign in to see your liked stories</strong>
        <button class="ls-btn" type="button" (click)="signIn()">Sign in</button>
      </div>

      <ng-container *ngIf="!signedOut">
        <div class="ls-list" *ngIf="loading" role="status" aria-label="Loading your liked stories">
          <div class="ls-row ls-row--skel" *ngFor="let i of [1,2,3,4]"><span class="sk-thumb"></span><span class="sk-lines"><span></span><span></span></span></div>
        </div>

        <div class="ls-state" *ngIf="!loading && error">
          <span class="ls-icon" aria-hidden="true">☁️</span>
          <strong>{{ error }}</strong>
          <button class="ls-btn" type="button" (click)="load()">Try again</button>
        </div>

        <div class="ls-state" *ngIf="!loading && !error && !stories.length">
          <span class="ls-icon" aria-hidden="true">♥</span>
          <strong>No liked stories yet</strong>
          <p>Tap the heart on a story you love and it's saved here, so you can find it again when you plan your own trip.</p>
          <a class="ls-btn" routerLink="/community">Browse stories</a>
        </div>

        <div class="ls-list" *ngIf="!loading && !error && stories.length">
          <div class="ls-row" *ngFor="let s of stories; trackBy: trackById">
            <a class="ls-main" [routerLink]="['/community/story', s.id]">
              <span class="ls-thumb">
                <img *ngIf="s.photos?.[0]?.url" [src]="s.photos![0].url | sized:'thumb'" alt="" loading="lazy">
                <span *ngIf="!s.photos?.[0]?.url" aria-hidden="true">📖</span>
              </span>
              <span class="ls-text">
                <strong>{{ s.title }}</strong>
                <span>{{ meta(s) }}</span>
                <span class="ls-by">by {{ s.author.name || 'Traveller' }}</span>
              </span>
            </a>
            <button type="button" class="ls-heart" [class.on]="liked[s.id] !== false" (click)="toggle(s)" [disabled]="busy[s.id]"
                    [attr.aria-pressed]="liked[s.id] !== false" [attr.aria-label]="(liked[s.id] !== false ? 'Unlike ' : 'Like ') + s.title">
              <svg viewBox="0 0 24 24" width="20" height="20" [attr.fill]="liked[s.id] !== false ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/></svg>
            </button>
          </div>
        </div>
      </ng-container>
    </div>
  `,
  styles: [`
    :host { display: block; background: #EEF2F4; min-height: 100vh; }
    .ls { max-width: 680px; margin: 0 auto; padding: 100px 24px 60px; font-family: 'Poppins', sans-serif; color: #1C2833; }
    .ls-head { margin-bottom: 20px; h1 { margin: 14px 0 2px; font-size: 1.8rem; font-weight: 700; } p { margin: 0; color: #4F6070; font-size: 0.9rem; } }
    .ls-back { display: inline-flex; align-items: center; gap: 8px; padding: 9px 18px 9px 12px; border: none; border-radius: 999px;
      background: #fff; color: #2B3F51; font-family: inherit; font-weight: 600; cursor: pointer; &:hover { background: #E8EDF0; } }
    .ls-list { background: #fff; border: 1px solid #E9EDF1; border-radius: 20px; overflow: hidden; }
    .ls-row { display: flex; align-items: center; gap: 8px; padding: 12px 10px 12px 14px; border-bottom: 1px solid #EEF1F4; &:last-child { border-bottom: none; } }
    .ls-main { flex: 1; min-width: 0; display: flex; align-items: center; gap: 14px; text-decoration: none; color: inherit; border-radius: 12px;
      &:hover strong { color: #B23C15; } }
    .ls-thumb { width: 64px; height: 64px; border-radius: 14px; overflow: hidden; flex-shrink: 0; background: #E3E9EE;
      display: flex; align-items: center; justify-content: center; font-size: 1.4rem;
      img { width: 100%; height: 100%; object-fit: cover; } }
    .ls-text { min-width: 0; display: flex; flex-direction: column; gap: 1px;
      strong { font-weight: 600; font-size: 0.95rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; transition: color 0.15s; }
      span { font-size: 0.8rem; color: #4F6070; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ls-by { color: #7F8D99; } }
    .ls-heart { width: 42px; height: 42px; border-radius: 50%; border: none; background: none; color: #7F8D99; cursor: pointer; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
      &.on { color: #E05024; } &:hover { background: #F4F7F9; } &:disabled { opacity: 0.6; } }
    .ls-state { padding: 36px 24px; text-align: center; background: #fff; border: 1px solid #E9EDF1; border-radius: 20px;
      strong { display: block; font-size: 1.05rem; margin: 10px 0 4px; }
      p { margin: 0 auto; max-width: 380px; color: #4F6070; font-size: 0.9rem; line-height: 1.5; } }
    .ls-icon { display: inline-flex; align-items: center; justify-content: center; width: 60px; height: 60px; border-radius: 50%; background: #EEF2F4; font-size: 1.5rem; color: #E05024; }
    .ls-btn { display: inline-block; margin-top: 16px; padding: 11px 24px; border: none; border-radius: 999px; background: #D9481C; color: #fff;
      font-family: inherit; font-weight: 600; cursor: pointer; text-decoration: none; &:hover { background: #C23E15; } }
    .ls-row--skel { .sk-thumb { width: 64px; height: 64px; border-radius: 14px; background: #EEF1F4; flex-shrink: 0; }
      .sk-lines { flex: 1; display: flex; flex-direction: column; gap: 8px; span { height: 12px; border-radius: 6px; background: #EEF1F4; width: 70%; } span + span { width: 40%; } } }
    @media (max-width: 600px) { .ls { padding: 84px 14px 40px; } .ls-head h1 { font-size: 1.5rem; } }
  `],
})
export class LikedStoriesComponent implements OnInit {
  private people = inject(PeopleService);
  private journals = inject(JournalService);
  private auth = inject(AuthService);
  private dialog = inject(MatDialog);
  private toastr = inject(ToastrService);
  private navHistory = inject(NavHistoryService);

  stories: StoryCard[] = [];
  liked: Record<string, boolean> = {};
  busy: Record<string, boolean> = {};
  loading = true;
  error = '';
  signedOut = false;

  async ngOnInit(): Promise<void> {
    await this.auth.authReady;
    if (!this.auth.currentUser) { this.signedOut = true; this.loading = false; return; }
    this.load();
  }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      this.stories = await this.people.liked();
      this.liked = {};
    } catch {
      this.error = 'Couldn\'t load your liked stories.';
    } finally {
      this.loading = false;
    }
  }

  async toggle(s: StoryCard): Promise<void> {
    this.busy[s.id] = true;
    try {
      const r = await firstValueFrom(this.journals.toggleLike(s.id));
      this.liked[s.id] = r.liked;
    } catch {
      this.toastr.error('Couldn\'t update that. Please try again.');
    } finally {
      this.busy[s.id] = false;
    }
  }

  signIn(): void {
    this.dialog.open(AuthGateModalComponent, { data: { heading: 'Sign in to see your liked stories' }, panelClass: 'auth-gate-dialog', maxWidth: '420px', width: '400px' })
      .afterClosed().subscribe(r => { if (r?.type === 'authenticated') { this.signedOut = false; this.load(); } });
  }

  back(): void { this.navHistory.back('/community'); }
  meta(s: StoryCard): string { return storyMeta(s); }
  trackById(_: number, s: StoryCard): string { return s.id; }
}
