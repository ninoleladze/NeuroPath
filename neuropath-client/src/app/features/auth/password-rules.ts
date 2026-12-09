import { AbstractControl, ValidationErrors } from '@angular/forms';

/** Mirrors the API's Identity password rules: 8+ chars, upper, lower, digit, symbol. */
export function strongPassword(control: AbstractControl<string>): ValidationErrors | null {
  const v = control.value ?? '';
  const ok = v.length >= 8 && /[A-Z]/.test(v) && /[a-z]/.test(v) && /\d/.test(v) && /[^A-Za-z0-9]/.test(v);
  return ok ? null : { strongPassword: true };
}

export const PASSWORD_HINT = 'At least 8 characters with upper- and lowercase letters, a number and a symbol.';
