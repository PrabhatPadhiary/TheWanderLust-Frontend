import { AgencyCard } from './agency.service';
import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, BehaviorSubject } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from '../../environments/environment';

export interface CreateTripPlaceDto {
  placeId: string;
  placeName: string;
  vicinity?: string | null;
  rating?: number | null;
  userRatingsTotal?: number | null;
  photoUrl?: string | null;
  category: string;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface TripPlaceResponse {
  id: string;
  placeId: string;
  placeName: string;
  category: string;
}

export interface CreateTripDestinationDto {
  googlePlaceId: string;
  name: string;
  latitude?: number;
  longitude?: number;
  photoUrl?: string | null;
  order?: number;
  startDate?: string | null;
  endDate?: string | null;
}

export interface TripDestinationResponse {
  id: string;
  googlePlaceId: string;
  name: string;
  latitude?: number;
  longitude?: number;
  photoUrl?: string | null;
  order?: number;
  startDate?: string | null;
  endDate?: string | null;
  places?: TripPlaceDetailResponse[];
}

export interface TripPlaceDetailResponse {
  id: string;
  placeId: string;
  placeName: string;
  vicinity?: string | null;
  rating?: number | null;
  userRatingsTotal?: number | null;
  photoUrl?: string | null;
  category: string;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  createdAt?: string;
  // A stay (category "stay"): made by hand, and its nights / booking.
  isCustom?: boolean;
  checkIn?: string | null;
  checkOut?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  bookingUrl?: string | null;
  confirmationCode?: string | null;
}

export interface CreateTripDto {
  name: string;
  description?: string;
  startDate?: string | null;
  endDate?: string | null;
  coverPhotoUrl?: string | null;
  travelersCount?: number;
  primaryDestination?: string;
  destination?: {
    googlePlaceId: string;
    name: string;
    latitude: number;
    longitude: number;
    photoUrl?: string | null;
    startDate?: string | null;
    endDate?: string | null;
  };
}

export interface TripMemberResponse {
  userId: string;
  name: string;
  email: string;
  role: string;
  joinedAt: string;
  photoUrl?: string | null;
}

export interface TripExpenseResponse {
  id: string;
  title: string;
  amount: number;
  category: 'stay' | 'food' | 'activity' | 'transport' | 'other';
  date: string;
  paidByMemberId: string;
  paidByName: string;
  notes?: string;
  createdByUserId?: string | null;
  /** Who shares it; everyone on the trip when it was never split. */
  splitWith?: string[];
  splitMode?: SplitMode;
  /** As entered (amounts or percents); null when equal. */
  splitValues?: SplitValue[] | null;
  /** What each person's part comes to, in money. */
  shares?: { userId: string; amount: number }[] | null;
  createdAt: string;
  updatedAt: string;
}

export type SplitMode = 'equal' | 'amount' | 'percent';
export interface SplitValue { userId: string; value: number; }

export interface CreateTripExpenseDto {
  title: string;
  amount: number;
  category: string;
  date: string;
  paidByMemberId: string;
  paidByName: string;
  notes?: string;
  /** Leave all three out to keep the split as it is. */
  splitWith?: string[];
  splitMode?: SplitMode;
  splitValues?: SplitValue[];
}

export interface UpdateTripExpenseDto extends CreateTripExpenseDto {}

export interface SetTripBudgetDto {
  totalBudget: number;
  currency?: string;
}

export interface InvitationResponse {
  id: string;
  tripId: string;
  role: string;
  expiresAt: string;
}

export interface InvitationPreviewResponse {
  id: string;
  role: string;
  alreadyMember?: boolean;
  expiresAt: string;
  trip: {
    id: string;
    name: string;
    description?: string;
    primaryDestination?: string;
    coverPhotoUrl?: string | null;
  };
}

/** What anyone with the link can see before signing in (GET /join/{id}/preview). */
export interface InvitationPublicPreview {
  id: string;
  role: string;
  trip: {
    id: string;
    name: string;
    primaryDestination?: string | null;
    startDate?: string | null;
    endDate?: string | null;
    stopNames: string[];
    primaryPlaceId?: string | null;
    travellerCount: number;
    ownerFirstName?: string | null;
    ownerPhotoUrl?: string | null;
  };
}

export interface PendingInvitationResponse {
  id: string;
  tripId: string;
  role: string;
  expiresAt: string;
  usedBy: string | null;
  createdAt: string;
}

export interface ChecklistItemResponse {
  id: string;
  title: string;
  category: string;
  dueDate: string | null;
  assignedToUserId: string | null;
  assignedToName: string | null;
  isCompleted: boolean;
  completedAt: string | null;
  createdAt: string;
  order: number;
}

export interface CreateChecklistItemDto {
  title: string;
  category?: string;
  dueDate?: string | null;
  assignedToUserId?: string | null;
}

export interface UpdateChecklistItemDto {
  title?: string;
  category?: string;
  dueDate?: string | null;
  assignedToUserId?: string | null;
}

export interface TripResponse {
  id: string;
  name: string;
  startDate?: string | null;
  endDate?: string | null;
  status: string;
  primaryDestination?: string;
  /** The main stop (its name on cards, its photo): the chosen one, else the first. */
  primaryDestinationId?: string | null;
  travelersCount?: number;
  description?: string;
  coverPhotoUrl?: string | null;
  createdAt?: string;
  totalBudget?: number | null;
  currency?: string | null;
  destinations?: TripDestinationResponse[];
  members?: TripMemberResponse[];
  placeIds?: string[];
  /** Each stop in route order (trip list only). */
  stops?: { latitude?: number | null; longitude?: number | null; name?: string | null; startDate?: string | null; endDate?: string | null }[];
  /** Trip list only: everyone on it (members holds just the first few). */
  memberCount?: number;
  /** Trip list only: how far the plan got, and what was spent. */
  summary?: { plannedDays?: number; itineraryItems?: number; spent?: number } | null;
  /** Made by a travel agency for its customers: simpler (no budget or polls). */
  isAgencyTrip?: boolean;
  /** Trip detail only: the agency that made it (agency trips). */
  agency?: AgencyCard | null;
}

export interface ItineraryItemResponse {
  id: string;
  tripId: string;
  destinationId: string;
  tripPlaceId: string | null;
  title: string;
  category: string;
  scheduledDate: string;
  startTime: string | null;
  endTime: string | null;
  notes: string | null;
  createdAt: string;
  slot?: string | null;
  sortOrder?: number | null;
}

export interface CreateItineraryItemDto {
  destinationId: string;
  tripPlaceId?: string | null;
  title: string;
  category?: string;
  scheduledDate: string;
  startTime?: string | null;
  endTime?: string | null;
  notes?: string | null;
  /** Part of the day, as the app plans it: morning | afternoon | evening | anytime. */
  slot?: string | null;
  sortOrder?: number | null;
}

export interface UpdateItineraryItemDto {
  destinationId?: string;
  tripPlaceId?: string | null;
  title?: string;
  category?: string;
  scheduledDate?: string;
  startTime?: string | null;
  endTime?: string | null;
  notes?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class TripService {
  private http = inject(HttpClient);
  private authService = inject(AuthService);

  private tripsSubject = new BehaviorSubject<TripResponse[]>([]);
  public trips$ = this.tripsSubject.asObservable();

  get tripsCache(): TripResponse[] {
    return this.tripsSubject.value;
  }

  addPlaceIdToTrip(tripId: string, placeId: string): void {
    const trips = this.tripsSubject.value;
    const trip = trips.find(t => t.id === tripId);
    if (trip) {
      if (!trip.placeIds) trip.placeIds = [];
      if (!trip.placeIds.includes(placeId)) {
        trip.placeIds.push(placeId);
        this.tripsSubject.next([...trips]);
      }
    }
  }

  private tripsLoaded = false;

  createTrip(dto: CreateTripDto): Observable<TripResponse> {
    return new Observable(observer => {
      this.authService.getFirebaseToken().then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.post<TripResponse>(`${environment.apiUrl}/Trips`, dto, { headers })
          .subscribe({
            next: (res) => {
              // Push new trip into cache
              this.tripsSubject.next([...this.tripsSubject.value, res]);
              observer.next(res);
              observer.complete();
            },
            error: (err) => observer.error(err)
          });
      });
    });
  }

