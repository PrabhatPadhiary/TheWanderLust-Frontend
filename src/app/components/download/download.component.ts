import { Component } from '@angular/core';
import { PLAY_STORE_URL } from '../../utils/store-links';

/**
 * /download: the Wayraa Android app, now on Google Play. The app and old
 * shares still link here (wayraa.com/download), so the page stays and its
 * button opens the Play listing.
 */
@Component({
  selector: 'app-download',
  templateUrl: './download.component.html',
  styleUrls: ['./download.component.scss'],
  standalone: false
})
export class DownloadComponent {
  readonly PLAY_URL = PLAY_STORE_URL;

  // No navigator while the page is pre-rendered at build time: show the general version.
  private readonly ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  readonly isAndroid = /Android/i.test(this.ua);
  readonly isIOS = /iPhone|iPad|iPod/i.test(this.ua);
}
