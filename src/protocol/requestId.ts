// Identifiers. A frame id names one call on the link; a request_id names one question for the
// host's "run once" rule (DEV-07, C5): made when Send is first tapped and reused for every retry.

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export type RandomBytes = (n: number) => Uint8Array;

/** 22 characters from 16 random bytes (128 bits), all within the frame id alphabet. */
export function makeId(random: RandomBytes): string {
  const bytes = random(16);
  if (bytes.length !== 16) throw new Error('random source returned the wrong length');
  let out = '';
  let acc = 0;
  let bits = 0;
  for (const b of bytes) {
    acc = ((acc << 8) | b) & 0xffff;
    bits += 8;
    while (bits >= 6) {
      bits -= 6;
      out += ALPHABET[(acc >> bits) & 0x3f];
    }
  }
  if (bits > 0) out += ALPHABET[(acc << (6 - bits)) & 0x3f];
  return out;
}

/**
 * The unsent question of one conversation, kept in memory (and, encrypted, as a draft:
 * MOB-OFF-01) until the host has accepted it.
 */
export interface PendingSend {
  text: string;
  /** Set when Send is first tapped; null while the text has never been sent. */
  requestId: string | null;
  /** The text the request id was made for. Editing the text afterwards makes a new question. */
  sentText: string | null;
  /** Why the last attempt failed, for "Not sent" with Retry. */
  failure: string | null;
}

export const emptyPending = (): PendingSend => ({
  text: '',
  requestId: null,
  sentText: null,
  failure: null,
});

/** The user typed: keep the id only while the text is exactly what it was made for. */
export function editPending(p: PendingSend, text: string): PendingSend {
  return { ...p, text, failure: text === p.sentText ? p.failure : null };
}

/**
 * Send (or Retry) tapped: returns the pending state with the request id to use. The same text
 * reuses its id, so a retry after a lost reply cannot ask the question twice.
 */
export function beginSend(p: PendingSend, random: RandomBytes): PendingSend & { requestId: string } {
  if (p.requestId !== null && p.sentText === p.text) {
    return { ...p, requestId: p.requestId, failure: null };
  }
  return { text: p.text, requestId: makeId(random), sentText: p.text, failure: null };
}

/** The host accepted the question (`started` or `duplicate`): nothing is pending any more. */
export function acceptedPending(): PendingSend {
  return emptyPending();
}

export function failPending(p: PendingSend, reason: string): PendingSend {
  return { ...p, failure: reason };
}
