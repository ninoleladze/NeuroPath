import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { Chest } from '../../core/models';

/** A mystery chest the player taps open; the rarity colours the burst and the points count up. */
@Component({
  selector: 'app-chest-reveal',
  template: `
    <div class="chest-box" [attr.data-rarity]="chest().rarity" [class.open]="opened()">
      <button type="button" class="chest" (click)="open()" [disabled]="opened()" aria-label="Open the mystery chest">
        <span class="rays" aria-hidden="true"></span>
        <svg viewBox="0 0 64 64" width="88" height="88" aria-hidden="true">
          <g class="lid">
            <path d="M8 26V20a10 10 0 0 1 10-10h28a10 10 0 0 1 10 10v6Z" class="wood" />
            <rect x="8" y="22" width="48" height="5" class="band" />
          </g>
          <rect x="8" y="27" width="48" height="27" rx="3" class="wood" />
          <rect x="8" y="27" width="48" height="5" class="band" />
          <rect x="28" y="24" width="8" height="12" rx="2" class="lock" />
        </svg>
      </button>
      @if (!opened()) {
        <span class="hint">Tap to open your mystery chest</span>
      } @else {
        <div class="reveal" role="status">
          <span class="rarity">{{ chest().rarity }}</span>
          <span class="amount mono">+{{ shown() }}</span>
          @if (chest().guaranteed) {
            <span class="small muted">Your guaranteed Epic chest!</span>
          }
        </div>
      }
      @if (untilEpic() > 0) {
        <div class="pity" [attr.aria-label]="'Epic chest guaranteed in ' + untilEpic() + ' chests'">
          <div class="bar"><span [style.width.%]="pityPercent()"></span></div>
          <span class="small muted">Epic guaranteed in {{ untilEpic() }} {{ untilEpic() === 1 ? 'chest' : 'chests' }}</span>
        </div>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .chest-box {
      --rarity: #8a8f88;
      display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 12px 0 4px;
      &[data-rarity='Rare'] { --rarity: #3b82f6; }
      &[data-rarity='Epic'] { --rarity: #a855f7; }
      &[data-rarity='Legendary'] { --rarity: #f59e0b; }
    }
    .chest {
      position: relative; border: 0; background: none; padding: 6px; cursor: pointer; color: inherit;
      animation: wobble 1.6s ease-in-out infinite;
      &:disabled { cursor: default; animation: none; }
    }
    .chest svg { position: relative; }
    .wood { fill: #b7793f; stroke: #6b4320; stroke-width: 2; }
    .band { fill: #e0b04a; stroke: #6b4320; stroke-width: 1.5; }
    .lock { fill: #f2d27a; stroke: #6b4320; stroke-width: 1.5; }
    .lid { transform-origin: 8px 26px; transition: transform 0.45s cubic-bezier(0.3, 1.6, 0.5, 1); }
    .open .lid { transform: rotate(-28deg) translate(-2px, -6px); }
    .open .lock { opacity: 0; transition: opacity 0.2s; }
    .rays {
      position: absolute; inset: -30px; border-radius: 50%; opacity: 0; pointer-events: none;
      background: repeating-conic-gradient(from 0deg, color-mix(in srgb, var(--rarity) 55%, transparent) 0deg 10deg, transparent 10deg 30deg);
      mask: radial-gradient(circle, #000 25%, transparent 70%);
    }
    .open .rays { opacity: 1; animation: spin 6s linear infinite, pop 0.5s ease-out; }
    .hint { font-size: 0.85rem; color: var(--text-muted); }
    .reveal { display: flex; flex-direction: column; align-items: center; gap: 2px; animation: pop 0.4s ease-out; }
    .rarity { font-size: 0.75rem; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--rarity); }
    .amount { font-size: 2rem; font-weight: 700; color: var(--rarity); }
    .pity { width: 100%; max-width: 240px; display: flex; flex-direction: column; align-items: center; gap: 4px; }
    .bar { width: 100%; height: 6px; border-radius: 99px; background: var(--surface-2); overflow: hidden; }
    .bar span { display: block; height: 100%; background: #a855f7; border-radius: inherit; transition: width 0.6s; }
    @keyframes wobble { 0%, 70%, 100% { transform: rotate(0); } 75% { transform: rotate(-7deg); } 85% { transform: rotate(6deg); } 92% { transform: rotate(-3deg); } }
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes pop { from { transform: scale(0.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { .chest, .open .rays { animation: none; } }
  `,
})
export class ChestReveal {
  readonly chest = input.required<Chest>();
  readonly untilEpic = input(10);
  readonly guarantee = input(10);

  protected readonly opened = signal(false);
  protected readonly shown = signal(0);
  protected readonly pityPercent = computed(() => ((this.guarantee() - this.untilEpic()) / this.guarantee()) * 100);

  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timer && clearInterval(this.timer));
  }

  protected open(): void {
    if (this.opened()) return;
    this.opened.set(true);
    const target = this.chest().points;
    const step = Math.max(1, Math.ceil(target / 25));
    this.timer = setInterval(() => {
      const next = Math.min(target, this.shown() + step);
      this.shown.set(next);
      if (next >= target && this.timer) clearInterval(this.timer);
    }, 30);
  }
}
