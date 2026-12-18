import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { NavHistoryService } from '../../services/nav-history.service';
import { InboxItem, InboxService, INBOX_PAGE, isToday, timeAgo, tripOpenQuery } from '../../services/inbox.service';
import { AuthGateModalComponent } from '../auth-gate-modal/auth-gate-modal.component';

/** Small badge on the avatar: what kind of change it was. */
const TYPE_BADGE: Record<string, { icon: string; bg: string }> = {
  announcement: { icon: '📣', bg: '#D9481C' },
  poll: { icon: '📊', bg: '#3F5A73' },
  joined: { icon: '＋', bg: '#2E8B57' },
  left: { icon: '－', bg: '#7F8D99' },
  places: { icon: '🔖', bg: '#3F5A73' },
  expenses: { icon: '₹', bg: '#8A6D3B' },
  itinerary: { icon: '📅', bg: '#2B3F51' },
  reminder: { icon: '⏰', bg: '#B23C15' },
  story_prompt: { icon: '✎', bg: '#D9481C' },
  likes: { icon: '♥', bg: '#E05024' },
  comment: { icon: '💬', bg: '#3F5A73' },
  reply: { icon: '↩', bg: '#3F5A73' },
  trip_story: { icon: '📖', bg: '#D9481C' },
  report: { icon: '⚑', bg: '#C8352B' },
};

const AVATAR_COLOURS = ['#3F5A73', '#D9481C', '#2E8B57', '#8A6D3B', '#6B4E9B', '#1F7A8C', '#B23C15'];

/**
 * Notifications (the bell): what happened on your trips and stories while
 * you were away. Newest first, in Today / Earlier. Opening it marks them all
 * read; the ones that were new stay highlighted for this visit. Each opens
 * its exact spot: the trip at that day / expense / poll, or the story at its
 * comments.
 */
@Component({
  selector: 'app-notifications',
  templateUrl: './notifications.component.html',
  styleUrls: ['./notifications.component.scss'],
  standalone: false,
})
export class NotificationsComponent implements OnInit, OnDestroy {
  private inbox = inject(InboxService);
  private router = inject(Router);
  private dialog = inject(MatDialog);
  private navHistory = inject(NavHistoryService);
  auth = inject(AuthService);

  items: InboxItem[] = [];
  loading = true;
  loadingMore = false;
  hasMore = false;
  error = '';
  signedOut = false;
  private authSub?: Subscription;

  ngOnInit(): void {
    this.auth.authReady.then(() => {
      this.authSub = this.auth.currentUser$.subscribe(user => {
        if (user) { this.signedOut = false; this.load(); }
        else { this.signedOut = true; this.items = []; this.loading = false; }
      });
    });
  }

  ngOnDestroy(): void {
    this.authSub?.unsubscribe();
  }

  async load(): Promise<void> {
    this.loading = !this.items.length;
    this.error = '';
    try {
      const page = await this.inbox.list();
      this.items = page;
      this.hasMore = page.length === INBOX_PAGE;
      // Seen: clear the bell's dot. Rows keep their "new" look until you leave.
      if (page.some(n => !n.isRead)) this.inbox.markRead(page[0].createdAt).catch(() => {});
    } catch {
      this.error = 'Couldn\'t load your notifications.';
    } finally {
      this.loading = false;
    }
  }

  async loadMore(): Promise<void> {
    if (this.loadingMore || !this.hasMore || !this.items.length) return;
    this.loadingMore = true;
    try {
      const page = await this.inbox.list(this.items[this.items.length - 1].createdAt);
      const have = new Set(this.items.map(n => n.id));
      this.items = [...this.items, ...page.filter(n => !have.has(n.id))];
      this.hasMore = page.length === INBOX_PAGE;
    } catch {
      // Try again with the button.
    } finally {
      this.loadingMore = false;
    }
  }

  get today(): InboxItem[] { return this.items.filter(n => isToday(n.createdAt)); }
  get earlier(): InboxItem[] { return this.items.filter(n => !isToday(n.createdAt)); }

  canOpen(n: InboxItem): boolean {
    return n.type !== 'report' && !!(n.tripId || n.journalId);
  }

  open(n: InboxItem): void {
    if (!this.canOpen(n)) return;
    if (n.journalId) {
      // A story from your trip opens at the top; likes and comments at the comments.
      this.router.navigate(['/community/story', n.journalId], n.type === 'trip_story' ? {} : { fragment: 'comments' });
      return;
    }
    if (n.type === 'story_prompt') {
      this.router.navigate(['/community/write'], { queryParams: { tripId: n.tripId } });
      return;
    }
    this.router.navigate(['/trip-planner', n.tripId], { queryParams: tripOpenQuery(n) });
  }

  signIn(): void {
    this.dialog.open(AuthGateModalComponent, {
      data: { heading: 'Sign in to see notifications' },
      panelClass: 'auth-gate-dialog',
      maxWidth: '420px',
      width: '400px',
    });
  }

  back(): void { this.navHistory.back('/my-trips'); }

  badge(n: InboxItem) { return TYPE_BADGE[n.type] || { icon: '•', bg: '#3F5A73' }; }
  name(n: InboxItem): string { return n.actor?.name || 'Former traveller'; }
  when(n: InboxItem): string { return timeAgo(n.createdAt); }
  initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'T';
  }
  colour(name: string): string {
    let h = 0;
    for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return AVATAR_COLOURS[h % AVATAR_COLOURS.length];
  }
  label(n: InboxItem): string {
    return `${n.isRead ? '' : 'New. '}${n.body}. ${n.title}, ${this.when(n)}`;
  }
  trackById(_: number, n: InboxItem): string { return n.id; }
}
