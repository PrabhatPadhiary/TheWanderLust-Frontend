import { Component, Input, OnChanges } from '@angular/core';
import { StoryCard } from '../../services/people.service';
import { storyMeta, toMasonry } from '../../utils/traveller';

/** Stories as a two-column photo grid: cover, title, "Kyoto · Mar 2026". */
@Component({
  selector: 'app-story-grid',
  standalone: false,
  template: `
    <div class="sg">
      <div class="sg-col" *ngFor="let col of columns">
        <a class="sg-tile" *ngFor="let t of col" [routerLink]="['/community/story', t.item.id]"
           [style.height.px]="t.height" [attr.aria-label]="t.item.title + (meta(t.item) ? ', ' + meta(t.item) : '')">
          <img *ngIf="t.item.photos?.[0]?.url && !broken[t.item.id]" [src]="t.item.photos![0].url | sized:'cover'" alt=""
               loading="lazy" (error)="broken[t.item.id] = true">
          <span class="sg-empty" *ngIf="!t.item.photos?.[0]?.url || broken[t.item.id]" aria-hidden="true">📖</span>
          <span class="sg-count" *ngIf="(t.item.photos?.length || 0) > 1" aria-hidden="true">▦ {{ t.item.photos!.length }}</span>
          <span class="sg-shade" aria-hidden="true"></span>
          <span class="sg-text">
            <strong>{{ t.item.title }}</strong>
            <span>{{ meta(t.item) }}</span>
          </span>
        </a>
      </div>
    </div>
  `,
  styles: [`
    .sg { display: flex; gap: 12px; align-items: flex-start; }
    .sg-col { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
    .sg-tile { position: relative; display: block; border-radius: 18px; overflow: hidden; background: #DCE4EA; text-decoration: none; color: #fff;
      img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.3s; }
      &:hover img { transform: scale(1.03); }
      &:focus-visible { outline: 3px solid #D9481C; outline-offset: 2px; } }
    .sg-empty { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 2rem; }
    .sg-count { position: absolute; top: 10px; right: 10px; padding: 3px 8px; border-radius: 999px; background: rgba(0,0,0,0.45); font-size: 0.72rem; font-weight: 600; }
    .sg-shade { position: absolute; inset: 40% 0 0; background: linear-gradient(transparent, rgba(0,0,0,0.65)); }
    .sg-text { position: absolute; left: 12px; right: 12px; bottom: 11px; display: flex; flex-direction: column; gap: 2px;
      strong { font-size: 0.92rem; font-weight: 600; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
      span { font-size: 0.74rem; opacity: 0.9; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } }
    @media (min-width: 700px) { .sg-tile { max-height: 300px; } }
  `],
})
export class StoryGridComponent implements OnChanges {
  @Input() stories: StoryCard[] = [];
  columns: { item: StoryCard; height: number }[][] = [];
  broken: Record<string, boolean> = {};
  ngOnChanges(): void { this.columns = toMasonry(this.stories); }
  meta(s: StoryCard): string { return storyMeta(s); }
}
