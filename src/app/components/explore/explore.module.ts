import { NgModule } from '@angular/core';
import { RouterModule } from '@angular/router';
import { SharedModule } from '../../shared/shared.module';
import { ExploreComponent } from './explore.component';
import { NearbyComponent } from './nearby.component';
import { CategoryComponent } from './category.component';
import { TourComponent } from './tour.component';

/** Explore's pages, loaded when first opened. */
@NgModule({
  declarations: [ExploreComponent, NearbyComponent, CategoryComponent, TourComponent],
  imports: [
    SharedModule,
    RouterModule.forChild([
      { path: '', component: ExploreComponent, data: { seo: { title: 'Explore · Wayraa', description: 'Find your next trip: browse beaches, mountains, cities and more, see sights near you, and book tours.' } } },
      { path: 'nearby', component: NearbyComponent, data: { seo: { title: 'Near you · Explore · Wayraa', noindex: true } } },
      { path: 'category/:theme', component: CategoryComponent, data: { seo: { title: 'Explore · Wayraa' } } },
      { path: 'tour/:code', component: TourComponent, data: { seo: { title: 'Tour · Wayraa', noindex: true } } },
    ]),
  ],
})
export class ExploreModule {}
