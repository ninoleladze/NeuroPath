import { DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { errorMessage } from '../../core/errors';
import { MessagesStore } from '../../core/messages.store';
import { Friend, FriendRequest, SentFriendRequest, UserSearchResult } from '../../core/models';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';

const MIN_SEARCH = 2; // the API ignores shorter terms
const SEARCH_DELAY_MS = 300;

/** Friends: find people by user name, answer friend requests, see who you asked and manage your friends. */
@Component({
  selector: 'app-friends',
  imports: [DatePipe, DecimalPipe, NgTemplateOutlet, RouterLink, ApiError, Icon],
  templateUrl: './friends.html',
  styleUrl: './friends.scss',
})
export class Friends {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly messages = inject(MessagesStore);

  protected readonly minSearch = MIN_SEARCH;

  protected readonly friends = httpResource<Friend[]>(() => this.api.url('/api/friends'));
  protected readonly incoming = httpResource<FriendRequest[]>(() => this.api.url('/api/friends/requests'));
  protected readonly sent = httpResource<SentFriendRequest[]>(() => this.api.url('/api/friends/requests/sent'));

  /** What is typed in the search box, and the (debounced) term that is actually searched. */
  protected readonly term = signal(this.route.snapshot.queryParamMap.get('q') ?? '');
  private readonly query = signal(this.term().trim());
  protected readonly results = httpResource<UserSearchResult[]>(() => {
    const q = this.query();
    return q.length >= MIN_SEARCH ? this.api.url('/api/friends/search', { q, limit: 10 }) : undefined;
  });
  protected readonly searching = computed(() => this.query().length >= MIN_SEARCH);

  /** Keys ("add:<userId>", "accept:<id>", …) of the actions waiting for the API. */
  protected readonly busy = signal<ReadonlySet<string>>(new Set());
  protected readonly actionError = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  /** The friend whose "Remove" was clicked once and now asks for confirmation. */
  protected readonly confirmRemove = signal<string | null>(null);

  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected onSearch(value: string): void {
    this.term.set(value);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.applySearch(), SEARCH_DELAY_MS);
  }

  protected clearSearch(): void {
    this.term.set('');
    clearTimeout(this.timer);
    this.applySearch();
  }

  private applySearch(): void {
    const q = this.term().trim();
    this.query.set(q);
    // Keep the term in the URL so a refresh or the back button shows the same results.
    this.router.navigate([], { queryParams: { q: q || null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected isBusy(key: string): boolean {
    return this.busy().has(key);
  }

  protected avatar(url: string | null): string | null {
    return this.api.asset(url);
  }

  protected initial(name: string): string {
    return (name || '?').charAt(0).toUpperCase();
  }

  protected when(value: string): number {
    return parseUtc(value);
  }

  protected add(user: UserSearchResult): Promise<void> {
    return this.run(`add:${user.userId}`, () => this.api.post('/api/friends/requests', { receiverId: user.userId }),
      user.relation === 'RequestReceived' ? `You and ${user.userName} are now friends.` : `Friend request sent to ${user.userName}.`);
  }

  protected accept(id: number, userName: string): Promise<void> {
    return this.run(`accept:${id}`, () => this.api.post(`/api/friends/requests/${id}/accept`), `You and ${userName} are now friends.`);
  }

  protected decline(id: number): Promise<void> {
    return this.run(`decline:${id}`, () => this.api.post(`/api/friends/requests/${id}/reject`), 'Request declined.');
  }

  protected cancel(id: number, userName: string): Promise<void> {
    return this.run(`cancel:${id}`, () => this.api.delete(`/api/friends/requests/${id}`), `Request to ${userName} withdrawn.`);
  }

  protected async remove(friend: Friend): Promise<void> {
    if (this.confirmRemove() !== friend.friendId) {
      this.confirmRemove.set(friend.friendId);
      return;
    }
    await this.run(`remove:${friend.friendId}`, () => this.api.delete(`/api/friends/${encodeURIComponent(friend.friendId)}`),
      `${friend.friendUserName} was removed from your friends.`);
    this.confirmRemove.set(null);
  }

  private async run(key: string, action: () => Promise<unknown>, success: string): Promise<void> {
    if (this.isBusy(key)) return;
    this.busy.update((s) => new Set(s).add(key));
    this.actionError.set(null);
    this.notice.set(null);
    try {
      await action();
      this.notice.set(success);
    } catch (e) {
      this.actionError.set(errorMessage(e));
    } finally {
      this.busy.update((s) => {
        const next = new Set(s);
        next.delete(key);
        return next;
      });
      // Any action can change every list (e.g. adding someone who already asked you accepts their request).
      this.friends.reload();
      this.incoming.reload();
      this.sent.reload();
      if (this.searching()) this.results.reload();
    }
  }
}
