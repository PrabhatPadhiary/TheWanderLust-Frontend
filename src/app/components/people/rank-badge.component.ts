import { Component, Input, OnChanges, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { rankBadgeSvg } from '../../utils/ranks';

/** A traveller rank's emblem (the app's RankBadge, drawn as SVG). */
@Component({
  selector: 'app-rank-badge',
  template: '',
  standalone: false,
  host: { '[innerHTML]': 'svg', '[style.width.px]': 'size', '[style.height.px]': 'size', class: 'rank-badge' },
  styles: [':host { display: inline-flex; flex-shrink: 0; line-height: 0; }'],
})
export class RankBadgeComponent implements OnChanges {
  @Input() level = 0;
  @Input() size = 64;
  @Input() locked = false;
  svg: SafeHtml = '';
  private sanitizer = inject(DomSanitizer);

  ngOnChanges(): void {
    // Our own drawing (no outside text in it), so it's safe to put in as is.
    this.svg = this.sanitizer.bypassSecurityTrustHtml(rankBadgeSvg(this.level, this.size, this.locked));
  }
}
