import { AfterViewInit, Component, ElementRef, Inject, OnDestroy } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Subscription } from 'rxjs';
import { TripPlaceDetailResponse } from '../../../services/trip.service';
import { TripExtrasService, SavedStay, StayBody, messageFrom } from '../../../services/trip-extras.service';
import { DestinationService, RegionResult } from '../../../services/destination.service';
import { StoryActionsService } from '../../../services/story-actions.service';
import { tripDayKeys, dayLabel } from '../polls-card/trip-days';
import { StopLike, addDays, nightsOf, stopForDay } from './stays';

export interface StayEditorData {
  tripId: string;
  /** The stay to edit; none to add one made by hand. */
  stay?: TripPlaceDetailResponse | null;
  /** Its stop (or, for a new stay, the stop to put it on when no night says otherwise). */
  destinationId?: string | null;
  destinations: StopLike[];
  fromDate: string | null;
  toDate: string | null;
  canEdit: boolean;
  /** "Where are you staying tonight?": start with this one night picked. */
  night?: string | null;
}

export type StayEditorResult =
  | { saved: SavedStay; destinationId: string }
  | { removed: string }
  | undefined;

/**
 * A stay, as in the app's stay sheet: a name (stays made by hand), its
 * nights (check-in and check-out days, picked as day chips), and for stays
 * made by hand an address for the map. A booking link and code it already
 * has are kept and shown. Viewers just see it.
 */
@Component({
  selector: 'app-stay-editor',
  templateUrl: './stay-editor.component.html',
  styleUrls: ['./stay-editor.component.scss'],
  standalone: false,
})
export class StayEditorComponent implements AfterViewInit, OnDestroy {
  readonly isNew: boolean;
  readonly isCustom: boolean;
  readonly readOnly: boolean;
  readonly days: string[];

  name = '';
  checkIn: string | null = null;
  checkOut: string | null = null;
  placeId = '';
  placeLabel = '';
  /** The booking link: kept from the stay, or pasted into the name. */
  bookingUrl: string | null = null;

  addressOpen = false;
  query = '';
  results: RegionResult[] = [];
  searching = false;
  private searchTimer: any;
  private searchSub?: Subscription;

  saving = false;
  error = '';

  readonly dayLabel = dayLabel;

  constructor(
    private ref: MatDialogRef<StayEditorComponent, StayEditorResult>,
    @Inject(MAT_DIALOG_DATA) public data: StayEditorData,
    private extras: TripExtrasService,
    private places: DestinationService,
    private actions: StoryActionsService,
    private host: ElementRef<HTMLElement>,
  ) {
    const s = data.stay;
    this.isNew = !s;
    this.isCustom = !s || !!s.isCustom;
    this.readOnly = !data.canEdit;
    this.days = tripDayKeys(data.fromDate, data.toDate);
    if (s) {
      this.name = s.placeName || '';
      this.placeId = s.isCustom ? (s.placeId || '') : '';
      this.placeLabel = this.placeId ? 'Address saved' : '';
      this.bookingUrl = s.bookingUrl || null;
      const n = nightsOf(s);
      if (n) { this.checkIn = n.from; this.checkOut = n.to; }
    }
    if (data.night) {
      this.checkIn = data.night;
      this.checkOut = addDays(data.night, 1);
    }
  }

  /** The picked days in view (a late check-in sits off the right edge). */
  ngAfterViewInit(): void {
    setTimeout(() => this.host.nativeElement.querySelectorAll<HTMLElement>('.se-day.on').forEach(chip => {
      const row = chip.parentElement!;
      row.scrollLeft = chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
    }));
  }

  ngOnDestroy(): void {
    clearTimeout(this.searchTimer);
    this.searchSub?.unsubscribe();
  }

  get title(): string {
    if (this.isNew) return 'Add a stay';
    return this.isCustom && !this.readOnly ? 'Your stay' : (this.data.stay?.placeName || 'Stay');
  }

  get nights(): number {
    if (!this.checkIn || !this.checkOut) return 0;
    return Math.round((Date.parse(this.checkOut) - Date.parse(this.checkIn)) / 86400000);
  }

  get nightsLine(): string {
    if (!this.nights) return 'No nights set';
    return `${this.nights} ${this.nights === 1 ? 'night' : 'nights'} · ${dayLabel(this.checkIn!)} → ${dayLabel(this.checkOut!)}`;
  }

  /** "Day 3", or "After trip" for the day after it ends. */
  dayTag(key: string): string {
    const i = this.days.indexOf(key);
    return i >= 0 ? `Day ${i + 1}` : 'After trip';
  }

  /** Check-in: any trip day but the last (no night left after it). */
  get checkInDays(): string[] {
    return this.days.length > 1 ? this.days.slice(0, -1) : this.days;
  }

