import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PasswordToggle } from '../../shared/password-toggle';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { SocialLogin } from './social-login';
import { ResendVerification } from './resend-verification';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, SocialLogin, ResendVerification, PasswordToggle],
  template: `
    <div class="container page">
      <div class="card auth-card">
        <h1>Welcome back</h1>
        <p class="muted">Log in to continue your training.</p>

        <app-social-login [returnUrl]="returnUrl()" />

        <form class="form" [formGroup]="form" (ngSubmit)="submit()">
          @if (error()) {
            <div class="alert alert-error" role="alert">{{ error() }}</div>
          }
          <div class="field">
            <label for="email">E-mail</label>
            <input id="email" class="input" type="email" formControlName="email" autocomplete="email" />
          </div>
          <div class="field">
            <div class="row">
              <label for="password">Password</label>
              <span class="spacer"></span>
              <a routerLink="/forgot-password" class="small">Forgot password?</a>
            </div>
            <input id="password" class="input" type="password" appPasswordToggle formControlName="password" autocomplete="current-password" />
          </div>
          <button class="btn btn-primary btn-block btn-lg" type="submit" [disabled]="loading()">
            {{ loading() ? 'Logging in…' : 'Log in' }}
          </button>
        </form>
        @if (needsVerification()) {
          <app-resend-verification [email]="form.controls.email.value" />
        }

        <p class="center muted small" style="margin-top: 20px">
          New to NeuroPath? <a routerLink="/register">Create an account</a>
        </p>
      </div>
    </div>
  `,
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** Bound from the query string by withComponentInputBinding. */
  readonly returnUrl = input<string>();

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Login was refused because the e-mail is not verified yet: offer a new link. */
  protected readonly needsVerification = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.needsVerification.set(false);
    try {
      await this.auth.login(this.form.getRawValue());
      const target = this.returnUrl();
      await this.router.navigateByUrl(target?.startsWith('/') ? target : '/dashboard');
    } catch (e) {
      const message = errorMessage(e);
      this.error.set(message);
      this.needsVerification.set(/verify your e-?mail/i.test(message));
    } finally {
      this.loading.set(false);
    }
  }
}
