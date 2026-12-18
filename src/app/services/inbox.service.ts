import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

/**
 * The bell: your notifications (the same ones the app pushes and lists).
 * Friends joining, places, expenses, itinerary changes, announcements and
 * polls on your trips; likes, comments and replies on your stories.
 * Backend: /api/notifications (Wayraa-Mobile/src/services/inboxService.js).
 */

export interface InboxItem {
  id: string;
  type: string;
  title: string;
  body: string;
  tripId: string | null;
  journalId: string | null;
  day?: string | null;
  slot?: string | null;
  targetId?: string | null;
  createdAt: string;
  isRead: boolean;
  actor: { id: string; name: string; photoUrl: string | null } | null;
}

export const INBOX_PAGE = 30;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "now", "5m", "3h", "2d", then "12 Nov" (with the year when it isn't this year). */
export function timeAgo(value: string, now = Date.now()): string {
  const t = new Date(value).getTime();
  if (Number.isNaN(t)) return '';
  const diff = Math.max(0, now - t);
  const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  if (diff < MIN) return 'now';
  if (diff < HOUR) return `${Math.floor(diff / MIN)}m`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)}h`;
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)}d`;
  const d = new Date(t);
  const sameYear = d.getFullYear() === new Date(now).getFullYear();
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${sameYear ? '' : ` ${d.getFullYear()}`}`;
}

export function isToday(value: string, now = new Date()): boolean {
  const d = new Date(value);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

/**
 * Where a trip notification opens the trip, as query params for
 * /trip-planner/:id (same rules as the app's tripOpenParams):
 * itinerary → that day; expenses → that expense; places → that stop's saved
 * spots; announcement / poll → that card; joined / left → the travellers;
 * reminder → the checklist. `at` changes each time, so an open trip moves too.
 */
export function tripOpenQuery(n: Pick<InboxItem, 'type' | 'day' | 'targetId'>): Record<string, string> {
  const q: Record<string, string> = { at: String(Date.now()) };
  const id = n.targetId || '';
  switch (n.type) {
    case 'itinerary':
      q['tab'] = 'itinerary';
      if (/^\d{4}-\d{2}-\d{2}$/.test(n.day || '')) q['day'] = n.day!;
      break;
    case 'expenses':
      q['tab'] = 'budget';
      if (id) { q['focus'] = 'expense'; q['focusId'] = id; }
      break;
    case 'places':
      q['tab'] = 'overview'; q['focus'] = 'spots';
      if (id) q['focusId'] = id;
      break;
    case 'announcement':
      q['tab'] = 'overview'; q['focus'] = 'announcements';
      break;
    case 'poll':
      q['tab'] = 'overview'; q['focus'] = 'poll';
      if (id) q['focusId'] = id;
      break;
    case 'joined':
    case 'left':
      q['tab'] = 'overview'; q['focus'] = 'travellers';
      break;
    case 'reminder':
      q['tab'] = 'checklist';
      break;
    default:
      q['tab'] = 'overview';
  }
  return q;
}

@Injectable({ providedIn: 'root' })
export class InboxService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  /** Unread count for the bell's dot (0 signed out). */
  readonly unread$ = new BehaviorSubject<number>(0);
  private lastAsked = 0;

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    await this.auth.authReady;
    const token = await this.auth.getFirebaseToken();
    if (!token) throw new HttpErrorResponse({ status: 401, error: 'Not signed in' });
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return firstValueFrom(this.http.request<T>(method, `${environment.apiUrl}${path}`, { headers, body }));
  }

  /** Newest first. Next page: pass the last item's createdAt (as sent) as `before`. */
  async list(before?: string, limit = INBOX_PAGE): Promise<InboxItem[]> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (before) params.set('before', before);
    const data = await this.call<InboxItem[]>('GET', `/notifications?${params}`);
    return Array.isArray(data) ? data : [];
  }

  /**
   * Ask the server how many are unread. `soon` skips the call when it asked
   * in the last 20 seconds (page changes come quickly one after another).
   */
  async refreshUnread(soon = false): Promise<void> {
    if (soon && Date.now() - this.lastAsked < 20_000) return;
    this.lastAsked = Date.now();
    if (!this.auth.currentUser) { this.unread$.next(0); return; }
    try {
      const data = await this.call<{ count: number }>('GET', '/notifications/unread-count');
      this.unread$.next(this.auth.currentUser ? (data?.count || 0) : 0);
    } catch {
      // Just the dot: leave it as it was.
    }
  }

  /** Everything up to `upTo` (the newest item's createdAt) is read. */
  async markRead(upTo?: string): Promise<void> {
    this.unread$.next(0);
    await this.call('POST', '/notifications/read', upTo ? { upTo } : {});
  }
}
