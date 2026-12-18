import { Component, OnInit, inject } from '@angular/core';
import { Router } from '@angular/router';
import { NavHistoryService } from '../../services/nav-history.service';
import { ToastrService } from 'ngx-toastr';
import { AccountService, BlockedPerson } from '../../services/account.service';
import { AuthService } from '../../services/auth.service';
import { AgencyCard, AgencyForm, AgencyService } from '../../services/agency.service';
import { StoryActionsService } from '../../services/story-actions.service';
import { HttpErrorResponse } from '@angular/common/http';

/**
 * Settings — the app's settings, apart from your profile: account (email,
 * how you sign in, change password), privacy and safety (people you've
 * blocked, with Unblock), about (privacy policy, terms), log out and delete
 * account (type DELETE to confirm). Also the travel agency profile, which
 * makes this an agency account (its trips show the agency).
 */
@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.scss'],
  standalone: false,
})
export class SettingsComponent implements OnInit {
  blocked: BlockedPerson[] = [];
  blockedLoading = true;
  unblocking: string | null = null;
  methods = { google: false, password: false };

  agency: AgencyCard | null = null;
  agencyLoading = true;
  agencyEditing = false;
  agencySaving = false;
  agencyError = '';
  logoBusy = false;
  agencyForm: AgencyForm = { name: '', phone: null, whatsApp: null, email: null, website: null, city: null };

  deleteOpen = false;
  deleteText = '';
  deleting = false;
  deleteError = '';

  constructor(
    public auth: AuthService,
    private account: AccountService,
    private router: Router,
    private toastr: ToastrService,
    private agencies: AgencyService,
    private actions: StoryActionsService,
  ) {}

  async ngOnInit(): Promise<void> {
    await this.auth.authReady;
    if (!this.auth.isLoggedIn) {
      this.router.navigate(['/']);
      return;
    }
    this.methods = this.auth.signInMethods();
    this.agencies.getMine()
      .then(a => { this.agency = a; })
      .catch(() => { /* shows as not set up; saving still works */ })
      .finally(() => { this.agencyLoading = false; });
    this.account.getBlocked().subscribe({
      next: (list) => { this.blocked = list || []; this.blockedLoading = false; },
      error: () => { this.blockedLoading = false; },
    });
  }

  // ── Travel agency ──

  editAgency(): void {
    const a = this.agency;
    this.agencyForm = {
      name: a?.name || '',
      city: a?.city || null,
      phone: a?.phone || null,
      whatsApp: a?.whatsApp ? '+' + a.whatsApp : null,
      email: a?.email || null,
      website: a?.website || null,
    };
    this.agencyError = '';
    this.agencyEditing = true;
  }

  async saveAgency(): Promise<void> {
    if (this.agencySaving || !this.agencyForm.name.trim()) return;
    this.agencySaving = true;
    this.agencyError = '';
    const first = !this.agency;
    try {
      this.agency = await this.agencies.save(this.agencyForm);
      this.agencyEditing = !!first; // first time: stay to add the logo
      this.toastr.success(first ? 'Agency profile saved. Add your logo, then you\'re set.' : 'Agency profile saved.');
    } catch (e) {
      this.agencyError = this.errorText(e, 'Couldn\'t save. Please try again.');
    } finally {
      this.agencySaving = false;
    }
  }

  async pickLogo(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.logoBusy = true;
    this.agencyError = '';
    try {
      this.agency = await this.agencies.uploadLogo(file);
    } catch (e) {
      this.agencyError = this.errorText(e, 'Couldn\'t upload the logo. Please try again.');
    } finally {
      this.logoBusy = false;
    }
  }

  async removeLogo(): Promise<void> {
    this.logoBusy = true;
    try { this.agency = await this.agencies.removeLogo(); }
    catch { this.agencyError = 'Couldn\'t remove the logo. Please try again.'; }
    finally { this.logoBusy = false; }
  }

  async removeAgency(): Promise<void> {
    const ok = await this.actions.choose({
      title: 'Switch back to a personal account?',
      message: 'Your agency details and logo are removed, and your trips stop showing them. The trips themselves stay.',
      options: [{ key: 'remove', label: 'Switch back', danger: true }],
    });
    if (ok !== 'remove') return;
    this.agencySaving = true;
    try {
      await this.agencies.remove();
      this.agency = null;
      this.agencyEditing = false;
    } catch {
      this.agencyError = 'Couldn\'t switch back. Please try again.';
    } finally {
      this.agencySaving = false;
    }
  }

  private errorText(e: unknown, fallback: string): string {
    const err = (e as HttpErrorResponse)?.error;
    return typeof err === 'string' && err.length < 200 ? err : fallback;
  }

  get signInLabel(): string {
    const { google, password } = this.methods;
    return google && password ? 'Google and email' : google ? 'Google' : password ? 'Email and password' : '—';
  }

  async changePassword(): Promise<void> {
    try {
      const to = await this.auth.sendPasswordReset();
      this.toastr.success(`A link to set a new password is on its way to ${to}.`);
    } catch (e: any) {
      this.toastr.error(e?.message || 'Could not send the link.');
    }
  }

  unblock(p: BlockedPerson): void {
    if (this.unblocking) return;
    this.unblocking = p.id;
    this.account.unblock(p.id).subscribe({
      next: () => {
        this.blocked = this.blocked.filter(b => b.id !== p.id);
        this.unblocking = null;
        this.toastr.success(`${p.name || 'They'} can be seen again.`);
      },
      error: () => { this.unblocking = null; this.toastr.error('Couldn\'t unblock. Please try again.'); },
    });
  }

  initials(name: string | null): string {
    return (name || 'T').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
  }

  async logOut(): Promise<void> {
    await this.auth.logout();
    this.router.navigate(['/']);
  }

  openDelete(): void { this.deleteText = ''; this.deleteError = ''; this.deleteOpen = true; }
  get canDelete(): boolean { return this.deleteText.trim().toUpperCase() === 'DELETE' && !this.deleting; }

  confirmDelete(): void {
    if (!this.canDelete) return;
    this.deleting = true;
    this.deleteError = '';
    this.account.deleteAccount().subscribe({
      next: () => {
        this.deleteOpen = false;
        this.toastr.success('Your account and data have been removed. Safe travels!');
        this.router.navigate(['/']);
      },
      error: () => {
        this.deleting = false;
        this.deleteError = 'Could not delete your account. Please try again.';
      },
    });
  }

  private readonly navHistory = inject(NavHistoryService);

  /** Back to wherever you came from (Profile, the avatar menu on any page…). */
  back(): void { this.navHistory.back('/'); }
}
