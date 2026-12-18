import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DOCUMENT, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { errorMessage } from '../../core/errors';
import { MessagesStore } from '../../core/messages.store';
import { Conversation, DirectMessage, Friend } from '../../core/models';
import { parseUtc } from '../../core/time';
import { ApiError } from '../../shared/api-error';
import { Icon } from '../../shared/icon';

const PAGE_SIZE = 30;
const POLL_MS = 15_000;
const MAX_LENGTH = 2000; // SendMessageDtoValidator

interface DayGroup {
  key: string;
  day: number;
  items: DirectMessage[];
}

/** The person a thread is with, from the inbox row or the friends list (a first message has no inbox row yet). */
interface Partner {
  id: string;
  userName: string;
  avatarUrl: string | null;
  canMessage: boolean;
}

/** Direct messages: an inbox of conversations and, when a person is chosen (/messages/:userId), the thread with them. */
@Component({
  selector: 'app-messages',
  imports: [DatePipe, NgTemplateOutlet, RouterLink, ApiError, Icon],
  templateUrl: './messages.html',
  styleUrl: './messages.scss',
})
export class Messages {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly store = inject(MessagesStore);
  private readonly document = inject(DOCUMENT);

  /** Route parameter (/messages/:userId), bound by withComponentInputBinding. */
  readonly userId = input<string | undefined>();

  protected readonly maxLength = MAX_LENGTH;
  protected readonly me = computed(() => this.auth.user()?.userId ?? '');

  protected readonly conversations = httpResource<Conversation[]>(() => this.api.url('/api/messages/conversations', { limit: 50 }));
  protected readonly friends = httpResource<Friend[]>(() => this.api.url('/api/friends'));

  /** Friends you haven't written to yet, offered under the inbox to start a chat. */
  protected readonly newChats = computed(() => {
    if (!this.friends.hasValue()) return [];
    const talked = new Set((this.conversations.hasValue() ? this.conversations.value() : []).map((c) => c.otherUserId));
    return this.friends.value().filter((f) => !talked.has(f.friendId));
  });

  protected readonly partner = computed<Partner | null>(() => {
    const id = this.userId();
    if (!id) return null;
    const row = this.conversations.hasValue() ? this.conversations.value().find((c) => c.otherUserId === id) : undefined;
    const friend = this.friends.hasValue() ? this.friends.value().find((f) => f.friendId === id) : undefined;
    if (friend) return { id, userName: friend.friendUserName, avatarUrl: friend.friendAvatarUrl, canMessage: true };
    if (row) return { id, userName: row.otherUserName, avatarUrl: row.otherAvatarUrl, canMessage: row.isFriend };
    return null;
  });
  /** Both lists loaded and the person is in neither: not a friend and never talked to. */
  protected readonly unknownPartner = computed(
    () => !!this.userId() && !this.partner() && this.friends.hasValue() && this.conversations.hasValue(),
  );

  // ---- Thread ----
  protected readonly messages = signal<DirectMessage[]>([]);
  protected readonly threadLoading = signal(false);
  protected readonly threadError = signal<unknown>(null);
  protected readonly loadingOlder = signal(false);
  protected readonly hasOlder = signal(false);
  private page = 1;

  protected readonly groups = computed<DayGroup[]>(() => {
    const groups: DayGroup[] = [];
    for (const m of this.messages()) {
      const at = parseUtc(m.sentAt);
      const key = new Date(at).toDateString();
      const last = groups.at(-1);
      if (last?.key === key) last.items.push(m);
      else groups.push({ key, day: at, items: [m] });
    }
    return groups;
  });

  // ---- Composer ----
  protected readonly draft = signal('');
  protected readonly sending = signal(false);
  protected readonly sendError = signal<string | null>(null);
  protected readonly remaining = computed(() => MAX_LENGTH - this.draft().length);
  protected readonly canSend = computed(() => !!this.draft().trim() && this.remaining() >= 0 && !this.sending());

  private readonly scroller = viewChild<ElementRef<HTMLElement>>('scroller');
  private readonly composer = viewChild<ElementRef<HTMLTextAreaElement>>('composer');

