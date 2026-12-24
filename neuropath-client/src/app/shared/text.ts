/** Small text helpers shared by forms and search boxes. */

/** Lower case, no accents or punctuation, single spaces: "Can't" matches "cant". */
export function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/** Rejects text that is only spaces (the API would refuse it). */
export function notBlank(control: { value: unknown }) {
  return typeof control.value === 'string' && control.value.length > 0 && !control.value.trim()
    ? { blank: true }
    : null;
}
