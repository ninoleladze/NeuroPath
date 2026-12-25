import { AbstractControl, ValidationErrors } from '@angular/forms';
import { TeamRole } from '../../core/models';

export const ROLE_LABELS: Record<TeamRole, string> = {
  Leader: 'Leader',
  CoLeader: 'Co-leader',
  Member: 'Member',
};

/** Rejects names made only of spaces (the API trims them). */
export function notBlankTeamName(control: AbstractControl<string>): ValidationErrors | null {
  return typeof control.value === 'string' && control.value.length > 0 && !control.value.trim() ? { blank: true } : null;
}

export function initialOf(name: string): string {
  return (name.trim() || '?').charAt(0).toUpperCase();
}
