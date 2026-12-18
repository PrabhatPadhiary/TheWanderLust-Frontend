import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ToastrService } from 'ngx-toastr';
import { TripExtrasService, Poll, PollOption, messageFrom } from '../../../services/trip-extras.service';
import { TripService, TripPlaceDetailResponse } from '../../../services/trip.service';
import { AuthService } from '../../../services/auth.service';
import { StoryActionsService } from '../../../services/story-actions.service';
import { PollComposerComponent, PollComposerData } from './poll-composer.component';
import { DAY_SLOTS, dayLabel } from './trip-days';

type Dest = { id?: string; name: string; startDate: string | null; endDate: string | null; places?: TripPlaceDetailResponse[] };
const SLOT_LABEL: Record<string, string> = Object.fromEntries(DAY_SLOTS.map(s => [s.key, s.label]));

/**
 * Polls on the trip's Overview, as in the app: "Dinner on Day 2: where?".
 * Owners and members start polls and vote (one vote, changeable while the
 * poll is open; tap your choice again to take it back). Viewers see them once
 * there are any. The creator or the owner ends or deletes a poll. Once it has
 * a clear winner and a day, an editor adds the winner to the plan.
 */
@Component({
  selector: 'app-polls-card',
  templateUrl: './polls-card.component.html',
  styleUrls: ['./polls-card.component.scss'],
  standalone: false,
})
export class PollsCardComponent implements OnChanges {
  @Input() tripId = '';
  @Input() canEdit = false;
  @Input() fromDate: string | null = null;
  @Input() toDate: string | null = null;
  @Input() destinations: Dest[] = [];
  /** Opened from a notification about this poll: show it even if it has ended. */
  @Input() focusPollId: string | null = null;
  /** A poll's winner became a stop on the plan. */
  @Output() itineraryChanged = new EventEmitter<void>();

  polls: Poll[] = [];
  loaded = false;
  showClosed = false;
  /** Polls whose voters list is open. */
  votersOpen = new Set<string>();
  busy: Record<string, 'add' | 'close' | 'delete' | undefined> = {};
  /** Per poll: the latest vote sent; older replies are ignored. */
  private voteSeq: Record<string, number> = {};

