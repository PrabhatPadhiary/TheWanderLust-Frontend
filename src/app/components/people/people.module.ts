import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ProfileComponent } from '../profile/profile.component';
import { RankBadgeComponent } from './rank-badge.component';
import { JourneyCardComponent } from './journey-card.component';
import { RankSheetComponent } from './rank-sheet.component';
import { WhereBeenComponent } from './where-been.component';
import { StoryGridComponent } from './story-grid.component';
import { TravellerProfileComponent } from './traveller-profile/traveller-profile.component';
import { LikedStoriesComponent } from './liked-stories/liked-stories.component';
import { LikersDialogComponent } from './likers-dialog.component';

/**
 * Profiles: yours, other travellers', your liked stories and who liked a
 * story. Loaded on demand (the rank emblems, stamps and map are only needed
 * here), so the rest of the site doesn't download them.
 */
@NgModule({
  declarations: [
    ProfileComponent,
    RankBadgeComponent,
    JourneyCardComponent,
    RankSheetComponent,
    WhereBeenComponent,
    StoryGridComponent,
    TravellerProfileComponent,
    LikedStoriesComponent,
    LikersDialogComponent,
  ],
  imports: [SharedModule],
})
export class PeopleModule {}

// Each page's routes, as a small module app-routing loads on demand (this
// module and its pieces come along).
const PROFILE_ROUTES: Routes = [
  { path: '', component: ProfileComponent, data: { seo: { title: 'Your profile · Wayraa', noindex: true } } },
];
const TRAVELLER_ROUTES: Routes = [
  { path: ':id', component: TravellerProfileComponent, data: { seo: { title: 'Traveller · Wayraa', noindex: true } } },
];
const LIKED_ROUTES: Routes = [
  { path: '', component: LikedStoriesComponent, data: { seo: { title: 'Liked stories · Wayraa', noindex: true } } },
];

@NgModule({ imports: [PeopleModule, RouterModule.forChild(PROFILE_ROUTES)] })
export class ProfilePageModule {}

@NgModule({ imports: [PeopleModule, RouterModule.forChild(TRAVELLER_ROUTES)] })
export class TravellerPageModule {}

@NgModule({ imports: [PeopleModule, RouterModule.forChild(LIKED_ROUTES)] })
export class LikedPageModule {}

/** The story page opens this on demand ("12 likes"). */
export { LikersDialogComponent };
