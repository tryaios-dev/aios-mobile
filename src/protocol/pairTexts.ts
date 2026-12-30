// What the pairing screen says when pairing ends without approval (device-api v1 section 5,
// MOB-PAIR-02, MOB-PAIR-04). Pure, so it is unit-tested. Never a bare code (MOB-CONN-07).

import type { PairState } from '../../modules/aios-link';
import { fromNativeCode } from '../link/client';
import { errorText } from './errors';

const PAIR_RESULTS: Record<Exclude<PairState, 'waiting' | 'approved'>, { title: string; detail: string }> = {
  rejected: { title: 'Pairing was declined', detail: 'Nothing was kept on this phone. You can try again from the computer.' },
  expired: { title: 'The pairing request expired', detail: 'Nothing was kept on this phone. Make a new code at the computer.' },
  bad_secret: { title: 'The computer did not accept this code', detail: 'Make a new code at the computer and scan it again.' },
  busy: {
    title: 'This code is no longer open',
    detail: 'It was already used, or another phone is pairing with it now. Nothing was kept on this phone. Make a new code at the computer.',
  },
};

/** What the pairing screen says for a failure of the link itself (device-api v1 section 5). */
export function pairFailureText(raw: string): { title: string; detail: string } {
  if (raw === 'unreachable' || raw === 'timeout' || raw === 'bind_failed') {
    // Pairing is on the same network only, so the likely reasons are fewer than later on.
    return {
      title: 'The computer cannot be reached',
      detail:
        'Pairing works on the same Wi-Fi network only. Check that this phone is on the same Wi-Fi as the computer, that AIOS is open there, and that the code is still shown. Then try again.',
    };
  }
  if (raw === 'not_on_link') {
    return {
      title: "Not on the computer's network",
      detail: 'Pairing works on the same Wi-Fi network only. Connect this phone to the same Wi-Fi as the computer and try again.',
    };
  }
  if (raw === 'already_paired') {
    return { title: 'This phone is already paired', detail: 'Close the app and open it again to use the pairing it has.' };
  }
  if (raw === 'no_activity') {
    return { title: 'The app was not ready', detail: 'Keep the app open on the screen and try again.' };
  }
  const t = errorText(fromNativeCode(raw));
  return { title: t.title, detail: t.detail };
}

/** The message for an ended pairing, also for a state a newer app version may add. */
export function pairResultText(state: string): { title: string; detail: string } {
  return (
    (PAIR_RESULTS as Record<string, { title: string; detail: string }>)[state] ?? {
      title: 'Pairing did not finish',
      detail: 'Nothing was kept on this phone. Make a new code at the computer and try again.',
    }
  );
}
