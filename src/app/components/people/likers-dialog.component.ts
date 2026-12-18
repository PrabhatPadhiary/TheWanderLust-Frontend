import { Component, Inject, OnInit, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { Liker, PeopleService } from '../../services/people.service';

/** Who liked a story (newest first). Tapping someone opens their profile. */
@Component({
  selector: 'app-likers-dialog',
  standalone: false,
  template: `
    <div class="lk">
      <header class="lk-head">
        <h2>{{ count === 1 ? '1 like' : count + ' likes' }}</h2>
        <button type="button" class="lk-close" (click)="ref.close()" aria-label="Close">✕</button>
      </header>
      <p class="lk-muted" *ngIf="loading" role="status">Loading…</p>
      <p class="lk-muted" *ngIf="!loading && error">{{ error }}</p>
      <p class="lk-muted" *ngIf="!loading && !error && !people.length">No likes yet.</p>
      <ul class="lk-list" *ngIf="people.length">
        <li *ngFor="let p of people">
          <button type="button" (click)="open(p)">
            <span class="lk-avatar">
              <img *ngIf="p.photoUrl" [src]="p.photoUrl | sized:'avatar'" alt="">
              <ng-container *ngIf="!p.photoUrl">{{ initials(p.name) }}</ng-container>
            </span>
            <span class="lk-name">{{ p.name || 'Traveller' }}</span>
            <span class="lk-heart" aria-hidden="true">♥</span>
          </button>
        </li>
      </ul>
    </div>
  `,
  styles: [`
    .lk { font-family: 'Poppins', sans-serif; color: #1C2833; padding: 18px 8px 10px; max-height: 70vh; overflow-y: auto; box-sizing: border-box; }
    .lk-head { display: flex; align-items: center; justify-content: space-between; padding: 0 12px 8px;
      h2 { margin: 0; font-size: 1.15rem; font-weight: 700; } }
    .lk-close { width: 34px; height: 34px; border-radius: 50%; border: none; background: #F0F3F5; cursor: pointer; }
    .lk-muted { padding: 10px 12px; margin: 0; color: #4F6070; font-size: 0.9rem; }
    .lk-list { list-style: none; margin: 0; padding: 0; }
    .lk-list button { width: 100%; display: flex; align-items: center; gap: 12px; padding: 9px 12px; border: none; background: none;
      border-radius: 12px; cursor: pointer; font-family: inherit; color: inherit; text-align: left; &:hover { background: #F4F7F9; } }
    .lk-avatar { width: 40px; height: 40px; border-radius: 50%; overflow: hidden; flex-shrink: 0; background: #3F5A73; color: #fff;
      font-size: 0.8rem; font-weight: 600; display: flex; align-items: center; justify-content: center; img { width: 100%; height: 100%; object-fit: cover; } }
    .lk-name { flex: 1; min-width: 0; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .lk-heart { color: #E05024; }
  `],
})
export class LikersDialogComponent implements OnInit {
  private api = inject(PeopleService);
  private router = inject(Router);
  people: Liker[] = [];
  loading = true;
  error = '';
  count: number;

  constructor(public ref: MatDialogRef<LikersDialogComponent>, @Inject(MAT_DIALOG_DATA) private data: { journalId: string; count: number }) {
    this.count = data.count;
  }

  async ngOnInit(): Promise<void> {
    try {
      this.people = await this.api.likers(this.data.journalId);
      this.count = Math.max(this.count, this.people.length);
    } catch {
      this.error = 'Couldn\'t load the likes.';
    } finally {
      this.loading = false;
    }
  }

  open(p: Liker): void {
    this.ref.close();
    this.router.navigate(['/traveller', p.id]);
  }

  initials(name: string): string {
    return (name || 'T').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }
}
