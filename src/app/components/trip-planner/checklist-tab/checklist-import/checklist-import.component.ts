import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { TripService, ChecklistItemResponse } from '../../../../services/trip.service';
import { TripExtrasService, OtherTripChecklistItem, messageFrom } from '../../../../services/trip-extras.service';

export interface ChecklistImportData {
  tripId: string;
  /** Titles already on this checklist (skipped). */
  existing: string[];
}

interface Group { tripName: string; items: OtherTripChecklistItem[]; }

/**
 * Copy checklist items from your other trips: what you've had before, by
 * trip, tick the ones you want. Items already on this list are left out.
 */
@Component({
  selector: 'app-checklist-import',
  templateUrl: './checklist-import.component.html',
  styleUrls: ['./checklist-import.component.scss'],
  standalone: false,
})
export class ChecklistImportComponent implements OnInit {
  groups: Group[] = [];
  picked = new Set<string>();
  loading = true;
  saving = false;
  progress = 0;
  error = '';
  query = '';

  private readonly have: Set<string>;

  constructor(
    private ref: MatDialogRef<ChecklistImportComponent, ChecklistItemResponse[]>,
    @Inject(MAT_DIALOG_DATA) public data: ChecklistImportData,
    private extras: TripExtrasService,
    private trips: TripService,
  ) {
    this.have = new Set(data.existing.map(t => t.trim().toLowerCase()));
  }

  ngOnInit(): void {
    this.extras.checklistFromOtherTrips(this.data.tripId)
      .then(list => {
        const byTrip = new Map<string, OtherTripChecklistItem[]>();
        for (const it of list) {
          if (this.have.has(it.title.trim().toLowerCase())) continue;
          const k = it.tripName || 'Another trip';
          if (!byTrip.has(k)) byTrip.set(k, []);
          byTrip.get(k)!.push(it);
        }
        this.groups = [...byTrip].map(([tripName, items]) => ({ tripName, items }));
      })
      .catch(err => { this.error = messageFrom(err, 'Couldn\'t load your other trips. Please try again.'); })
      .finally(() => { this.loading = false; });
  }

  /** Groups with what matches the search. */
  get shown(): Group[] {
    const q = this.query.trim().toLowerCase();
    if (!q) return this.groups;
    return this.groups
      .map(g => ({ ...g, items: g.items.filter(i => i.title.toLowerCase().includes(q)) }))
      .filter(g => g.items.length);
  }

  toggle(title: string): void {
    const next = new Set(this.picked);
    next.has(title) ? next.delete(title) : next.add(title);
    this.picked = next;
  }

  allPicked(g: Group): boolean { return g.items.every(i => this.picked.has(i.title)); }

  toggleGroup(g: Group): void {
    const next = new Set(this.picked);
    const on = !this.allPicked(g);
    g.items.forEach(i => on ? next.add(i.title) : next.delete(i.title));
    this.picked = next;
  }

  async add(): Promise<void> {
    if (this.saving || !this.picked.size) return;
    this.saving = true;
    this.error = '';
    this.progress = 0;
    const all = this.groups.flatMap(g => g.items);
    const chosen = [...this.picked].map(t => all.find(i => i.title === t)!).filter(Boolean);
    const added: ChecklistItemResponse[] = [];
    for (const it of chosen) {
      try {
        added.push(await firstValueFrom(this.trips.addChecklistItem(this.data.tripId, { title: it.title, category: it.category || 'other' })));
        this.progress = added.length;
      } catch (err) {
        this.error = messageFrom(err, `Added ${added.length} of ${chosen.length}. The rest didn't go through; please try again.`);
        break;
      }
    }
    if (!this.error) { this.ref.close([...this.addedSoFar, ...added]); return; }
    // Keep what went in; leave the rest ticked to try again.
    const done = new Set(added.map(a => a.title));
    this.picked = new Set([...this.picked].filter(t => !done.has(t)));
    this.groups = this.groups.map(g => ({ ...g, items: g.items.filter(i => !done.has(i.title)) })).filter(g => g.items.length);
    this.saving = false;
    this.addedSoFar.push(...added);
  }

  private addedSoFar: ChecklistItemResponse[] = [];

  close(): void { this.ref.close(this.addedSoFar); }
}
