import { endsPairing, errorText, offlineReasons, UNREACHABLE_REASONS } from './errors';
import { ERROR_CODES } from './frames';
import type { AnyErrorCode } from './types';
import { fromNativeCode } from '../link/client';

const LOCAL: AnyErrorCode[] = [
  'starting',
  'disconnected',
  'no_wifi',
  'not_on_link',
  'collection_gone',
  'unreachable',
  'timeout',
  'auth_required',
  'key_invalidated',
  'not_paired',
  'too_large',
  'bad_reply',
];

describe('error messages', () => {
  it.each([...ERROR_CODES, ...LOCAL])('%s has a title and an explanation, never just the code', (code) => {
    const t = errorText(code);
    expect(t.title.length).toBeGreaterThan(5);
    expect(t.detail.length).toBeGreaterThan(10);
    // Codes such as not_found or update_app never show up as such.
    if (code.includes('_')) {
      expect(t.title).not.toContain(code);
      expect(t.detail).not.toContain(code);
    }
    expect(t.title).not.toBe(code);
  });

  it('covers every code the app can meet: a new code without a text fails to compile here', () => {
    // Record<AnyErrorCode, …> makes TypeScript list every host and phone code.
    const all: Record<AnyErrorCode, true> = {
      device: true, locked: true, off: true, starting: true, disconnected: true, not_found: true, read_only: true, busy: true,
      duplicate: true, invalid: true, update_app: true, unavailable: true, internal: true, stopping: true,
      no_wifi: true, not_on_link: true, unreachable: true, timeout: true, auth_required: true,
      key_invalidated: true, not_paired: true, too_large: true, bad_reply: true, collection_gone: true,
    };
    for (const code of Object.keys(all) as AnyErrorCode[]) {
      const t = errorText(code);
      expect(t.title.endsWith('.')).toBe(false);
      expect(t.detail.trim().endsWith('.')).toBe(true);
      // Only `internal` may fall back to the internal text.
      if (code !== 'internal') expect(t).not.toBe(errorText('internal'));
    }
  });

  it('says Stop is still ending the answer (stopping, 504)', () => {
    expect(errorText('stopping')).toEqual({
      title: 'Still stopping',
      detail: 'AIOS on the computer is still ending the answer. It stops in a moment.',
      retry: true,
    });
  });

  it('gives the likely reasons when the computer cannot be reached (MOB-CONN-07)', () => {
    const d = errorText('unreachable').detail;
    expect(d).toMatch(/asleep/);
    expect(d).toMatch(/AIOS is closed/);
    expect(d).toMatch(/locked/);
    expect(d).toMatch(/same network/);
    expect(d).toMatch(/remote access is off/); // MOB-CONN-01: away needs remote access
    expect(UNREACHABLE_REASONS).toHaveLength(4);
  });

  it('says a new fingerprint means pairing again (MOB-PAIR-08)', () => {
    expect(errorText('key_invalidated').detail).toMatch(/fingerprint or face/);
    expect(errorText('key_invalidated').detail).toMatch(/Pair it again/);
  });

  it('cleans up only when the pairing is gone', () => {
    expect(endsPairing('device')).toBe(true);
    expect(endsPairing('key_invalidated')).toBe(true);
    for (const c of ['locked', 'not_found', 'unreachable', 'busy'] as const) expect(endsPairing(c)).toBe(false);
  });

  it('maps native codes', () => {
    expect(fromNativeCode('no_wifi')).toBe('no_wifi');
    expect(fromNativeCode('cancelled')).toBe('auth_required');
    expect(fromNativeCode('bind_failed')).toBe('unreachable');
    expect(fromNativeCode('IrohException: 192.168.1.2 failed')).toBe('internal');
  });

  it('MOB-AVL-02 keeps the reason the computer gave when it closed the link', () => {
    expect(fromNativeCode('locked')).toBe('locked');
    expect(fromNativeCode('device')).toBe('device');
    expect(fromNativeCode('off')).toBe('off');
    expect(fromNativeCode('starting')).toBe('starting');
  });

  it('MOB-AVL-02 phone access off and AIOS starting have words of their own', () => {
    expect(errorText('off')).toEqual({
      title: 'Phone access is off',
      detail: 'Phone access is turned off in AIOS on the computer. It can be turned on there.',
      retry: true,
    });
    expect(errorText('starting')).toEqual({
      title: 'AIOS is starting',
      detail: 'AIOS on the computer is starting. The phone connects by itself in a moment.',
      retry: true,
    });
  });

  it('MOB-DEV-02 Disconnect now at the computer is told as its own reason and keeps the pairing', () => {
    expect(fromNativeCode('disconnected')).toBe('disconnected');
    expect(errorText('disconnected').title).toBe('Disconnected at the computer');
    expect(endsPairing('disconnected')).toBe(false);
    expect(offlineReasons('disconnected', false).guessed).toBe(false);
  });

  it('MOB-AVL-02 off and starting never end the pairing', () => {
    expect(endsPairing('off')).toBe(false);
    expect(endsPairing('starting')).toBe(false);
  });

  it('collection_gone has words of its own (DEV-02)', () => {
    expect(errorText('collection_gone').title).toMatch(/collection/);
    expect(errorText('collection_gone').detail).not.toContain('collection_gone');
  });
});

