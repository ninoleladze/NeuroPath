import { Component, DOCUMENT, computed, ElementRef, effect, inject, input, signal, viewChild } from '@angular/core';
import { httpResource } from '@angular/common/http';
import { Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { environment } from '../../../environments/environment';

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
    @if (providers.hasValue() && (providers.value().googleClientId || facebookAppId())) {
      <div class="social">
        @if (error()) {
          <div class="alert alert-error" role="alert">{{ error() }}</div>
        }
        @if (providers.value().googleClientId) {
          <!-- Our own button for the look; Google's real button sits on top, invisible, and takes the click. -->
          <div class="google">
            <div class="btn btn-block provider face" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81"/>
                <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.9l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24"/>
                <path fill="#FBBC05" d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58V6.6H1.27a12 12 0 0 0 0 10.8z"/>
                <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44A11.5 11.5 0 0 0 12 0 12 12 0 0 0 1.27 6.6l4.01 3.11C6.22 6.88 8.87 4.77 12 4.77"/>
              </svg>
              {{ busy() ? 'Signing in…' : 'Continue with Google' }}
            </div>
            <div class="google-slot" #googleSlot></div>
          </div>
        }
        @if (facebookAppId()) {
          <button type="button" class="btn btn-block provider" (click)="facebook()" [disabled]="busy()">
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
    .provider { height: 40px; gap: 10px; font-weight: 500; }
    .google { position: relative; height: 40px; }
    .face { position: absolute; inset: 0; pointer-events: none; }
    .google:hover .face { background: var(--surface-2); border-color: var(--border-strong); }
    .google-slot {
      position: absolute; inset: 0; display: flex; justify-content: center; align-items: center;
      opacity: 0.01; overflow: hidden;
    }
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
  private readonly doc = inject(DOCUMENT);
  private readonly win = this.doc.defaultView as ProviderWindow;

  /** Where to go after signing in (same rules as the login form). */
  readonly returnUrl = input<string>();

  protected readonly providers = httpResource<ExternalProviders>(() => this.api.url('/api/auth/external-providers'));
  /** Facebook app id, or null while Facebook sign-in is switched off in the environment. */
  protected readonly facebookAppId = computed(() =>
    environment.facebookLogin && this.providers.hasValue() ? this.providers.value().facebookAppId : null,
  );
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly googleSlot = viewChild<ElementRef<HTMLElement>>('googleSlot');

  constructor() {
    // Draw Google's own (invisible) button into the slot once the id is known.
    effect(() => {
      const slot = this.googleSlot()?.nativeElement;
      const clientId = this.providers.hasValue() ? this.providers.value().googleClientId : null;
      if (slot && clientId) void this.renderGoogle(slot, clientId);
    });
  }

  private async renderGoogle(slot: HTMLElement, clientId: string): Promise<void> {
    try {
      await loadScript(this.doc, 'https://accounts.google.com/gsi/client?hl=en');
      const id = this.win.google!.accounts.id;
      id.initialize({ client_id: clientId, ux_mode: 'popup', callback: (r) => void this.finish('google', r.credential) });
      slot.replaceChildren();
      // Google caps its button at 400px; stretch it so the whole visible button is clickable.
      const width = Math.max(200, slot.clientWidth);
      const drawn = Math.min(400, width);
      slot.style.transform = width > drawn ? `scaleX(${width / drawn})` : '';
      id.renderButton(slot, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: 'continue_with',
        shape: 'rectangular',
        locale: 'en',
        width: drawn,
      });
    } catch (e) {
      this.error.set(errorMessage(e));
    }
  }

  protected async facebook(): Promise<void> {
    const appId = this.facebookAppId();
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
