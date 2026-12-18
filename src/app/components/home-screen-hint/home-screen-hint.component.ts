import { Component, Inject, OnInit, PLATFORM_ID } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';

const DISMISSED_KEY = 'wayraa_home_screen_hint_dismissed';

/**
 * iPhone/iPad only: how to put Wayraa on the home screen, where it opens
 * full-screen like an app (there's no iPhone app yet). iOS can't show an
 * install prompt itself, so we explain the two taps.
 *
 * Hidden when already opened from the home screen, inside the Wayraa app, or
 * once dismissed.
 */
@Component({
  selector: 'app-home-screen-hint',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './home-screen-hint.component.html',
  styleUrls: ['./home-screen-hint.component.scss']
})
export class HomeScreenHintComponent implements OnInit {
  show = false;

  constructor(@Inject(PLATFORM_ID) private platformId: object) {}

  ngOnInit(): void {
    if (!isPlatformBrowser(this.platformId)) return;
    const ua = navigator.userAgent;
    // iPadOS reports itself as a Mac; touch points give it away.
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const inApp = document.documentElement.classList.contains('in-app');
    // Instagram, Facebook, WhatsApp etc. browsers have no "Add to Home Screen".
    const inAppBrowser = /Instagram|FBAN|FBAV|WhatsApp|Line\/|Snapchat|LinkedInApp/i.test(ua);
    let dismissed = false;
    try { dismissed = localStorage.getItem(DISMISSED_KEY) === '1'; } catch {}
    this.show = isIOS && !standalone && !inApp && !inAppBrowser && !dismissed;
  }

  dismiss(): void {
    this.show = false;
    try { localStorage.setItem(DISMISSED_KEY, '1'); } catch {}
  }
}
