import { Component, Inject, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { MatCalendarCellClassFunction } from '@angular/material/datepicker';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged, filter, switchMap } from 'rxjs/operators';
import { suggestionKeys } from '../../../../utils/suggestion-keys';
import { PlaceLookupService } from '../../../../services/place-lookup.service';

export interface AddDestinationDialogData {
  editMode: boolean;
  lockDestination?: boolean; // If true, don't allow changing the destination itself
  name?: string;
  startDate?: Date | null;
  endDate?: Date | null;
  fromDate?: string | null;
  toDate?: string | null;
  lastDestEndDate?: string | null;
  existingDestinations?: { name: string; startDate: string | null; endDate: string | null }[];
}

export interface AddDestinationDialogResult {
  prediction: any;
  startDate: Date | null;
  endDate: Date | null;
}

@Component({
  selector: 'app-add-destination-dialog',
  templateUrl: './add-destination-dialog.component.html',
  styleUrls: ['./add-destination-dialog.component.scss'],
  standalone: false
})
export class AddDestinationDialogComponent {
  destSearchQuery = '';
  destSearchPredictions: any[] = [];
  destSearchShowDropdown = false;
  activeIndex = -1;
  selectedDestPrediction: any = null;
  addDestStart: Date | null = null;
  addDestEnd: Date | null = null;

  private destSearchSubject = new Subject<string>();
  private readonly placeLookup = inject(PlaceLookupService);
  private initialized = false;

  get fromDateObj(): Date | null {
    return this.data.fromDate ? new Date(this.data.fromDate) : null;
  }
  get toDateObj(): Date | null {
    return this.data.toDate ? new Date(this.data.toDate) : null;
  }

  constructor(
    public dialogRef: MatDialogRef<AddDestinationDialogComponent>,
    @Inject(MAT_DIALOG_DATA) public data: AddDestinationDialogData
  ) {
    if (data.editMode && data.name) {
      this.destSearchQuery = data.name;
      this.selectedDestPrediction = { structured_formatting: { main_text: data.name, secondary_text: '' } };
    }
    // Pre-fill start date: if lastDestEndDate provided, use next day
    if (!data.editMode && data.lastDestEndDate) {
      const nextDay = new Date(data.lastDestEndDate);
      nextDay.setDate(nextDay.getDate() + 1);
      this.addDestStart = nextDay;
    } else {
      this.addDestStart = data.startDate || null;
    }
    this.addDestEnd = data.endDate || null;
    this.initAutocomplete();
  }

  get minStartDate(): Date | null {
    // For adding new destinations: min = last destination's end date + 1 day
    // For editing: no min constraint (allow any date)
    if (this.data.editMode) return null;
    if (this.data.lastDestEndDate) {
      const nextDay = new Date(this.data.lastDestEndDate);
      nextDay.setDate(nextDay.getDate() + 1);
      return nextDay;
    }
    return null;
  }

  private initAutocomplete(): void {
    if (this.initialized) return;
    this.initialized = true;

    this.destSearchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged(),
      filter(v => v.length >= 2),
      switchMap(value => this.placeLookup.predictions(value))
    ).subscribe(predictions => {
      const allowed = ['locality', 'administrative_area_level_1', 'country'];
      this.destSearchPredictions = predictions.filter(p => p.types.some(t => allowed.includes(t)));
      this.destSearchShowDropdown = this.destSearchPredictions.length > 0;
      this.activeIndex = -1;
    });
  }

  onSearchInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.destSearchQuery = value;
    this.selectedDestPrediction = null;
    this.activeIndex = -1;
    if (value.length < 2) {
      this.destSearchPredictions = [];
      this.destSearchShowDropdown = false;
      return;
    }
    this.destSearchSubject.next(value);
  }

  selectPrediction(prediction: any): void {
    this.selectedDestPrediction = prediction;
    this.destSearchQuery = prediction.structured_formatting.main_text;
    this.destSearchPredictions = [];
    this.destSearchShowDropdown = false;

    // Where it is, for the map. The photo is a link to our proxy, found again
    // by place id (Google's photos aren't stored).
    this.placeLookup.place(prediction.place_id).subscribe(place => {
      if (place && this.selectedDestPrediction?.place_id === prediction.place_id) {
        this.selectedDestPrediction = {
          ...prediction,
          latitude: place.lat,
          longitude: place.lng,
          photoUrl: this.placeLookup.photoUrl(prediction.place_id)
        };
      }
    });
  }

  onSearchKeydown(e: KeyboardEvent): void {
    this.activeIndex = suggestionKeys(e, this.activeIndex, this.destSearchPredictions.length, {
      pick: i => this.selectPrediction(this.destSearchPredictions[i]),
      close: () => { this.destSearchShowDropdown = false; },
      open: () => { this.destSearchShowDropdown = true; },
      isOpen: this.destSearchShowDropdown,
    });
  }

  onBlur(): void {
    setTimeout(() => { this.destSearchShowDropdown = false; }, 200);
  }

  confirm(): void {
    if (!this.selectedDestPrediction) return;
    this.dialogRef.close({
      prediction: this.selectedDestPrediction,
      startDate: this.addDestStart,
      endDate: this.addDestEnd
    } as AddDestinationDialogResult);
  }

  cancel(): void {
    this.dialogRef.close(null);
  }

  // Highlight existing destination date ranges in the calendar
  dateClassFn: MatCalendarCellClassFunction<Date> = (cellDate, view) => {
    if (view !== 'month') return '';
    if (!this.data.existingDestinations?.length) return '';

    const time = cellDate.getTime();
    const classes: string[] = [];

    for (let i = 0; i < this.data.existingDestinations.length; i++) {
      const dest = this.data.existingDestinations[i];
      if (!dest.startDate || !dest.endDate) continue;

      const start = new Date(dest.startDate);
      start.setHours(0, 0, 0, 0);
      const end = new Date(dest.endDate);
      end.setHours(0, 0, 0, 0);

      const cellDay = new Date(cellDate);
      cellDay.setHours(0, 0, 0, 0);
      const cellTime = cellDay.getTime();

      if (cellTime >= start.getTime() && cellTime <= end.getTime()) {
        const colorIdx = i % 5;
        classes.push(`dest-range-${colorIdx}`);

        if (cellTime === start.getTime()) {
          classes.push('dest-range-start');
        } else if (cellTime === end.getTime()) {
          classes.push('dest-range-end');
        } else {
          classes.push('dest-range-mid');
        }
      }
    }

    return classes.join(' ');
  };
}
