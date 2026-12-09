import { Component, DOCUMENT, ElementRef, effect, inject, input, signal, viewChild } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { ThemeService } from '../../core/theme.service';

interface ExternalProviders {
  googleClientId: string | null;
  facebookAppId: string | null;
}

/* Minimal typings for the two provider SDKs, which are loaded on demand. */
interface GoogleId {
  initialize(config: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: 'popup' }): void;
  renderButton(el: HTMLElement, options: Record<string, unknown>): void;
}
interface FacebookSdk {
  init(config: { appId: string; version: string; cookie?: boolean; xfbml?: boolean }): void;
  login(cb: (r: { authResponse?: { accessToken: string } | null }) => void, options: { scope: string }): void;
}
type ProviderWindow = Window & { google?: { accounts: { id: GoogleId } }; FB?: FacebookSdk; fbAsyncInit?: () => void };

const scripts = new Map<string, Promise<void>>();

/** Loads a third-party script once; later calls reuse the same promise. */
function loadScript(doc: Document, src: string): Promise<void> {
  let pending = scripts.get(src);
  if (!pending) {
    pending = new Promise<void>((resolve, reject) => {
      const el = doc.createElement('script');
      el.src = src;
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        scripts.delete(src);
        reject(new Error('Could not load the sign-in service. Check your connection or ad blocker.'));
      };
      doc.head.appendChild(el);
    });
    scripts.set(src, pending);
  }
  return pending;
}

/**
 * "Continue with Google / Facebook". The provider ids come from the API, so a provider shows up as
 * soon as it is configured on the server, and the buttons stay hidden while none is.
 */
@Component({
  selector: 'app-social-login',
  template: `
    @if (providers.hasValue() && (providers.value().googleClientId || providers.value().facebookAppId)) {
      <div class="social">
        @if (error()) {
          <div class="alert alert-error" role="alert">{{ error() }}</div>
        }
        @if (providers.value().googleClientId) {
          <div class="google-slot" #googleSlot></div>
        }
        @if (providers.value().facebookAppId) {
          <button type="button" class="btn btn-block fb" (click)="facebook()" [disabled]="busy()">
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path fill="#1877F2" d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.68.24 2.68.24v2.97h-1.5c-1.5 0-1.96.93-1.96 1.89v2.26h3.32l-.53 3.5h-2.8V24C19.62 23.1 24 18.1 24 12.07"/>
            </svg>
            {{ busy() ? 'Signing in…' : 'Continue with Facebook' }}
          </button>
        }
        <div class="divider"><span>or use e-mail</span></div>
      </div>
    }
  `,
  styles: `
    .social { display: flex; flex-direction: column; gap: 10px; margin: 20px 0 4px; }
    .google-slot { min-height: 40px; display: flex; justify-content: center; }
    .fb { height: 40px; gap: 10px; font-weight: 500; }
    .divider {
      display: flex; align-items: center; gap: 12px; margin-top: 8px;
      color: var(--text-muted); font-size: 0.8rem;
      &::before, &::after { content: ''; flex: 1; height: 1px; background: var(--border); }
    }
  `,
})
export class SocialLogin {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly theme = inject(ThemeService);
  private readonly doc = inject(DOCUMENT);
  private readonly win = this.doc.defaultView as ProviderWindow;

  /** Where to go after signing in (same rules as the login form). */
  readonly returnUrl = input<string>();

  protected readonly providers = httpResource<ExternalProviders>(() => this.api.url('/api/auth/external-providers'));
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly googleSlot = viewChild<ElementRef<HTMLElement>>('googleSlot');

  constructor() {
    // Draw Google's own button into the slot once the id is known; redraw when the theme flips.
    effect(() => {
      const slot = this.googleSlot()?.nativeElement;
      const clientId = this.providers.hasValue() ? this.providers.value().googleClientId : null;
      const dark = this.theme.theme() === 'dark';
      if (slot && clientId) void this.renderGoogle(slot, clientId, dark);
    });
  }

  private async renderGoogle(slot: HTMLElement, clientId: string, dark: boolean): Promise<void> {
    try {
      await loadScript(this.doc, 'https://accounts.google.com/gsi/client?hl=en');
      const id = this.win.google!.accounts.id;
      id.initialize({ client_id: clientId, ux_mode: 'popup', callback: (r) => void this.finish('google', r.credential) });
      slot.replaceChildren();
      id.renderButton(slot, {
        type: 'standard',
        theme: dark ? 'filled_black' : 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        logo_alignment: 'center',
        locale: 'en',
        width: Math.min(400, Math.max(200, slot.clientWidth)),
      });
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  protected async facebook(): Promise<void> {
    const appId = this.providers.hasValue() ? this.providers.value().facebookAppId : null;
    if (!appId) return;
    this.error.set(null);
    try {
      const fb = await this.facebookSdk(appId);
      const token = await new Promise<string | null>((resolve) =>
        fb.login((r) => resolve(r.authResponse?.accessToken ?? null), { scope: 'public_profile,email' }),
      );
      if (token) await this.finish('facebook', token);
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  private async facebookSdk(appId: string): Promise<FacebookSdk> {
    if (!this.win.FB) {
      const ready = new Promise<void>((resolve) => (this.win.fbAsyncInit = resolve));
      await loadScript(this.doc, 'https://connect.facebook.net/en_US/sdk.js');
      if (!this.win.FB) await ready;
      this.win.FB!.init({ appId, version: 'v19.0', cookie: false, xfbml: false });
    }
    return this.win.FB!;
  }

  private async finish(provider: 'google' | 'facebook', token: string): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.externalLogin(provider, token);
      const target = this.returnUrl();
      await this.router.navigateByUrl(target?.startsWith('/') ? target : '/dashboard');
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }
}
