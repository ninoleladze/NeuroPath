import { Component, OnInit, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';

/** Landing page for the link in the verification e-mail: /auth/verify-email?token=… */
@Component({
  selector: 'app-verify-email',
  imports: [RouterLink],
  template: `
    <div class="container page">
      <div class="card auth-card center">
        @switch (state()) {
          @case ('pending') {
            <h1>Verifying…</h1>
            <p class="muted">Hold on while we confirm your e-mail address.</p>
          }
          @case ('ok') {
            <h1>E-mail verified ✅</h1>
            <p class="muted">Your account is active. You can log in now.</p>
            <a routerLink="/login" class="btn btn-primary btn-block">Log in</a>
          }
          @case ('error') {
            <h1>Link not valid</h1>
            <div class="alert alert-error">{{ error() }}</div>
            <p class="muted small" style="margin-top: 16px">The link may have expired. Log in to request a new one, or register again.</p>
            <a routerLink="/login" class="btn btn-block">Back to login</a>
          }
        }
      </div>
    </div>
  `,
})
export class VerifyEmail implements OnInit {
  private readonly api = inject(ApiService);
  readonly token = input<string>();

  protected readonly state = signal<'pending' | 'ok' | 'error'>('pending');
  protected readonly error = signal('');

  async ngOnInit(): Promise<void> {
    const token = this.token();
    if (!token) {
      this.error.set('The verification link is missing its token.');
      this.state.set('error');
      return;
    }
    try {
      await this.api.post('/api/auth/verify-email', { token });
      this.state.set('ok');
    } catch (e) {
      this.error.set(errorMessage(e));
      this.state.set('error');
    }
  }
}
