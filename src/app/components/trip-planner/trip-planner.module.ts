import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { SharedModule } from '../../shared/shared.module';
import { TripPlannerComponent } from './trip-planner.component';
import { AddPlaceModalComponent } from './modals/add-place-modal/add-place-modal.component';
import { DeleteTripConfirmComponent } from './modals/delete-trip-confirm/delete-trip-confirm.component';
import { DeleteDestinationConfirmComponent } from './modals/delete-destination-confirm/delete-destination-confirm.component';
import { RescheduleWarningModalComponent } from './modals/reschedule-warning-modal/reschedule-warning-modal.component';
import { ManageMembersModalComponent } from './modals/manage-members-modal/manage-members-modal.component';
import { ItineraryItemDetailComponent } from './modals/itinerary-item-detail/itinerary-item-detail.component';
import { ManageDestinationsModalComponent } from './modals/manage-destinations-modal/manage-destinations-modal.component';
import { InviteModalComponent } from './modals/invite-modal/invite-modal.component';
import { ExploreModalComponent } from './modals/explore-modal/explore-modal.component';
import { ItineraryTabComponent } from './itinerary-tab/itinerary-tab.component';
import { EditTripModalComponent } from './modals/edit-trip-modal/edit-trip-modal.component';
import { TripMapComponent } from './trip-map/trip-map.component';
import { BudgetTabComponent } from './budget-tab/budget-tab.component';
import { AddExpenseModalComponent } from './budget-tab/add-expense-modal/add-expense-modal.component';
import { TravellersTabComponent } from './travellers-tab/travellers-tab.component';
import { RemoveMemberConfirmComponent } from './modals/remove-member-confirm/remove-member-confirm.component';
import { ChecklistTabComponent } from './checklist-tab/checklist-tab.component';
import { AnnouncementsCardComponent } from './announcements-card/announcements-card.component';
import { PollsCardComponent } from './polls-card/polls-card.component';
import { PollComposerComponent } from './polls-card/poll-composer.component';
import { SettleUpCardComponent } from './budget-tab/settle-up-card/settle-up-card.component';
import { StayEditorComponent } from './stay-editor/stay-editor.component';
import { DaySkyComponent } from './day-sky/day-sky.component';
import { DuplicateTripComponent } from './duplicate-trip/duplicate-trip.component';
import { ChecklistImportComponent } from './checklist-tab/checklist-import/checklist-import.component';
import { AddChecklistItemModalComponent } from './checklist-tab/add-checklist-item-modal/add-checklist-item-modal.component';

const seo = { title: 'Trip planner · Wayraa', noindex: true };

const routes: Routes = [
  { path: '', component: TripPlannerComponent, data: { seo } },
  { path: ':tripId', component: TripPlannerComponent, data: { seo } },
];

/**
 * The trip planner and everything inside it (tabs, cards, its pop-ups).
 * Loaded only when a trip is opened, so the home page and the rest of the
 * site don't download it.
 */
@NgModule({
  declarations: [
    TripPlannerComponent,
    AddPlaceModalComponent,
    DeleteTripConfirmComponent,
    DeleteDestinationConfirmComponent,
    RescheduleWarningModalComponent,
    ManageMembersModalComponent,
    ItineraryItemDetailComponent,
    ManageDestinationsModalComponent,
    InviteModalComponent,
    ExploreModalComponent,
    ItineraryTabComponent,
    EditTripModalComponent,
    TripMapComponent,
    BudgetTabComponent,
    AddExpenseModalComponent,
    TravellersTabComponent,
    RemoveMemberConfirmComponent,
    ChecklistTabComponent,
    AnnouncementsCardComponent,
    PollsCardComponent,
    PollComposerComponent,
    SettleUpCardComponent,
    StayEditorComponent,
    DaySkyComponent,
    DuplicateTripComponent,
    ChecklistImportComponent,
    AddChecklistItemModalComponent,
  ],
  imports: [
    SharedModule,
    RouterModule.forChild(routes),
    MatDatepickerModule,
    MatInputModule,
    MatFormFieldModule,
    DragDropModule,
  ],
})
export class TripPlannerModule {}
