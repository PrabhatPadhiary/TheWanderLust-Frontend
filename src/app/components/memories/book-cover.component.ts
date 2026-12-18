import { Component, Input } from '@angular/core';
import { TripResponse } from '../../services/trip.service';
import { bookColor, placeOf, shortRange, yearOf } from '../../utils/memory-book';

/**
 * A trip's book cover (as the app's ShelfCover): the photo to the edges,
 * "Memories of …" in italic, the trip's name large in serif, the dates at
 * the foot, and a white binding down the spine side. Sized by its width
 * (the book's proportions, 512 × 716); everything inside scales with it.
 */
@Component({
  selector: 'app-book-cover',
  standalone: false,
  template: `
    <div class="bc" [style.background]="color">
      <img *ngIf="photo" [src]="photo | sized:'cover'" alt="" loading="lazy">
      <div class="shade" *ngIf="photo"></div>
      <span class="plane" *ngIf="!photo" aria-hidden="true">✈</span>
      <div class="words top">
        <div class="kicker">{{ kicker }}</div>
        <div class="name" [class.long]="(trip.name || '').length > 18" [class.longer]="(trip.name || '').length > 30">{{ trip.name }}</div>
      </div>
      <div class="words foot" *ngIf="when"><div class="kicker">{{ when }}</div></div>
      <div class="binding"></div>
    </div>
  `,
  styles: [`
    :host { display: block; container-type: inline-size; }
    .bc { position: relative; width: 100%; aspect-ratio: 512 / 716; overflow: hidden; border-radius: 1.2cqw 2.4cqw 2.4cqw 1.2cqw; color: #fff; }
    img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,.38) 0%, rgba(0,0,0,0) 40%, rgba(0,0,0,0) 72%, rgba(0,0,0,.3) 100%); }
    .plane { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 22cqw; color: rgba(255,255,255,.3); }
    .words { position: absolute; left: 17.8cqw; right: 6.8cqw; text-align: center; text-shadow: 0 0.6cqw 1.4cqw rgba(0,0,0,.32); }
    .top { top: 12.5cqw; }
    .foot { bottom: 8.6cqw; }
    .kicker { font-family: 'Playfair Display', Georgia, serif; font-style: italic; font-size: 5.1cqw; line-height: 1.3; color: rgba(255,255,255,.92); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .name { margin-top: 2cqw; font-family: 'Playfair Display', Georgia, serif; font-size: 15.2cqw; line-height: 1.08; overflow-wrap: anywhere;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
      &.long { font-size: 11.5cqw; } &.longer { font-size: 9cqw; } }
    .binding { position: absolute; top: 0; bottom: 0; left: 0; width: 10.9cqw;
      background: linear-gradient(90deg, rgba(0,0,0,.10) 0, #fff 2.7cqw, #fff 7.4cqw, rgba(0,0,0,.07) 9.4cqw, #fff 10.9cqw);
      box-shadow: 1.5cqw 0 3cqw -1cqw rgba(0,0,0,.25); }
  `],
})
export class BookCoverComponent {
  @Input({ required: true }) trip!: TripResponse;
  @Input() tint = 0;
  @Input() photo: string | null = null;

  get color(): string { return bookColor(this.tint); }
  get kicker(): string {
    const place = placeOf(this.trip);
    return place && place.toLowerCase() !== (this.trip.name || '').toLowerCase() ? `Memories of ${place}` : 'Memories of';
  }
  get when(): string { return [shortRange(this.trip), yearOf(this.trip.startDate)].filter(Boolean).join(' '); }
}
