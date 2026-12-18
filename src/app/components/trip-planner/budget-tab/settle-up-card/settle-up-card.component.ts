import { Component, Input, OnChanges, OnDestroy, SimpleChanges } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import {
  TripExtrasService, Balances, BalancePerson, BalanceTransfer, Settlement, messageFrom,
  isRupee, isValidUpiId, upiPayLink,
} from '../../../../services/trip-extras.service';
import { AuthService } from '../../../../services/auth.service';
import { StoryActionsService } from '../../../../services/story-actions.service';

/**
 * Settle up, on the Budget tab, as in the app: who owes whom after every
 * expense (splits included) and every repayment, worked out by the server.
 *  - Your figure first: owed, owe, or all square, with what you paid and
 *    your share.
 *  - The fewest payments that square everyone. Either person in one (or the
 *    owner) marks it paid; on a phone, the payer can Pay with UPI. The site
 *    can't see whether a UPI payment went through, so afterwards it always
 *    asks, and only "Yes" records it.
 *  - Repayments so far, each undoable by those involved or the owner.
 *  - Friends owe you and you've no UPI ID: add it right here.
 */
@Component({
  selector: 'app-settle-up-card',
  templateUrl: './settle-up-card.component.html',
  styleUrls: ['./settle-up-card.component.scss'],
  standalone: false,
})
export class SettleUpCardComponent implements OnChanges, OnDestroy {
  @Input() tripId = '';
  @Input() tripName = '';
  @Input() currency = '₹';
  @Input() isOwner = false;
  /** Bumped by the Budget tab whenever an expense changes: reload. */
  @Input() refreshKey = 0;

  balances: Balances | null = null;
  loading = false;
  showOthers = false;
  showHistory = false;
  busyKey: string | null = null;

  // Adding your UPI ID
  upiOpen = false;
  upiDraft = '';
  upiSaving = false;
  upiError = '';

  /** A UPI payment we sent the person off to make, waiting for them to come back. */
  private upiPending: { t: BalanceTransfer; left: boolean; timer?: any } | null = null;
  private onVisibility = () => this.visibilityChanged();

