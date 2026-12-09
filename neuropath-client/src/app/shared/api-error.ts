import { Component, computed, input, output } from '@angular/core';
import { errorMessage } from '../core/errors';

/** Error box for a failed httpResource, with an optional retry button. */
@Component({
  selector: 'app-api-error',
  template: `
    <div class="alert alert-error row" role="alert">
      <span>{{ message() }}</span>
      <span class="spacer"></span>
      <button type="button" class="btn btn-sm" (click)="retry.emit()">Retry</button>
    </div>
  `,
})
export class ApiError {
  readonly error = input<unknown>();
  readonly retry = output<void>();
  protected readonly message = computed(() => errorMessage(this.error()));
}
