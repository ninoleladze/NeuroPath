import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import {
  CreateFeedback,
  CreateSupportTicket,
  FaqCategory,
  Feedback,
  SupportTicket,
  TicketPriority,
  TicketStatus,
} from './help.models';

const SUBJECT_MAX = 200;
const MESSAGE_MAX = 4000;

const STATUS: Record<TicketStatus, { label: string; badge: string }> = {
  Open: { label: 'Open', badge: 'badge-warning' },
  InProgress: { label: 'In progress', badge: 'badge-primary' },
  Resolved: { label: 'Resolved', badge: 'badge-success' },
  Closed: { label: 'Closed', badge: '' },
};

/**
 * Help centre: searchable FAQ grouped by category, a "Contact support" form with the user's own
 * requests and their answers, and a short feedback form with a 1–5 rating.
 */
@Component({
  selector: 'app-help',
  imports: [ReactiveFormsModule, DatePipe, RouterLink, ApiError, Icon],
  templateUrl: './help.html',
  styleUrl: './help.scss',
})
export class Help {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  protected readonly auth = inject(AuthService);

  protected readonly subjectMax = SUBJECT_MAX;
  protected readonly messageMax = MESSAGE_MAX;
  protected readonly priorities: { value: TicketPriority; label: string }[] = [
    { value: 'Low', label: 'Low: a question or small issue' },
    { value: 'Medium', label: 'Normal' },
    { value: 'High', label: 'High: I can’t use NeuroPath' },
  ];
  protected readonly feedbackCategories = ['General', 'Games', 'Courses & quizzes', 'Design', 'Idea'];
  protected readonly stars = [1, 2, 3, 4, 5];

  // ---------- FAQ ----------
  /** Optional `?q=` from the URL (bound by the router), so other pages can link to a search. */
  readonly q = input<string | undefined>();
  protected readonly search = linkedSignal(() => this.q() ?? '');
  protected readonly categoryId = signal<number | null>(null);

  protected readonly faqs = httpResource<FaqCategory[]>(() => this.api.url('/api/faq'));

  /** Categories that have at least one published question. */
  protected readonly categories = computed(() =>
    (this.faqs.hasValue() ? this.faqs.value() : [])
      .filter((c) => c.faqs.length > 0)
      .sort((a, b) => a.displayOrder - b.displayOrder),
  );

  protected readonly totalQuestions = computed(() =>
    this.categories().reduce((sum, c) => sum + c.faqs.length, 0),
  );

  /** Categories and questions matching the chip and the search words (every word must appear). */
  protected readonly visible = computed(() => {
    const words = normalize(this.search()).split(' ').filter(Boolean);
    const id = this.categoryId();
    return this.categories()
      .filter((c) => id === null || c.id === id)
      .map((c) => ({
        ...c,
        faqs: c.faqs.filter((f) => {
          const text = normalize(`${f.question} ${f.answer}`);
          return words.every((w) => text.includes(w));
        }),
      }))
      .filter((c) => c.faqs.length > 0);
  });

  protected readonly matchCount = computed(() =>
    this.visible().reduce((sum, c) => sum + c.faqs.length, 0),
  );

  protected clearFilters(): void {
    this.categoryId.set(null);
    this.search.set('');
  }

  // ---------- Contact support ----------
  /** Optional `?tab=feedback` from the URL, so a feedback-reply notification opens the right tab. */
  readonly initialTab = input<string | undefined>(undefined, { alias: 'tab' });
  protected readonly tab = linkedSignal<'support' | 'feedback'>(() =>
    this.initialTab() === 'feedback' ? 'feedback' : 'support',
  );

  protected readonly tickets = httpResource<SupportTicket[]>(() =>
    this.auth.isLoggedIn() ? this.api.url('/api/support-tickets/mine') : undefined,
  );
  protected readonly ticketList = computed(() => (this.tickets.hasValue() ? this.tickets.value() : []));
  protected readonly openTickets = computed(
    () => this.ticketList().filter((t) => t.status === 'Open' || t.status === 'InProgress').length,
  );

  protected readonly ticketForm = this.fb.nonNullable.group({
    subject: ['', [Validators.required, Validators.maxLength(SUBJECT_MAX), notBlank]],
    description: ['', [Validators.required, Validators.maxLength(MESSAGE_MAX), notBlank]],
    priority: this.fb.nonNullable.control<TicketPriority>('Medium'),
  });

  protected readonly sending = signal(false);
  protected readonly ticketSent = signal(false);
  protected readonly ticketError = signal<string | null>(null);

  protected async sendTicket(): Promise<void> {
    if (this.ticketForm.invalid) {
      this.ticketForm.markAllAsTouched();
      return;
    }
    this.sending.set(true);
    this.ticketSent.set(false);
    this.ticketError.set(null);
    const v = this.ticketForm.getRawValue();
    try {
      await this.api.post<SupportTicket>('/api/support-tickets', {
        subject: v.subject.trim(),
        description: v.description.trim(),
        priority: v.priority,
      } satisfies CreateSupportTicket);
      this.ticketForm.reset({ subject: '', description: '', priority: 'Medium' });
      this.ticketSent.set(true);
      this.tickets.reload();
    } catch (e) {
      this.ticketError.set(errorMessage(e));
    } finally {
      this.sending.set(false);
    }
  }

  protected status(t: SupportTicket) {
    return STATUS[t.status] ?? STATUS.Open;
  }

  protected when(value: string): number {
    return parseUtc(value);
  }

  // ---------- Feedback ----------
  protected readonly feedbackForm = this.fb.group({
    rating: this.fb.control<number | null>(null),
    category: this.fb.nonNullable.control('General'),
    message: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.maxLength(MESSAGE_MAX),
      notBlank,
    ]),
  });

  protected readonly myFeedback = httpResource<Feedback[]>(() =>
    this.auth.isLoggedIn() ? this.api.url('/api/feedback/mine') : undefined,
  );
  protected readonly feedbackList = computed(() => (this.myFeedback.hasValue() ? this.myFeedback.value() : []));
  protected readonly answeredFeedback = computed(() => this.feedbackList().filter((f) => !!f.adminResponse).length);

  protected readonly feedbackSending = signal(false);
  protected readonly feedbackSent = signal(false);
  protected readonly feedbackError = signal<string | null>(null);

  protected async sendFeedback(): Promise<void> {
    if (this.feedbackForm.invalid) {
      this.feedbackForm.markAllAsTouched();
      return;
    }
    this.feedbackSending.set(true);
    this.feedbackSent.set(false);
    this.feedbackError.set(null);
    const v = this.feedbackForm.getRawValue();
    try {
      await this.api.post('/api/feedback', {
        subject: `${v.category} feedback`,
        message: v.message.trim(),
        rating: v.rating,
        category: v.category,
      } satisfies CreateFeedback);
      this.feedbackForm.reset({ rating: null, category: 'General', message: '' });
      this.feedbackSent.set(true);
      this.myFeedback.reload();
    } catch (e) {
      this.feedbackError.set(errorMessage(e));
    } finally {
      this.feedbackSending.set(false);
    }
  }
}

/** Lower case, no accents or punctuation, single spaces: "Can't" matches "cant". */
function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Rejects text that is only spaces (the API would refuse it). */
function notBlank(control: { value: unknown }) {
  return typeof control.value === 'string' && control.value.length > 0 && !control.value.trim()
    ? { blank: true }
    : null;
}
