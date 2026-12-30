// "This phone was removed" (`device`) ends the pairing and deletes the phone's keys (MOB-DEV-03).
// That cannot be undone, so the phone first asks again on a fresh connection before it believes
// it. Newer computers say `off` (phone access off) and `starting` (AIOS just started, the
// connector has not read which keys are paired yet) instead of `device`; older ones answered
// `device` for a moment in those cases. A removed phone keeps getting `device`; any other answer
// (`off`, `starting`, `locked`, unreachable, or a try that gets through) keeps the pairing.

import type { AnyErrorCode } from '../protocol/types';

/** How long to wait before each new try: enough for phone access off to stop the connector. */
export const CONFIRM_REMOVED_MS = 2500;
export const CONFIRM_REMOVED_TRIES = 2;

/** One fresh `hello`: null when it got through, else the failure code. */
export type Probe = () => Promise<AnyErrorCode | null>;

export type Removal =
  /** Every try was refused with `device`: the pairing is gone at the computer. */
  | { removed: true }
  /** A try got through (null) or failed for another reason: the pairing stays. */
  | { removed: false; code: AnyErrorCode | null }
  /** The phone locked, left the screen or the demo started meanwhile: decide nothing. */
  | { removed: false; code: 'cancelled' };

export async function confirmRemoved(
  probe: Probe,
  wait: (ms: number) => Promise<void>,
  stillWanted: () => boolean,
  tries: number = CONFIRM_REMOVED_TRIES,
): Promise<Removal> {
  for (let i = 0; i < tries; i++) {
    await wait(CONFIRM_REMOVED_MS);
    if (!stillWanted()) return { removed: false, code: 'cancelled' };
    const code = await probe();
    if (!stillWanted()) return { removed: false, code: 'cancelled' };
    if (code !== 'device') return { removed: false, code };
  }
  return { removed: true };
}
