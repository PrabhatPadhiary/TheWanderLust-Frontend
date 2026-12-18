import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { TripExtrasService, messageFrom } from '../../../services/trip-extras.service';

export interface DuplicateTripData {
  tripId: string;
  tripName: string;
  fromDate: string | null;
  toDate: string | null;
}

/** Closes with the new trip's id. */
export type DuplicateTripResult = { id: string; name: string } | undefined;

const DAY = 86400000;
const keyOf = (iso: string | null) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null);

/**
 * "Use this plan again", as in the app: a copy of the trip you own, with its
 * stops, saved places and checklist (unticked). Pick a new start and the day
 * plans move to the new dates; without one the copy has no dates (and so no
 * day plans). Expenses and people stay with the original.
 */
@Component({
  selector: 'app-duplicate-trip',
  templateUrl: './duplicate-trip.component.html',
  styleUrls: ['./duplicate-trip.component.scss'],
  standalone: false,
})
export class DuplicateTripComponent {
  name: string;
  start = '';
  saving = false;
  error = '';
  readonly dated: boolean;
  readonly length: number;
  readonly today = new Date().toISOString().slice(0, 10);

  constructor(
    private ref: MatDialogRef<DuplicateTripComponent, DuplicateTripResult>,
    @Inject(MAT_DIALOG_DATA) public data: DuplicateTripData,
    private extras: TripExtrasService,
  ) {
    this.name = `${data.tripName} (copy)`.slice(0, 120);
    const a = keyOf(data.fromDate);
    const b = keyOf(data.toDate) || a;
    this.dated = !!a;
    this.length = a && b ? Math.round((Date.parse(b) - Date.parse(a)) / DAY) + 1 : 0;
  }

  /** "Sat 14 Mar – Thu 19 Mar 2026", or the prompt. */
  get rangeText(): string {
    if (!this.start) return `Pick a start day · ${this.length || 1} ${this.length === 1 ? 'day' : 'days'}, like before`;
    const s = Date.parse(`${this.start}T00:00:00Z`);
    const e = s + Math.max(0, this.length - 1) * DAY;
    const f = (t: number, year: boolean) => new Date(t).toLocaleDateString('en-GB',
      { weekday: 'short', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
    return this.length > 1 ? `${f(s, false)} – ${f(e, true)}` : f(s, true);
  }

  async save(): Promise<void> {
    if (this.saving || !this.name.trim()) return;
    this.saving = true;
    this.error = '';
    try {
      const created = await this.extras.duplicateTrip(this.data.tripId, this.name.trim(), this.start || null);
      this.ref.close(created);
    } catch (err) {
      this.error = messageFrom(err, 'Couldn\'t copy the trip. Please try again.');
      this.saving = false;
    }
  }

  close(): void { this.ref.close(); }
}
