import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { TripExtrasService, Announcement, ANNOUNCEMENT_MAX_LENGTH, messageFrom } from '../../../services/trip-extras.service';
import { StoryActionsService } from '../../../services/story-actions.service';

/** A piece of an announcement: plain text, or a link / phone number / time. */
interface Part { kind: 'text' | 'link' | 'phone' | 'time'; text: string; href?: string; }

const NEW_FOR_MS = 48 * 60 * 60 * 1000;
const EARLIER_SHOWN = 3;

// Starters for an empty board: the composer opens with the text to fill in.
const QUICK_STARTS = [
  { key: 'flight', label: 'Flight details', text: 'Flight: … leaves at … from …. PNR: …' },
  { key: 'meet', label: 'Meeting point', text: 'Meet at … by …' },
  { key: 'bring', label: 'What to bring', text: 'Please bring: …' },
];

// Links, phone numbers (10+ digits), times ("6am", "18:30").
const TOKEN = new RegExp([
  '(https?:\\/\\/[^\\s]+|www\\.[^\\s]+)',
  '(\\+?\\d[\\d\\s-]{8,}\\d)',
  '(\\b\\d{1,2}(?::\\d{2})?\\s?(?:am|pm|AM|PM)\\b|\\b\\d{1,2}:\\d{2}\\b)',
].join('|'), 'g');
// A code worth copying: 5–12 capitals and digits with both ("AB12CD", "6E-512"),
// or anything after PNR / booking / ref / code ("PNR XKQ7TZ").
const CODE = /\b(?=[A-Z0-9-]{5,12}\b)(?=[A-Z0-9-]*[A-Z])(?=[A-Z0-9-]*\d)[A-Z0-9]+(?:-[A-Z0-9]+)*\b/g;
const LABELLED_CODE = /\b(?:PNR|booking|ref(?:erence)?|code|confirmation)\s*(?:no\.?|number|#)?\s*[:#-]?\s*([A-Z0-9]{4,12})\b/gi;

/**
 * Announcements on the trip's Overview, as in the app: notes from the owner
 * to everyone ("Flight PNR AB123, meet at Gate 4, 6am").
 *  - The newest is pinned: the message big, who and when underneath. Links
 *    open, phone numbers call, times stand out, codes get a Copy button.
 *  - Older ones under "Earlier"; tap one to read it in full.
 *  - The owner posts (the others get a notification), edits and deletes.
 *    Nothing posted yet: quick starts (flight, meeting point, what to bring).
 * Hidden for everyone else until there's something to read.
 */
@Component({
  selector: 'app-announcements-card',
  templateUrl: './announcements-card.component.html',
  styleUrls: ['./announcements-card.component.scss'],
  standalone: false,
})
export class AnnouncementsCardComponent implements OnChanges {
  @Input() tripId = '';
  @Input() isOwner = false;

  readonly maxLength = ANNOUNCEMENT_MAX_LENGTH;
  readonly quickStarts = QUICK_STARTS;

  items: Announcement[] = [];
  loaded = false;
  showAll = false;
  openEarlierId: string | null = null;

  /** The composer: null when closed; editing: the announcement being edited. */
  draft: string | null = null;
  editing: Announcement | null = null;
  saving = false;
  copied: string | null = null;

  private partsCache = new Map<string, Part[]>();

  constructor(
    private extras: TripExtrasService,
    private toastr: ToastrService,
    private actions: StoryActionsService,
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['tripId'] && this.tripId) this.load();
  }

  load(): void {
    this.extras.getAnnouncements(this.tripId)
      .then(items => { this.items = items; })
      .catch(() => { /* leave the card quiet; the rest of the trip still works */ })
      .finally(() => { this.loaded = true; });
  }

  get visible(): boolean {
    return this.loaded && (this.isOwner || this.items.length > 0);
  }

  get pinned(): Announcement | null { return this.items[0] || null; }
  get earlier(): Announcement[] {
    const rest = this.items.slice(1);
    return this.showAll ? rest : rest.slice(0, EARLIER_SHOWN);
  }
  get hiddenCount(): number { return Math.max(0, this.items.length - 1 - EARLIER_SHOWN); }

  isNew(a: Announcement): boolean {
    const t = Date.parse(a.createdAt);
    return Number.isFinite(t) && Date.now() - t < NEW_FOR_MS;
  }

  // ── Composer ──

  startPost(text = ''): void {
    this.editing = null;
    this.draft = text;
    this.focusComposer();
  }

  startEdit(a: Announcement): void {
    this.editing = a;
    this.draft = a.text;
    this.focusComposer();
  }

  cancel(): void {
    this.draft = null;
    this.editing = null;
  }

  get draftTrimmed(): string { return (this.draft || '').trim(); }
  get tooLong(): boolean { return this.draftTrimmed.length > this.maxLength; }
  /** A quick start still has its "…" blanks. */
  get hasBlanks(): boolean { return this.draftTrimmed.includes('…'); }

  async save(): Promise<void> {
    const text = this.draftTrimmed;
    if (!text || this.tooLong || this.saving) return;
    if (this.hasBlanks) {
      this.toastr.info('Fill in the … parts first');
      return;
    }
    this.saving = true;
    try {
      if (this.editing) {
        const updated = await this.extras.updateAnnouncement(this.tripId, this.editing.id, text);
        this.items = this.items.map(i => i.id === updated.id ? updated : i);
        this.toastr.success('Saved');
      } else {
        const created = await this.extras.postAnnouncement(this.tripId, text);
        this.items = [created, ...this.items];
        this.toastr.success('Posted to everyone');
      }
      this.cancel();
    } catch (err) {
      this.toastr.error(messageFrom(err, 'Couldn\'t save. Please try again.'));
    } finally {
      this.saving = false;
    }
  }

  async openMenu(a: Announcement, anchor: HTMLElement): Promise<void> {
    const choice = await this.actions.choose({
      title: 'Announcement',
      options: [{ key: 'edit', label: 'Edit' }, { key: 'delete', label: 'Delete', danger: true }],
    }, anchor);
    if (choice === 'edit') this.startEdit(a);
    if (choice === 'delete') this.confirmDelete(a);
  }

  async confirmDelete(a: Announcement): Promise<void> {
    const ok = await this.actions.choose({
      title: 'Delete this announcement?',
      message: 'It goes for everyone on the trip.',
      options: [{ key: 'delete', label: 'Delete', danger: true }],
    });
    if (ok !== 'delete') return;
    const before = this.items;
    this.items = this.items.filter(i => i.id !== a.id);
    try {
      await this.extras.deleteAnnouncement(this.tripId, a.id);
    } catch (err) {
      this.items = before;
      this.toastr.error(messageFrom(err, 'Couldn\'t delete. Please try again.'));
    }
  }

  private focusComposer(): void {
    setTimeout(() => {
      const el = document.querySelector<HTMLTextAreaElement>('.ann-compose textarea');
      if (!el) return;
      el.focus();
      // Quick starts: put the cursor on the first blank.
      const blank = el.value.indexOf('…');
      if (blank >= 0) el.setSelectionRange(blank, blank + 1);
    }, 30);
  }

  // ── Reading ──

  parts(text: string): Part[] {
    const hit = this.partsCache.get(text);
    if (hit) return hit;
    const out: Part[] = [];
    let last = 0;
    for (const m of text.matchAll(TOKEN)) {
      const index = m.index ?? 0;
      if (index > last) out.push({ kind: 'text', text: text.slice(last, index) });
      const [whole, link, phone] = m;
      if (link) {
        const url = link.replace(/[).,;!?]+$/, '');
        out.push({ kind: 'link', text: url, href: /^https?:/i.test(url) ? url : `https://${url}` });
        if (link.length > url.length) out.push({ kind: 'text', text: link.slice(url.length) });
      } else if (phone) {
        out.push({ kind: 'phone', text: phone, href: `tel:${phone.replace(/[\s-]/g, '')}` });
      } else {
        out.push({ kind: 'time', text: whole });
      }
      last = index + whole.length;
    }
    if (last < text.length) out.push({ kind: 'text', text: text.slice(last) });
    this.partsCache.set(text, out);
    return out;
  }

  codes(text: string): string[] {
    const out: string[] = [];
    const add = (c: string) => { if (c && !out.includes(c)) out.push(c); };
    for (const m of text.matchAll(LABELLED_CODE)) add(m[1].toUpperCase());
    for (const m of text.matchAll(CODE)) add(m[0]);
    return out.slice(0, 3);
  }

  copy(code: string): void {
    navigator.clipboard?.writeText(code).then(() => {
      this.copied = code;
      setTimeout(() => { if (this.copied === code) this.copied = null; }, 1600);
    }).catch(() => this.toastr.error('Couldn\'t copy'));
  }

  firstName(a: Announcement): string {
    return (a.author?.name || 'The owner').trim().split(/\s+/)[0];
  }

  initial(a: Announcement): string {
    return (a.author?.name || '?').trim().charAt(0).toUpperCase();
  }

  /** "2h ago", "Mon", "3 Dec". */
  when(iso: string): string {
    const t = Date.parse(iso);
    if (!Number.isFinite(t)) return '';
    const mins = (Date.now() - t) / 60000;
    if (mins < 1) return 'just now';
    if (mins < 60) return `${Math.floor(mins)}m ago`;
    if (mins < 60 * 24) return `${Math.floor(mins / 60)}h ago`;
    const d = new Date(t);
    if (mins < 60 * 24 * 6) return d.toLocaleDateString('en-GB', { weekday: 'short' });
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  trackById(_: number, a: Announcement): string { return a.id; }
}
