// What the person reads for each error. No screen shows only an error code (MOB-CONN-07).

import type { AnyErrorCode } from './types';

export interface ErrorText {
  title: string;
  detail: string;
  /** True when trying again later can help. */
  retry: boolean;
}

/** The likely reasons the computer cannot be reached (B7, MOB-CONN-07). */
export const UNREACHABLE_REASONS: readonly string[] = [
  'The computer is asleep, switched off or offline.',
  'AIOS is closed on the computer.',
  'Phone access is turned off or locked in AIOS on the computer.',
  'This phone is not on the same network as the computer, and remote access is off there.',
];

const TEXTS: Record<AnyErrorCode, ErrorText> = {
  device: {
    title: 'This phone is no longer paired',
    detail: 'The pairing was removed at the computer. Pair this phone again from AIOS on the computer.',
    retry: false,
  },
  locked: {
    title: 'Phone access is locked',
    detail: 'Phone access was locked in AIOS on the computer. It can be turned back on only there.',
    retry: true,
  },
  off: {
    title: 'Phone access is off',
    detail: 'Phone access is turned off in AIOS on the computer. It can be turned on there.',
    retry: true,
  },
  starting: {
    title: 'AIOS is starting',
    detail: 'AIOS on the computer is starting. The phone connects by itself in a moment.',
    retry: true,
  },
  disconnected: {
    title: 'Disconnected at the computer',
    detail: 'This session was ended in AIOS on the computer. This phone is still paired and can connect again.',
    retry: true,
  },
  not_found: {
    title: 'Not available on this phone',
    detail: 'It does not exist, or this phone may not use it. Permissions are chosen at the computer.',
    retry: false,
  },
  read_only: {
    title: 'Read-only on this phone',
    detail: 'This conversation was answered by a model other than the local one. Continue it at the computer.',
    retry: false,
  },
  busy: {
    title: 'AIOS is writing another answer',
    detail: 'AIOS writes one answer at a time. Wait a moment and send again, or cancel.',
    retry: true,
  },
  duplicate: {
    title: 'Already sent',
    detail: 'The computer already has this question. Its answer is shown in the conversation.',
    retry: false,
  },
  invalid: {
    title: 'The computer did not accept this request',
    detail: 'Check the text and try again.',
    retry: false,
  },
  update_app: {
    title: 'Update the app',
    detail: 'AIOS on the computer needs a newer version of this app.',
    retry: false,
  },
  unavailable: {
    title: 'The AI on the computer cannot answer now',
    detail: 'The local model is not ready. Try again in a moment, or check AIOS on the computer.',
    retry: true,
  },
  internal: {
    title: 'Something went wrong on the computer',
    detail: 'Try again. If it keeps happening, check AIOS on the computer.',
    retry: true,
  },
  stopping: {
    title: 'Still stopping',
    detail: 'AIOS on the computer is still ending the answer. It stops in a moment.',
    retry: true,
  },
  no_wifi: {
    title: 'Not on Wi-Fi',
    detail: 'Connect this phone to the same Wi-Fi network as the computer. Away from it, the phone connects only while remote access is on at the computer.',
    retry: true,
  },
  not_on_link: {
    title: "Not on the computer's network",
    detail:
      'This phone is on a different network from the computer. Connect it to the same Wi-Fi as the computer. Away from it, the phone connects only while remote access is on at the computer.',
    retry: true,
  },
  unreachable: {
    title: 'The computer cannot be reached',
    detail: UNREACHABLE_REASONS.join(' '),
    retry: true,
  },
  timeout: {
    title: 'The computer did not answer in time',
    detail: UNREACHABLE_REASONS.join(' '),
    retry: true,
  },
  auth_required: {
    title: 'Unlock the app',
    detail: 'Confirm it is you to use the connection to your computer.',
    retry: true,
  },
  key_invalidated: {
    title: 'Pair this phone again',
    detail:
      'A fingerprint or face was added or changed on this phone, so its key for AIOS stopped working. Pair it again at the computer.',
    retry: false,
  },
  not_paired: {
    title: 'This phone is not paired',
    detail: 'Pair it with AIOS on your computer first.',
    retry: false,
  },
  too_large: {
    title: 'Too long to send',
    detail: 'Shorten the message and send again.',
    retry: false,
  },
  bad_reply: {
    title: 'The reply could not be read',
    detail: 'The computer may run a different version of AIOS. Try again.',
    retry: true,
  },
  collection_gone: {
    title: 'This collection is no longer on this phone',
    detail: 'It was removed from this phone at the computer. Choose another collection, or ask without knowledge.',
    retry: false,
  },
};

export function errorText(code: AnyErrorCode): ErrorText {
  return TEXTS[code] ?? TEXTS.internal;
}

/** The status line for a code it shows (MOB-CONN-07, MOB-AVL-02). */
export interface OfflineReasons {
  /** "The computer cannot be reached. Likely reasons:" goes first: the computer said nothing. */
  guessed: boolean;
  reasons: string[];
}

/**
 * Why the phone is not connected. When the computer itself said why (phone access locked, the
 * app too old) that one reason is shown. When it said nothing, the likely reasons are listed:
 * with remote access on at the computer, "not on the same network" is not one of them.
 */
export function offlineReasons(code: AnyErrorCode, remote: boolean): OfflineReasons {
  switch (code) {
    case 'locked':
    case 'off':
    case 'starting':
    case 'disconnected':
    case 'update_app':
    case 'device':
      return { guessed: false, reasons: [errorText(code).detail] };
    case 'no_wifi':
    case 'not_on_link':
      // The phone knows these itself: it is not on Wi-Fi, or not on the computer's network.
      return { guessed: false, reasons: [errorText(code).detail] };
    default: {
      const reasons = remote ? UNREACHABLE_REASONS.slice(0, 3) : [...UNREACHABLE_REASONS];
      return { guessed: true, reasons };
    }
  }
}

/** Errors after which the pairing is gone and the phone must clean up (MOB-DEV-03). */
export function endsPairing(code: AnyErrorCode): boolean {
  return code === 'device' || code === 'key_invalidated';
}
