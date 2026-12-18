import { Component, EventEmitter, Input, Output } from '@angular/core';
import { RANK_LOOKS, Rank } from '../../utils/ranks';

/**
 * "Your journey" on your profile: your rank's emblem, a bar to the next rank
 * with what's still missing, and the whole ladder (ranks ahead greyed out).
 */
@Component({
  selector: 'app-journey-card',
  standalone: false,
  template: `
    <div class="jc">
      <button type="button" class="jc-top" (click)="openRank.emit(rank.level)"
              [attr.aria-label]="'Your rank: ' + rank.look.name + ', rank ' + (rank.level + 1) + ' of ' + rank.total + ', ' + rank.points + ' points. Details'">
        <app-rank-badge [level]="rank.level" [size]="72"></app-rank-badge>
        <span class="jc-top-text">
          <span class="jc-kicker">Your rank</span>
          <span class="jc-title">{{ rank.look.name }}</span>
          <span class="jc-sub">Rank {{ rank.level + 1 }} of {{ rank.total }} · {{ rank.points | number }} points</span>
        </span>
      </button>

      <div class="jc-next" *ngIf="rank.next && rank.nextLook; else top">
        <div class="jc-next-head">
          <span>Next: <strong>{{ rank.nextLook.name }}</strong></span>
          <span class="jc-pts">{{ rank.points | number }} / {{ rank.next.points | number }}</span>
        </div>
        <div class="jc-bar" role="progressbar" [attr.aria-label]="'Points toward ' + rank.nextLook.name"
             aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="pct">
          <span class="jc-fill" [style.width.%]="Math.max(4, pct)" [style.background]="'linear-gradient(90deg, ' + rank.look.palette[0] + ', #D9481C)'"></span>
        </div>
        <ul class="jc-checks">
          <li *ngFor="let c of rank.checks" [class.done]="c.done">
            <span class="jc-dot" aria-hidden="true">{{ c.done ? '✓' : '' }}</span>{{ c.label }}
          </li>
        </ul>
      </div>
      <ng-template #top><p class="jc-topline">You've reached the top rank. Safe travels!</p></ng-template>

      <div class="jc-ladder">
        <span class="jc-line" aria-hidden="true"></span>
        <button type="button" class="jc-step" *ngFor="let l of looks; let i = index" (click)="openRank.emit(i)"
                [attr.aria-label]="l.name + ', ' + (i <= rank.level ? 'earned' : 'locked')">
          <span class="jc-step-badge" [class.current]="i === rank.level">
            <app-rank-badge [level]="i" [size]="38" [locked]="i > rank.level"></app-rank-badge>
          </span>
          <span class="jc-step-name" [class.current]="i === rank.level">{{ l.name }}</span>
        </button>
      </div>

      <button type="button" class="jc-how" (click)="openHow.emit()">How ranks work ›</button>
    </div>
  `,
  styles: [`
    .jc { background: #fff; border: 1px solid #E9EDF1; border-radius: 20px; padding: 18px; display: flex; flex-direction: column; gap: 16px; }
    .jc-top { display: flex; align-items: center; gap: 14px; background: none; border: none; padding: 0; text-align: left; cursor: pointer; font-family: inherit; color: inherit; }
    .jc-top-text { display: flex; flex-direction: column; min-width: 0; }
    .jc-kicker { font-size: 0.7rem; font-weight: 600; color: #7F8D99; text-transform: uppercase; letter-spacing: 0.08em; }
    .jc-title { font-size: 1.4rem; font-weight: 700; color: #1C2833; line-height: 1.25; }
    .jc-sub { font-size: 0.85rem; color: #4F6070; }
    .jc-next-head { display: flex; justify-content: space-between; gap: 10px; font-size: 0.88rem; color: #4F6070; strong { color: #1C2833; } }
    .jc-pts { font-weight: 600; color: #1C2833; white-space: nowrap; }
    .jc-bar { margin-top: 8px; height: 10px; border-radius: 999px; background: #EEF1F4; overflow: hidden; }
    .jc-fill { display: block; height: 100%; border-radius: 999px; }
    .jc-checks { list-style: none; margin: 12px 0 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .jc-checks li { display: flex; align-items: center; gap: 10px; font-size: 0.86rem; color: #1C2833; }
    .jc-checks li.done { color: #7F8D99; text-decoration: line-through; }
    .jc-dot { width: 16px; height: 16px; border-radius: 50%; border: 1.5px solid #B9C6D1; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center; font-size: 10px; color: #fff; }
    .done .jc-dot { background: #2E8B57; border-color: #2E8B57; }
    .jc-topline { margin: 0; font-size: 0.9rem; color: #4F6070; }
    .jc-ladder { position: relative; display: flex; justify-content: space-between; gap: 2px; }
    .jc-line { position: absolute; left: 22px; right: 22px; top: 23px; height: 2px; background: #E3E9EE; }
    .jc-step { position: relative; flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 6px;
      background: none; border: none; padding: 0; cursor: pointer; font-family: inherit; }
    .jc-step-badge { padding: 3px; border-radius: 50%; background: #fff; line-height: 0; }
    .jc-step-badge.current { box-shadow: 0 0 0 2px #D9481C; }
    .jc-step-name { font-size: 0.66rem; color: #7F8D99; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .jc-step-name.current { color: #1C2833; font-weight: 600; }
    .jc-how { align-self: flex-start; background: none; border: none; padding: 0; font-family: inherit; font-weight: 600; font-size: 0.85rem; color: #B23C15; cursor: pointer; }
  `],
})
export class JourneyCardComponent {
  @Input({ required: true }) rank!: Rank;
  @Output() openRank = new EventEmitter<number>();
  @Output() openHow = new EventEmitter<void>();
  readonly looks = RANK_LOOKS;
  readonly Math = Math;
  get pct(): number { return Math.round(this.rank.percent * 100); }
}
