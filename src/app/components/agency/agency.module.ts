import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule, Routes } from '@angular/router';
import { AgencyPageComponent } from './agency-page.component';

const routes: Routes = [
  {
    path: '',
    component: AgencyPageComponent,
    data: {
      seo: {
        title: 'For travel agencies · Send trips, not PDFs · Wayraa',
        description: 'Send customers one link with the day-by-day plan, your logo and your WhatsApp. No app needed, and they get live updates when plans change. Free for travel agencies.',
      },
    },
  },
];

/** wayraa.com/agency: the pitch for travel agencies, registering, and editing your agency. */
@NgModule({
  declarations: [AgencyPageComponent],
  imports: [CommonModule, FormsModule, RouterModule.forChild(routes)],
})
export class AgencyModule {}
