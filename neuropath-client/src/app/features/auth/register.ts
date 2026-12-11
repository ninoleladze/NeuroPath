import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PasswordToggle } from '../../shared/password-toggle';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { SocialLogin } from './social-login';
import { ResendVerification } from './resend-verification';
import { PASSWORD_HINT, strongPassword } from './password-rules';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, SocialLogin, ResendVerification, PasswordToggle],
  template: `
    <div class="container page">
      <div class="card auth-card">
        @if (done()) {
          <h1>Check your inbox</h1>
          <p class="muted">{{ done() }}</p>
          <p class="muted small">Open the link in the e-mail to verify your account, then log in.</p>
          <a routerLink="/login" class="btn btn-primary btn-block">Go to login</a>
          <app-resend-verification [email]="form.controls.email.value" />
        } @else {
          <h1>Create your account</h1>
          <p class="muted">Start training your brain today — it's free.</p>

          <app-social-login />

          <form class="form" [formGroup]="form" (ngSubmit)="submit()">
            @if (error()) {
              <div class="alert alert-error" role="alert">{{ error() }}</div>
            }
            <div class="form-2">
              <div class="field">
                <label for="firstName">First name</label>
                <input id="firstName" class="input" formControlName="firstName" autocomplete="given-name" />
              </div>
              <div class="field">
                <label for="lastName">Last name</label>
                <input id="lastName" class="input" formControlName="lastName" autocomplete="family-name" />
              </div>
            </div>
            <div class="field">
              <label for="userName">Username</label>
              <input id="userName" class="input" formControlName="userName" autocomplete="username" />
              <span class="hint">3–30 characters: letters, numbers, _ . -</span>
            </div>
            <div class="field">
              <label for="email">E-mail</label>
              <input id="email" class="input" type="email" formControlName="email" autocomplete="email" />
            </div>
            <div class="field">
              <label for="password">Password</label>
              <input id="password" class="input" type="password" appPasswordToggle formControlName="password" autocomplete="new-password" />
              <span [class]="form.controls.password.touched && form.controls.password.invalid ? 'error' : 'hint'">{{ hint }}</span>
            </div>
            <button class="btn btn-primary btn-block btn-lg" type="submit" [disabled]="loading()">
              {{ loading() ? 'Creating account…' : 'Create account' }}
            </button>
          </form>
          @if (emailTaken()) {
            <div class="taken">
              <p class="muted small">Registered earlier but never verified? Get a new verification link — or <a routerLink="/forgot-password">reset your password</a> if you forgot it.</p>
              <app-resend-verification [email]="form.controls.email.value" />
            </div>
          }

          <p class="center muted small" style="margin-top: 20px">
            Already have an account? <a routerLink="/login">Log in</a>
          </p>
        }
      </div>
    </div>
  `,
})
export class Register {
  private readonly auth = inject(AuthService);

  protected readonly hint = PASSWORD_HINT;
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly done = signal<string | null>(null);
  /** The e-mail already has an account (maybe one that was never verified). */
  protected readonly emailTaken = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    firstName: ['', [Validators.required, Validators.maxLength(50)]],
    lastName: ['', [Validators.required, Validators.maxLength(50)]],
    userName: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9_.-]{3,30}$/)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, strongPassword]],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.emailTaken.set(false);
    try {
      this.done.set(await this.auth.register(this.form.getRawValue()));
    } catch (e) {
      const message = errorMessage(e);
      this.error.set(message);
      this.emailTaken.set(/email is already registered/i.test(message));
    } finally {
      this.loading.set(false);
    }
  }
}
