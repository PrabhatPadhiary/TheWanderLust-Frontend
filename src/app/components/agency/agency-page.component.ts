import { Component, ElementRef, OnDestroy, OnInit, PLATFORM_ID, ViewChild, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { AgencyCard, AgencyForm, AgencyService } from '../../services/agency.service';
import { StoryActionsService } from '../../services/story-actions.service';
import { AuthGateModalComponent } from '../auth-gate-modal/auth-gate-modal.component';

type FieldKey = keyof AgencyForm;
interface Field { key: FieldKey; label: string; icon: string; placeholder: string; max: number; required?: boolean; type?: string; inputmode?: string; autocomplete?: string }

const EMPTY: AgencyForm = { name: '', city: null, phone: null, whatsApp: null, email: null, website: null };

/**
 * wayraa.com/agency. Signed out or a personal account: the pitch ("Send
 * trips, not PDFs") with Register. Registering (sign in first if needed) or
 * an agency already: the form, with a live card showing how customers will
 * see the agency. Registering ends on "You're an agency now".
 *
 * The pitch is pre-rendered; everything signed-in happens in the browser.
 */
@Component({
  selector: 'app-agency-page',
  templateUrl: './agency-page.component.html',
  styleUrls: ['./agency-page.component.scss'],
  standalone: false,
})
export class AgencyPageComponent implements OnInit, OnDestroy {
  private auth = inject(AuthService);
  private agencies = inject(AgencyService);
  private dialog = inject(MatDialog);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private actions = inject(StoryActionsService);
  private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  @ViewChild('formTop') formTop?: ElementRef<HTMLElement>;

  readonly groups: { title: string; note?: string; fields: Field[] }[] = [
    {
      title: 'Your agency',
      fields: [
        { key: 'name', label: 'Agency name', icon: 'briefcase', placeholder: 'e.g. Himalayan Trails', max: 80, required: true, autocomplete: 'organization' },
        { key: 'city', label: 'Based in', icon: 'pin', placeholder: 'e.g. Manali, Himachal Pradesh', max: 80, autocomplete: 'address-level2' },
      ],
    },
    {
      title: 'How customers reach you',
      note: 'Each one becomes a button on your trips.',
      fields: [
        { key: 'whatsApp', label: 'WhatsApp', icon: 'whatsapp', placeholder: '+91 98765 43210', max: 20, inputmode: 'tel', type: 'tel' },
        { key: 'phone', label: 'Phone', icon: 'phone', placeholder: '+91 98765 43210', max: 30, inputmode: 'tel', type: 'tel', autocomplete: 'tel' },
        { key: 'email', label: 'Email', icon: 'mail', placeholder: 'hello@agency.com', max: 120, type: 'email', autocomplete: 'email' },
        { key: 'website', label: 'Website', icon: 'globe', placeholder: 'agency.com', max: 200, inputmode: 'url', autocomplete: 'url' },
      ],
    },
  ];

  /** pitch | form; checking = working out which (signed in?) */
  view: 'pitch' | 'form' = 'pitch';
  checking = false;
  agency: AgencyCard | null = null;
  form: AgencyForm = { ...EMPTY };
  focused: FieldKey | null = null;
  saving = false;
  saved = false;
  shake = false;
  logoBusy = false;
  error = '';
  /** A logo picked before registering: shown at once, uploaded on register. */
  pendingLogo: File | null = null;
  pendingLogoUrl: string | null = null;
  welcome = false;
  /** Came from a trip (its share pop-up): the welcome's button goes back to it. */
  private returnTo: string | null = null;
  private savedTimer: ReturnType<typeof setTimeout> | null = null;

  async ngOnInit(): Promise<void> {
    if (!this.isBrowser) return;
    const q = this.route.snapshot.queryParamMap;
    this.returnTo = q.get('returnTo');
    const start = q.get('start') === '1';
    const known = this.agencies.peekMine();
    if (known) this.openForm(known);
    this.checking = true;
    await this.auth.authReady;
    if (!this.auth.isLoggedIn) { this.checking = false; return; }
    try {
      const a = await this.agencies.getMine();
      if (a || start) this.openForm(a);
    } catch { /* stays on the pitch; Register tries again */ }
    this.checking = false;
  }

  ngOnDestroy(): void {
    if (this.pendingLogoUrl) URL.revokeObjectURL(this.pendingLogoUrl);
    if (this.savedTimer) clearTimeout(this.savedTimer);
  }

  get registering(): boolean { return !this.agency; }
  get logoUrl(): string | null { return this.registering ? this.pendingLogoUrl : this.agency?.logoUrl || null; }
  get dirty(): boolean { return !!this.agency && JSON.stringify(this.formFrom(this.agency)) !== JSON.stringify(this.form); }
  get hasContact(): boolean { return !!(this.filled('whatsApp') || this.filled('phone') || this.filled('email') || this.filled('website')); }
  get welcomeLabel(): string { return this.returnTo ? 'Back to my trip' : 'Make your first trip'; }

  filled(key: FieldKey): boolean { return !!(this.form[key] || '').trim(); }

  initials(name: string | null | undefined): string {
    return String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }

  /** "Register your agency": sign in if needed, then the form. */
  async register(): Promise<void> {
    this.error = '';
    await this.auth.authReady;
    if (!this.auth.isLoggedIn) {
      const ref = this.dialog.open(AuthGateModalComponent, {
        data: { heading: 'Sign in to register your agency' },
        panelClass: 'auth-gate-dialog',
        maxWidth: '420px',
        width: '400px',
      });
      const result = await firstValueFrom(ref.afterClosed());
      if (result?.type !== 'authenticated') return;
    }
    this.checking = true;
    let a: AgencyCard | null = null;
    try { a = await this.agencies.getMine(); } catch { /* register anyway */ }
    this.checking = false;
    this.openForm(a);
  }

  private openForm(a: AgencyCard | null): void {
    this.agency = a;
    this.form = this.formFrom(a);
    this.view = 'form';
    setTimeout(() => {
      const top = this.formTop?.nativeElement;
      if (top) window.scrollTo({ top: Math.max(0, top.getBoundingClientRect().top + window.scrollY - 90), behavior: 'smooth' });
      if (!a) (document.getElementById('agency-name') as HTMLInputElement | null)?.focus({ preventScroll: true });
    }, 60);
  }

  private formFrom(a: AgencyCard | null): AgencyForm {
    return a ? {
      name: a.name || '',
      city: a.city || null,
      phone: a.phone || null,
      whatsApp: a.whatsApp ? `+${a.whatsApp}` : null,
      email: a.email || null,
      website: a.website || null,
    } : { ...EMPTY };
  }

  blurField(key: FieldKey): void {
    if (this.focused === key) this.focused = null;
  }

  nextField(key: FieldKey, event: Event): void {
    const all = this.groups.flatMap(g => g.fields);
    const next = all[all.findIndex(f => f.key === key) + 1];
    if (!next) return; // the last one submits the form
    event.preventDefault();
    document.getElementById(`agency-${next.key}`)?.focus();
  }

  async save(): Promise<void> {
    if (this.saving) return;
    if (!this.form.name.trim()) {
      this.error = 'Add your agency\'s name.';
      this.bump();
      document.getElementById('agency-name')?.focus();
      return;
    }
    const first = this.registering;
    this.saving = true;
    this.error = '';
    try {
      let a = await this.agencies.save(this.form);
      if (first && this.pendingLogo) {
        try { a = await this.agencies.uploadLogo(this.pendingLogo); } catch { /* can be added again */ }
      }
      this.agency = a;
      this.form = this.formFrom(a);
      this.clearPendingLogo();
      if (first) {
        this.welcome = true;
      } else {
        this.saved = true;
        if (this.savedTimer) clearTimeout(this.savedTimer);
        this.savedTimer = setTimeout(() => { this.saved = false; }, 1800);
      }
    } catch (e) {
      this.error = this.errorText(e, 'Couldn\'t save. Please try again.');
      this.bump();
    } finally {
      this.saving = false;
    }
  }

  /** The head-shake on the button: "that's not right". */
  private bump(): void {
    this.shake = false;
    setTimeout(() => { this.shake = true; }, 10);
    setTimeout(() => { this.shake = false; }, 500);
  }

  async pickLogo(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { this.error = 'Choose an image for the logo.'; return; }
    if (file.size > 5 * 1024 * 1024) { this.error = 'That logo is over 5 MB. Try a smaller one.'; return; }
    this.error = '';
    if (this.registering) {
      this.clearPendingLogo();
      this.pendingLogo = file;
      this.pendingLogoUrl = URL.createObjectURL(file);
      return;
    }
    this.logoBusy = true;
    try { this.agency = await this.agencies.uploadLogo(file); }
    catch (e) { this.error = this.errorText(e, 'Couldn\'t upload the logo. Please try again.'); }
    finally { this.logoBusy = false; }
  }

  async removeLogo(): Promise<void> {
    if (this.registering) { this.clearPendingLogo(); return; }
    this.logoBusy = true;
    try { this.agency = await this.agencies.removeLogo(); }
    catch { this.error = 'Couldn\'t remove the logo. Please try again.'; }
    finally { this.logoBusy = false; }
  }

  private clearPendingLogo(): void {
    if (this.pendingLogoUrl) URL.revokeObjectURL(this.pendingLogoUrl);
    this.pendingLogo = null;
    this.pendingLogoUrl = null;
  }

  async switchBack(): Promise<void> {
    const ok = await this.actions.choose({
      title: 'Switch back to a personal account?',
      message: 'Your agency details and logo are removed, and your trips stop showing them. The trips themselves stay.',
      options: [{ key: 'remove', label: 'Switch back', danger: true }],
    });
    if (ok !== 'remove') return;
    this.saving = true;
    try {
      await this.agencies.remove();
      this.agency = null;
      this.form = { ...EMPTY };
      this.view = 'pitch';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      this.error = 'Couldn\'t switch back. Please try again.';
    } finally {
      this.saving = false;
    }
  }

  closeWelcome(go: boolean): void {
    this.welcome = false;
    if (!go) return;
    if (this.returnTo && this.returnTo.startsWith('/')) this.router.navigateByUrl(this.returnTo);
    else this.router.navigate(['/my-trips']);
  }

  private errorText(e: unknown, fallback: string): string {
    const err = (e as HttpErrorResponse)?.error;
    return typeof err === 'string' && err.length < 200 ? err : fallback;
  }
}
