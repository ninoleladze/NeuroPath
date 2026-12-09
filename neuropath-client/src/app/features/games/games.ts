/** Game registry and small helpers shared by all brain games. */

export type GameKey =
  | 'memory-match'
  | 'color-clash'
  | 'number-hunt'
  | 'grid-recall'
  | 'word-scramble'
  | 'digit-span'
  | 'math-sprint'
  | 'mini-sudoku';

export interface GameInfo {
  key: GameKey;
  name: string;
  emoji: string;
  /** Two colours from the NeuroPath palette (indigo, purple, pink, teal) for the game gradient. */
  colors: [string, string];
  howTo: string[];
}

export interface GameResult {
  score: number;
  accuracy: number;
  correct: number;
  attempts: number;
  bestStreak: number;
  seconds: number;
}

/** Games are matched to exercises by exercise title (titles are seeded by the API). */
const GAMES_BY_TITLE: Record<string, GameInfo> = {
  'Number Sequence Memory': {
    key: 'digit-span', name: 'Digit Span', emoji: '🔢', colors: ['#6366f1', '#a855f7'],
    howTo: ['Digits flash one at a time.', 'Type them back in the same order.', 'Every correct answer makes the next sequence one digit longer.'],
  },
  'Logic Puzzle Grid': {
    key: 'mini-sudoku', name: 'Mini Sudoku', emoji: '🧩', colors: ['#a855f7', '#ec4899'],
    howTo: ['Fill the 4×4 grid with 1–4.', 'Each row, column and 2×2 box contains every number once.', 'Pick a cell, then a number (or press 1–4).'],
  },
  'Mental Arithmetic Sprint': {
    key: 'math-sprint', name: 'Math Sprint', emoji: '➗', colors: ['#ec4899', '#a855f7'],
    howTo: ['Solve each problem and press Enter.', 'Problems get harder as you go.', 'Wrong answers cost a few points.'],
  },
  'Memory Match': {
    key: 'memory-match', name: 'Memory Match', emoji: '🃏', colors: ['#6366f1', '#ec4899'],
    howTo: ['Flip two cards at a time.', 'Find all the matching pairs.', 'Clearing a board deals a new one with a bonus.'],
  },
  'Color Word Clash': {
    key: 'color-clash', name: 'Color Clash', emoji: '🎨', colors: ['#7c7ff5', '#ec4899'],
    howTo: ['A colour word appears in a different ink.', 'Tap the INK colour, not the word.', 'Streaks earn bonus points.'],
  },
  'Number Hunt': {
    key: 'number-hunt', name: 'Number Hunt', emoji: '🎯', colors: ['#2dd4bf', '#6366f1'],
    howTo: ['Tap the numbers in order: 1, 2, 3…', 'Finish the grid for a bonus.', 'The next grid is bigger.'],
  },
  'Grid Recall': {
    key: 'grid-recall', name: 'Grid Recall', emoji: '🟪', colors: ['#a855f7', '#6366f1'],
    howTo: ['Some tiles light up for a moment.', 'Tap the same tiles from memory.', 'Each correct round adds a tile.'],
  },
  'Word Scramble': {
    key: 'word-scramble', name: 'Word Scramble', emoji: '🔤', colors: ['#6366f1', '#2dd4bf'],
    howTo: ['Unscramble the letters into an English word.', 'Type it and press Enter.', 'Longer words score more.'],
  },
};

export function gameFor(exerciseTitle: string): GameInfo | null {
  return GAMES_BY_TITLE[exerciseTitle] ?? null;
}

/**
 * Length of a timed game run. The API rejects results shorter than 25% of the exercise's
 * duration, so the run is always longer than that (rounded up to 30 s, at least 60 s).
 */
export function gameLength(durationMinutes: number): number {
  const minimum = durationMinutes * 60 * 0.25;
  return Math.max(60, Math.ceil((minimum + 1) / 30) * 30);
}

export function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function randInt(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}
