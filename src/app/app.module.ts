import { NgModule } from '@angular/core';
import { BrowserModule, provideClientHydration, withEventReplay } from '@angular/platform-browser';
import { CommonModule } from '@angular/common';

import { AppRoutingModule } from './app-routing.module';
import { SharedModule } from './shared/shared.module';
import { AppComponent } from './app.component';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { HttpClientModule } from '@angular/common/http';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { MatTooltipModule } from '@angular/material/tooltip';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { ToastrModule } from 'ngx-toastr';
import { MatDialogModule, MatDialogConfig, MAT_DIALOG_DEFAULT_OPTIONS } from '@angular/material/dialog';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatNativeDateModule } from '@angular/material/core';
import { MatInputModule } from '@angular/material/input';
import { MatFormFieldModule } from '@angular/material/form-field';
import { DragDropModule } from '@angular/cdk/drag-drop';
import { DestinationComponent } from './components/destination/destination.component';
import { AuthGateModalComponent } from './components/auth-gate-modal/auth-gate-modal.component';
import { AddDestinationDialogComponent } from './components/trip-planner/modals/add-destination-dialog/add-destination-dialog.component';
import { SiteFooterComponent } from './components/site-footer/site-footer.component';
import { TextLoopComponent } from './shared/motion/text-loop.component';
import { BlurInDirective } from './shared/motion/blur-in.directive';
import { MagneticDirective } from './shared/motion/magnetic.directive';
import { FavouritesComponent } from './components/favourites/favourites.component';
import { TripPlanModalComponent } from './components/trip-planner/modals/trip-plan-modal/trip-plan-modal.component';
import { MyTripsComponent } from './components/my-trips/my-trips.component';
import { HomeScreenHintComponent } from './components/home-screen-hint/home-screen-hint.component';
import { JoinTripComponent } from './components/join-trip/join-trip.component';
import { LegalComponent } from './components/legal/legal.component';
import { DownloadComponent } from './components/download/download.component';
import { AddToTripBtnComponent } from './components/add-to-trip-btn/add-to-trip-btn.component';
import { AddToTripModalComponent } from './components/add-to-trip-modal/add-to-trip-modal.component';
import { NotificationsComponent } from './components/notifications/notifications.component';
import { LandingPageV2Component } from './components/landing-page-v2/landing-page-v2.component';
import { CommunityComponent } from './components/community/community.component';
import { WriteJournalComponent } from './components/community/write-journal/write-journal.component';
import { JournalDetailComponent } from './components/community/journal-detail/journal-detail.component';
import { FeaturesComponent } from './components/features/features.component';
import { PricingComponent } from './components/pricing/pricing.component';
import { AboutComponent } from './components/about/about.component';
import { DeleteAccountComponent } from './components/delete-account/delete-account.component';
import { MyJournalsComponent } from './components/my-journals/my-journals.component';
import { ChoiceDialogComponent } from './components/choice-dialog/choice-dialog.component';

import { SettingsComponent } from './components/settings/settings.component';

@NgModule({
  declarations: [
    AppComponent,
    SettingsComponent,
    DestinationComponent,
    AuthGateModalComponent,
    AddDestinationDialogComponent,
    SiteFooterComponent,
    TextLoopComponent,
    BlurInDirective,
    MagneticDirective,
    FavouritesComponent,
    TripPlanModalComponent,
    MyTripsComponent,
    JoinTripComponent,
    LegalComponent,
    DownloadComponent,
    AddToTripBtnComponent,
    AddToTripModalComponent,
    NotificationsComponent,
    LandingPageV2Component,
    CommunityComponent,
    WriteJournalComponent,
    JournalDetailComponent,
    FeaturesComponent,
    PricingComponent,
    AboutComponent,
    DeleteAccountComponent,
    MyJournalsComponent,
    ChoiceDialogComponent,
  ],
  imports: [
    HomeScreenHintComponent,
    SharedModule,
    FormsModule,
    BrowserModule,
    CommonModule,
    AppRoutingModule,
    ReactiveFormsModule,
    HttpClientModule,
    MatTooltipModule,
    ToastrModule.forRoot({
      timeOut: 2500,
      positionClass: 'toast-bottom-center',
      preventDuplicates: false,
      toastClass: 'wl-toast',
      iconClasses: {
        success: 'wl-toast-success',
        error: 'wl-toast-error',
        info: 'wl-toast-info',
        warning: 'wl-toast-warning'
      },
      easeTime: 0,
      easing: 'ease',
      disableTimeOut: false,
      tapToDismiss: true,
      maxOpened: 1,
      autoDismiss: true,
    }),
    BrowserAnimationsModule,
    MatDialogModule,
    MatDatepickerModule,
    MatNativeDateModule,
    MatInputModule,
    MatFormFieldModule,
    DragDropModule
  ],
  providers: [
    provideAnimationsAsync(),
    // Public pages arrive pre-rendered (see app.routes.server.ts); reuse that HTML
    // instead of redrawing it, and replay clicks made before the app has loaded.
    provideClientHydration(withEventReplay()),
    // On touch phones, focus the sheet itself when a pop-up opens, not its first
    // text box: that would pop the keyboard up over the sheet straight away.
    {
      provide: MAT_DIALOG_DEFAULT_OPTIONS,
      useFactory: () => {
        const config = new MatDialogConfig();
        const touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
        if (touch) config.autoFocus = 'dialog';
        return config;
      },
    },
  ],
  bootstrap: [AppComponent]
})
export class AppModule { }
