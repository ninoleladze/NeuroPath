import { Component, output } from '@angular/core';
import { Icon } from '../../shared/icon';

export type NumPadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'back' | 'enter';

/** On-screen number keys for the typing games on phones: 1–9, delete, 0, enter. */
@Component({
  selector: 'app-num-pad',
  imports: [Icon],
  template: `
    <div class="np" role="group" aria-label="Number keys">
      @for (d of digits; track d) {
        <button type="button" class="np-key" (click)="key.emit(d)">{{ d }}</button>
      }
      <button type="button" class="np-key np-fn" (click)="key.emit('back')" aria-label="Delete"><app-icon name="back" [size]="20" /></button>
      <button type="button" class="np-key" (click)="key.emit('0')">0</button>
      <button type="button" class="np-key np-enter" (click)="key.emit('enter')" aria-label="Enter"><app-icon name="check" [size]="22" /></button>
    </div>
  `,
  styles: `
    :host { display: block; }
    .np { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; width: min(100%, 320px); margin: 12px auto 0; }
    .np-key {
      height: 48px; display: grid; place-items: center; border-radius: 10px; border: 1px solid var(--border);
      background: var(--surface); color: var(--text); font: inherit; font-family: var(--mono); font-size: 1.35rem; font-weight: 500;
      cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; user-select: none; -webkit-user-select: none;
      transition: transform 0.08s, background 0.12s;
    }
    @media (max-height: 600px) { .np { gap: 6px; margin-top: 8px; } .np-key { height: 44px; } }
    /* Sideways phones: two rows of six keys instead of four rows of three. */
    @media (max-height: 520px) and (orientation: landscape) and (min-width: 560px) {
      .np { grid-template-columns: repeat(6, minmax(0, 1fr)); width: min(100%, 460px); }
    }
    .np-key:active { transform: scale(0.95); background: var(--surface-2); }
    .np-fn { color: var(--text-muted); }
    .np-enter { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
    .np-enter:active { background: var(--primary-hover); }
  `,
})
export class NumPad {
  readonly key = output<NumPadKey>();
  protected readonly digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
}
