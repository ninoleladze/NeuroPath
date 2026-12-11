import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PasswordToggle } from '../../shared/password-toggle';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { PASSWORD_HINT, strongPassword } from './password-rules';

/** Landing page for the link in the reset e-mail: /auth/reset-password?token=… */
@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink, PasswordToggle],
  template: `
    <div class="container page">
      <div class="card auth-card">
        <h1>Choose a new password</h1>
        @if (done()) {
          <div class="alert alert-success">Your password was changed. You can log in now.</div>
          <a routerLink="/login" class="btn btn-primary btn-block" style="margin-top: 16px">Log in</a>
        } @else if (!token()) {
          <div class="alert alert-error">This reset link is missing its token. Request a new one.</div>
          <a routerLink="/forgot-password" class="btn btn-block" style="margin-top: 16px">Request new link</a>
        } @else {
          <form class="form" [formGroup]="form" (ngSubmit)="submit()">
            @if (error()) {
              <div class="alert alert-error">{{ error() }}</div>
            }
            <div class="field">
              <label for="password">New password</label>
              <input id="password" class="input" type="password" appPasswordToggle formControlName="password" autocomplete="new-password" />
              <span class="hint">{{ hint }}</span>
            </div>
            <button class="btn btn-primary btn-block" type="submit" [disabled]="loading()">
              {{ loading() ? 'Saving…' : 'Save password' }}
            </button>
          </form>
        }
      </div>
    </div>
  `,
})
export class ResetPassword {
  private readonly api = inject(ApiService);
  readonly token = input<string>();

  protected readonly hint = PASSWORD_HINT;
  protected readonly loading = signal(false);
  protected readonly done = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    password: ['', [Validators.required, strongPassword]],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.api.post('/api/auth/reset-password', { token: this.token(), newPassword: this.form.controls.password.value });
      this.done.set(true);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }
}
