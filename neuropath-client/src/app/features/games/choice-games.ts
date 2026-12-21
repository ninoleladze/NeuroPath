import { Component, Directive, inject, signal } from '@angular/core';
import { GameState } from './game-state';
import { shuffle } from './games';

/** One multiple-choice question: a prompt and four answers, one of them right. */
interface Question {
  /** Short line above the prompt, e.g. "How does Mia feel?". */
  ask: string;
  prompt: string;
  options: string[];
  answer: string;
}

/** Content items get harder by level; the pool grows as the player improves. */
interface Leveled {
  level: 1 | 2 | 3;
}

const MAX_LEVEL = 3;

/**
 * Shared base for four-answer games: tap an answer or press 1–4. Points grow with the streak and
 * the level, a wrong answer costs 5 and briefly shows the right answer so the player learns from it.
 * Five correct answers in a row unlock the next level of content.
 */
@Directive()
abstract class ChoiceGame<T extends Leveled> {
  protected readonly state = inject(GameState);
  protected readonly level = signal(1);
  protected readonly wrong = signal(false);
  /** The right answer to the question just missed, shown for a moment. */
  protected readonly reveal = signal<string | null>(null);
  protected readonly question = signal<Question>({ ask: '', prompt: '', options: [], answer: '' });

  private rightInLevel = 0;
  private deck: T[] = [];
  private revealId = 0;

  protected abstract readonly items: readonly T[];
  protected abstract build(item: T): Question;

  protected start(): void {
    this.question.set(this.build(this.draw()));
  }

  /** Every item in the current pool is shown once before any repeats. */
  private draw(): T {
    if (this.deck.length === 0) {
      const level = this.level();
      this.deck = shuffle(this.items.filter((i) => i.level <= level));
    }
    return this.deck.pop()!;
  }

  protected onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const index = ['1', '2', '3', '4'].indexOf(e.key);
    const option = this.question().options[index];
    if (option !== undefined) {
      e.preventDefault();
      this.answer(option);
    }
  }

  protected answer(option: string): void {
    if (!this.state.playing) return;
    const q = this.question();
    if (option === q.answer) {
      this.state.hit(10 + Math.min(this.state.streak(), 5) * 2 + (this.level() - 1) * 3);
      if (++this.rightInLevel >= 5 && this.level() < MAX_LEVEL) {
        this.rightInLevel = 0;
        this.level.update((l) => l + 1);
        this.deck = []; // reshuffle with the harder items included
      }
    } else {
      this.state.miss(5);
      this.rightInLevel = 0;
      this.wrong.set(true);
      this.reveal.set(q.answer);
      const id = ++this.revealId;
      this.state.later(() => this.wrong.set(false), 350);
      this.state.later(() => id === this.revealId && this.reveal.set(null), 1600);
    }
    this.question.set(this.build(this.draw()));
  }
}

const CHOICE_TEMPLATE = `
  @let q = question();
  <div class="ch-card" [class.shake]="wrong()">
    <span class="ch-ask">{{ q.ask }}</span>
    <p class="ch-prompt" [class.ch-words]="wordPrompt" aria-live="polite">{{ q.prompt }}</p>
  </div>
  <div class="ch-options" role="group" [attr.aria-label]="q.ask">
    @for (o of q.options; track o; let i = $index) {
      <button type="button" class="ch-option" (click)="answer(o)">
        <small class="kbd-hint" aria-hidden="true">{{ i + 1 }}</small>{{ o }}
      </button>
    }
  </div>
  <p class="game-caption ch-foot" aria-live="polite">
    @if (reveal(); as r) {
      <span class="ch-reveal">Last one was <strong>{{ r }}</strong></span>
    } @else {
      Level <strong>{{ level() }}</strong>
    }
  </p>
`;

