import { relativeTime } from './relativeTime';

const now = new Date(2026, 11, 30, 21, 0, 0);
const iso = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m, d, h, min).toISOString();

describe('relativeTime', () => {
  it('says Today with the time', () => {
    expect(relativeTime(iso(2026, 11, 30, 20, 23), now)).toBe('Today 20:23');
    expect(relativeTime(iso(2026, 11, 30, 0, 5), now)).toBe('Today 00:05');
  });
  it('says Yesterday', () => {
    expect(relativeTime(iso(2026, 11, 29, 23, 59), now)).toBe('Yesterday');
  });
  it('gives day and month this year, and the year before that', () => {
    expect(relativeTime(iso(2026, 11, 3), now)).toBe('3 Dec');
    expect(relativeTime(iso(2025, 11, 29), now)).toBe('29 Dec 2025');
  });
  it('is empty for a date it cannot read', () => {
    expect(relativeTime('not a date', now)).toBe('');
  });
});
