import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { AuthResponse, LoginRequest, RegisterRequest, SessionUser } from './models';
import { parseUtc } from './time';

const REFRESH_KEY = 'np.refreshToken';
const USER_KEY = 'np.user';

/**
 * Holds the session as signals.
 * - Access token: memory only (short-lived, never persisted).
 * - Refresh token: localStorage, rotated by the API on every /refresh.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  private readonly _user = signal<SessionUser | null>(readJson<SessionUser>(USER_KEY));
  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => this._user() !== null);
  readonly isAdmin = computed(() => this._user()?.roles.includes('Admin') ?? false);

  private accessToken: string | null = null;
  private expiresAt = 0;
  private refreshInFlight: Promise<boolean> | null = null;

  get token(): string | null {
    return this.accessToken;
  }

  async login(request: LoginRequest): Promise<void> {
    const response = await firstValueFrom(this.http.post<AuthResponse>(this.api.url('/api/auth/login'), request));
    this.setSession(response);
  }

  /** Signs in with a Google ID token or a Facebook access token; the API checks it with the provider. */
  async externalLogin(provider: 'google' | 'facebook', token: string): Promise<void> {
    const response = await firstValueFrom(this.http.post<AuthResponse>(this.api.url(`/api/auth/${provider}`), { token }));
    this.setSession(response);
  }

  /** Returns the API's message ("check your email…"). */
  async register(request: RegisterRequest): Promise<string> {
    const response = await firstValueFrom(this.http.post<AuthResponse>(this.api.url('/api/auth/register'), request));
    return response.message ?? 'Registration successful.';
  }

  /** Exchanges the stored refresh token for a new pair. Concurrent callers share one request. */
  refresh(): Promise<boolean> {
    this.refreshInFlight ??= this.doRefresh().finally(() => (this.refreshInFlight = null));
    return this.refreshInFlight;
  }

  /** True when a usable access token exists or could be obtained. */
  async ensureSession(): Promise<boolean> {
    if (this.accessToken && Date.now() < this.expiresAt - 30_000) return true;
    if (!localStorage.getItem(REFRESH_KEY)) {
      this.clearSession();
      return false;
    }
    return this.refresh();
  }

  async logout(): Promise<void> {
    if (this.accessToken) {
      // Revokes refresh tokens server-side; ignore failures, we clear locally anyway.
      await firstValueFrom(this.http.post(this.api.url('/api/auth/logout'), {})).catch(() => undefined);
    }
    this.clearSession();
    await this.router.navigateByUrl('/');
  }

  updateUser(patch: Partial<SessionUser>): void {
    const current = this._user();
    if (!current) return;
    const next = { ...current, ...patch };
    this._user.set(next);
    localStorage.setItem(USER_KEY, JSON.stringify(next));
  }

  clearSession(): void {
    this.accessToken = null;
    this.expiresAt = 0;
    localStorage.removeItem(REFRESH_KEY);
    localStorage.removeItem(USER_KEY);
    this._user.set(null);
  }

  private async doRefresh(): Promise<boolean> {
    const refreshToken = localStorage.getItem(REFRESH_KEY);
    if (!refreshToken) return false;
    try {
      const response = await firstValueFrom(
        this.http.post<AuthResponse>(this.api.url('/api/auth/refresh'), { refreshToken }),
      );
      this.setSession(response);
      return true;
    } catch {
      this.clearSession();
      return false;
    }
  }

  private setSession(response: AuthResponse): void {
    if (!response.accessToken || !response.refreshToken || !response.userId) {
      throw new Error('The server returned an incomplete session.');
    }
    this.accessToken = response.accessToken;
    this.expiresAt = response.accessTokenExpiresAt
      ? parseUtc(response.accessTokenExpiresAt)
      : Date.now() + 25 * 60_000;
    localStorage.setItem(REFRESH_KEY, response.refreshToken);

    const user: SessionUser = {
      userId: response.userId,
      userName: response.userName ?? '',
      email: response.email ?? '',
      roles: response.roles ?? [],
      avatarUrl: response.avatarUrl,
    };
    this._user.set(user);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
