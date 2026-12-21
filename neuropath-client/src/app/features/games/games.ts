/** Game registry and small helpers shared by all brain games. */

export type GameKey =
  | 'memory-match'
  | 'color-clash'
  | 'number-hunt'
  | 'grid-recall'
  | 'word-scramble'
  | 'digit-span'
  | 'math-sprint'
  | 'mini-sudoku'
  | 'odd-one-out'
  | 'n-back'
  | 'go-no-go'
  | 'same-different'
  | 'bigger-number'
  | 'arrow-focus'
  | 'word-link'
  | 'emotion-match';

export interface GameInfo {
  key: GameKey;
  name: string;
  /** Name of a line icon from shared/icon.ts. */
  icon: string;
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
    key: 'digit-span', name: 'Digit Span', icon: 'hash',
    howTo: ['Digits flash one at a time.', 'Type them back in the same order.', 'Every correct answer makes the next sequence one digit longer.'],
  },
  'Logic Puzzle Grid': {
    key: 'mini-sudoku', name: 'Mini Sudoku', icon: 'puzzle',
    howTo: ['Fill the 4×4 grid with 1–4.', 'Each row, column and 2×2 box contains every number once.', 'Pick a cell, then a number (or press 1–4).'],
  },
  'Mental Arithmetic Sprint': {
    key: 'math-sprint', name: 'Math Sprint', icon: 'calculator',
    howTo: ['Solve each problem and press Enter.', 'Problems get harder as you go.', 'Wrong answers cost a few points.'],
  },
  'Memory Match': {
    key: 'memory-match', name: 'Memory Match', icon: 'cards',
    howTo: ['Flip two cards at a time.', 'Find all the matching pairs.', 'Clearing a board deals a new one with a bonus.'],
  },
  'Color Word Clash': {
    key: 'color-clash', name: 'Color Clash', icon: 'palette',
    howTo: ['A colour word appears in a different ink.', 'Tap the INK colour, not the word.', 'Streaks earn bonus points.'],
  },
  'Number Hunt': {
    key: 'number-hunt', name: 'Number Hunt', icon: 'target',
    howTo: ['Tap the numbers in order: 1, 2, 3…', 'Finish the grid for a bonus.', 'The next grid is bigger.'],
  },
  'Grid Recall': {
    key: 'grid-recall', name: 'Grid Recall', icon: 'grid',
    howTo: ['Some tiles light up for a moment.', 'Tap the same tiles from memory.', 'Each correct round adds a tile.'],
  },
  'Word Scramble': {
    key: 'word-scramble', name: 'Word Scramble', icon: 'type',
    howTo: ['Unscramble the letters into an English word.', 'Type it and press Enter.', 'Longer words score more.'],
  },
  'Odd One Out': {
    key: 'odd-one-out', name: 'Odd One Out', icon: 'star',
    howTo: ['One tile is a slightly different shade.', 'Tap it as fast as you can.', 'The grid grows and the difference gets subtler.'],
  },
  'N-Back Focus': {
    key: 'n-back', name: 'N-Back', icon: 'layers',
    howTo: ['A tile lights up every couple of seconds.', 'Press Match (or Space) when it is in the same place as N steps ago.', 'Six correct calls in a row raise N.'],
  },
  'Go No-Go': {
    key: 'go-no-go', name: 'Go / No-Go', icon: 'zap',
    howTo: ['Green circle: tap the pad (or Space) as fast as you can.', 'Red square: hold back!', 'Faster taps score more, and the pace picks up.'],
  },
  'Same or Different': {
    key: 'same-different', name: 'Same or Different', icon: 'check',
    howTo: ['Two codes appear, one above the other.', 'Same (←) or Different (→)?', 'Watch for look-alikes like 0 and D, 5 and S.'],
  },
  'Which Is Bigger': {
    key: 'bigger-number', name: 'Which Is Bigger?', icon: 'chart',
    howTo: ['Two numbers or sums appear.', 'Tap the bigger one (or use ← / →).', 'Later levels mix +, − and ×.'],
  },
  'Arrow Focus': {
    key: 'arrow-focus', name: 'Arrow Focus', icon: 'arrow',
    howTo: ['A row of arrows appears.', 'Answer the direction of the MIDDLE arrow only (← / →).', 'The arrows around it try to fool you.'],
  },
  'Word Link': {
    key: 'word-link', name: 'Word Link', icon: 'bulb',
    howTo: ['Three words appear, e.g. cottage · swiss · cake.', 'Pick the one word that goes with all three (cheese).', 'Tap an answer or press 1–4. Harder links unlock as you go.'],
  },
  'Emotion Match': {
    key: 'emotion-match', name: 'Emotion Match', icon: 'smile',
    howTo: ['Read a short everyday situation.', 'Pick the feeling that fits it best (or press 1–4).', 'Later rounds ask how other people feel from small clues.'],
  },
};

/** How many games the client can play; shown on the landing page. */
export const GAME_COUNT = Object.keys(GAMES_BY_TITLE).length;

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