describe('MOB-CONN-07 and MOB-AVL-02: the status line reasons', () => {
  it.each(['off', 'starting'] as const)('shows the one reason the computer gave: %s', (code) => {
    for (const remote of [false, true]) {
      expect(offlineReasons(code, remote)).toEqual({ guessed: false, reasons: [errorText(code).detail] });
    }
  });

  it('shows the one reason when phone access is locked at the computer', () => {
    const r = offlineReasons('locked', false);
    expect(r.guessed).toBe(false);
    expect(r.reasons).toEqual([errorText('locked').detail]);
    expect(r.reasons.join(' ')).not.toMatch(/asleep|same network/);
  });

  it('shows the one reason for an app the computer finds too old (DEV-08)', () => {
    expect(offlineReasons('update_app', true)).toEqual({ guessed: false, reasons: [errorText('update_app').detail] });
  });

  it('says Wi-Fi when the phone is not on Wi-Fi, without the computer list', () => {
    const r = offlineReasons('no_wifi', false);
    expect(r.guessed).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/Wi-Fi/);
    expect(r.reasons.join(' ')).not.toMatch(/asleep/);
  });

  it('MOB-CONN-07 says "not on the computer\'s network" when the phone knows it itself', () => {
    expect(fromNativeCode('not_on_link')).toBe('not_on_link');
    const r = offlineReasons('not_on_link', false);
    expect(r.guessed).toBe(false);
    expect(r.reasons.join(' ')).toMatch(/same Wi-Fi/);
    expect(r.reasons.join(' ')).not.toMatch(/asleep/);
  });

  it('lists the likely reasons when the computer said nothing', () => {
    for (const code of ['unreachable', 'timeout'] as const) {
      const r = offlineReasons(code, false);
      expect(r.guessed).toBe(true);
      expect(r.reasons).toEqual([...UNREACHABLE_REASONS]);
    }
    // Phone access switched off stops the connector: the phone cannot tell, so it is listed.
    expect(UNREACHABLE_REASONS.join(' ')).toMatch(/turned off or locked/);
  });

  it('does not blame the network when remote access is on at the computer (MOB-CONN-03)', () => {
    const r = offlineReasons('unreachable', true);
    expect(r.guessed).toBe(true);
    expect(r.reasons.join(' ')).not.toMatch(/same network/);
    expect(r.reasons.join(' ')).toMatch(/asleep/);
  });

  it('never gives the bare code', () => {
    expect(errorText('nonsense' as never).title).toBe(errorText('internal').title);
  });
});
