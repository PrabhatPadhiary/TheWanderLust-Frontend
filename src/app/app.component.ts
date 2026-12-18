import { Component, Inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { NavigationEnd, Router } from '@angular/router';
import { filter, take } from 'rxjs';
import { NavHistoryService } from './services/nav-history.service';
import { LoaderService } from './services/loader.service';
import { SeoService } from './services/seo.service';
import { AuthService } from './services/auth.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  standalone: false,
  styleUrl: './app.component.scss'
})
export class AppComponent {
  title = 'TheWanderLustUI';

  constructor(
    private navHistory: NavHistoryService,
    public loaderService: LoaderService,
    seo: SeoService,
    router: Router,
    auth: AuthService,
    @Inject(PLATFORM_ID) platformId: object
  ) {
    seo.init();   // each page's title, description, canonical and link-preview tags

    // Opened from the home-screen icon while signed in: start on My Trips, like
    // the app does, instead of the marketing home page.
    if (isPlatformBrowser(platformId)) {
      const fromHomeScreen = window.matchMedia?.('(display-mode: standalone)').matches
        || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (fromHomeScreen && location.pathname === '/') {
        router.events.pipe(filter(e => e instanceof NavigationEnd), take(1)).subscribe(() => {
          if (auth.isLoggedIn) router.navigateByUrl('/my-trips', { replaceUrl: true });
        });
      }
    }
  }
}
