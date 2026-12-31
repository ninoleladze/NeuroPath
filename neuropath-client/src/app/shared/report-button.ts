import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { ApiService } from '../core/api.service';
import { AuthService } from '../core/auth.service';
import { errorMessage } from '../core/errors';
import { Icon } from './icon';

/** Item types the API accepts that have a page in the client (see ReportService.ReportableTypes). */
export type ReportTarget = 'Team' | 'Exercise';
export type ReportReason = 'Spam' | 'Inappropriate' | 'Harassment' | 'Bug' | 'Other';

const DETAILS_MAX = 2000;

const REASONS: Record<ReportTarget, { value: ReportReason; label: string }[]> = {
  Team: [
    { value: 'Inappropriate', label: 'Offensive name or description' },
    { value: 'Harassment', label: 'Harassment or bullying' },
    { value: 'Spam', label: 'Spam or advertising' },
    { value: 'Other', label: 'Something else' },
  ],
  Exercise: [
    { value: 'Bug', label: "It doesn't work right" },
    { value: 'Inappropriate', label: 'Inappropriate content' },
    { value: 'Other', label: 'Something else' },
  ],
};

/**
 * "Report" link that opens a small inline form (reason + optional details) and sends it to
 * POST /api/reports. Admins handle reports on /admin/reports. Hidden for guests.
 */
@Component({
  selector: 'app-report-button',
  imports: [Icon],
  host: { '(keydown.escape)': 'close()' },
  template: `
    @if (auth.isLoggedIn()) {
      @if (sent()) {
        <p class="note small" role="status"><app-icon name="check" [size]="16" /> {{ sent() }}</p>
      } @else if (!open()) {
        <button #trigger type="button" class="btn btn-sm btn-ghost report-trigger" (click)="show()">
          <app-icon name="flag" [size]="15" /> {{ label() }}
        </button>
      } @else {
        <form class="report card" (submit)="$event.preventDefault(); send()" [attr.aria-labelledby]="id + '-title'">
          <h3 [id]="id + '-title'">{{ label() }}</h3>
          <fieldset>
            <legend class="small">What's wrong?</legend>
            @for (r of reasons(); track r.value) {
              <label class="choice">
                <input #firstChoice type="radio" [name]="id + '-reason'" [value]="r.value" [checked]="reason() === r.value" (change)="reason.set(r.value); error.set(null)" />
                <span>{{ r.label }}</span>
              </label>
            }
          </fieldset>
          <div class="field">
            <label [for]="id + '-details'">Details <span class="muted">(optional)</span></label>
            <textarea [id]="id + '-details'" class="input" rows="3" [attr.maxlength]="detailsMax" placeholder="Tell us what you saw." [value]="details()" (input)="details.set($any($event.target).value)"></textarea>
            <span class="hint">Only the NeuroPath team sees your report.</span>
          </div>
          @if (error(); as message) {
            <div class="alert alert-error" role="alert">{{ message }}</div>
          }
          <div class="row actions">
            <button type="submit" class="btn btn-sm btn-primary" [disabled]="busy()">{{ busy() ? 'Sending…' : 'Send report' }}</button>
            <button type="button" class="btn btn-sm btn-ghost" (click)="close()">Cancel</button>
          </div>
        </form>
      }
    }
  `,
  styles: `
    :host { display: block; }
    .report-trigger { color: var(--text-muted); gap: 6px; }
    .report-trigger:hover { color: var(--text); }
    .note { display: inline-flex; align-items: center; gap: 6px; margin: 0; color: var(--success); }
    .report { display: flex; flex-direction: column; gap: 12px; padding: 16px; max-width: 480px; }
    h3 { margin: 0; font-size: 1rem; }
    fieldset { border: 0; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
    legend { padding: 0; margin-bottom: 6px; font-weight: 500; }
    .choice { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 0 8px; border-radius: var(--radius-sm); cursor: pointer; }
    .choice:hover { background: var(--surface-2); }
    .choice input { accent-color: var(--primary); width: 16px; height: 16px; margin: 0; }
    .actions { gap: 8px; flex-wrap: wrap; }
    @media (max-width: 600px) { .report { max-width: none; } .actions .btn { flex: 1 1 auto; } }
  `,
})
export class ReportButton {
  private readonly api = inject(ApiService);
  protected readonly auth = inject(AuthService);

  readonly type = input.required<ReportTarget>();
  readonly targetId = input.required<number>();
  /** Button and form title, e.g. "Report team". */
  readonly label = input('Report');

  private static nextId = 0;
  protected readonly id = `report-${ReportButton.nextId++}`;
  protected readonly detailsMax = DETAILS_MAX;

  protected readonly reasons = computed(() => REASONS[this.type()]);
  protected readonly open = signal(false);
  protected readonly reason = signal<ReportReason | null>(null);
  protected readonly details = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sent = signal<string | null>(null);

  private readonly trigger = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly firstChoice = viewChild<ElementRef<HTMLInputElement>>('firstChoice');

  protected show(): void {
    this.open.set(true);
    this.error.set(null);
    setTimeout(() => this.firstChoice()?.nativeElement.focus());
  }

  protected close(): void {
    if (!this.open() || this.busy()) return;
    this.open.set(false);
    setTimeout(() => this.trigger()?.nativeElement.focus());
  }

  protected async send(): Promise<void> {
    const reason = this.reason();
    if (!reason) {
      this.error.set('Choose what is wrong first.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.post('/api/reports', {
        reportedEntityType: this.type(),
        reportedEntityId: this.targetId(),
        reason,
        description: this.details().trim() || null,
      });
      this.sent.set("Thanks for your report. We'll take a look and let you know.");
      this.open.set(false);
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 409) {
        this.sent.set('You already reported this. We will look at it soon.');
        this.open.set(false);
      } else {
        this.error.set(errorMessage(e));
      }
    } finally {
      this.busy.set(false);
    }
  }
}
