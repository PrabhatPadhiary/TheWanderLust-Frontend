import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import {
  TripExtrasService, Poll, messageFrom,
  POLL_QUESTION_MAX, POLL_OPTION_MAX, POLL_MIN_OPTIONS, POLL_MAX_OPTIONS,
} from '../../../services/trip-extras.service';
import { TripPlaceDetailResponse } from '../../../services/trip.service';
import { DAY_SLOTS, dayLabel, tripDayKeys } from './trip-days';

export interface PollComposerData {
  tripId: string;
  fromDate: string | null;
  toDate: string | null;
  /** The trip's saved places: quick options. */
  places: TripPlaceDetailResponse[];
}

interface Draft { text: string; tripPlaceId?: string; }

type Group = 'food' | 'stays' | 'activities';
const groupOf = (c: string | null | undefined): Group => {
  const k = (c || '').toLowerCase();
  if (['food', 'restaurant', 'restaurants'].includes(k)) return 'food';
  if (['stay', 'stays', 'hotel', 'hotels'].includes(k)) return 'stays';
  return 'activities';
};

/** Ideas for an empty poll: the question, and which saved places fill the options. */
const IDEAS: { question: string; group: Group; slot?: string }[] = [
  { question: 'Where should we eat?', group: 'food', slot: 'evening' },
  { question: 'What should we do?', group: 'activities' },
  { question: 'Where should we stay?', group: 'stays' },
];

/**
 * Starting a poll, as in the app: a question, 2–6 options (typed, or the
 * trip's saved places), optionally a day and part of the day (so the winner
 * can go on the plan), and when voting closes.
 */
@Component({
  selector: 'app-poll-composer',
  templateUrl: './poll-composer.component.html',
  styleUrls: ['./poll-composer.component.scss'],
  standalone: false,
})
export class PollComposerComponent {
  readonly questionMax = POLL_QUESTION_MAX;
  readonly optionMax = POLL_OPTION_MAX;
  readonly maxOptions = POLL_MAX_OPTIONS;
  readonly ideas = IDEAS;
  readonly slots = DAY_SLOTS;
  readonly days: { key: string; label: string }[];
  readonly closeChoices: { key: string; label: string; at: () => string | null }[];

  question = '';
  options: Draft[] = [{ text: '' }, { text: '' }];
  day = '';
  slot = '';
  closeKey = 'none';
  saving = false;
  error = '';

  constructor(
    private ref: MatDialogRef<PollComposerComponent, Poll>,
    @Inject(MAT_DIALOG_DATA) public data: PollComposerData,
    private extras: TripExtrasService,
    private toastr: ToastrService,
  ) {
    this.days = tripDayKeys(data.fromDate, data.toDate).map(key => ({ key, label: dayLabel(key) }));
    this.closeChoices = this.makeCloseChoices();
  }

  private makeCloseChoices() {
    const now = new Date();
    const inHours = (h: number) => () => new Date(now.getTime() + h * 3600000).toISOString();
    const tonight = new Date(now);
    tonight.setHours(22, 0, 0, 0);
    const choices: { key: string; label: string; at: () => string | null }[] = [
      { key: 'none', label: 'When it\'s ended', at: () => null },
      { key: '1h', label: 'In 1 hour', at: inHours(1) },
      { key: '3h', label: 'In 3 hours', at: inHours(3) },
    ];
    if (tonight.getTime() - now.getTime() > 3.5 * 3600000) {
      choices.push({ key: 'tonight', label: 'Tonight, 10pm', at: () => tonight.toISOString() });
    }
    choices.push({ key: '24h', label: 'In 24 hours', at: inHours(24) });
    return choices;
  }

  // ── Options ──

  /** Saved places not already an option. */
  get placeChoices(): TripPlaceDetailResponse[] {
    const used = new Set(this.options.map(o => o.tripPlaceId).filter(Boolean));
    return this.data.places.filter(p => !used.has(p.id)).slice(0, 12);
  }

  get canAddOption(): boolean { return this.options.length < this.maxOptions; }

  addOption(): void {
    if (this.canAddOption) this.options = [...this.options, { text: '' }];
  }

  removeOption(i: number): void {
    this.options = this.options.length > POLL_MIN_OPTIONS
      ? this.options.filter((_, j) => j !== i)
      : this.options.map((o, j) => j === i ? { text: '' } : o);
  }

  /** A saved place fills the first empty option, or a new one. */
  addPlace(p: TripPlaceDetailResponse): void {
    const empty = this.options.findIndex(o => !o.text.trim() && !o.tripPlaceId);
    const filled: Draft = { text: p.placeName.slice(0, this.optionMax), tripPlaceId: p.id };
    if (empty >= 0) this.options = this.options.map((o, j) => j === empty ? filled : o);
    else if (this.canAddOption) this.options = [...this.options, filled];
  }

  /** Typing over a saved place's name makes it a plain option. */
  edited(i: number): void {
    const o = this.options[i];
    if (o.tripPlaceId) {
      const place = this.data.places.find(p => p.id === o.tripPlaceId);
      if (!place || place.placeName !== o.text) o.tripPlaceId = undefined;
    }
  }

  useIdea(idea: typeof IDEAS[number]): void {
    this.question = idea.question;
    if (idea.slot) this.slot = idea.slot;
    const picks = this.data.places.filter(p => groupOf(p.category) === idea.group).slice(0, 4);
    if (picks.length >= POLL_MIN_OPTIONS) {
      this.options = picks.map(p => ({ text: p.placeName.slice(0, this.optionMax), tripPlaceId: p.id }));
    }
  }

  trackByIndex(i: number): number { return i; }

  // ── Saving ──

  private get filled(): Draft[] { return this.options.filter(o => o.text.trim()); }

  get problem(): string {
    if (!this.question.trim()) return 'Ask a question';
    const texts = this.filled.map(o => o.text.trim().toLowerCase());
    if (texts.length < POLL_MIN_OPTIONS) return `Add at least ${POLL_MIN_OPTIONS} options`;
    if (new Set(texts).size !== texts.length) return 'Two options are the same';
    return '';
  }

  async save(): Promise<void> {
    if (this.problem || this.saving) return;
    this.saving = true;
    this.error = '';
    try {
      const poll = await this.extras.createPoll(this.data.tripId, {
        question: this.question.trim(),
        options: this.filled.map(o => o.tripPlaceId ? { tripPlaceId: o.tripPlaceId, text: o.text.trim() } : { text: o.text.trim() }),
        scheduledDate: this.day || null,
        slot: this.slot || null,
        closesAt: this.closeChoices.find(c => c.key === this.closeKey)?.at() ?? null,
      });
      this.toastr.success('Poll started. Everyone can vote now.');
      this.ref.close(poll);
    } catch (err) {
      this.error = messageFrom(err, 'Couldn\'t start the poll. Please try again.');
      this.saving = false;
    }
  }

  cancel(): void { this.ref.close(); }
}
