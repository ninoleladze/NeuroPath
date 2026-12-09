/** The API sends UTC DateTimes, sometimes without an offset; add "Z" so the browser doesn't read them as local time. */
export function parseUtc(value: string): number {
  return Date.parse(/([zZ]|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`);
}
