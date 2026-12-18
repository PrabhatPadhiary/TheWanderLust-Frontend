import { Component, Inject } from '@angular/core';
import { MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { TripMemberResponse, TripService, CreateTripExpenseDto, UpdateTripExpenseDto, TripExpenseResponse, SplitMode, SplitValue } from '../../../../services/trip.service';
import { BudgetExpense } from '../budget-tab.component';
import { AuthService } from '../../../../services/auth.service';
import { messageFrom } from '../../../../services/trip-extras.service';

/** "1,250.50" → 1250.5; empty or junk → 0. */
const splitNumber = (text: string | number | null | undefined) => {
  const n = Number(String(text ?? '').replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** Even parts to the cent, the leftover going to the first ones (as the app does). */
function evenParts(total: number, ids: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  if (!ids.length || !(total > 0)) return out;
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / ids.length);
  let extra = cents - base * ids.length;
  ids.forEach(id => { out[id] = (base + (extra-- > 0 ? 1 : 0)) / 100; });
  return out;
}

export interface AddExpenseModalData {
  members: TripMemberResponse[];
  expense?: BudgetExpense; // present when editing
  currency: string;
  fromDate: string | null;
  tripId: string;
}

export interface AddExpenseModalResult {
  title: string;
  category: BudgetExpense['category'];
  amount: number;
  date: string;
  paidByMemberId: string;
  paidByName: string;
  notes: string;
}

@Component({
  selector: 'app-add-expense-modal',
  templateUrl: './add-expense-modal.component.html',
  styleUrls: ['./add-expense-modal.component.scss'],
  standalone: false
})
export class AddExpenseModalComponent {
  title: string = '';
  category: BudgetExpense['category'] = 'other';
  amount: number | null = null;
  dateObj: Date | null = null;
  paidByMemberId: string = '';
  notes: string = '';
  memberDropdownOpen = false;
  saving = false;
  error = '';

  // ── Splitting (groups only): equally between some, or by amount / % ──
  readonly splitModes: { key: SplitMode; label: string }[] = [
    { key: 'equal', label: 'Equally' }, { key: 'amount', label: 'By amount' }, { key: 'percent', label: 'By %' },
  ];
  splitMode: SplitMode = 'equal';
  /** Ticked people, for Equally. */
  splitWith = new Set<string>();
  /** Typed values per person, for By amount / By %; empty = not part of it. */
  splitValues: Record<string, string> = {};
  /** Untouched on an edit: the split is left as it is on the server. */
  private splitTouched = false;

  readonly categories: BudgetExpense['category'][] = ['stay', 'food', 'activity', 'transport', 'other'];

  readonly categoryLabels: Record<BudgetExpense['category'], string> = {
    stay: 'Stays', food: 'Food', activity: 'Activities', transport: 'Transport', other: 'Other'
  };

  readonly categoryColors: Record<BudgetExpense['category'], string> = {
    stay: '#6089B0', food: '#C8352B', activity: '#3E8E63', transport: '#C94016', other: '#6890B5'
  };

  readonly categoryEmoji: Record<BudgetExpense['category'], string> = {
    stay: '🏨', food: '🍽️', activity: '🎯', transport: '🚗', other: '💳'
  };

  get isEditing(): boolean {
    return !!this.data.expense;
  }

  constructor(
    public dialogRef: MatDialogRef<AddExpenseModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: AddExpenseModalData,
    private tripService: TripService,
    private auth: AuthService,
  ) {
    const everyone = data.members.map(m => m.userId);
    this.splitWith = new Set(everyone);
    this.dateObj = data.fromDate ? new Date(data.fromDate) : new Date();

    if (data.expense) {
      this.title = data.expense.title;
      this.category = data.expense.category;
      this.amount = data.expense.amount;
      this.dateObj = data.expense.date ? new Date(data.expense.date) : new Date();
      this.paidByMemberId = data.expense.paidByMemberId ?? '';
      this.notes = data.expense.notes ?? '';
      const e = data.expense;
      if ((e.splitMode === 'amount' || e.splitMode === 'percent') && e.splitValues?.length) {
        this.splitMode = e.splitMode;
        for (const v of e.splitValues) this.splitValues[v.userId] = String(v.value);
      } else if (e.splitWith?.length) {
        this.splitWith = new Set(e.splitWith.filter(id => everyone.includes(id)));
      }
    }

    // Paid by: you, when you're on the trip; else the first member.
    const me = this.auth.currentUser?.id;
    if (!this.paidByMemberId && data.members.length > 0) {
      this.paidByMemberId = data.members.some(m => m.userId === me) ? me! : data.members[0].userId;
    }
  }

  get canSplit(): boolean { return this.data.members.length > 1; }

  setSplitMode(mode: SplitMode): void {
    if (mode === this.splitMode) return;
    // Start the new mode from an even split between the people in it now.
    const ids = this.includedIds();
    this.splitMode = mode;
    this.splitTouched = true;
    if (mode === 'equal') {
      this.splitWith = new Set(ids.length ? ids : this.data.members.map(m => m.userId));
    } else {
      const parts = evenParts(mode === 'percent' ? 100 : (this.amount || 0), ids);
      this.splitValues = {};
      for (const id of ids) this.splitValues[id] = parts[id] ? String(parts[id]) : '';
    }
  }

  toggleSplitPerson(id: string): void {
    this.splitTouched = true;
    const next = new Set(this.splitWith);
    next.has(id) ? next.delete(id) : next.add(id);
    this.splitWith = next;
  }

  setSplitValue(id: string, value: string): void {
    this.splitTouched = true;
    this.splitValues = { ...this.splitValues, [id]: value };
  }

  includedIds(): string[] {
    const ids = this.data.members.map(m => m.userId);
    return this.splitMode === 'equal'
      ? ids.filter(id => this.splitWith.has(id))
      : ids.filter(id => splitNumber(this.splitValues[id]) > 0);
  }

  private get splitTarget(): number { return this.splitMode === 'percent' ? 100 : (this.amount || 0); }

  /** What's still to give out in By amount / By %. */
  get splitLeft(): number {
    const sum = this.data.members.reduce((s, m) => s + splitNumber(this.splitValues[m.userId]), 0);
    return Math.round((this.splitTarget - sum) * 100) / 100;
  }

  /** The people with an empty box share what's left evenly. */
  get canSplitRest(): boolean {
    return this.splitLeft > 0.005 && this.data.members.some(m => !splitNumber(this.splitValues[m.userId]));
  }

  splitRestEvenly(): void {
    const empty = this.data.members.map(m => m.userId).filter(id => !splitNumber(this.splitValues[id]));
    const parts = evenParts(this.splitLeft, empty);
    const next = { ...this.splitValues };
    for (const id of empty) next[id] = String(parts[id]);
    this.splitValues = next;
    this.splitTouched = true;
  }

  /** The line under the list: "₹400 each", "₹250 left", "₹50 too much". */
  get splitStatus(): { text: string; tone: 'ok' | 'warn' | 'muted' } {
    const c = this.data.currency;
    const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
    if (this.splitMode === 'equal') {
      const n = this.includedIds().length;
      if (!n) return { text: 'Pick at least one person', tone: 'warn' };
      if (!(this.amount && this.amount > 0)) return { text: `${n} ${n === 1 ? 'person' : 'people'}`, tone: 'muted' };
      return { text: `${c}${fmt(Math.round((this.amount / n) * 100) / 100)} each · ${n} of ${this.data.members.length}`, tone: 'muted' };
    }
    const left = this.splitLeft;
    const unit = (n: number) => this.splitMode === 'percent' ? `${fmt(n)}%` : `${c}${fmt(n)}`;
    if (this.splitMode === 'amount' && !(this.amount && this.amount > 0)) return { text: 'Enter the amount first', tone: 'muted' };
    if (Math.abs(left) < 0.01) return { text: this.splitMode === 'percent' ? 'Adds up to 100%' : `Adds up to ${c}${fmt(this.amount || 0)}`, tone: 'ok' };
    return left > 0 ? { text: `${unit(left)} left to split`, tone: 'warn' } : { text: `${unit(-left)} too much`, tone: 'warn' };
  }

  /** Why the split can't be saved yet, or null. */
  get splitProblem(): string | null {
    if (!this.canSplit || !this.splitDirty) return null;
    if (!this.includedIds().length) return 'Pick at least one person to split it with.';
    if (this.splitMode !== 'equal' && Math.abs(this.splitLeft) >= 0.01) return this.splitStatus.text;
    return null;
  }

  /** New, changed, or an amount split whose total changed (the amounts must follow). */
  private get splitDirty(): boolean {
    if (!this.isEditing || this.splitTouched) return true;
    return this.splitMode === 'amount' && this.amount !== this.data.expense!.amount;
  }

  /** The split fields to send; none when the split is left as it was. */
  private splitDto(): Pick<CreateTripExpenseDto, 'splitWith' | 'splitMode' | 'splitValues'> {
    if (!this.canSplit || !this.splitDirty) return {};
    const ids = this.includedIds();
    if (this.splitMode === 'equal') {
      // Everyone ticked on a new expense: leave it as "everyone" (the default).
      if (!this.isEditing && ids.length === this.data.members.length) return {};
      return { splitMode: 'equal', splitWith: ids };
    }
    const values: SplitValue[] = ids.map(id => ({ userId: id, value: Math.round(splitNumber(this.splitValues[id]) * 100) / 100 }));
    return { splitMode: this.splitMode, splitWith: ids, splitValues: values };
  }

  getMemberInitial(name: string): string {
    return name?.charAt(0).toUpperCase() ?? '?';
  }

  getSelectedMemberName(): string {
    const m = this.data.members.find(m => m.userId === this.paidByMemberId);
    return m?.name ?? '';
  }

  get isValid(): boolean {
    return !!this.title.trim() && !!this.amount && this.amount > 0 && !!this.paidByMemberId && !this.splitProblem;
  }

  save(): void {
    if (!this.isValid || this.saving) return;
    this.saving = true;
    this.error = '';
    const member = this.data.members.find(m => m.userId === this.paidByMemberId);
    const fmt = (d: Date | null) => {
      if (!d) d = new Date();
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    if (this.isEditing) {
      const dto: UpdateTripExpenseDto = {
        title: this.title.trim(),
        amount: this.amount!,
        category: this.category,
        date: fmt(this.dateObj),
        paidByMemberId: this.paidByMemberId,
        paidByName: member?.name ?? '',
        notes: this.notes.trim(),
        ...this.splitDto(),
      };
      this.tripService.updateExpense(this.data.tripId, this.data.expense!.id, dto).subscribe({
        next: (res) => {
          this.saving = false;
          this.dialogRef.close({ expense: res, action: 'updated' });
        },
        error: (err) => {
          this.saving = false;
          this.error = messageFrom(err, 'Couldn\'t save the expense. Please try again.');
        }
      });
    } else {
      const dto: CreateTripExpenseDto = {
        title: this.title.trim(),
        amount: this.amount!,
        category: this.category,
        date: fmt(this.dateObj),
        paidByMemberId: this.paidByMemberId,
        paidByName: member?.name ?? '',
        notes: this.notes.trim(),
        ...this.splitDto(),
      };
      this.tripService.addExpense(this.data.tripId, dto).subscribe({
        next: (res) => {
          this.saving = false;
          this.dialogRef.close({ expense: res, action: 'added' });
        },
        error: (err) => {
          this.saving = false;
          this.error = messageFrom(err, 'Couldn\'t save the expense. Please try again.');
        }
      });
    }
  }

  cancel(): void {
    this.dialogRef.close();
  }
}
