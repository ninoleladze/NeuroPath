import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export type GameStatus = 'countdown' | 'playing' | 'over';

/** Score, streak and accuracy for one game run. Provided by GamePlayer, injected by each game. */
@Injectable()
export class GameState {
  readonly status = signal<GameStatus>('countdown');
  readonly score = signal(0);
  readonly correct = signal(0);
  readonly attempts = signal(0);
  readonly streak = signal(0);
  readonly bestStreak = signal(0);
  /** Floating "+10" / "-5" feedback; the id changes on every event so the animation restarts. */
  readonly pop = signal<{ id: number; text: string; good: boolean } | null>(null);

  readonly accuracy = computed(() => {
    const a = this.attempts();
    return a ? Math.round((this.correct() / a) * 100) : 0;
  });

  private popId = 0;
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.timers.forEach(clearTimeout));
  }

  get playing(): boolean {
    return this.status() === 'playing';
  }

  /** A correct answer. */
  hit(points: number): void {
    if (!this.playing) return;
    this.correct.update((n) => n + 1);
    this.attempts.update((n) => n + 1);
    this.streak.update((n) => n + 1);
    this.bestStreak.update((b) => Math.max(b, this.streak()));
    this.add(points);
  }

  /** A wrong answer; optionally costs points. */
  miss(penalty = 0): void {
    if (!this.playing) return;
    this.attempts.update((n) => n + 1);
    this.streak.set(0);
    if (penalty > 0) {
      this.score.update((s) => Math.max(0, s - penalty));
      this.pop.set({ id: ++this.popId, text: `−${penalty}`, good: false });
    } else {
      this.pop.set({ id: ++this.popId, text: '✗', good: false });
    }
  }

  /** Bonus points that do not count as an answer (e.g. finishing a board). */
  bonus(points: number): void {
    if (!this.playing) return;
    this.add(points);
  }

  /** setTimeout that is cleared when the game is destroyed and skipped once the run is over. */
  later(fn: () => void, ms: number): void {
    const t = setTimeout(() => {
      this.timers.delete(t);
      if (this.playing) fn();
    }, ms);
    this.timers.add(t);
  }

  private add(points: number): void {
    this.score.update((s) => s + points);
    this.pop.set({ id: ++this.popId, text: `+${points}`, good: true });
  }
}
