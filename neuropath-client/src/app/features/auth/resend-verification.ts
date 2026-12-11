import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';

const COOLDOWN_SECONDS = 60;

/**
 * "Didn't get the e-mail?" — asks the API for a fresh verification link (older links stop working).
 * With an [email] it is a single button; without one it shows an e-mail field first.
 */
@Component({
  selector: 'app-resend-verification',
  imports: [FormsModule],
  template: `
    <div class="resend">
      @if (sentTo()) {
        <p class="alert alert-success" role="status">
          A new link is on its way to <strong>{{ sentTo() }}</strong>. It can take a minute — check your spam folder too.
        </p>
      } @else if (!email()) {
        <p class="muted small">Enter your e-mail and we'll send you a new verification link.</p>
      } @else {
        <p class="muted small">Didn't get the e-mail? Check your spam folder, or send it again.</p>
      }

      @if (error()) {
        <div class="alert alert-error" role="alert">{{ error() }}</div>
      }

      <form class="resend-form" (ngSubmit)="send()">
        @if (!email()) {
          <input class="input" type="email" name="email" [(ngModel)]="typed" placeholder="you@example.com" autocomplete="email" required aria-label="E-mail" />
        }
        <button class="btn btn-block" type="submit" [disabled]="busy() || cooldown() > 0">
          @if (busy()) { Sending… }
          @else if (cooldown() > 0) { Send again in {{ cooldown() }}s }
          @else { {{ sentTo() ? 'Send again' : 'Send a new link' }} }
        </button>
      </form>
    </div>
  `,
  styles: `
    .resend { display: flex; flex-direction: column; gap: 10px; margin-top: 16px; text-align: left; }
    .resend p { margin: 0; }
    .resend-form { display: flex; flex-direction: column; gap: 8px; }
  `,
})
export class ResendVerification {
  private readonly api = inject(ApiService);

  /** The address to resend to; when empty the user types it. */
  readonly email = input<string | null>(null);

  protected typed = '';
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly sentTo = signal<string | null>(null);
  protected readonly cooldown = signal(0);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stopTimer());
  }

  protected async send(): Promise<void> {
    const address = (this.email() || this.typed).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      this.error.set('Please enter a valid e-mail address.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.post('/api/auth/resend-verification', { email: address });
      // The API answers the same whether or not the address exists, so we can't (and don't) say more.
      this.sentTo.set(address);
      this.startCooldown();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  private startCooldown(): void {
    this.stopTimer();
    this.cooldown.set(COOLDOWN_SECONDS);
    this.timer = setInterval(() => {
      this.cooldown.update((s) => s - 1);
      if (this.cooldown() <= 0) this.stopTimer();
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