  constructor(
    private extras: TripExtrasService,
    private auth: AuthService,
    private toastr: ToastrService,
    private actions: StoryActionsService,
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['tripId'] || changes['refreshKey']) && this.tripId) this.load();
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibility);
    clearTimeout(this.upiPending?.timer);
  }

  load(): void {
    this.loading = !this.balances;
    this.extras.getBalances(this.tripId)
      .then(b => { this.balances = b; })
      .catch(() => {})
      .finally(() => { this.loading = false; });
  }

  // ── Reading ──

  get myId(): string | undefined { return this.auth.currentUser?.id; }
  get people(): BalancePerson[] { return this.balances?.people || []; }
  get me(): BalancePerson | undefined { return this.people.find(p => p.userId === this.myId); }
  /** Only worth showing on trips with more than one person and some money in them. */
  get visible(): boolean {
    const b = this.balances;
    return !!b && b.people.length > 1 && (b.people.some(p => p.paid > 0) || b.settlements.length > 0);
  }

  private isMine(t: BalanceTransfer): boolean { return t.fromUserId === this.myId || t.toUserId === this.myId; }
  get myTransfers(): BalanceTransfer[] { return (this.balances?.transfers || []).filter(t => this.isMine(t)); }
  get otherTransfers(): BalanceTransfer[] { return (this.balances?.transfers || []).filter(t => !this.isMine(t)); }

  canSettle(t: BalanceTransfer): boolean { return this.isOwner || this.isMine(t); }

  name(id: string): string {
    if (id === this.myId) return 'You';
    const p = this.people.find(x => x.userId === id);
    return (p?.name || 'Former traveller').trim().split(/\s+/)[0];
  }

  /** "You pay Vikram", "Asha pays you". */
  line(t: BalanceTransfer): { from: string; verb: string; to: string } {
    const from = this.name(t.fromUserId);
    const to = this.name(t.toUserId);
    return { from, verb: from === 'You' ? 'pay' : 'pays', to: to === 'You' ? 'you' : to };
  }

  money(n: number): string {
    const v = Math.abs(n);
    const s = v.toLocaleString('en-IN', { maximumFractionDigits: v % 1 ? 2 : 0, minimumFractionDigits: v % 1 ? 2 : 0 });
    return `${this.currency}${s}`;
  }

  canUndo(s: Settlement): boolean {
    return this.isOwner || [s.createdByUserId, s.fromUserId, s.toUserId].includes(this.myId || '');
  }

  settlementLine(s: Settlement): string {
    const from = this.name(s.fromUserId);
    const to = this.name(s.toUserId);
    return `${from} paid ${to === 'You' ? 'you' : to}`;
  }

  shortDate(iso: string): string {
    const t = Date.parse(iso);
    return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
  }

  // ── Settling ──

  /** Payer on a phone, rupee trip, payee has a UPI ID. */
  private canPayWithUpi(t: BalanceTransfer): BalancePerson | null {
    if (t.fromUserId !== this.myId || !isRupee(this.currency)) return null;
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    if (!touch) return null;
    const to = this.people.find(p => p.userId === t.toUserId);
    return to?.upiId ? to : null;
  }

  async settle(t: BalanceTransfer): Promise<void> {
    const { from, to } = this.line(t);
    const payee = this.canPayWithUpi(t);
    if (payee) {
      const choice = await this.actions.choose({
        title: `Pay ${to}`,
        message: `${this.money(t.amount)} to ${payee.upiId}. Your UPI app opens with it filled in.`,
        options: [{ key: 'upi', label: 'Pay with UPI' }, { key: 'paid', label: 'I\'ve already paid' }],
      });
      if (choice === 'upi') this.payWithUpi(t, payee);
      if (choice === 'paid') this.record(t);
      return;
    }
    const toPerson = this.people.find(p => p.userId === t.toUserId);
    const tip = t.fromUserId === this.myId && isRupee(this.currency) && !toPerson?.upiId
      ? ` To pay with UPI from here, ask ${to} to add their UPI ID.` : '';
    const ok = await this.actions.choose({
      title: 'Mark as paid?',
      message: `${from} paid ${to} ${this.money(t.amount)}.${tip}`,
      options: [{ key: 'paid', label: 'Mark as paid' }],
    });
    if (ok === 'paid') this.record(t);
  }

  private payWithUpi(t: BalanceTransfer, payee: BalancePerson): void {
    const url = upiPayLink({
      upiId: payee.upiId!,
      name: payee.name,
      amount: t.amount,
      note: this.tripName ? `Wayraa: ${this.tripName}` : 'Wayraa',
    });
    clearTimeout(this.upiPending?.timer);
    this.upiPending = { t, left: false };
    document.addEventListener('visibilitychange', this.onVisibility);
    // No UPI app took the link: the page never went to the background.
    this.upiPending.timer = setTimeout(() => {
      if (this.upiPending && !this.upiPending.left) {
        const id = payee.upiId!;
        this.upiPending = null;
        document.removeEventListener('visibilitychange', this.onVisibility);
        this.actions.choose({
          title: 'No UPI app opened',
          message: `Pay ${id} from any UPI app, then come back and mark it paid.`,
          options: [{ key: 'copy', label: 'Copy UPI ID' }, { key: 'paid', label: 'I\'ve paid it' }],
        }).then(c => {
          if (c === 'copy') navigator.clipboard?.writeText(id).then(() => this.toastr.success('UPI ID copied'));
          if (c === 'paid') this.record(t);
        });
      }
    }, 2500);
    window.location.href = url;
  }

  /** Back from the UPI app: always ask; only "Yes" records it. */
  private visibilityChanged(): void {
    const pending = this.upiPending;
    if (!pending) return;
    if (document.visibilityState === 'hidden') { pending.left = true; return; }
    if (!pending.left) return;
    clearTimeout(pending.timer);
    this.upiPending = null;
    document.removeEventListener('visibilitychange', this.onVisibility);
    const to = this.line(pending.t).to;
    this.actions.choose({
      title: 'Did the payment go through?',
      message: `${this.money(pending.t.amount)} to ${to}. If you're not sure, check your UPI app. Mark it paid only once the money has gone.`,
      options: [{ key: 'yes', label: 'Yes, mark it paid' }],
      cancelLabel: 'Not yet',
    }).then(c => { if (c === 'yes') this.record(pending.t); });
  }

  private async record(t: BalanceTransfer): Promise<void> {
    this.busyKey = `${t.fromUserId}-${t.toUserId}`;
    try {
      this.balances = await this.extras.settleUp(this.tripId, t);
      this.toastr.success('Marked as paid');
    } catch (err) {
      this.toastr.error(messageFrom(err, 'Couldn\'t mark it paid. Please try again.'));
    } finally {
      this.busyKey = null;
    }
  }

  async undo(s: Settlement): Promise<void> {
    const ok = await this.actions.choose({
      title: 'Undo this repayment?',
      message: `${this.settlementLine(s)} ${this.money(s.amount)}. The balances go back to before it.`,
      options: [{ key: 'undo', label: 'Undo', danger: true }],
    });
    if (ok !== 'undo') return;
    try {
      this.balances = await this.extras.deleteSettlement(this.tripId, s.id);
    } catch (err) {
      this.toastr.error(messageFrom(err, 'Couldn\'t undo it. Please try again.'));
    }
  }

  // ── Your UPI ID ──

  get showUpiNudge(): boolean {
    return isRupee(this.currency) && !!this.me && !this.me.upiId && this.myTransfers.some(t => t.toUserId === this.myId);
  }

  async saveUpi(): Promise<void> {
    this.upiError = '';
    if (!isValidUpiId(this.upiDraft)) {
      this.upiError = 'That doesn\'t look like a UPI ID. It should look like name@bank.';
      return;
    }
    this.upiSaving = true;
    try {
      const saved = await this.extras.updateMyUpiId(this.upiDraft);
      if (this.balances && this.me) {
        this.balances = {
          ...this.balances,
          people: this.people.map(p => p.userId === this.myId ? { ...p, upiId: saved } : p),
        };
      }
      this.upiOpen = false;
      this.toastr.success('UPI ID saved. Friends can now pay you with UPI.');
    } catch (err) {
      this.upiError = messageFrom(err, 'Couldn\'t save it. Please try again.');
    } finally {
      this.upiSaving = false;
    }
  }

  key(t: BalanceTransfer): string { return `${t.fromUserId}-${t.toUserId}`; }
}
