import { DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BonusStore } from '../../core/bonus.store';
import { errorMessage } from '../../core/errors';
import { SpinPrize, SpinResult } from '../../core/models';
import { ApiError } from '../../shared/api-error';

interface Segment {
  path: string;
  labelTransform: string;
  label: string;
  sub: string;
  fill: string;
  ink: string;
}

const R = 96;
const TURNS = 6;
const SPIN_MS = 4800;

/** Short wheel labels; the full prize names and odds are listed under the wheel. */
function shortLabel(p: SpinPrize): { label: string; sub: string } {
  if (p.kind === 'boost') return { label: '2×', sub: '1 hour' };
  if (p.kind === 'freeze') return { label: 'Freeze', sub: 'streak' };
  return { label: String(p.amount), sub: p.amount >= 500 ? 'JACKPOT' : 'points' };
}

function clock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

@Component({
  selector: 'app-bonus-page',
  imports: [RouterLink, DecimalPipe, ApiError],
  templateUrl: './bonus-page.html',
  styleUrl: './bonus-page.scss',
})
export class BonusPage {
  protected readonly store = inject(BonusStore);
  protected readonly status = this.store.status;

  protected readonly now = signal(Date.now());
  protected readonly rotation = signal(0);
  protected readonly spinning = signal(false);
  protected readonly prize = signal<SpinResult | null>(null);
  protected readonly claimed = signal<number | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly segments = computed<Segment[]>(() => {
    if (!this.status.hasValue()) return [];
    const wheel = this.status.value().wheel;
    const slice = 360 / wheel.length;
    return wheel.map((p, i) => {
      const a0 = ((i * slice - 90) * Math.PI) / 180;
      const a1 = (((i + 1) * slice - 90) * Math.PI) / 180;
      const large = slice > 180 ? 1 : 0;
      const path = `M0 0 L${R * Math.cos(a0)} ${R * Math.sin(a0)} A${R} ${R} 0 ${large} 1 ${R * Math.cos(a1)} ${R * Math.sin(a1)} Z`;
      const jackpot = p.kind === 'points' && p.amount >= 500;
      // Alternate colours; with an odd count the last segment would touch the first one in the same colour.
      const green = i % 2 === 0 && !(i === wheel.length - 1 && wheel.length % 2 === 1);
      const fill = jackpot ? '#f59e0b' : green ? 'var(--primary)' : 'var(--surface-2)';
      const ink = jackpot ? '#1c1405' : green ? 'var(--on-primary)' : 'var(--text)';
      return { path, labelTransform: `rotate(${i * slice + slice / 2})`, fill, ink, ...shortLabel(p) };
    });
  });

  protected readonly nextSpinIn = computed(() =>
    this.status.hasValue() ? clock(new Date(this.status.value().nextSpinAt).getTime() - this.now()) : '',
  );
  protected readonly comboLeft = computed(() => {
    const at = this.status.hasValue() ? this.status.value().comboExpiresAt : null;
    const ms = at ? new Date(at).getTime() - this.now() : 0;
    return ms > 0 ? clock(ms) : null;
  });
  protected readonly boostLeft = computed(() => {
    const at = this.status.hasValue() ? this.status.value().boostUntil : null;
    const ms = at ? new Date(at).getTime() - this.now() : 0;
    return ms > 0 ? clock(ms) : null;
  });

  constructor() {
    const tick = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(tick));
  }

  protected async spin(): Promise<void> {
    if (this.spinning() || !this.status.hasValue()) return;
    this.error.set(null);
    this.prize.set(null);
    this.spinning.set(true);
    try {
      const result = await this.store.spin();
      const slice = 360 / this.status.value().wheel.length;
      const centre = result.index * slice + slice / 2;
      const base = this.rotation() - (this.rotation() % 360);
      this.rotation.set(base + TURNS * 360 + (360 - centre));
      setTimeout(() => {
        this.prize.set(result);
        this.spinning.set(false);
        this.store.reload();
      }, SPIN_MS + 150);
    } catch (e) {
      this.error.set(errorMessage(e));
      this.spinning.set(false);
    }
  }

  protected async claim(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const result = await this.store.claimDaily();
      this.claimed.set(result.points);
      this.store.reload();
    } catch (e) {
      this.error.set(errorMessage(e));
    } finally {
      this.busy.set(false);
    }
  }

  /** 'done' | 'today' | 'locked' for calendar day `day` (1–7). */
  protected dayState(day: number): 'done' | 'today' | 'locked' {
    const s = this.status.value()!;
    if (day < s.calendarDay || (day === s.calendarDay && s.claimedToday)) return 'done';
    return day === s.calendarDay ? 'today' : 'locked';
  }

  protected prizeText(p: SpinResult): string {
    if (p.kind === 'boost') return 'Double points for the next hour!';
    if (p.kind === 'freeze') return 'A streak freeze: miss a day without losing your streak.';
    return p.amount >= 500 ? 'JACKPOT! +500 points' : `+${p.amount} points`;
  }
}
