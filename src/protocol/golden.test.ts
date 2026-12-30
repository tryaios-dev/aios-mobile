// The phone app against the contract's golden vectors (device-api v1, section 7).

import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { matchingCode } from './matchCode';
import { parsePairingQr, QR_PREFIX } from './qr';
import { sha256 } from './sha256';
import { utf8Encode } from './bytes';

// The contract's own copy: in this repository's contracts/ folder, or in the desktop repository's
// when the app sits in it as apps/mobile.
const CONTRACT = ['contracts', 'device-api', 'v1', 'golden-vectors'];
const VECTORS = [join(__dirname, '..', '..', ...CONTRACT), join(__dirname, '..', '..', '..', '..', ...CONTRACT)].find(
  (dir) => existsSync(join(dir, 'qr.json')),
) ?? join(__dirname, '..', '..', ...CONTRACT);

interface CodeVector {
  name: string;
  host: string;
  phone: string;
  secret: string;
  code: string;
}

interface QrVector {
  name: string;
  text: string;
  valid: boolean;
  payload?: unknown;
}

const codes = JSON.parse(readFileSync(join(VECTORS, 'pairing-codes.json'), 'utf8')) as { vectors: CodeVector[] };
const qrs = JSON.parse(readFileSync(join(VECTORS, 'qr.json'), 'utf8')) as { prefix: string; vectors: QrVector[] };

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

describe('sha256', () => {
  it('matches the FIPS 180-4 examples', () => {
    expect(hex(sha256(utf8Encode('abc')))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(hex(sha256(utf8Encode('')))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(hex(sha256(utf8Encode('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq')))).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('handles lengths around the 64-byte block edge', () => {
    // 55, 56 and 64 bytes need one, two and two blocks of padding.
    expect(hex(sha256(utf8Encode('a'.repeat(55))))).toBe('9f4390f8d30c2dd92ec9f095b65e2b9ae9b0a925a5258e241c9f1e910f734318');
    expect(hex(sha256(utf8Encode('a'.repeat(56))))).toBe('b35439a4ac6f0948b6d6f9e3c6af0f5f590ce20f1bde7090ef7970686ec6738a');
    expect(hex(sha256(utf8Encode('a'.repeat(64))))).toBe('ffe054fe7ae0cb6dc65c3af9b61d5209f439851db43d0ba5997337df154668eb');
  });
});

describe('matching code (golden-vectors/pairing-codes.json)', () => {
  it('has vectors', () => expect(codes.vectors.length).toBeGreaterThan(0));
  it.each(codes.vectors.map((v) => [v.name, v] as const))('%s', (_name, v) => {
    expect(matchingCode(v.host, v.phone, v.secret)).toBe(v.code);
  });
  it('gives a different code when the two keys are swapped', () => {
    const v = codes.vectors[0] as CodeVector;
    expect(matchingCode(v.phone, v.host, v.secret)).not.toBe(v.code);
  });
});

describe('QR code (golden-vectors/qr.json)', () => {
  it('uses the contract prefix', () => expect(qrs.prefix).toBe(QR_PREFIX));
  it.each(qrs.vectors.map((v) => [v.name, v] as const))('%s', (_name, v) => {
    const r = parsePairingQr(v.text);
    expect(r.ok).toBe(v.valid);
    if (r.ok) expect(r.payload).toEqual(v.payload);
  });
  it('refuses an expired code when given the time', () => {
    const v = qrs.vectors.find((x) => x.valid) as QrVector;
    const e = (v.payload as { e: number }).e;
    expect(parsePairingQr(v.text, e - 1).ok).toBe(true);
    expect(parsePairingQr(v.text, e)).toEqual({ ok: false, reason: 'expired' });
  });
});
