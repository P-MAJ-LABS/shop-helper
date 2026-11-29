import { describe, expect, it } from 'vitest';
import { utcMonthId } from '../../src/shared/monthId';

describe('utcMonthId', () => {
  it.each([
    ['the last millisecond of November', '2026-11-30T23:59:59.999Z', '2026-11'],
    ['the first millisecond of December', '2026-12-01T00:00:00.000Z', '2026-12'],
    ['the last second of the year', '2026-12-31T23:59:59Z', '2026-12'],
    ['the first second of the next year', '2027-01-01T00:00:00Z', '2027-01'],
    ['a single-digit month, padded', '2026-03-15T12:00:00Z', '2026-03'],
    ['the end of February in a leap year', '2028-02-29T23:59:59Z', '2028-02'],
  ])('%s', (_case, moment, monthId) => {
    expect(utcMonthId(new Date(moment))).toBe(monthId);
  });

  it('goes by UTC, not by the clock on the wall', () => {
    // Still November 30 in Chicago, already December in UTC.
    expect(utcMonthId(new Date('2026-11-30T20:00:00-06:00'))).toBe('2026-12');
    // Already December 1 in Tokyo, still November in UTC.
    expect(utcMonthId(new Date('2026-12-01T05:00:00+09:00'))).toBe('2026-11');
  });
});
