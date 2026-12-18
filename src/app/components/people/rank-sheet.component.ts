import { Component, Inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { RANK_LOOKS, Rank, rankNeeds } from '../../utils/ranks';

export interface RankSheetData { rank: Rank; show: number | 'how' }

/** One rank (what it needs, what's left), or "How ranks work". */
@Component({
  selector: 'app-rank-sheet',
  standalone: false,
  template: `
    <div class="rs">
      <button type="button" class="rs-close" (click)="ref.close()" aria-label="Close">✕</button>

      <ng-container *ngIf="show !== 'how'; else how">
        <div class="rs-one" *ngIf="look(show) as l">
          <app-rank-badge [level]="+show" [size]="132" [locked]="+show > rank.level"></app-rank-badge>
          <span class="rs-status" [class.on]="+show <= rank.level">
            {{ +show === rank.level ? "✓ You're here" : +show < rank.level ? '✓ Earned' : '🔒 Locked' }}
          </span>
          <span class="rs-num">Rank {{ +show + 1 }} of {{ rank.total }}</span>
          <h2 class="rs-name">{{ l.name }}</h2>
          <p class="rs-tag">{{ l.tag }}</p>
          <div class="rs-needs">
            <span class="rs-chip" *ngFor="let n of needs(+show); let i = index" [class.pts]="i === 0 && rank.ladder[+show].points > 0">{{ n }}</span>
          </div>
          <div class="rs-left" *ngIf="+show === rank.level + 1 && rank.checks.length">
            <strong>Still to do</strong>
            <span *ngFor="let c of rank.checks" class="rs-check" [class.done]="c.done">{{ c.done ? '✓' : '○' }} {{ c.label }}</span>
          </div>
          <button type="button" class="rs-link" (click)="show = 'how'">How to earn points ›</button>
        </div>
      </ng-container>

      <ng-template #how>
        <h2 class="rs-how-title">How ranks work</h2>
        <p class="rs-intro">Earn points for what you do on Wayraa. Sharing stories is worth the most, because it helps other travellers.
          The higher ranks also need real stories, cities and trips, not just points.</p>
        <div class="rs-rows">
          <div class="rs-row" *ngFor="let r of rows">
            <span class="rs-icon" aria-hidden="true">{{ r.icon }}</span>
            <span class="rs-text"><strong>{{ r.title }}</strong><span>{{ r.sub }}</span></span>
            <span class="rs-pts">+{{ r.pts }}</span>
          </div>
        </div>
        <h3 class="rs-ladder-title">The ranks</h3>
        <button type="button" class="rs-ladder-row" *ngFor="let step of rank.ladder.slice(0, rank.total); let i = index" (click)="show = i">
          <app-rank-badge [level]="i" [size]="40" [locked]="i > rank.level"></app-rank-badge>
          <span class="rs-text"><strong>{{ looks[i].name }}</strong><span>{{ needs(i).join(' · ') }}</span></span>
          <span class="rs-you" *ngIf="i === rank.level">You</span>
          <span class="rs-chev" aria-hidden="true">›</span>
        </button>
      </ng-template>
    </div>
  `,
  styles: [`
    .rs { position: relative; padding: 22px 22px 18px; font-family: 'Poppins', sans-serif; color: #1C2833; max-height: 80vh; overflow-y: auto; box-sizing: border-box; }
    .rs-close { position: absolute; top: 12px; right: 12px; width: 34px; height: 34px; border-radius: 50%; border: none; background: #F0F3F5; cursor: pointer; font-size: 0.9rem; }
    .rs-one { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 6px; padding-top: 8px; }
    .rs-status { margin-top: 6px; padding: 4px 12px; border-radius: 999px; background: #EEF1F4; color: #4F6070; font-size: 0.78rem; font-weight: 600; }
    .rs-status.on { background: #E5F4EC; color: #1F7A4A; }
    .rs-num { font-size: 0.78rem; color: #7F8D99; margin-top: 4px; }
    .rs-name { margin: 0; font-size: 1.5rem; font-weight: 700; }
    .rs-tag { margin: 0; color: #4F6070; font-size: 0.9rem; max-width: 320px; }
    .rs-needs { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-top: 8px; }
    .rs-chip { padding: 5px 12px; border-radius: 999px; background: #F0F3F5; font-size: 0.8rem; font-weight: 500; }
    .rs-chip.pts { background: #FFE9DF; color: #B23C15; font-weight: 600; }
    .rs-left { margin-top: 12px; width: 100%; max-width: 340px; text-align: left; display: flex; flex-direction: column; gap: 6px; padding: 12px 14px; border-radius: 14px; background: #F8FAFB; font-size: 0.86rem; }
    .rs-check.done { color: #1F7A4A; }
    .rs-link { margin-top: 10px; background: none; border: none; font-family: inherit; font-weight: 600; color: #B23C15; cursor: pointer; }
    .rs-how-title { margin: 0 40px 6px 0; font-size: 1.3rem; }
    .rs-intro { margin: 0 0 14px; color: #4F6070; font-size: 0.88rem; line-height: 1.5; }
    .rs-rows { border: 1px solid #EEF1F4; border-radius: 16px; overflow: hidden; }
    .rs-row { display: flex; align-items: center; gap: 12px; padding: 11px 14px; border-bottom: 1px solid #EEF1F4; &:last-child { border-bottom: none; } }
    .rs-icon { width: 34px; height: 34px; border-radius: 50%; background: #F0F3F5; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .rs-text { flex: 1; min-width: 0; display: flex; flex-direction: column; text-align: left;
      strong { font-size: 0.9rem; font-weight: 600; } span { font-size: 0.78rem; color: #7F8D99; } }
    .rs-pts { font-weight: 700; color: #B23C15; font-size: 0.9rem; }
    .rs-ladder-title { margin: 20px 0 8px; font-size: 1rem; }
    .rs-ladder-row { width: 100%; display: flex; align-items: center; gap: 12px; padding: 8px 4px; background: none; border: none; border-radius: 12px; cursor: pointer; font-family: inherit; color: inherit;
      &:hover { background: #F8FAFB; } }
    .rs-you { padding: 3px 9px; border-radius: 999px; background: #1C2833; color: #fff; font-size: 0.7rem; font-weight: 600; }
    .rs-chev { color: #7F8D99; font-size: 1.2rem; }
  `],
})
export class RankSheetComponent {
  rank: Rank;
  show: number | 'how';
  readonly looks = RANK_LOOKS;
  readonly rows: { icon: string; title: string; sub: string; pts: number }[];

  constructor(public ref: MatDialogRef<RankSheetComponent>, @Inject(MAT_DIALOG_DATA) data: RankSheetData) {
    this.rank = data.rank;
    this.show = data.show;
    const e = data.rank.earn;
    this.rows = [
      { icon: '📖', title: 'Share a story', sub: 'Public, with at least one photo', pts: e.story },
      { icon: '🚩', title: 'Take a trip', sub: 'Its dates have passed, and you planned it before it ended', pts: e.tripTaken },
      { icon: '🗺️', title: 'Plan a trip', sub: 'With at least one destination', pts: e.tripPlanned },
      { icon: '📍', title: 'Visit a new city', sub: 'Each city on a trip you\'ve taken counts once', pts: e.city },
      { icon: '♥', title: 'Get a like on a story', sub: `Up to ${e.likeCap} points from likes`, pts: e.like },
      { icon: '🔖', title: 'Add a place to a trip', sub: `Up to ${e.placeCap} points from places`, pts: e.place },
    ];
  }

  look(i: number | 'how') { return typeof i === 'number' ? RANK_LOOKS[i] : null; }
  needs(i: number): string[] { return rankNeeds(this.rank.ladder[i]); }
}