  constructor(
    private extras: TripExtrasService,
    private tripService: TripService,
    private auth: AuthService,
    private dialog: MatDialog,
    private toastr: ToastrService,
    private actions: StoryActionsService,
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['tripId'] && this.tripId) this.load();
  }

  load(): void {
    this.extras.getPolls(this.tripId)
      .then(p => {
        this.polls = p;
        if (this.focusPollId && p.some(x => x.id === this.focusPollId && x.isClosed)) this.showClosed = true;
      })
      .catch(() => {})
      .finally(() => { this.loaded = true; });
  }

  get visible(): boolean { return this.loaded && (this.canEdit || this.polls.length > 0); }
  get openPolls(): Poll[] { return this.polls.filter(p => !p.isClosed); }
  get closedPolls(): Poll[] { return this.polls.filter(p => p.isClosed); }

  // ── Starting a poll ──

  newPoll(): void {
    const data: PollComposerData = {
      tripId: this.tripId,
      fromDate: this.fromDate,
      toDate: this.toDate,
      places: this.destinations.flatMap(d => d.places || []),
    };
    this.dialog.open(PollComposerComponent, { data, panelClass: 'custom-dialog-container', maxWidth: '520px', width: '100%' })
      .afterClosed().subscribe((poll?: Poll) => {
        if (poll) this.polls = [poll, ...this.polls];
      });
  }

  // ── Voting ──

  async vote(poll: Poll, option: PollOption): Promise<void> {
    if (!poll.canVote || poll.isClosed) return;
    const next = poll.myOptionId === option.id ? null : option.id;
    const before = poll;
    this.replace(this.withMyVote(poll, next));
    const seq = (this.voteSeq[poll.id] || 0) + 1;
    this.voteSeq[poll.id] = seq;
    try {
      const saved = next ? await this.extras.vote(this.tripId, poll.id, next) : await this.extras.unvote(this.tripId, poll.id);
      if (this.voteSeq[poll.id] === seq) this.replace(saved);
    } catch (err) {
      if (this.voteSeq[poll.id] === seq) this.replace(before);
      this.toastr.error(messageFrom(err, 'Couldn\'t save your vote. Please try again.'));
    }
  }

  /** The poll as it looks after my vote moves to `optionId` (null: taken back). */
  private withMyVote(poll: Poll, optionId: string | null): Poll {
    const me = this.auth.currentUser;
    const prev = poll.myOptionId;
    const voter = me ? { id: me.id, name: me.name, photoUrl: me.photoUrl ?? null } : null;
    const options = poll.options.map(o => {
      let { votes, voters } = o;
      if (o.id === prev) { votes -= 1; voters = voters.filter(v => v.id !== me?.id); }
      if (o.id === optionId) { votes += 1; voters = voter ? [...voters, voter] : voters; }
      return { ...o, votes, voters };
    });
    const top = Math.max(0, ...options.map(o => o.votes));
    return {
      ...poll,
      options,
      myOptionId: optionId,
      totalVotes: poll.totalVotes + (prev ? 0 : 1) - (optionId ? 0 : 1),
      leadingOptionIds: top > 0 ? options.filter(o => o.votes === top).map(o => o.id) : [],
    };
  }

  // ── Ending, deleting, adding the winner ──

  async openMenu(poll: Poll, anchor: HTMLElement): Promise<void> {
    const options = [
      ...(!poll.isClosed ? [{ key: 'close', label: 'End poll now' }] : []),
      { key: 'delete', label: 'Delete poll', danger: true },
    ];
    const choice = await this.actions.choose({ title: poll.question, options }, anchor);
    if (choice === 'close') this.close(poll);
    if (choice === 'delete') this.remove(poll);
  }

  private async close(poll: Poll): Promise<void> {
    this.busy[poll.id] = 'close';
    try {
      this.replace(await this.extras.closePoll(this.tripId, poll.id));
    } catch (err) {
      this.toastr.error(messageFrom(err, 'Couldn\'t end the poll. Please try again.'));
    } finally {
      this.busy[poll.id] = undefined;
    }
  }

  private async remove(poll: Poll): Promise<void> {
    const ok = await this.actions.choose({
      title: 'Delete this poll?',
      message: 'Its votes go too, for everyone on the trip.',
      options: [{ key: 'delete', label: 'Delete', danger: true }],
    });
    if (ok !== 'delete') return;
    const before = this.polls;
    this.polls = this.polls.filter(p => p.id !== poll.id);
    try {
      await this.extras.deletePoll(this.tripId, poll.id);
    } catch (err) {
      this.polls = before;
      this.toastr.error(messageFrom(err, 'Couldn\'t delete the poll. Please try again.'));
    }
  }

  canAddWinner(poll: Poll): boolean {
    return this.canEdit && poll.isClosed && !!this.winner(poll) && !!poll.scheduledDate
      && !poll.itineraryItemId && this.destinations.some(d => d.id);
  }

  async addWinner(poll: Poll): Promise<void> {
    const winner = this.winner(poll);
    if (!winner || !poll.scheduledDate || !this.canAddWinner(poll)) return;
    const day = poll.scheduledDate.slice(0, 10);
    const placeStop = winner.tripPlaceId
      ? this.destinations.find(d => (d.places || []).some(p => p.id === winner.tripPlaceId))
      : null;
    const dayStop = this.destinations.find(d => d.startDate && d.endDate
      && d.startDate.slice(0, 10) <= day && day <= d.endDate.slice(0, 10));
    const stop = placeStop || dayStop || this.destinations.find(d => d.id);
    if (!stop?.id) return;
    this.busy[poll.id] = 'add';
    this.tripService.createItineraryItem(this.tripId, {
      destinationId: stop.id,
      tripPlaceId: winner.tripPlaceId,
      title: winner.text,
      category: winner.tripPlaceId ? this.planCategory(winner.category) : 'other',
      scheduledDate: day,
      slot: poll.slot || 'anytime',
      sortOrder: 999, // after what's already there
    }).subscribe({
      next: (item) => {
        this.busy[poll.id] = undefined;
        this.replace({ ...poll, itineraryItemId: item.id });
        this.extras.linkPollToItinerary(this.tripId, poll.id, item.id).catch(() => {});
        this.toastr.success(`${winner.text} added to ${dayLabel(day)}`);
        this.itineraryChanged.emit();
      },
      error: (err) => {
        this.busy[poll.id] = undefined;
        this.toastr.error(messageFrom(err, 'Couldn\'t add it to the plan. Please try again.'));
      },
    });
  }

  private planCategory(category: string | null): string {
    const k = (category || '').toLowerCase();
    if (['food', 'restaurant', 'restaurants'].includes(k)) return 'food';
    if (['stay', 'stays', 'hotel', 'hotels'].includes(k)) return 'stay';
    return 'activity';
  }

  // ── Reading ──

  winner(poll: Poll): PollOption | null {
    if (!poll.isClosed || poll.leadingOptionIds.length !== 1) return null;
    return poll.options.find(o => o.id === poll.leadingOptionIds[0]) || null;
  }

  standing(poll: Poll): string {
    const leaders = poll.options.filter(o => poll.leadingOptionIds.includes(o.id));
    const mine = poll.options.find(o => o.id === poll.myOptionId);
    if (poll.isClosed) {
      const w = this.winner(poll);
      return w ? `${w.text} won` : leaders.length ? 'Ended in a tie' : 'No votes';
    }
    if (mine) return `You voted ${mine.text}`;
    if (leaders.length === 1) return `${leaders[0].text} leads`;
    return poll.totalVotes ? 'Tied so far' : 'No votes yet';
  }

  whenLabel(poll: Poll): string | null {
    const day = poll.scheduledDate ? dayLabel(poll.scheduledDate.slice(0, 10)) : null;
    const slot = poll.slot && poll.slot !== 'anytime' ? SLOT_LABEL[poll.slot] : null;
    return [day, slot].filter(Boolean).join(' · ') || null;
  }

  closesLabel(poll: Poll): string | null {
    if (poll.isClosed) return 'Closed';
    if (!poll.closesAt) return null;
    const mins = Math.round((new Date(poll.closesAt).getTime() - Date.now()) / 60000);
    if (mins <= 1) return 'Closing now';
    if (mins < 60) return `Closes in ${mins} min`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `Closes in ${hours}h`;
    return `Closes in ${Math.round(hours / 24)}d`;
  }

  asker(poll: Poll): string {
    return (poll.createdBy?.name || 'Former traveller').trim().split(/\s+/)[0];
  }

  share(poll: Poll, option: PollOption): number {
    return poll.totalVotes ? Math.round((option.votes / poll.totalVotes) * 100) : 0;
  }

  isLeading(poll: Poll, option: PollOption): boolean {
    return option.votes > 0 && poll.leadingOptionIds.includes(option.id);
  }

  initial(name: string | null | undefined): string {
    return (name || '?').trim().charAt(0).toUpperCase();
  }

  toggleVoters(poll: Poll): void {
    if (this.votersOpen.has(poll.id)) this.votersOpen.delete(poll.id);
    else this.votersOpen.add(poll.id);
  }

  private replace(poll: Poll): void {
    this.polls = this.polls.map(p => p.id === poll.id ? poll : p);
  }

  trackById(_: number, x: { id: string }): string { return x.id; }
}
