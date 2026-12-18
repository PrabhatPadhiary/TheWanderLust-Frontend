import { Component, Inject, OnInit } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { TripExtrasService, ShareLinks, messageFrom } from '../../../../services/trip-extras.service';
import { StoryActionsService } from '../../../../services/story-actions.service';

export interface InviteModalData {
  tripId: string;
  tripName: string;
  /** The owner can replace a link (the old one stops working). */
  isOwner?: boolean;
}

/**
 * Invite, as in the app: one lasting link per role (editor or viewer), the
 * same each time, to copy, share or show as a QR code for a friend to scan.
 * The owner can swap a link for a new one if it was forwarded too far.
 */
@Component({
  selector: 'app-invite-modal',
  templateUrl: './invite-modal.component.html',
  styleUrls: ['./invite-modal.component.scss'],
  standalone: false
})
export class InviteModalComponent implements OnInit {
  selectedRole: 'member' | 'viewer' = 'member';
  links: ShareLinks | null = null;
  loading = true;
  resetting = false;
  copied = false;
  error = '';
  qr: SafeHtml | null = null;
  readonly canShare = typeof navigator !== 'undefined' && !!navigator.share;

  constructor(
    public dialogRef: MatDialogRef<InviteModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: InviteModalData,
    private extras: TripExtrasService,
    private actions: StoryActionsService,
    private sanitizer: DomSanitizer,
  ) {}

  ngOnInit(): void {
    this.extras.getShareLinks(this.data.tripId)
      .then(l => { this.links = l; this.drawQr(); })
      .catch(err => { this.error = messageFrom(err, 'Couldn\'t get the invite link. Check your connection and try again.'); })
      .finally(() => { this.loading = false; });
  }

  get inviteUrl(): string {
    const id = this.links?.[this.selectedRole]?.id;
    return id ? `${window.location.origin}/join/${id}` : '';
  }

  get roleLabel(): string { return this.selectedRole === 'member' ? 'editor' : 'viewer'; }

  pickRole(role: 'member' | 'viewer'): void {
    this.selectedRole = role;
    this.copied = false;
    this.drawQr();
  }

  private drawQr(): void {
    const url = this.inviteUrl;
    if (!url) { this.qr = null; return; }
    // Loaded only here (it's not needed anywhere else on the site).
    import('qrcode')
      .then((m: any) => {
        // An older-style package: its functions may sit on .default.
        const lib = typeof m.toCanvas === 'function' ? m : m.default;
        return lib.toString(url, { type: 'svg', errorCorrectionLevel: 'M', margin: 1, color: { dark: '#1C2833', light: '#FFFFFF' } });
      })
      .then((svg: string) => { if (url === this.inviteUrl) this.qr = this.sanitizer.bypassSecurityTrustHtml(svg); })
      .catch(() => { this.qr = null; });
  }

  copyLink(): void {
    if (!this.inviteUrl) return;
    navigator.clipboard?.writeText(this.inviteUrl).then(() => {
      this.copied = true;
      setTimeout(() => { this.copied = false; }, 2000);
    });
  }

  share(): void {
    if (!this.inviteUrl || !navigator.share) return;
    navigator.share({
      title: this.data.tripName,
      text: `Join "${this.data.tripName}" on Wayraa`,
      url: this.inviteUrl,
    }).catch(() => {});
  }

  async resetLink(): Promise<void> {
    if (this.resetting) return;
    const ok = await this.actions.choose({
      title: `Make a new ${this.roleLabel} link?`,
      message: 'The current link stops working. People who already joined stay on the trip.',
      options: [{ key: 'reset', label: 'Make a new link', danger: true }],
    });
    if (ok !== 'reset') return;
    this.resetting = true;
    try {
      this.links = await this.extras.resetShareLink(this.data.tripId, this.selectedRole);
      this.copied = false;
      this.drawQr();
    } catch (err) {
      this.error = messageFrom(err, 'Couldn\'t make a new link. Please try again.');
    } finally {
      this.resetting = false;
    }
  }

  selectInput(event: Event): void {
    (event.target as HTMLInputElement).select();
  }

  close(): void {
    this.dialogRef.close();
  }
}
