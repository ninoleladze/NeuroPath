import { DatePipe, DecimalPipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, effect, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { User, UserAchievement, UserProfile } from '../../core/models';
import { ApiError } from '../../shared/api-error';
import { PasswordToggle } from '../../shared/password-toggle';
import { PASSWORD_HINT, strongPassword } from '../auth/password-rules';

@Component({
  selector: 'app-profile',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, DecimalPipe, ApiError, PasswordToggle],
  templateUrl: './profile.html',
  styleUrl: './profile.scss',
})
export class Profile {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly me = httpResource<User>(() => this.api.url('/api/users/me'));
  protected readonly profile = httpResource<UserProfile>(() => this.api.url('/api/users/me/profile'));
  protected readonly achievements = httpResource<UserAchievement[]>(() => this.api.url('/api/achievements/mine'));

  protected readonly form = this.fb.group({
    firstName: ['', [Validators.required, Validators.maxLength(50)]],
    lastName: ['', [Validators.required, Validators.maxLength(50)]],
    bio: [''],
    dateOfBirth: [''],
    country: [''],
    city: [''],
    occupation: [''],
    cognitiveGoal: [''],
    dailyTrainingMinutes: [15, [Validators.min(5), Validators.max(240)]],
  });

  protected readonly passwordForm = this.fb.group({
    currentPassword: ['', Validators.required],
    newPassword: ['', [Validators.required, strongPassword]],
  });

  protected readonly passwordHint = PASSWORD_HINT;
  protected readonly saving = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly pwSaving = signal(false);
  protected readonly pwMessage = signal<{ ok: boolean; text: string } | null>(null);

  constructor() {
    // Fill the form once the profile arrives.
    effect(() => {
      if (!this.profile.hasValue()) return;
      const p = this.profile.value();
      this.form.reset({
        firstName: p.firstName,
        lastName: p.lastName,
        bio: p.bio ?? '',
        dateOfBirth: p.dateOfBirth ? p.dateOfBirth.substring(0, 10) : '',
        country: p.country ?? '',
        city: p.city ?? '',
        occupation: p.occupation ?? '',
        cognitiveGoal: p.cognitiveGoal ?? '',
        dailyTrainingMinutes: p.dailyTrainingMinutes || 15,
      });
    });
  }

  protected async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.saved.set(false);
    this.error.set(null);
    const v = this.form.getRawValue();
    try {
      await this.api.updateProfile({
        ...v,
        bio: v.bio || null,
        dateOfBirth: v.dateOfBirth ? `${v.dateOfBirth}T00:00:00Z` : null,
        country: v.country || null,
        city: v.city || null,
        occupation: v.occupation || null,
        cognitiveGoal: v.cognitiveGoal || null,
      });
      this.saved.set(true);
      this.form.markAsPristine();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.saving.set(false);
    }
  }

  protected readonly deletePassword = signal('');
  protected readonly deleting = signal(false);
  protected readonly deleteError = signal<string | null>(null);

  protected async deleteAccount(): Promise<void> {
    if (!confirm('Delete your NeuroPath account for good? This cannot be undone.')) return;
    this.deleting.set(true);
    this.deleteError.set(null);
    try {
      await this.api.deleteAccount(this.deletePassword());
      this.auth.clearSession();
      await this.router.navigateByUrl('/');
    } catch (e) {
      this.deleteError.set(errorMessage(e));
    } finally {
      this.deleting.set(false);
    }
  }

  protected async changePassword(): Promise<void> {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      return;
    }
    this.pwSaving.set(true);
    this.pwMessage.set(null);
    const { currentPassword, newPassword } = this.passwordForm.getRawValue();
    try {
      await this.api.changePassword(currentPassword, newPassword);
      // The API revokes every refresh token and rotates the security stamp, so sign in again.
      this.auth.clearSession();
      await this.router.navigate(['/login'], { queryParams: { returnUrl: '/profile' } });
    } catch (e) {
      this.pwMessage.set({ ok: false, text: errorMessage(e) });
    } finally {
      this.pwSaving.set(false);
    }
  }
}
