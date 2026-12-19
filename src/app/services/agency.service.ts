import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthService } from './auth.service';

/** A travel agency, as its trips show it (public page, trip screen). */
export interface AgencyCard {
  name: string;
  logoUrl: string | null;
  phone: string | null;
  /** Digits with country code, e.g. "919876543210". */
  whatsApp: string | null;
  email: string | null;
  website: string | null;
  city: string | null;
  /** Wayraa checked this agency: its trips show a tick. */
  verified?: boolean;
}

export type AgencyForm = Pick<AgencyCard, 'name' | 'phone' | 'whatsApp' | 'email' | 'website' | 'city'>;

/** Links for an agency's contact buttons. */
export function agencyContacts(a: AgencyCard | null | undefined, tripName?: string): { call: string | null; whatsApp: string | null; email: string | null; website: string | null } {
  if (!a) return { call: null, whatsApp: null, email: null, website: null };
  const text = tripName ? `?text=${encodeURIComponent(`Hi ${a.name}, about my trip "${tripName}": `)}` : '';
  return {
    call: a.phone ? `tel:${a.phone.replace(/[^\d+]/g, '')}` : null,
    whatsApp: a.whatsApp ? `https://wa.me/${a.whatsApp}${text}` : null,
    email: a.email ? `mailto:${a.email}` : null,
    website: a.website || null,
  };
}

/**
 * Agency accounts (backend: AgencyController): your agency profile and logo,
 * and switching a trip to an agency trip. Same login as everyone.
 */
@Injectable({ providedIn: 'root' })
export class AgencyService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    await this.auth.authReady;
    const token = await this.auth.getFirebaseToken();
    if (!token) throw new HttpErrorResponse({ status: 401, error: 'Not signed in' });
    const headers = new HttpHeaders({ Authorization: `Bearer ${token}` });
    return firstValueFrom(this.http.request<T>(method, `${environment.apiUrl}${path}`, { headers, body }));
  }

  // The last one seen, kept in this browser for the signed-in account, so
  // pages (Profile) show the right card at once and refresh it behind.
  private static readonly KEY = 'wayraa_agency_v1';
  private remember(a: AgencyCard | null | undefined): AgencyCard | null {
    const value = a || null;
    try {
      const uid = this.auth.currentUser?.id;
      if (uid && typeof localStorage !== 'undefined') localStorage.setItem(AgencyService.KEY, JSON.stringify({ uid, value }));
    } catch { /* storage off: just no head start */ }
    return value;
  }

  /** Report the agency on a trip (from its public link). reason: fake | impersonation | scam | other */
  reportAgency(shareId: string, reason: string): Promise<{ message: string }> {
    return this.call('POST', '/agencies/report', { shareId, reason, details: null });
  }

  /** The agency last loaded: the profile, null (personal) or undefined (not known yet). */
  peekMine(): AgencyCard | null | undefined {
    try {
      if (typeof localStorage === 'undefined') return undefined;
      const saved = JSON.parse(localStorage.getItem(AgencyService.KEY) || 'null');
      const uid = this.auth.currentUser?.id;
      return saved && uid && saved.uid === uid ? saved.value : undefined;
    } catch {
      return undefined;
    }
  }

  /** Your agency profile, or null for a personal account. */
  async getMine(): Promise<AgencyCard | null> {
    return this.remember((await this.call<{ agency: AgencyCard | null }>('GET', '/users/me/agency'))?.agency);
  }

  async save(form: AgencyForm): Promise<AgencyCard | null> {
    return this.remember((await this.call<{ agency: AgencyCard | null }>('PUT', '/users/me/agency', form))?.agency);
  }

  async remove(): Promise<void> {
    await this.call('DELETE', '/users/me/agency');
    this.remember(null);
  }

  async uploadLogo(file: File): Promise<AgencyCard | null> {
    const body = new FormData();
    body.append('file', file);
    return this.remember((await this.call<{ agency: AgencyCard | null }>('POST', '/users/me/agency/logo', body))?.agency);
  }

  async removeLogo(): Promise<AgencyCard | null> {
    return this.remember((await this.call<{ agency: AgencyCard | null }>('DELETE', '/users/me/agency/logo'))?.agency);
  }

  /** Make a trip an agency trip (turns its public link on) or a normal one. Owner only. */
  setAgencyTrip(tripId: string, isAgencyTrip: boolean): Promise<{ isAgencyTrip: boolean; publicLinkId: string | null }> {
    return this.call('PUT', `/trips/${encodeURIComponent(tripId)}/agency`, { isAgencyTrip });
  }

  /** Signed in: the trip's id if you're on it (from its public link), else null. */
  async myTripFromLink(shareId: string): Promise<string | null> {
    return (await this.call<{ tripId: string | null }>('GET', `/public/trips/${encodeURIComponent(shareId)}/me`))?.tripId || null;
  }

  /** "Get live updates": join an agency trip from its link, as a viewer. */
  joinFromLink(shareId: string): Promise<{ tripId: string; alreadyMember: boolean }> {
    return this.call('POST', `/public/trips/${encodeURIComponent(shareId)}/join`);
  }
}
