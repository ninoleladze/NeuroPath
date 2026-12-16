import { Component, inject, signal } from '@angular/core';
import { GameState } from './game-state';
import { shuffle } from './games';

type Grid = number[]; // 16 cells, 0 = empty

/** A random valid 4×4 sudoku: relabel digits and shuffle rows/columns inside their bands. */
function solvedGrid(): Grid {
  const base = [1, 2, 3, 4, 3, 4, 1, 2, 2, 1, 4, 3, 4, 3, 2, 1];
  const digits = shuffle([1, 2, 3, 4]);
  const rows = [...shuffle([0, 1]), ...shuffle([2, 3])];
  const bandRows = Math.random() < 0.5 ? rows : [rows[2], rows[3], rows[0], rows[1]];
  const cols = [...shuffle([0, 1]), ...shuffle([2, 3])];
  const stackCols = Math.random() < 0.5 ? cols : [cols[2], cols[3], cols[0], cols[1]];
  const grid: Grid = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) grid.push(digits[base[bandRows[r] * 4 + stackCols[c]] - 1]);
  return grid;
}

function canPlace(g: Grid, i: number, v: number): boolean {
  const r = Math.floor(i / 4), c = i % 4;
  const br = r - (r % 2), bc = c - (c % 2);
  for (let k = 0; k < 4; k++) {
    if (g[r * 4 + k] === v || g[k * 4 + c] === v) return false;
  }
  for (let dr = 0; dr < 2; dr++) for (let dc = 0; dc < 2; dc++) if (g[(br + dr) * 4 + bc + dc] === v) return false;
  return true;
}

function countSolutions(g: Grid, limit = 2): number {
  const i = g.indexOf(0);
  if (i < 0) return 1;
  let count = 0;
  for (let v = 1; v <= 4 && count < limit; v++) {
    if (!canPlace(g, i, v)) continue;
    g[i] = v;
    count += countSolutions(g, limit - count);
    g[i] = 0;
  }
  return count;
}

/** Removes up to `holes` cells while the puzzle keeps exactly one solution. */
function makePuzzle(solution: Grid, holes: number): Grid {
  const puzzle = [...solution];
  let removed = 0;
  for (const i of shuffle(puzzle.map((_, k) => k))) {
    if (removed >= holes) break;
    const keep = puzzle[i];
    puzzle[i] = 0;
    if (countSolutions([...puzzle]) === 1) removed++;
    else puzzle[i] = keep;
  }
  return puzzle;
}

@Component({
  selector: 'app-mini-sudoku',
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    <div class="sd-grid">
      @for (v of cells(); track $index) {
        <button type="button" class="sd-cell" [class.given]="given()[$index]" [class.sel]="selected() === $index"
          [class.bad]="bad() === $index" [style.grid-column]="pos($index % 4)" [style.grid-row]="pos(floor($index / 4))"
          (click)="select($index)" [attr.aria-label]="'Cell ' + ($index + 1)">{{ v || '' }}</button>
      }
    </div>
    <div class="sd-pad">
      @for (n of [1, 2, 3, 4]; track n) {
        <button type="button" class="btn sd-num" (click)="place(n)">{{ n }}</button>
      }
    </div>
    <p class="game-caption">Puzzles solved: <strong>{{ solved() }}</strong></p>
  `,
  styles: `
    /* Two 2×2 boxes per band, separated by a wider gutter track. */
    .sd-grid { display: grid; grid-template-columns: 1fr 1fr 6px 1fr 1fr; grid-template-rows: auto auto 6px auto auto; gap: 4px; width: min(100%, 320px, max(240px, 100svh - 330px)); margin: 8px auto 0; }
    .sd-cell { aspect-ratio: 1; min-width: 0; padding: 0; touch-action: manipulation; -webkit-tap-highlight-color: transparent; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--primary); font: inherit; font-family: var(--mono); font-size: 1.6rem; font-weight: 500; cursor: pointer; transition: background 0.15s; }
    .sd-cell.given { color: var(--text); background: var(--surface-2); cursor: default; }
    .sd-cell.sel { outline: 2px solid var(--primary); background: color-mix(in srgb, var(--primary) 16%, var(--surface-2)); }
    .sd-cell.bad { background: color-mix(in srgb, var(--danger) 35%, var(--surface-2)); animation: shake 0.3s; }
    .sd-pad { display: flex; gap: 8px; max-width: 320px; margin: 14px auto 0; }
    .sd-num { flex: 1; height: 52px; touch-action: manipulation; font-family: var(--mono); font-size: 1.2rem; font-weight: 500; }
  `,
})
export class MiniSudoku {
  private readonly state = inject(GameState);
  private solution: Grid = [];
  private holes = 7;

  protected readonly cells = signal<Grid>([]);
  protected readonly given = signal<boolean[]>([]);
  protected readonly selected = signal<number | null>(null);
  protected readonly bad = signal<number | null>(null);
  protected readonly solved = signal(0);

  constructor() {
    this.newPuzzle();
  }

  private newPuzzle(): void {
    this.solution = solvedGrid();
    const puzzle = makePuzzle(this.solution, this.holes);
    this.cells.set(puzzle);
    this.given.set(puzzle.map((v) => v !== 0));
    this.selected.set(puzzle.indexOf(0));
  }

  protected readonly floor = Math.floor;

  /** Grid line for row/column 0–3, skipping the gutter track between boxes. */
  protected pos(k: number): number {
    return k < 2 ? k + 1 : k + 2;
  }

  protected select(i: number): void {
    if (!this.given()[i] && this.cells()[i] === 0) this.selected.set(i);
  }

  protected place(n: number): void {
    const i = this.selected();
    if (i === null || !this.state.playing || this.cells()[i] !== 0) return;
    if (this.solution[i] !== n) {
      this.state.miss(2);
      this.bad.set(i);
      this.state.later(() => this.bad.set(null), 350);
      return;
    }
    this.cells.update((g) => g.map((v, k) => (k === i ? n : v)));
    this.state.hit(3);
    const nextEmpty = this.cells().findIndex((v, k) => v === 0 && k > i);
    this.selected.set(nextEmpty >= 0 ? nextEmpty : this.cells().indexOf(0));
    if (!this.cells().includes(0)) {
      this.solved.update((s) => s + 1);
      this.state.bonus(30);
      this.holes = Math.min(11, this.holes + 1);
      this.selected.set(null);
      this.state.later(() => this.newPuzzle(), 700);
    }
  }

  protected onKey(e: KeyboardEvent): void {
    const n = Number(e.key);
    if (n >= 1 && n <= 4) this.place(n);
  }
}
