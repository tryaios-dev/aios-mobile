// The six-digit matching code (device-api v1 section 5, step 5). Both sides compute it from what
// each saw; a swapped key on either side gives two different codes (MOB-PAIR-04).

import { utf8Encode } from './bytes';
import { sha256 } from './sha256';

export function matchingCode(hostId: string, phoneId: string, secret: string): string {
  const digest = sha256(utf8Encode(`aios-pair-v1|${hostId}|${phoneId}|${secret}`));
  const value =
    ((digest[0] << 24) >>> 0) + (digest[1] << 16) + (digest[2] << 8) + digest[3];
  return String(value % 1_000_000).padStart(6, '0');
}

/** "341707" → "341 707", easier to read aloud and compare. */
export function formatCode(code: string): string {
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}
