/**
 * The id of the month a moment falls in, in UTC: `2026-11`. A store's cloud
 * usage is counted per UTC month, so the id changes at 00:00 UTC on the 1st
 * whatever the visitor's own time zone is.
 */
export function utcMonthId(now: Date): string {
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${now.getUTCFullYear()}-${month}`;
}
