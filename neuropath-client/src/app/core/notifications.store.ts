import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { AppNotification } from './models';

const PAGE_SIZE = 10;

/** The signed-in user's notifications (achievement unlocks, certificates, …) and unread count, used by the nav bell. */
@Injectable({ providedIn: 'root' })
export class NotificationsStore {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly unread = signal(0);
  readonly items = signal<AppNotification[]>([]);
  readonly loading = signal(false);
  readonly error = signal<unknown>(null);
  readonly hasMore = signal(false);
  /** True once the first page has been fetched since the last reset. */
  readonly loaded = signal(false);
  readonly hasUnreadInList = computed(() => this.items().some((n) => !n.isRead));

  private page = 0;
  private readonly userId = computed(() => this.auth.user()?.userId ?? null);

  constructor() {
    // A different (or no) user: forget everything the previous one had.
    effect(() => {
      this.userId();
      this.reset();
    });
  }

  async refreshCount(): Promise<void> {
    if (!this.auth.isLoggedIn()) return;
    try {
      this.unread.set(await this.api.get<number>('/api/notifications/unread-count'));
    } catch {
      // The badge is a hint; a failed poll keeps the last known value.
    }
  }

  /** (Re)loads the newest page; called whenever the panel opens. */
  async loadFirst(): Promise<void> {
    this.page = 0;
    await this.fetchPage(true);
  }

  async loadMore(): Promise<void> {
    if (this.loading() || !this.hasMore()) return;
    await this.fetchPage(false);
  }

  async markRead(n: AppNotification): Promise<void> {
    if (n.isRead) return;
    this.patch(n.id, { isRead: true });
    this.unread.update((c) => Math.max(0, c - 1));
    try {
      await this.api.post<void>(`/api/notifications/${n.id}/read`);
    } catch {
      // Already read on another device (404) or offline: the next poll corrects the count.
    }
  }

  async markAllRead(): Promise<void> {
    const before = this.items();
    this.items.set(before.map((n) => ({ ...n, isRead: true })));
    this.unread.set(0);
    try {
      await this.api.post<number>('/api/notifications/read-all');
    } catch (err) {
      this.items.set(before);
      this.error.set(err);
      await this.refreshCount();
    }
  }

  async remove(n: AppNotification): Promise<void> {
    const before = this.items();
    this.items.set(before.filter((x) => x.id !== n.id));
    if (!n.isRead) this.unread.update((c) => Math.max(0, c - 1));
    try {
      await this.api.delete<void>(`/api/notifications/${n.id}`);
    } catch (err) {
      this.items.set(before);
      this.error.set(err);
      await this.refreshCount();
    }
  }

  private async fetchPage(replace: boolean): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    const next = this.page + 1;
    try {
      const rows = await this.api.get<AppNotification[]>('/api/notifications', { page: next, pageSize: PAGE_SIZE });
      this.page = next;
      this.items.set(replace ? rows : dedupe([...this.items(), ...rows]));
      this.hasMore.set(rows.length === PAGE_SIZE);
      this.loaded.set(true);
    } catch (err) {
      this.error.set(err);
    } finally {
      this.loading.set(false);
    }
  }

  private patch(id: number, change: Partial<AppNotification>): void {
    this.items.update((list) => list.map((n) => (n.id === id ? { ...n, ...change } : n)));
  }

  private reset(): void {
    this.page = 0;
    this.unread.set(0);
    this.items.set([]);
    this.hasMore.set(false);
    this.loaded.set(false);
    this.error.set(null);
  }
}

function dedupe(list: AppNotification[]): AppNotification[] {
  const seen = new Set<number>();
  return list.filter((n) => (seen.has(n.id) ? false : (seen.add(n.id), true)));
}
