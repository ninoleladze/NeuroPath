import { httpResource } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { BonusStatus, DailyRewardResult, SpinResult } from './models';

/** The signed-in player's daily spin / calendar / combo state, shared by the nav, dashboard and bonus page. */
@Injectable({ providedIn: 'root' })
export class BonusStore {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  readonly status = httpResource<BonusStatus>(() => (this.auth.isLoggedIn() ? this.api.url('/api/bonus') : undefined));

  /** Something free is waiting today (spin or calendar reward). */
  readonly freebies = computed(() => {
    if (!this.status.hasValue()) return 0;
    const s = this.status.value();
    return (s.spinAvailable ? 1 : 0) + (s.claimedToday ? 0 : 1);
  });

  reload(): void {
    this.status.reload();
  }

  spin(): Promise<SpinResult> {
    return this.api.post<SpinResult>('/api/bonus/spin');
  }

  claimDaily(): Promise<DailyRewardResult> {
    return this.api.post<DailyRewardResult>('/api/bonus/daily');
  }
}
