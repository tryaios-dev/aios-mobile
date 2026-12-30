import { LOCK_AFTER_MS, LOCK_MARGIN_MS, awaySince, lockOnReturn, showCover } from './appLock';

describe('MOB-PAIR-08 the app hides its content when not in front and locks after five minutes', () => {
  it('covers the content in the app switcher and in the background', () => {
    expect(showCover('inactive', false)).toBe(true);
    expect(showCover('background', false)).toBe(true);
    expect(showCover('active', false)).toBe(false);
  });

  it('does not cover at start, before React Native knows the state', () => {
    expect(showCover('unknown', false)).toBe(false);
    expect(awaySince('unknown', null, 5)).toBeNull();
  });

  it('keeps the cover while it locks on return, so no frame of the old screen shows', () => {
    expect(showCover('active', true)).toBe(true);
  });

  it('remembers when the app first left the front', () => {
    expect(awaySince('inactive', null, 100)).toBe(100);
    expect(awaySince('background', 100, 200)).toBe(100);
    expect(awaySince('active', 100, 300)).toBe(100);
    expect(awaySince('active', null, 300)).toBeNull();
  });

  it('locks after five minutes or more away, not before', () => {
    expect(lockOnReturn(0, 60_000, true)).toBe(false);
    expect(lockOnReturn(0, LOCK_AFTER_MS - LOCK_MARGIN_MS - 1, true)).toBe(false);
    expect(lockOnReturn(0, LOCK_AFTER_MS, true)).toBe(true);
    expect(lockOnReturn(0, LOCK_AFTER_MS + 1, true)).toBe(true);
    expect(lockOnReturn(null, LOCK_AFTER_MS * 10, true)).toBe(false);
  });

  it('locks when the phone already dropped its key in the background (native timer)', () => {
    expect(lockOnReturn(0, 1000, false)).toBe(true);
    expect(lockOnReturn(null, 0, false)).toBe(true);
  });

  it('locks when coming back just under five minutes: the native timer may be dropping the key', () => {
    expect(LOCK_MARGIN_MS).toBeLessThanOrEqual(5000);
    expect(lockOnReturn(0, LOCK_AFTER_MS - LOCK_MARGIN_MS, true)).toBe(true);
    expect(lockOnReturn(0, LOCK_AFTER_MS - 1, true)).toBe(true);
  });

  it('does not count time away with nothing open: the unlock sheet itself takes the app from the front', () => {
    // Locked or pairing: the system unlock sheet or the camera dialog makes the app inactive.
    expect(awaySince('background', null, 100, false)).toBeNull();
    expect(awaySince('inactive', null, 100, false)).toBeNull();
    // Unlocked while away (a slow PIN): coming back does not lock again.
    expect(lockOnReturn(awaySince('background', null, 0, false), LOCK_AFTER_MS * 2, true)).toBe(false);
    // Already counting (content was open when it left): kept.
    expect(awaySince('background', 50, 100, false)).toBe(50);
  });

  it('shows no cover over the lock screen or pairing, where nothing is open', () => {
    expect(showCover('inactive', false, false)).toBe(false);
    expect(showCover('background', false, false)).toBe(false);
    expect(showCover('active', true, false)).toBe(true);
    expect(showCover('background', false, true)).toBe(true);
  });
});
