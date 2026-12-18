import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatTooltipModule } from '@angular/material/tooltip';
import { NavbarComponent } from '../components/navbar/navbar.component';
import { PlaceSearchComponent } from '../components/place-search/place-search.component';
import { HoverHighlightDirective } from './motion/hover-highlight.directive';
import { SafePipe } from '../pipes/safe.pipe';
import { WlNamePipe } from '../pipes/wl-name.pipe';
import { SizedPipe } from '../pipes/sized.pipe';
import { PlaceDetailPanelComponent } from '../components/place-detail-panel/place-detail-panel.component';
import { PlacePanelHostComponent } from '../components/explore/place-panel-host.component';
import { ToursRowComponent } from '../components/explore/tours-row.component';
import { BookCoverComponent } from '../components/memories/book-cover.component';

/**
 * What every page uses: the navbar (with its search), the name and photo
 * pipes, the place panel and the tours row. Shared by the main bundle and the pages that load on demand
 * (the trip planner), so each gets the same pieces.
 */
@NgModule({
  declarations: [
    NavbarComponent,
    PlaceSearchComponent,
    HoverHighlightDirective,
    SafePipe,
    WlNamePipe,
    SizedPipe,
    PlaceDetailPanelComponent,
    PlacePanelHostComponent,
    ToursRowComponent,
    BookCoverComponent,
  ],
  imports: [CommonModule, FormsModule, RouterModule, MatTooltipModule],
  exports: [
    CommonModule,
    FormsModule,
    RouterModule,
    MatTooltipModule,
    NavbarComponent,
    PlaceSearchComponent,
    HoverHighlightDirective,
    SafePipe,
    WlNamePipe,
    SizedPipe,
    PlaceDetailPanelComponent,
    PlacePanelHostComponent,
    ToursRowComponent,
    BookCoverComponent,
  ],
})
export class SharedModule {}
