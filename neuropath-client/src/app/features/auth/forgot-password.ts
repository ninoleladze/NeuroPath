import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';

@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink],
  template: `
    <div class="container page">
      <div class="card auth-card">
        <h1>Forgot password?</h1>
        @if (sent()) {
          <div class="alert alert-success">If an account exists for that e-mail, a reset link is on its way.</div>
          <a routerLink="/login" class="btn btn-block" style="margin-top: 16px">Back to login</a>
        } @else {
          <p class="muted">Enter your e-mail and we'll send you a link to choose a new password.</p>
          <form class="form" [formGroup]="form" (ngSubmit)="submit()">
            @if (error()) {
              <div class="alert alert-error">{{ error() }}</div>
            }
            <div class="field">
              <label for="email">E-mail</label>
              <input id="email" class="input" type="email" formControlName="email" autocomplete="email" />
            </div>
            <button class="btn btn-primary btn-block" type="submit" [disabled]="loading()">
              {{ loading() ? 'Sending…' : 'Send reset link' }}
            </button>
          </form>
        }
      </div>
    </div>
  `,
})
export class ForgotPassword {
  private readonly api = inject(ApiService);
  protected readonly loading = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.api.post('/api/auth/forgot-password', this.form.getRawValue());
      this.sent.set(true);
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }
}
