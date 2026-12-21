import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import {
  AdminFeedback,
  AdminTicket,
  FeedbackCounts,
  TicketCounts,
  TicketPriority,
  TicketStatus,
} from './support-inbox.models';

const PAGE = 20;
/** The API never returns more than 100 rows per request (Paging.MaxPageSize). */
const MAX_ROWS = 100;
const ANSWER_MAX = 4000;

type TicketFilter = TicketStatus | 'All';
type FeedbackFilter = 'unreviewed' | 'reviewed' | 'all';

const STATUS: Record<TicketStatus, { label: string; badge: string }> = {
  Open: { label: 'Open', badge: 'badge-warning' },
  InProgress: { label: 'In progress', badge: 'badge-primary' },
  Resolved: { label: 'Resolved', badge: 'badge-success' },
  Closed: { label: 'Closed', badge: '' },
};

const PRIORITY: Record<TicketPriority, { label: string; badge: string }> = {
  Low: { label: 'Low', badge: '' },
  Medium: { label: 'Normal', badge: '' },
  High: { label: 'High', badge: 'badge-warning' },
  Critical: { label: 'Critical', badge: 'badge-danger' },
};

/**
 * Admin support inbox: answer support tickets (take, reply + resolve) and reply to feedback.
 * Every answer reaches the user as a notification; ticket answers also show on their Help page.
 */
@Component({
  selector: 'app-support-inbox',
  imports: [DatePipe, RouterLink, ApiError, Icon],
  templateUrl: './support-inbox.html',
  styleUrl: './support-inbox.scss',
})
export class SupportInbox {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  protected readonly answerMax = ANSWER_MAX;
  protected readonly stars = [1, 2, 3, 4, 5];
  protected readonly tab = signal<'tickets' | 'feedback'>('tickets');

  /** Short confirmation read out by screen readers and shown under the tabs. */
  protected readonly flash = signal<string | null>(null);
  /** `ticket-12` / `feedback-3` while a request for that row is running. */
  protected readonly busy = signal<string | null>(null);
  protected readonly rowError = signal<{ key: string; message: string } | null>(null);
  private readonly drafts = signal<Record<string, string>>({});

  // ---------- Tickets ----------
  protected readonly ticketFilter = signal<TicketFilter>('Open');
  private readonly ticketRows = signal(PAGE);

  protected readonly ticketCounts = httpResource<TicketCounts>(() => this.api.url('/api/support-tickets/counts'));
  protected readonly tickets = httpResource<AdminTicket[]>(() => {
    const status = this.ticketFilter();
    const query: Record<string, string | number> = { page: 1, pageSize: this.ticketRows() };
    if (status !== 'All') query['status'] = status;
    return this.api.url('/api/support-tickets', query);
  });

  protected readonly ticketList = computed(() => (this.tickets.hasValue() ? this.tickets.value() : []));
  protected readonly moreTickets = computed(
    () => this.ticketList().length >= this.ticketRows() && this.ticketRows() < MAX_ROWS,
  );

  protected readonly ticketFilters = computed(() => {
    const c = this.ticketCounts.hasValue() ? this.ticketCounts.value() : null;
    const all = c ? c.open + c.inProgress + c.resolved + c.closed : null;
    return [
      { value: 'Open' as const, label: 'Open', count: c?.open ?? null },
      { value: 'InProgress' as const, label: 'In progress', count: c?.inProgress ?? null },
      { value: 'Resolved' as const, label: 'Resolved', count: c?.resolved ?? null },
      { value: 'Closed' as const, label: 'Closed', count: c?.closed ?? null },
      { value: 'All' as const, label: 'All', count: all },
    ];
  });

  /** Tickets still waiting for an answer (tab badge). */
  protected readonly waitingTickets = computed(() => {
    const c = this.ticketCounts.hasValue() ? this.ticketCounts.value() : null;
    return c ? c.open + c.inProgress : 0;
  });

  protected setTicketFilter(value: TicketFilter): void {
    this.ticketFilter.set(value);
    this.ticketRows.set(PAGE);
  }

  protected showMoreTickets(): void {
    this.ticketRows.update((n) => Math.min(n + PAGE, MAX_ROWS));
  }

  protected status(t: AdminTicket) {
    return STATUS[t.status] ?? STATUS.Open;
  }

  protected priority(t: AdminTicket) {
    return PRIORITY[t.priority] ?? PRIORITY.Medium;
  }

  protected isMine(t: AdminTicket): boolean {
    return !!t.assignedToUserId && t.assignedToUserId === this.auth.user()?.userId;
  }

