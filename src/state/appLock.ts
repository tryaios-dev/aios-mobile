// When the app hides its content and when it locks (MOB-PAIR-08, MOB-TPD-03). Pure, so the rules
// are tested without React Native.
//
// - While the app is not in front ('inactive' or 'background') a plain cover is shown instead of
//   the content, so neither the app switcher nor the return shows a conversation.
// - Back in front after five minutes or more away, the app locks before the cover goes: the
//   first thing seen is the lock screen. The native module also closes the link (drops the key)
//   after five minutes in the background, so a phone that says it is no longer unlocked locks too.

/** Locks after five minutes in the background (MOB-PAIR-08, proposed value). */
export const LOCK_AFTER_MS = 5 * 60 * 1000;

/**
 * The JS clock starts a moment after the native one (the AppState event follows the activity's
 * pause), and the native timer drops the key on a thread of its own. Coming back within this
 * margin of five minutes, the app locks too, so it never shows the old screen for a moment
 * while the native side is just dropping the key.
 */
export const LOCK_MARGIN_MS = 2000;

/** Not in front. 'unknown' (before React Native knows, at start) and 'active' are not away. */
export function isAway(state: string): boolean {
  return state === 'inactive' || state === 'background';
}

/**
 * When the app left the front, given the time it was already away since (kept, not moved on).
 * `open` is false while no content is open (locked, unpaired): time away then is not counted, so
 * the system unlock sheet (which takes the app from the front) or a slow PIN never locks the app
 * again right after it was unlocked.
 */
export function awaySince(state: string, since: number | null, now: number, open: boolean = true): number | null {
  if (!isAway(state)) return since;
  if (since !== null) return since;
  return open ? now : null;
}

/** Whether to lock on coming back to the front. */
export function lockOnReturn(
  since: number | null,
  now: number,
  stillUnlocked: boolean,
  lockAfterMs: number = LOCK_AFTER_MS,
): boolean {
  if (!stillUnlocked) return true;
  return since !== null && now - since >= lockAfterMs - LOCK_MARGIN_MS;
}

/**
 * The cover is up while content is open and the app is not in front, and while it is locking on
 * return. With nothing open (lock screen, pairing, the camera) there is nothing to hide: the
 * system unlock sheet and the camera permission dialog take the app from the front, and a cover
 * there would only flash behind them.
 */
export function showCover(state: string, locking: boolean, open: boolean = true): boolean {
  return locking || (open && isAway(state));
}
