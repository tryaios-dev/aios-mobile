// How the phone is connected to the computer (MOB-CONN-04), and whether the computer has remote
// access on (MOB-CONN-01, device API v1 DEV-10). Pure functions: the screens show these words,
// and the computer's Phones and tablets page uses the same ones.

/** The path the link library reports for the current connection. */
export type LinkPath = 'local' | 'direct' | 'relay';

const PATHS: readonly LinkPath[] = ['local', 'direct', 'relay'];

/** What the native module or a reply says, narrowed to a path; anything else is "not connected". */
export function parsePath(value: unknown): LinkPath | null {
  return typeof value === 'string' && (PATHS as readonly string[]).includes(value)
    ? (value as LinkPath)
    : null;
}

const LABELS: Record<LinkPath, string> = {
  local: 'On this network',
  direct: 'Direct',
  relay: 'Through the AIOS relay',
};

/** The status-line words for a path (MOB-CONN-04). `null`: not connected. */
export function pathLabel(path: LinkPath | null | undefined): string {
  return path ? LABELS[path] : 'Not connected';
}

/** A longer line for Settings, saying what each path means. */
export function pathDetail(path: LinkPath | null | undefined): string {
  switch (path) {
    case 'local':
      return 'Connected directly to the computer on this network.';
    case 'direct':
      return 'Connected directly to the computer over the internet. Encrypted end to end.';
    case 'relay':
      return 'Connected through the AIOS relay. Encrypted end to end: the relay cannot read it.';
    default:
      return 'Not connected to the computer.';
  }
}

/**
 * Whether the computer has remote access on, from its `hello` reply (DEV-10): it names the
 * relays only then. An older computer leaves `relays` out, which means off.
 */
export function remoteOn(hello: unknown): boolean {
  if (typeof hello !== 'object' || hello === null) return false;
  const relays = (hello as { relays?: unknown }).relays;
  return Array.isArray(relays) && relays.length > 0;
}

/**
 * Why the phone cannot connect while away (spec B3, Figure 4), when it is not on the computer's
 * network: remote access is off at the computer, or the computer does not answer.
 */
export function awayReason(remote: boolean): string {
  return remote
    ? 'The computer does not answer. It may be asleep, off or offline, AIOS may be closed, or phone access may be locked.'
    : 'You are away from the computer and remote access is off. Connect to the same Wi-Fi as the computer, or turn on remote access there.';
}
