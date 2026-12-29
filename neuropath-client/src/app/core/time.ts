/** The API sends UTC DateTimes, sometimes without an offset; add "Z" so the browser doesn't read them as local time. */
export function parseUtc(value: string): number {
  return Date.parse(/([zZ]|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}Z`);
}

/** "Starts Mon 28 Dec", "3 days left", "5 hours left", "Ends in 40 min" or "Ended", for a challenge-like time window. */
export function timeLeftText(startDate: string, endDate: string, now: number): string {
  const start = parseUtc(startDate);
  if (start > now) {
    return `Starts ${new Date(start).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })}`;
  }
  const ms = parseUtc(endDate) - now;
  if (ms <= 0) return 'Ended';
  const hours = Math.floor(ms / 3_600_000);
  if (hours >= 48) return `${Math.floor(hours / 24)} days left`;
  if (hours >= 1) return `${hours} ${hours === 1 ? 'hour' : 'hours'} left`;
  return `Ends in ${Math.max(1, Math.round(ms / 60_000))} min`;
}
