/** The calendar day a moment falls on in UTC (`YYYY-MM-DD`). */
export const todayOf = (now: Date): string => now.toISOString().slice(0, 10)

/** The calendar day `days` before `today` (`YYYY-MM-DD`). */
export const dayMinus = (today: string, days: number): string => {
  const [year, month, day] = today.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day) - days * 86_400_000).toISOString().slice(0, 10)
}

/** The last day a date can mean: a book announced for "2027" may come out on
 *  December 31st, and is not out before then. */
export const lastDayOf = (date: string): string =>
  date.length === 10 ? date : date.length === 7 ? `${date}-31` : `${date}-12-31`

/** How many days a day (`YYYY-MM-DD`) lies from a release date: none anywhere
 *  in the month or the year of one known no more precisely. */
export const daysFromRelease = (day: string, date: string): number => {
  const [year, month, dayOfMonth] = date.split('-').map(Number)
  const first = Date.UTC(year, (month ?? 1) - 1, dayOfMonth ?? 1)
  // The day 0 of a month is the last of the one before.
  const last = dayOfMonth ? first : Date.UTC(year, month ?? 12, 0)
  const at = Date.parse(`${day}T00:00:00Z`)
  return Math.max(first - at, at - last, 0) / 86_400_000
}

/** How far from the day announced an edition may come out and still be the one
 *  announced: the web is often a few weeks off, another edition years. */
export const SAME_RELEASE_DAYS = 90

/** Whether a date is still to come: a day after today, or a month or a year
 *  not over yet. An absent date was found out already. */
export const isUpcoming = (date: string | undefined, today: string): boolean =>
  date !== undefined && (date.length === 10 ? date > today : lastDayOf(date) >= today)