  constructor() {
    // A different person: start their thread from scratch.
    effect(() => {
      const id = this.userId();
      untracked(() => {
        this.messages.set([]);
        this.threadError.set(null);
        this.sendError.set(null);
        this.draft.set('');
        this.hasOlder.set(false);
        this.page = 1;
        if (id) this.loadLatest(id, true);
      });
    });

    // Keep the open thread and the inbox fresh while the tab is visible.
    const timer = setInterval(() => {
      if (this.document.visibilityState !== 'visible') return;
      const id = this.userId();
      if (id) this.loadLatest(id, false);
      this.conversations.reload();
    }, POLL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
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

  protected isToday(at: number): boolean {
    return new Date(at).toDateString() === new Date().toDateString();
  }

  protected dayLabel(at: number): string | null {
    if (this.isToday(at)) return 'Today';
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return new Date(at).toDateString() === yesterday.toDateString() ? 'Yesterday' : null;
  }

  protected retryThread(): void {
    const id = this.userId();
    if (id) this.loadLatest(id, true);
  }

  /** Fetches the newest page and merges it in; the first load also scrolls to the bottom. */
  private async loadLatest(otherId: string, first: boolean): Promise<void> {
    if (first) this.threadLoading.set(true);
    try {
      const rows = await this.api.get<DirectMessage[]>(`/api/messages/conversations/${encodeURIComponent(otherId)}`, { page: 1, pageSize: PAGE_SIZE });
      if (this.userId() !== otherId) return; // switched to someone else meanwhile
      const known = new Set(this.messages().map((m) => m.id));
      const fresh = rows.filter((m) => !known.has(m.id));
      if (first) this.hasOlder.set(rows.length === PAGE_SIZE);
      if (fresh.length || first) {
        const stick = first || this.nearBottom();
        this.messages.update((list) => merge(list, rows));
        if (stick) this.scrollToBottom();
      }
      this.threadError.set(null);
      if (rows.some((m) => m.senderId === otherId && !m.isRead)) await this.markRead(otherId);
    } catch (e) {
      if (first) this.threadError.set(e);
    } finally {
      if (first) this.threadLoading.set(false);
    }
  }

  protected async loadOlder(): Promise<void> {
    const id = this.userId();
    if (!id || this.loadingOlder()) return;
    this.loadingOlder.set(true);
    const el = this.scroller()?.nativeElement;
    const fromBottom = el ? el.scrollHeight - el.scrollTop : 0;
    try {
      const next = this.page + 1;
      const rows = await this.api.get<DirectMessage[]>(`/api/messages/conversations/${encodeURIComponent(id)}`, { page: next, pageSize: PAGE_SIZE });
      if (this.userId() !== id) return;
      this.page = next;
      this.hasOlder.set(rows.length === PAGE_SIZE);
      this.messages.update((list) => merge(rows, list));
      // Keep the message you were reading in place instead of jumping to the top.
      setTimeout(() => {
        if (el) el.scrollTop = el.scrollHeight - fromBottom;
      });
    } catch (e) {
      this.sendError.set(errorMessage(e));
    } finally {
      this.loadingOlder.set(false);
    }
  }

  private async markRead(otherId: string): Promise<void> {
    try {
      const count = await this.api.post<number>(`/api/messages/conversations/${encodeURIComponent(otherId)}/read`);
      this.store.markedRead(count);
      this.messages.update((list) => list.map((m) => (m.senderId === otherId ? { ...m, isRead: true } : m)));
      if (count > 0) this.conversations.reload();
    } catch {
      // Not important enough to show; the next poll tries again.
    }
  }

  protected onKeydown(event: KeyboardEvent): void {
    // Enter sends, Shift+Enter starts a new line; never while an IME is composing.
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  protected async send(): Promise<void> {
    const partner = this.partner();
    const content = this.draft().trim();
    if (!partner || !this.canSend()) return;
    this.sending.set(true);
    this.sendError.set(null);
    try {
      const sent = await this.api.post<DirectMessage>('/api/messages', { receiverId: partner.id, content });
      if (this.userId() !== partner.id) return;
      this.draft.set('');
      this.messages.update((list) => merge(list, [sent]));
      this.scrollToBottom();
      this.conversations.reload();
    } catch (e) {
      this.sendError.set(errorMessage(e));
    } finally {
      this.sending.set(false);
      this.composer()?.nativeElement.focus();
    }
  }

  private nearBottom(): boolean {
    const el = this.scroller()?.nativeElement;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  private scrollToBottom(): void {
    // After Angular has rendered the new messages.
    setTimeout(() => {
      const el = this.scroller()?.nativeElement;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
}

/** Joins two message lists without duplicates, oldest first. */
function merge(a: DirectMessage[], b: DirectMessage[]): DirectMessage[] {
  const byId = new Map<number, DirectMessage>();
  for (const m of [...a, ...b]) byId.set(m.id, m);
  return [...byId.values()].sort((x, y) => parseUtc(x.sentAt) - parseUtc(y.sentAt) || x.id - y.id);
}