  /** Check-out: the day after check-in, up to the day after the trip. */
  get checkOutDays(): string[] {
    if (!this.checkIn || !this.days.length) return [];
    const out: string[] = [];
    const last = this.days[this.days.length - 1];
    const end = last > this.checkIn ? last : addDays(this.checkIn, 1);
    for (let d = addDays(this.checkIn, 1); d <= end && out.length < 90; d = addDays(d, 1)) out.push(d);
    return out;
  }

  pickCheckIn(day: string): void {
    this.checkIn = day;
    if (!this.checkOut || this.checkOut <= day) this.checkOut = addDays(day, 1);
  }

  clearNights(): void {
    this.checkIn = null;
    this.checkOut = null;
  }

  /** A pasted booking link becomes the booking, with a name to start from. */
  nameChanged(text: string): void {
    const link = text.trim();
    if (/^https?:\/\/\S+$/i.test(link)) {
      this.bookingUrl = link;
      this.name = /airbnb\./i.test(link) ? 'Airbnb stay' : /booking\.com/i.test(link) ? 'Booking.com stay' : '';
      return;
    }
    this.name = text;
  }

  get bookingLinkOk(): boolean { return !!this.bookingUrl && /^https?:\/\/\S+$/i.test(this.bookingUrl); }

  // ── Address (stays made by hand) ──

  private get stopId(): string | null {
    if (this.isNew && this.checkIn) {
      const byNight = stopForDay(this.checkIn, this.data.destinations);
      if (byNight?.id) return byNight.id;
    }
    return this.data.destinationId || this.data.destinations.find(d => d.id)?.id || null;
  }

  queryChanged(q: string): void {
    this.query = q;
    clearTimeout(this.searchTimer);
    this.searchSub?.unsubscribe();
    const text = q.trim();
    if (text.length < 3) { this.results = []; this.searching = false; return; }
    this.searching = true;
    this.searchTimer = setTimeout(() => {
      const stop = this.data.destinations.find(d => d.id === this.stopId);
      const near = stop && Number.isFinite(stop.latitude) && Number.isFinite(stop.longitude)
        ? { lat: stop.latitude!, lng: stop.longitude!, radius: 80000 } : undefined;
      this.searchSub = this.places.searchAnyPlace(text, near).subscribe({
        next: list => { this.results = (list || []).slice(0, 5); this.searching = false; },
        error: () => { this.results = []; this.searching = false; },
      });
    }, 400);
  }

  pickAddress(r: RegionResult): void {
    this.placeId = r.placeId;
    this.placeLabel = [r.name, r.secondary].filter(Boolean).join(', ');
    this.query = '';
    this.results = [];
    this.addressOpen = false;
  }

  changeAddress(): void {
    this.placeId = '';
    this.placeLabel = '';
    this.addressOpen = true;
  }

  // ── Saving ──

  async save(): Promise<void> {
    if (this.saving || this.readOnly) return;
    if (this.isCustom && !this.name.trim()) { this.error = 'Give the stay a name, like "Airbnb in Shibuya".'; return; }
    const s = this.data.stay;
    const hasNights = !!(this.checkIn && this.checkOut);
    const body: StayBody = {
      placeName: this.name.trim(),
      placeId: this.isCustom ? this.placeId : (s?.placeId || null),
      checkIn: hasNights ? this.checkIn : null,
      checkOut: hasNights ? this.checkOut : null,
      checkInTime: hasNights ? (s?.checkInTime || null) : null,
      checkOutTime: hasNights ? (s?.checkOutTime || null) : null,
      bookingUrl: this.bookingUrl,
      confirmationCode: s?.confirmationCode || null,
      notes: s?.notes || null,
    };
    const stopId = this.stopId;
    if (this.isNew && !stopId) { this.error = 'Add a stop to the trip first.'; return; }
    this.saving = true;
    this.error = '';
    try {
      const saved = this.isNew
        ? await this.extras.addCustomStay(this.data.tripId, stopId!, body)
        : await this.extras.updateStay(s!.id, body);
      this.ref.close({ saved, destinationId: saved.destinationId || stopId! });
    } catch (err) {
      this.error = messageFrom(err, 'Couldn\'t save the stay. Please try again.');
      this.saving = false;
    }
  }

  async remove(): Promise<void> {
    const s = this.data.stay;
    if (!s || this.saving) return;
    const ok = await this.actions.choose({
      title: 'Remove this stay?',
      message: `${s.placeName} comes off the trip, with its check-in and check-out in the plan.`,
      options: [{ key: 'remove', label: 'Remove stay', danger: true }],
    });
    if (ok !== 'remove') return;
    this.saving = true;
    try {
      await this.extras.removeTripPlace(s.id);
      this.ref.close({ removed: s.id });
    } catch (err) {
      this.error = messageFrom(err, 'Couldn\'t remove it. Please try again.');
      this.saving = false;
    }
  }

  close(): void { this.ref.close(); }
}