  getTripByDestination(googlePlaceId: string): Observable<TripResponse> {
    return new Observable(observer => {
      this.authService.getFirebaseToken().then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.get<TripResponse>(`${environment.apiUrl}/Trips/by-destination/${googlePlaceId}`, { headers })
          .subscribe({ next: (res) => { observer.next(res); observer.complete(); }, error: (err) => observer.error(err) });
      });
    });
  }

  getAllTrips(forceRefresh = false): Observable<TripResponse[]> {
    return new Observable(observer => {
      // Return cached data if already loaded and no force refresh
      if (this.tripsLoaded && !forceRefresh) {
        observer.next(this.tripsSubject.value);
        observer.complete();
        return;
      }

      // Wait for Firebase to restore auth state before attempting the request
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.get<TripResponse[]>(`${environment.apiUrl}/Trips`, { headers })
          .subscribe({
            next: (res) => {
              this.tripsSubject.next(res);
              this.tripsLoaded = true;
              observer.next(res);
              observer.complete();
            },
            error: (err) => observer.error(err)
          });
      });
    });
  }

  getTrip(tripId: string): Observable<TripResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken().then(token => {
          if (!token) { observer.error('Not authenticated'); return; }
          const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
          this.http.get<TripResponse>(`${environment.apiUrl}/Trips/${tripId}`, { headers })
            .subscribe({ next: (res) => { observer.next(res); observer.complete(); }, error: (err) => observer.error(err) });
        })
      );
    });
  }

  clearCache(): void {
    this.tripsLoaded = false;
    this.tripsSubject.next([]);
  }

  addDestination(tripId: string, dto: CreateTripDestinationDto): Observable<TripDestinationResponse> {
    return new Observable(observer => {
      this.authService.getFirebaseToken().then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.post<TripDestinationResponse>(`${environment.apiUrl}/Trips/${tripId}/destinations`, dto, { headers })
          .subscribe({
            next: (res) => { observer.next(res); observer.complete(); },
            error: (err) => observer.error(err)
          });
      });
    });
  }

  addPlace(tripId: string, destinationId: string, dto: CreateTripPlaceDto): Observable<TripPlaceResponse> {
    return new Observable(observer => {
      this.authService.getFirebaseToken().then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.post<TripPlaceResponse>(
          `${environment.apiUrl}/Trips/${tripId}/destinations/${destinationId}/places`,
          dto, { headers }
        ).subscribe({
          next: (res) => { observer.next(res); observer.complete(); },
          error: (err) => observer.error(err)
        });
      });
    });
  }

  deleteTrip(tripId: string): Observable<void> {
    return new Observable(observer => {
      this.authService.getFirebaseToken().then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.delete<void>(`${environment.apiUrl}/Trips/${tripId}`, { headers })
          .subscribe({
            next: (res) => {
              // Remove from cache
              this.tripsSubject.next(this.tripsSubject.value.filter(t => t.id !== tripId));
              observer.next(res);
              observer.complete();
            },
            error: (err) => observer.error(err)
          });
      });
    });
  }

  deleteDestination(tripId: string, destinationId: string): Observable<void> {
    return new Observable(observer => {
      this.authService.getFirebaseToken().then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.delete<void>(`${environment.apiUrl}/Trips/${tripId}/destinations/${destinationId}`, { headers })
          .subscribe({
            next: (res) => { observer.next(res); observer.complete(); },
            error: (err) => observer.error(err)
          });
      });
    });
  }

  deletePlace(placeId: string): Observable<void> {
    return new Observable(observer => {
      this.authService.getFirebaseToken().then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.delete<void>(`${environment.apiUrl}/trip-places/${placeId}`, { headers })
          .subscribe({
            next: (res) => { observer.next(res); observer.complete(); },
            error: (err) => observer.error(err)
          });
      });
    });
  }

  joinTrip(inviteId: string): Observable<TripResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.post<TripResponse>(`${environment.apiUrl}/join/${inviteId}`, {}, { headers })
          .subscribe({
            next: (res) => { observer.next(res); observer.complete(); },
            error: (err) => observer.error(err)
          });
      });
    });
  }

  /** Public invite preview: no sign-in needed. */
  getInvitationPublicPreview(inviteId: string): Observable<InvitationPublicPreview> {
    return this.http.get<InvitationPublicPreview>(`${environment.apiUrl}/join/${encodeURIComponent(inviteId)}/preview`);
  }

  getInvitation(inviteId: string): Observable<InvitationPreviewResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.get<InvitationPreviewResponse>(`${environment.apiUrl}/join/${inviteId}`, { headers })
          .subscribe({
            next: (res) => { observer.next(res); observer.complete(); },
            error: (err) => observer.error(err)
          });
      });
    });
  }

  createInvitation(tripId: string, role: string, expiresInHours: number = 48): Observable<InvitationResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.post<InvitationResponse>(`${environment.apiUrl}/trips/${tripId}/invitations`, { role, expiresInHours }, { headers })
          .subscribe({
            next: (res) => { observer.next(res); observer.complete(); },
            error: (err) => observer.error(err)
          });
      });
    });
  }

  updateTrip(tripId: string, dto: { name?: string; startDate?: string | null; endDate?: string | null; travelersCount?: number; status?: string }): Observable<TripResponse> {
    return new Observable(observer => {
      this.authService.getFirebaseToken().then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.put<TripResponse>(`${environment.apiUrl}/Trips/${tripId}`, dto, { headers })
          .subscribe({
            next: (res) => { observer.next(res); observer.complete(); },
            error: (err) => observer.error(err)
          });
      });
    });
  }

  // ===== EXPENSES =====

  getExpenses(tripId: string): Observable<TripExpenseResponse[]> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.get<TripExpenseResponse[]>(`${environment.apiUrl}/Trips/${tripId}/expenses`, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  addExpense(tripId: string, dto: CreateTripExpenseDto): Observable<TripExpenseResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.post<TripExpenseResponse>(`${environment.apiUrl}/Trips/${tripId}/expenses`, dto, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  updateExpense(tripId: string, expenseId: string, dto: UpdateTripExpenseDto): Observable<TripExpenseResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.put<TripExpenseResponse>(`${environment.apiUrl}/Trips/${tripId}/expenses/${expenseId}`, dto, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  deleteExpense(tripId: string, expenseId: string): Observable<void> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.delete<void>(`${environment.apiUrl}/Trips/${tripId}/expenses/${expenseId}`, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  // ===== BUDGET =====

  setBudget(tripId: string, dto: SetTripBudgetDto): Observable<{ totalBudget: number; currency?: string }> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.put<{ totalBudget: number; currency?: string }>(`${environment.apiUrl}/Trips/${tripId}/budget`, dto, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  // ===== CHECKLIST =====

  getChecklist(tripId: string): Observable<ChecklistItemResponse[]> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.get<ChecklistItemResponse[]>(`${environment.apiUrl}/Trips/${tripId}/checklist`, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  addChecklistItem(tripId: string, dto: CreateChecklistItemDto): Observable<ChecklistItemResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.post<ChecklistItemResponse>(`${environment.apiUrl}/Trips/${tripId}/checklist`, dto, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  updateChecklistItem(tripId: string, itemId: string, dto: UpdateChecklistItemDto): Observable<ChecklistItemResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.put<ChecklistItemResponse>(`${environment.apiUrl}/Trips/${tripId}/checklist/${itemId}`, dto, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  toggleChecklistItem(tripId: string, itemId: string): Observable<ChecklistItemResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.patch<ChecklistItemResponse>(`${environment.apiUrl}/Trips/${tripId}/checklist/${itemId}/toggle`, {}, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  deleteChecklistItem(tripId: string, itemId: string): Observable<void> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.delete<void>(`${environment.apiUrl}/Trips/${tripId}/checklist/${itemId}`, { headers })
          .subscribe({ next: () => { observer.next(); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  // ===== MEMBERS =====

  getInvitations(tripId: string): Observable<PendingInvitationResponse[]> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.get<PendingInvitationResponse[]>(`${environment.apiUrl}/trips/${tripId}/invitations`, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  revokeInvitation(tripId: string, inviteId: string): Observable<void> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.delete<void>(`${environment.apiUrl}/trips/${tripId}/invitations/${inviteId}`, { headers })
          .subscribe({ next: () => { observer.next(); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  updateMemberRole(tripId: string, userId: string, role: string): Observable<void> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.put<void>(`${environment.apiUrl}/Trips/${tripId}/members/${userId}/role`, { role }, { headers })
          .subscribe({ next: () => { observer.next(); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  removeMember(tripId: string, userId: string): Observable<void> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.delete<void>(`${environment.apiUrl}/Trips/${tripId}/members/${userId}`, { headers })
          .subscribe({ next: () => { observer.next(); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  // ===== ITINERARY =====

  updateDestinationDates(tripId: string, destinations: { destinationId: string; startDate: string | null; endDate: string | null }[]): Observable<any> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.put<any>(`${environment.apiUrl}/Trips/${tripId}/destinations/dates`, destinations, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  getItinerary(tripId: string): Observable<ItineraryItemResponse[]> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.get<ItineraryItemResponse[]>(`${environment.apiUrl}/trips/${tripId}/itinerary`, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  createItineraryItem(tripId: string, dto: CreateItineraryItemDto): Observable<ItineraryItemResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.post<ItineraryItemResponse>(`${environment.apiUrl}/trips/${tripId}/itinerary`, dto, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  updateItineraryItem(tripId: string, itemId: string, dto: UpdateItineraryItemDto): Observable<ItineraryItemResponse> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.put<ItineraryItemResponse>(`${environment.apiUrl}/trips/${tripId}/itinerary/${itemId}`, dto, { headers })
          .subscribe({ next: res => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  deleteItineraryItem(tripId: string, itemId: string): Observable<void> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
        this.http.delete<void>(`${environment.apiUrl}/trips/${tripId}/itinerary/${itemId}`, { headers })
          .subscribe({ next: () => { observer.next(); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }

  deleteItineraryOutsideRange(tripId: string, startDate: string, endDate: string): Observable<{ deleted: number }> {
    return new Observable(observer => {
      this.authService.authReady.then(() =>
        this.authService.getFirebaseToken()
      ).then(token => {
        if (!token) { observer.error('Not authenticated'); return; }
        const headers = new HttpHeaders({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });
        this.http.request<{ deleted: number }>('delete', `${environment.apiUrl}/trips/${tripId}/itinerary/outside-range`, {
          headers,
          body: { startDate, endDate }
        }).subscribe({ next: (res) => { observer.next(res); observer.complete(); }, error: err => observer.error(err) });
      });
    });
  }
}
