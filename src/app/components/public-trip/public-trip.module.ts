import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, Routes } from '@angular/router';
import { PublicTripComponent } from './public-trip.component';
import { DaySkyComponent } from '../trip-planner/day-sky/day-sky.component';

const routes: Routes = [
  { path: ':shareId', component: PublicTripComponent, data: { seo: { title: 'Trip plan · Wayraa', noindex: true } } },
];

/** A trip's public link (/t/<id>), loaded on its own: no planner, no sign-in. */
@NgModule({
  declarations: [PublicTripComponent],
  imports: [CommonModule, RouterModule.forChild(routes), DaySkyComponent],
})
export class PublicTripModule {}