const CHOICE_STYLES = `
  .ch-card { max-width: 520px; margin: 4px auto 14px; padding: 16px 18px; border-radius: 12px; background: var(--surface-2); border: 1px solid var(--border); text-align: center; }
  .ch-ask { display: block; font-family: var(--mono); font-size: 0.72rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-muted); margin-bottom: 6px; }
  .ch-prompt { margin: 0; font-size: clamp(1.02rem, 3.6vw, 1.2rem); line-height: 1.45; font-weight: 500; color: var(--text); }
  .ch-prompt.ch-words { font-family: var(--mono); font-size: clamp(1.25rem, 5.5vw, 1.8rem); letter-spacing: 0.04em; }
  .ch-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; max-width: 520px; margin: 0 auto; }
  .ch-option { position: relative; display: flex; align-items: center; justify-content: center; min-height: 56px; padding: 12px 14px; border-radius: 10px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-weight: 600; line-height: 1.2; text-align: center; overflow-wrap: anywhere; cursor: pointer; transition: transform 0.1s, border-color 0.15s; }
  .ch-option:hover { border-color: var(--primary); }
  .ch-option:active { transform: scale(0.96); }
  .ch-option:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
  .ch-option .kbd-hint { position: absolute; top: 5px; left: 8px; font-family: var(--mono); font-weight: 400; font-size: 0.66rem; color: var(--text-muted); }
  .ch-foot { min-height: 1.5em; }
  .ch-reveal { color: var(--danger); }
  @media (max-width: 380px) {
    .ch-card { padding: 12px 14px; margin-bottom: 10px; }
    .ch-option { min-height: 50px; padding: 10px; font-size: 0.92rem; }
  }
  @media (max-height: 520px) {
    .ch-card { padding: 10px 14px; margin-bottom: 8px; }
    .ch-option { min-height: 46px; }
  }
`;

// ---------------------------------------------------------------------------------------------
// Word Link: a remote-associates task (Mednick), a classic measure of creative thinking.

interface LinkItem extends Leveled {
  cues: [string, string, string];
  answer: string;
}

const LINKS: readonly LinkItem[] = [
  { level: 1, cues: ['cottage', 'swiss', 'cake'], answer: 'cheese' },
  { level: 1, cues: ['cream', 'skate', 'water'], answer: 'ice' },
  { level: 1, cues: ['flake', 'mobile', 'cone'], answer: 'snow' },
  { level: 1, cues: ['rocking', 'wheel', 'high'], answer: 'chair' },
  { level: 1, cues: ['dew', 'comb', 'bee'], answer: 'honey' },
  { level: 1, cues: ['fish', 'mine', 'rush'], answer: 'gold' },
  { level: 1, cues: ['light', 'birthday', 'stick'], answer: 'candle' },
  { level: 1, cues: ['basket', 'foot', 'snow'], answer: 'ball' },
  { level: 1, cues: ['worm', 'shelf', 'end'], answer: 'book' },
  { level: 1, cues: ['sea', 'home', 'car'], answer: 'sick' },
  { level: 1, cues: ['tooth', 'potato', 'heart'], answer: 'sweet' },
  { level: 1, cues: ['shine', 'light', 'struck'], answer: 'moon' },
  { level: 2, cues: ['night', 'wrist', 'stop'], answer: 'watch' },
  { level: 2, cues: ['duck', 'fold', 'dollar'], answer: 'bill' },
  { level: 2, cues: ['fountain', 'baking', 'pop'], answer: 'soda' },
  { level: 2, cues: ['aid', 'rubber', 'wagon'], answer: 'band' },
  { level: 2, cues: ['cracker', 'fly', 'fighter'], answer: 'fire' },
  { level: 2, cues: ['safety', 'cushion', 'point'], answer: 'pin' },
  { level: 2, cues: ['cane', 'daddy', 'plum'], answer: 'sugar' },
  { level: 2, cues: ['dream', 'break', 'light'], answer: 'day' },
  { level: 2, cues: ['measure', 'worm', 'video'], answer: 'tape' },
  { level: 2, cues: ['high', 'district', 'house'], answer: 'school' },
  { level: 2, cues: ['way', 'board', 'sleep'], answer: 'walk' },
  { level: 2, cues: ['river', 'note', 'account'], answer: 'bank' },
  { level: 2, cues: ['print', 'berry', 'bird'], answer: 'blue' },
  { level: 2, cues: ['pine', 'crab', 'sauce'], answer: 'apple' },
  { level: 3, cues: ['loser', 'throat', 'spot'], answer: 'sore' },
  { level: 3, cues: ['show', 'life', 'row'], answer: 'boat' },
  { level: 3, cues: ['preserve', 'ranger', 'tropical'], answer: 'forest' },
  { level: 3, cues: ['political', 'surprise', 'line'], answer: 'party' },
  { level: 3, cues: ['sense', 'courtesy', 'place'], answer: 'common' },
  { level: 3, cues: ['peach', 'arm', 'tar'], answer: 'pit' },
  { level: 3, cues: ['sore', 'shoulder', 'sweat'], answer: 'cold' },
  { level: 3, cues: ['type', 'ghost', 'screen'], answer: 'writer' },
  { level: 3, cues: ['key', 'wall', 'precious'], answer: 'stone' },
  { level: 3, cues: ['hound', 'pressure', 'shot'], answer: 'blood' },
  { level: 3, cues: ['tail', 'water', 'flood'], answer: 'gate' },
  { level: 3, cues: ['bump', 'egg', 'step'], answer: 'goose' },
  { level: 3, cues: ['french', 'car', 'shoe'], answer: 'horn' },
  { level: 3, cues: ['stick', 'maker', 'point'], answer: 'match' },
  { level: 3, cues: ['chamber', 'staff', 'box'], answer: 'music' },
  { level: 3, cues: ['palm', 'shoe', 'house'], answer: 'tree' },
];

