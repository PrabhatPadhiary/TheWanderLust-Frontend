import { NgModule } from '@angular/core';
import { MatDialogModule } from '@angular/material/dialog';
import { SharedModule } from '../../shared/shared.module';
import { BookViewerComponent } from './book-viewer.component';

/** The Memories book viewer, loaded the first time a book is opened. */
@NgModule({
  declarations: [BookViewerComponent],
  imports: [SharedModule, MatDialogModule],
})
export class MemoriesModule {}

export { BookViewerComponent };
