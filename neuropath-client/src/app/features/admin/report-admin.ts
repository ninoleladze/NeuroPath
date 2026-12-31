import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';
import { ReportReason } from '../../shared/report-button';

export type ReportStatus = 'Pending' | 'Reviewed' | 'Resolved' | 'Dismissed';

/** Shape of GET /api/reports. */
export interface AdminReport {
  id: number;
  reporterUserId: string;
  reporterUserName: string;
  reportedEntityType: string;
  reportedEntityId: number;
  reason: ReportReason;
  description: string | null;
  status: ReportStatus;
  reviewNotes: string | null;
  reviewedByUserName: string | null;
  createdAt: string;
  reviewedAt: string | null;
  targetName: string | null;
}

interface ReportCounts {
  pending: number;
  reviewed: number;
  resolved: number;
  dismissed: number;
}

type Filter = ReportStatus | 'All';

const PAGE = 20;
/** The API never returns more than 100 rows per request (Paging.MaxPageSize). */
const MAX_ROWS = 100;
const NOTES_MAX = 2000;

const STATUS: Record<ReportStatus, { label: string; badge: string }> = {
  Pending: { label: 'New', badge: 'badge-warning' },
  Reviewed: { label: 'In review', badge: 'badge-primary' },
  Resolved: { label: 'Action taken', badge: 'badge-success' },
  Dismissed: { label: 'Dismissed', badge: '' },
};

const REASON: Record<ReportReason, string> = {
  Spam: 'Spam',
  Inappropriate: 'Inappropriate',
  Harassment: 'Harassment',
  Bug: 'Not working',
  Other: 'Other',
};

/** Pages in the client for each reportable type; other types (Comment, Article, User) have none yet. */
const TARGET_LINKS: Partial<Record<string, (id: number) => string>> = {
  Team: (id) => `/teams/${id}`,
  Exercise: (id) => `/exercises/${id}`,
};

/**
 * Admin reports queue: what players flagged (teams, games, …), with a link to the item, internal notes
 * and a decision. Closing a report (action taken / dismissed) sends the reporter a "thanks" notification.
 */
@Component({
  selector: 'app-report-admin',
  imports: [DatePipe, RouterLink, ApiError, Icon],
  templateUrl: './report-admin.html',
  // The list, chips and entry styles are the support inbox's; report-admin.scss only adds what differs.
  styleUrls: ['./support-inbox.scss', './report-admin.scss'],
})
export class ReportAdmin {
  private readonly api = inject(ApiService);

  protected readonly notesMax = NOTES_MAX;
  protected readonly filter = signal<Filter>('Pending');
  private readonly rows = signal(PAGE);

  protected readonly flash = signal<string | null>(null);
  protected readonly busy = signal<number | null>(null);
  protected readonly rowError = signal<{ id: number; message: string } | null>(null);
  private readonly drafts = signal<Record<number, string>>({});

  protected readonly counts = httpResource<ReportCounts>(() => this.api.url('/api/reports/counts'));
  protected readonly reports = httpResource<AdminReport[]>(() => {
    const status = this.filter();
    const query: Record<string, string | number> = { page: 1, pageSize: this.rows() };
    if (status !== 'All') query['status'] = status;
    return this.api.url('/api/reports', query);
  });

  protected readonly list = computed(() => (this.reports.hasValue() ? this.reports.value() : []));
  protected readonly more = computed(() => this.list().length >= this.rows() && this.rows() < MAX_ROWS);

  protected readonly filters = computed(() => {
    const c = this.counts.hasValue() ? this.counts.value() : null;
    return [
      { value: 'Pending' as const, label: 'New', count: c?.pending ?? null },
      { value: 'Reviewed' as const, label: 'In review', count: c?.reviewed ?? null },
      { value: 'Resolved' as const, label: 'Action taken', count: c?.resolved ?? null },
      { value: 'Dismissed' as const, label: 'Dismissed', count: c?.dismissed ?? null },
      { value: 'All' as const, label: 'All', count: c ? c.pending + c.reviewed + c.resolved + c.dismissed : null },
    ];
  });

  protected setFilter(value: Filter): void {
    this.filter.set(value);
    this.rows.set(PAGE);
  }

  protected showMore(): void {
    this.rows.update((n) => Math.min(n + PAGE, MAX_ROWS));
  }

  protected status(r: AdminReport) {
    return STATUS[r.status] ?? STATUS.Pending;
  }

  protected reason(r: AdminReport): string {
    return REASON[r.reason] ?? r.reason;
  }

  protected isOpen(r: AdminReport): boolean {
    return r.status === 'Pending' || r.status === 'Reviewed';
  }

  /** "Team “Night Owls”", "Exercise #12 (deleted)", "User #4". */
  protected targetTitle(r: AdminReport): string {
    if (r.targetName) return `${r.reportedEntityType} “${r.targetName}”`;
    const gone = r.reportedEntityType !== 'User' ? ' (no longer exists)' : '';
    return `${r.reportedEntityType} #${r.reportedEntityId}${gone}`;
  }

  protected targetLink(r: AdminReport): string | null {
    const link = TARGET_LINKS[r.reportedEntityType];
    return link && r.targetName ? link(r.reportedEntityId) : null;
  }

  protected draft(r: AdminReport): string {
    return this.drafts()[r.id] ?? r.reviewNotes ?? '';
  }

  protected setDraft(r: AdminReport, value: string): void {
    this.drafts.update((d) => ({ ...d, [r.id]: value }));
    if (this.rowError()?.id === r.id) this.rowError.set(null);
  }

  protected errorFor(r: AdminReport): string | null {
    const e = this.rowError();
    return e?.id === r.id ? e.message : null;
  }

  protected when(value: string): number {
    return parseUtc(value);
  }

  /** Saves a decision (or just the notes, when `status` is the current one). */
  protected async review(r: AdminReport, status: ReportStatus): Promise<void> {
    if (status === 'Pending') return;
    this.busy.set(r.id);
    this.rowError.set(null);
    this.flash.set(null);
    const notes = this.draft(r).trim();
    try {
      await this.api.put(`/api/reports/${r.id}/review`, { status, reviewNotes: notes || null });
      const what = this.targetTitle(r);
      const notified = !this.isOpen(r) || status === 'Reviewed' ? '' : ` ${r.reporterUserName} was thanked by notification.`;
      this.flash.set(
        status === r.status
          ? `Notes saved for ${what}.`
          : status === 'Reviewed'
            ? `${what} is now in review.`
            : `${what}: ${STATUS[status].label.toLowerCase()}.${notified}`,
      );
      this.drafts.update((d) => {
        const { [r.id]: _, ...rest } = d;
        return rest;
      });
    } catch (e) {
      this.rowError.set({ id: r.id, message: errorMessage(e) });
    } finally {
      this.busy.set(null);
    }
    this.reports.reload();
    this.counts.reload();
  }
}