@Component({
  selector: 'app-word-link',
  host: { '(document:keydown)': 'onKey($event)' },
  template: CHOICE_TEMPLATE,
  styles: CHOICE_STYLES,
})
export class WordLink extends ChoiceGame<LinkItem> {
  protected readonly items = LINKS;
  protected readonly wordPrompt = true;

  constructor() {
    super();
    this.start();
  }

  protected build(item: LinkItem): Question {
    // Wrong answers are other link words that are not among this item's cues.
    const others = LINKS.map((l) => l.answer).filter((a) => a !== item.answer && !item.cues.includes(a));
    const options = shuffle([item.answer, ...shuffle([...new Set(others)]).slice(0, 3)]);
    return { ask: 'Which word goes with all three?', prompt: item.cues.join(' · '), options, answer: item.answer };
  }
}

// ---------------------------------------------------------------------------------------------
// Emotion Match: read a short situation and name the feeling.

interface EmotionItem extends Leveled {
  /** Whose feeling to name; "you" when omitted. */
  who?: string;
  text: string;
  answer: string;
  wrong: [string, string, string];
}

const EMOTIONS: readonly EmotionItem[] = [
  { level: 1, text: 'Your best friend surprises you with tickets to your favourite band.', answer: 'Happy', wrong: ['Angry', 'Bored', 'Ashamed'] },
  { level: 1, text: 'Someone cuts in front of you in a long queue and ignores you when you speak up.', answer: 'Angry', wrong: ['Grateful', 'Proud', 'Relaxed'] },
  { level: 1, text: 'You hear a strange noise downstairs when you are home alone at night.', answer: 'Scared', wrong: ['Proud', 'Bored', 'Grateful'] },
  { level: 1, text: 'Your dog of twelve years has just died.', answer: 'Sad', wrong: ['Excited', 'Amused', 'Proud'] },
  { level: 1, text: 'You open the fridge and smell milk that went off a week ago.', answer: 'Disgusted', wrong: ['Proud', 'Grateful', 'Lonely'] },
  { level: 1, text: 'A friend you have not seen in ten years knocks on your door out of the blue.', answer: 'Surprised', wrong: ['Bored', 'Guilty', 'Disgusted'] },
  { level: 1, text: 'You cross the finish line of your first marathon after months of training.', answer: 'Proud', wrong: ['Ashamed', 'Bored', 'Jealous'] },
  { level: 1, text: 'You have to wait two hours in an empty room with nothing to do.', answer: 'Bored', wrong: ['Excited', 'Proud', 'Terrified'] },
  { level: 1, text: 'A stranger returns the wallet you dropped, with everything still inside.', answer: 'Grateful', wrong: ['Angry', 'Jealous', 'Ashamed'] },
  { level: 1, text: 'Tomorrow you leave for the trip you have been planning all year.', answer: 'Excited', wrong: ['Bored', 'Ashamed', 'Disgusted'] },
  { level: 2, text: 'The doctor calls: the test results are fine and there is nothing to worry about.', answer: 'Relieved', wrong: ['Jealous', 'Disgusted', 'Bored'] },
  { level: 2, text: 'You trip on the stairs on your way up to the stage, in front of the whole school.', answer: 'Embarrassed', wrong: ['Proud', 'Grateful', 'Relaxed'] },
  { level: 2, text: 'Your sister gets the bike you had wished for, and you get socks.', answer: 'Jealous', wrong: ['Grateful', 'Relieved', 'Proud'] },
  { level: 2, text: 'You forgot your best friend\u2019s birthday and she was clearly hurt.', answer: 'Guilty', wrong: ['Proud', 'Relieved', 'Amused'] },
  { level: 2, text: 'You moved to a new city a month ago and nobody has called you all week.', answer: 'Lonely', wrong: ['Proud', 'Amused', 'Excited'] },
  { level: 2, text: 'Your job interview starts in five minutes.', answer: 'Nervous', wrong: ['Bored', 'Disgusted', 'Jealous'] },
  { level: 2, text: 'The concert you waited months for is cancelled an hour before it starts.', answer: 'Disappointed', wrong: ['Grateful', 'Proud', 'Amused'] },
  { level: 2, text: 'For the third time today your computer freezes and you lose your work.', answer: 'Frustrated', wrong: ['Grateful', 'Relaxed', 'Proud'] },
  { level: 2, text: 'You lie in a hammock on a warm afternoon with no plans at all.', answer: 'Relaxed', wrong: ['Anxious', 'Angry', 'Ashamed'] },
  { level: 2, text: 'Your friend tells a joke that makes the whole table burst out laughing.', answer: 'Amused', wrong: ['Lonely', 'Guilty', 'Disgusted'] },
  { level: 2, text: 'You keep checking the news about a storm heading toward your town.', answer: 'Anxious', wrong: ['Bored', 'Proud', 'Amused'] },
  { level: 2, text: 'You lied to your parents, and they found out from your teacher.', answer: 'Ashamed', wrong: ['Proud', 'Relaxed', 'Excited'] },
  { level: 3, who: 'Mia', text: 'Mia smiles politely but keeps glancing at the clock while you show your holiday photos.', answer: 'Bored', wrong: ['Fascinated', 'Jealous', 'Scared'] },
  { level: 3, who: 'Leo', text: 'Leo\u2019s voice shakes and he grips the lectern as he begins his speech.', answer: 'Nervous', wrong: ['Bored', 'Relaxed', 'Jealous'] },
  { level: 3, who: 'Sam', text: 'Sam gets his dream job, but it means moving far away from his family.', answer: 'Bittersweet', wrong: ['Furious', 'Terrified', 'Bored'] },
  { level: 3, who: 'Ana', text: 'Ana\u2019s team wins the final, but she sat on the bench for the whole match.', answer: 'Left out', wrong: ['Terrified', 'Disgusted', 'Guilty'] },
  { level: 3, who: 'your colleague', text: 'Your colleague says \u201cGreat, another meeting\u201d and rolls his eyes.', answer: 'Annoyed', wrong: ['Delighted', 'Grateful', 'Scared'] },
  { level: 3, who: 'Nora', text: 'Nora reads a message from her old teacher, smiles and holds the phone to her chest.', answer: 'Touched', wrong: ['Angry', 'Disgusted', 'Bored'] },
  { level: 3, who: 'Jay', text: 'Jay paces the hospital waiting room, glancing at the door every few seconds.', answer: 'Worried', wrong: ['Amused', 'Proud', 'Disgusted'] },
  { level: 3, who: 'your friend', text: 'Your friend says \u201cI\u2019m fine\u201d with crossed arms and won\u2019t look at you.', answer: 'Hurt', wrong: ['Excited', 'Grateful', 'Amused'] },
  { level: 3, who: 'Grandpa', text: 'Grandpa looks through old photos of his late wife and smiles quietly.', answer: 'Nostalgic', wrong: ['Furious', 'Disgusted', 'Panicked'] },
  { level: 3, who: 'Zoe', text: 'Zoe practised for weeks, and the judges praise her performance in front of everyone.', answer: 'Proud', wrong: ['Ashamed', 'Lonely', 'Bored'] },
];

@Component({
  selector: 'app-emotion-match',
  host: { '(document:keydown)': 'onKey($event)' },
  template: CHOICE_TEMPLATE,
  styles: CHOICE_STYLES,
})
export class EmotionMatch extends ChoiceGame<EmotionItem> {
  protected readonly items = EMOTIONS;
  protected readonly wordPrompt = false;

  constructor() {
    super();
    this.start();
  }

  protected build(item: EmotionItem): Question {
    const ask = item.who ? `How does ${item.who} feel?` : 'How would you feel?';
    return { ask, prompt: item.text, options: shuffle([item.answer, ...item.wrong]), answer: item.answer };
  }
}
