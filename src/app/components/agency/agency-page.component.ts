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

/** The form as typed: numbers are the 10 digits after a fixed +91. */
interface Draft {
  name: string;
  city: string;
  phone: string;
  whatsApp: string;
  /** WhatsApp on the phone number (on by default for a new agency). */
  whatsAppSame: boolean;
  email: string;
  website: string;
}

const ALL_INDIA = 'All of India';
const INDIA_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
];
const INDIA_UTS = [
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi',
  'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];
const STEPS = 4;

/** The 10-digit local number from anything typed or stored ("+91 98765-43210", "098765…"). */
function localDigits(value: string | null | undefined): string {
  let d = String(value || '').replace(/\D/g, '');
  if (d.length > 10 && d.startsWith('91')) d = d.slice(2);
  if (d.length > 10 && d.startsWith('0')) d = d.replace(/^0+/, '');
  return d.slice(0, 10);
}
const isFull = (d: string) => localDigits(d).length === 10;
const pretty = (d: string) => { const x = localDigits(d); return x.length > 5 ? `${x.slice(0, 5)} ${x.slice(5)}` : x; };

function draftFrom(a: AgencyCard | null): Draft {
  const phone = localDigits(a?.phone);
  const wa = localDigits(a?.whatsApp);
  const whatsAppSame = !a || (!!wa && wa === phone);
  return {
    name: a?.name || '',
    city: a?.city || '',
    phone,
    whatsApp: whatsAppSame ? '' : wa,
    whatsAppSame,
    email: a?.email || '',
    website: a?.website || '',
  };
}

function payloadOf(d: Draft): AgencyForm {
  const wa = d.whatsAppSame ? d.phone : d.whatsApp;
  return {
    name: d.name.trim(),
    city: d.city.trim() || null,
    phone: isFull(d.phone) ? `+91 ${pretty(d.phone)}` : null,
    whatsApp: isFull(wa) ? `+91${localDigits(wa)}` : null,
    email: d.email.trim() || null,
    website: d.website.trim() || null,
  };
}

/**
 * wayraa.com/agency. Signed out or a personal account: the pitch ("Send
 * trips, not PDFs") with Register. Registering (sign in first if needed):
 * one question at a time (name, logo, contact), then how customers will see
 * the agency, ending on "You're an agency now". An agency already: one
 * form to edit it.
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

  readonly allIndia = ALL_INDIA;
  readonly states = INDIA_STATES;
  readonly uts = INDIA_UTS;
  readonly steps = [0, 1, 2, 3];
  readonly stepCopy = [
    { title: 'What\'s your agency called?', text: 'This is the name customers see on every trip you send.' },
    { title: 'Add your logo', text: 'It sits on your trips next to your name. A square logo looks best.' },
    { title: 'How do customers reach you?', text: 'Each one becomes a button on your trips. Most customers will tap WhatsApp.' },
    { title: 'Looking good', text: 'Customers see this on every trip you send. Go back to change anything, or edit it later.' },
  ];

  /** pitch | form; checking = working out which (signed in?) */
  view: 'pitch' | 'form' = 'pitch';
  checking = false;
  agency: AgencyCard | null = null;
  form: Draft = draftFrom(null);
  step = 0;
  /** Which way the steps slide: 1 forward, -1 back. */
  dir = 1;
  focused: string | null = null;
  saving = false;
  saved = false;
  shake = false;
  logoBusy = false;
  error = '';
  /** A logo picked while registering: shown at once, uploaded on register. */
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
      // Already on the form (from the saved copy) and still registering:
      // leave what's being typed alone.
      if (this.view === 'form' && !a && !this.agency) { /* keep the draft */ }
      else if (a || start) this.openForm(a);
    } catch { /* stays on the pitch; Register tries again */ }
    this.checking = false;
  }

  ngOnDestroy(): void {
    if (this.pendingLogoUrl) URL.revokeObjectURL(this.pendingLogoUrl);
    if (this.savedTimer) clearTimeout(this.savedTimer);
  }

  get registering(): boolean { return !this.agency; }
  /** An older free-text "Based in" (e.g. a city) still shows until they pick from the list. */
  get knownRegion(): boolean { return [ALL_INDIA, ...INDIA_STATES, ...INDIA_UTS].includes(this.form.city); }
  get logoUrl(): string | null { return this.registering ? this.pendingLogoUrl : this.agency?.logoUrl || null; }
  get dirty(): boolean { return !!this.agency && JSON.stringify(payloadOf(draftFrom(this.agency))) !== JSON.stringify(payloadOf(this.form)); }
  get hasContact(): boolean { return ['whatsApp', 'phone', 'email', 'website'].some(k => this.filled(k)); }
  get welcomeLabel(): string { return this.returnTo ? 'Back to my trip' : 'Make your first trip'; }
  get nextLabel(): string {
    if (this.step === STEPS - 1) return 'Register my agency';
    return this.step === 1 && !this.logoUrl ? 'Skip for now' : 'Continue';
  }

  /** Whether a contact button would show on the card. */
  filled(kind: string): boolean {
    const f = this.form;
    if (kind === 'whatsApp') return isFull(f.whatsAppSame ? f.phone : f.whatsApp);
    if (kind === 'phone') return isFull(f.phone);
    if (kind === 'email') return !!f.email.trim();
    if (kind === 'website') return !!f.website.trim();
    return false;
  }

  pretty(d: string): string { return pretty(d); }
  setNumber(key: 'phone' | 'whatsApp', value: string): void { this.form[key] = localDigits(value); }

  initials(name: string | null | undefined): string {
    return String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }

  focus(key: string): void { this.focused = key; }
  blur(key: string): void { if (this.focused === key) this.focused = null; }

  /** Enter in a field: the next one, or the step's button on the last. */
  enter(next: string | null, event: Event): void {
    event.preventDefault();
    if (next) document.getElementById(`agency-${next}`)?.focus();
    else this.submit();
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
    this.form = draftFrom(a);
    this.step = 0;
    this.view = 'form';
    this.scrollToForm(null); // no keyboard popping up on open
  }

  private scrollToForm(focusKey: string | null): void {
    setTimeout(() => {
      const top = this.formTop?.nativeElement;
      if (top) window.scrollTo({ top: Math.max(0, top.getBoundingClientRect().top + window.scrollY - 100), behavior: 'smooth' });
      if (focusKey) (document.getElementById(`agency-${focusKey}`) as HTMLInputElement | null)?.focus({ preventScroll: true });
    }, 60);
  }

  private fail(message: string, focusKey?: string): false {
    this.error = message;
    this.shake = false;
    setTimeout(() => { this.shake = true; }, 10);
    setTimeout(() => { this.shake = false; }, 500);
    if (focusKey) document.getElementById(`agency-${focusKey}`)?.focus();
    return false;
  }

  /** Is this step (or the whole form) good to go? Says what's missing if not. */
  private check(which: number | 'all'): boolean {
    const f = this.form;
    if ((which === 0 || which === 'all') && !f.name.trim()) return this.fail('Add your agency\'s name.', 'name');
    if (which === 2 || which === 'all') {
      if (!isFull(f.phone)) return this.fail('Add your 10-digit phone number.', 'phone');
      if (!f.whatsAppSame && f.whatsApp && !isFull(f.whatsApp)) return this.fail('The WhatsApp number needs 10 digits.', 'whatsApp');
    }
    this.error = '';
    return true;
  }

  submit(): void {
    if (!this.registering) { this.save(); return; }
    if (!this.check(this.step)) return;
    if (this.step < STEPS - 1) this.goTo(this.step + 1);
    else this.save();
  }

  goTo(step: number): void {
    this.error = '';
    this.dir = step > this.step ? 1 : -1;
    this.step = step;
    this.scrollToForm(null);
  }

  async save(): Promise<void> {
    if (this.saving || !this.check('all')) return;
    const first = this.registering;
    this.saving = true;
    this.error = '';
    try {
      let a = await this.agencies.save(payloadOf(this.form));
      if (first && this.pendingLogo) {
        try { a = await this.agencies.uploadLogo(this.pendingLogo); } catch { /* can be added again */ }
      }
      this.agency = a;
      this.form = draftFrom(a);
      this.clearPendingLogo();
      if (first) {
        this.welcome = true;
      } else {
        this.saved = true;
        if (this.savedTimer) clearTimeout(this.savedTimer);
        this.savedTimer = setTimeout(() => { this.saved = false; }, 1800);
      }
    } catch (e) {
      this.fail(this.errorText(e, 'Couldn\'t save. Please try again.'));
    } finally {
      this.saving = false;
    }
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
      message: 'Removed: your agency name, logo, phone, WhatsApp, email, website and the Verified badge. Customers stop seeing your agency card on your trips. '
        + 'Kept: all your trips and plans. Links you sent keep working, and customers who joined keep getting updates. '
        + 'You can register again anytime, but Verified has to be checked again.',
      options: [{ key: 'remove', label: 'Switch back', danger: true }],
    });
    if (ok !== 'remove') return;
    this.saving = true;
    try {
      await this.agencies.remove();
      this.agency = null;
      this.form = draftFrom(null);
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
