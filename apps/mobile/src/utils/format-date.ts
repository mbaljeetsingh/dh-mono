/**
 * Dates for the Today header.
 *
 * A Day's `date` is a calendar date in Amritsar, not an instant: `new
 * Date("2026-12-01")` is UTC midnight and shows as 30 Nov anywhere west of
 * Greenwich. So the date is read from its parts, never through the phone's zone.
 */
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function parts(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return { y, m, d, weekday };
}

/** "2026-12-01" → "Tue". */
export function weekday(isoDate: string): string {
  return WEEKDAYS[parts(isoDate).weekday]!;
}

/** "2026-12-01" → "1 Dec". */
export function dayAndMonth(isoDate: string): string {
  const { m, d } = parts(isoDate);
  return `${d} ${MONTHS[m - 1]}`;
}

/** "2026-12-01" → "Tue, 1 Dec". */
export function shortDate(isoDate: string): string {
  return `${weekday(isoDate)}, ${dayAndMonth(isoDate)}`;
}

/** A day's title: "Fri, 11 Dec", or "Fri, 30 May 2025" when it isn't in the year `today` is. */
export function titleDate(isoDate: string, today: string): string {
  const year = isoDate.slice(0, 4);
  return year === today.slice(0, 4) ? shortDate(isoDate) : `${shortDate(isoDate)} ${year}`;
}

/** "2026-12-01" → "1 December 2026". */
export function longDate(isoDate: string): string {
  const { y, m, d } = parts(isoDate);
  return `${d} ${MONTHS_LONG[m - 1]} ${y}`;
}

const IST_OFFSET_MIN = 5 * 60 + 30;

/**
 * When it was published, in Amritsar's time, the way Darbar Sahib's own
 * schedule is spoken of: "5:31 AM IST".
 */
export function istTime(instant: string): string {
  const ist = new Date(Date.parse(instant) + IST_OFFSET_MIN * 60_000);
  const h = ist.getUTCHours();
  const min = String(ist.getUTCMinutes()).padStart(2, "0");
  return `${h % 12 || 12}:${min} ${h < 12 ? "AM" : "PM"} IST`;
}