  protected async assignToMe(t: AdminTicket): Promise<void> {
    const me = this.auth.user()?.userId;
    if (!me) return;
    const key = `ticket-${t.id}`;
    await this.run(key, async () => {
      await this.api.put(`/api/support-tickets/${t.id}/assign`, { assigneeUserId: me });
      this.flash.set(`You took “${t.subject}”. It is now in progress.`);
    });
    this.reloadTickets();
  }

  protected async resolve(t: AdminTicket): Promise<void> {
    const key = `ticket-${t.id}`;
    const answer = this.draft(key, t.resolution).trim();
    if (!answer) {
      this.rowError.set({ key, message: 'Write an answer first.' });
      return;
    }
    const ok = await this.run(key, async () => {
      await this.api.put(`/api/support-tickets/${t.id}/resolve`, { resolution: answer });
      this.flash.set(
        t.status === 'Resolved'
          ? `Answer to “${t.subject}” updated. ${t.userName} was notified.`
          : `“${t.subject}” resolved. ${t.userName} was notified.`,
      );
    });
    if (ok) this.clearDraft(key);
    this.reloadTickets();
  }

  private reloadTickets(): void {
    this.tickets.reload();
    this.ticketCounts.reload();
  }

  // ---------- Feedback ----------
  protected readonly feedbackFilter = signal<FeedbackFilter>('unreviewed');
  private readonly feedbackRows = signal(PAGE);

  protected readonly feedbackCounts = httpResource<FeedbackCounts>(() => this.api.url('/api/feedback/counts'));
  protected readonly feedback = httpResource<AdminFeedback[]>(() => {
    const filter = this.feedbackFilter();
    const query: Record<string, string | number | boolean> = { page: 1, pageSize: this.feedbackRows() };
    if (filter !== 'all') query['reviewed'] = filter === 'reviewed';
    return this.api.url('/api/feedback', query);
  });

  protected readonly feedbackList = computed(() => (this.feedback.hasValue() ? this.feedback.value() : []));
  protected readonly moreFeedback = computed(
    () => this.feedbackList().length >= this.feedbackRows() && this.feedbackRows() < MAX_ROWS,
  );
  protected readonly unreviewed = computed(() =>
    this.feedbackCounts.hasValue() ? this.feedbackCounts.value().unreviewed : 0,
  );

  protected readonly feedbackFilters = computed(() => {
    const c = this.feedbackCounts.hasValue() ? this.feedbackCounts.value() : null;
    return [
      { value: 'unreviewed' as const, label: 'Needs a reply', count: c?.unreviewed ?? null },
      { value: 'reviewed' as const, label: 'Answered', count: c ? c.total - c.unreviewed : null },
      { value: 'all' as const, label: 'All', count: c?.total ?? null },
    ];
  });

  protected setFeedbackFilter(value: FeedbackFilter): void {
    this.feedbackFilter.set(value);
    this.feedbackRows.set(PAGE);
  }

  protected showMoreFeedback(): void {
    this.feedbackRows.update((n) => Math.min(n + PAGE, MAX_ROWS));
  }

  protected async respond(f: AdminFeedback): Promise<void> {
    const key = `feedback-${f.id}`;
    const reply = this.draft(key, f.adminResponse).trim();
    if (!reply) {
      this.rowError.set({ key, message: 'Write a reply first.' });
      return;
    }
    const ok = await this.run(key, async () => {
      await this.api.post(`/api/feedback/${f.id}/respond`, { response: reply });
      this.flash.set(`Reply sent to ${f.userName}.`);
    });
    if (ok) this.clearDraft(key);
    this.feedback.reload();
    this.feedbackCounts.reload();
  }

  // ---------- Shared helpers ----------
  protected draft(key: string, saved: string | null): string {
    return this.drafts()[key] ?? saved ?? '';
  }

  protected setDraft(key: string, value: string): void {
    this.drafts.update((d) => ({ ...d, [key]: value }));
    if (this.rowError()?.key === key) this.rowError.set(null);
  }

  private clearDraft(key: string): void {
    this.drafts.update((d) => {
      const { [key]: _, ...rest } = d;
      return rest;
    });
  }

  protected errorFor(key: string): string | null {
    const e = this.rowError();
    return e?.key === key ? e.message : null;
  }

  protected when(value: string): number {
    return parseUtc(value);
  }

  /** Runs one row action, tracking its busy state and error. Returns true on success. */
  private async run(key: string, action: () => Promise<void>): Promise<boolean> {
    this.busy.set(key);
    this.rowError.set(null);
    this.flash.set(null);
    try {
      await action();
      return true;
    } catch (e) {
      this.rowError.set({ key, message: errorMessage(e) });
      return false;
    } finally {
      this.busy.set(null);
    }
  }
}
