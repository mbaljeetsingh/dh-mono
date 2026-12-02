/** The calendar date in Amritsar (IST, UTC+5:30, no daylight saving) at an instant. */
export function amritsarDate(at: Date): string {
  return new Date(at.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}
