import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

/**
 * Other travellers, as in the app: someone's public profile, the stories
 * you've liked, and who liked a story. Signed out works too (public data),
 * just without "liked by you" and "trips together".
 */

export interface StoryCard {
  id: string;
  title: string;
  destination: string;
  destinations?: string[] | null;
  startDate?: string | null;
  endDate?: string | null;
  vibes?: string | string[] | null;
  likesCount: number;
  commentsCount: number;
  publishedAt: string;
  createdAt: string;
  author: { id: string; name: string; photoUrl?: string | null };
  photos?: { id: string; url: string; order: number }[];
  /** The middle of its tagged places, for the map. */
  point?: { lat: number; lng: number } | null;
  isLiked?: boolean;
}

export interface TravellerProfile {
  author: { id: string; name: string; photoUrl: string | null; coverPhotoUrl: string | null; bio: string | null; joinedAt: string };
  isBlocked: boolean;
  storyCount: number;
  photosCount: number;
  /** Signed in, someone else: trips you're both on (null otherwise). */
  tripsTogether: number | null;
  /** Places you've both been (their stories, your ended trips and stories). */
  sharedPlaces: string[] | null;
  rank: { level: number; name: string } | null;
  stories: StoryCard[];
}

export interface Liker { id: string; name: string; photoUrl: string | null; likedAt: string }

@Injectable({ providedIn: 'root' })
export class PeopleService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  private async get<T>(path: string): Promise<T> {
    await this.auth.authReady;
    const token = await this.auth.getFirebaseToken();
    const headers = new HttpHeaders(token ? { Authorization: `Bearer ${token}` } : {});
    return firstValueFrom(this.http.get<T>(`${environment.apiUrl}${path}`, { headers }));
  }

  /** Someone's public profile; null when there's no such traveller. */
  async traveller(userId: string): Promise<TravellerProfile | null> {
    try {
      return await this.get<TravellerProfile>(`/Journals/by-author/${encodeURIComponent(userId)}`);
    } catch (e: any) {
      if (e?.status === 404 || e?.status === 400) return null;
      throw e;
    }
  }

  /** The stories you hearted, most recently liked first. */
  async liked(): Promise<StoryCard[]> {
    const r = await this.get<StoryCard[]>('/Journals/liked');
    return Array.isArray(r) ? r : [];
  }

  /** Who liked a story, newest first. */
  async likers(journalId: string): Promise<Liker[]> {
    const r = await this.get<Liker[]>(`/Journals/${encodeURIComponent(journalId)}/likes`);
    return Array.isArray(r) ? r : [];
  }
}
