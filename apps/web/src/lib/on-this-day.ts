/** "On this day": the same calendar date in earlier years, newest first. */
export function sameDayEarlierYears(date: string, held: readonly string[]): string[] {
  const monthDay = date.slice(5);
  return held
    .filter((d) => d.slice(5) === monthDay && d < date)
    .toSorted((a, b) => b.localeCompare(a));
}
