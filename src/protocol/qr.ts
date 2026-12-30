// The pairing QR code (device-api v1 section 5, step 2):
// "aios-pair:1:" + base64url (no padding) of {"h", "a", "s", "e", "n"}.

import { base64UrlDecode, isHex, utf8Decode } from './bytes';

export const QR_PREFIX = 'aios-pair:1:';
const MAX_ADDRESSES = 16;
const MAX_HOST_NAME = 100;

export interface PairingPayload {
  /** Host endpoint id: 64 lowercase hex characters (an Ed25519 public key). */
  h: string;
  /** The connector's on-link addresses, "ip:port" or "[ipv6]:port". */
  a: string[];
  /** The one-time secret, base64url of 32 bytes. */
  s: string;
  /** Expiry, unix seconds. */
  e: number;
  /** Host name, for display. */
  n: string;
}

export type QrResult = { ok: true; payload: PairingPayload } | { ok: false; reason: QrError };
export type QrError = 'not_aios' | 'malformed' | 'expired';

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6 = /^[0-9a-fA-F:.]{2,45}$/;

export function isSocketAddress(text: string): boolean {
  let host: string;
  let port: string;
  if (text.startsWith('[')) {
    const end = text.indexOf(']:');
    if (end < 0) return false;
    host = text.slice(1, end);
    port = text.slice(end + 2);
    if (!IPV6.test(host) || !host.includes(':')) return false;
  } else {
    const colon = text.lastIndexOf(':');
    if (colon < 0) return false;
    host = text.slice(0, colon);
    port = text.slice(colon + 1);
    if (!IPV4.test(host)) return false;
  }
  if (!/^\d{1,5}$/.test(port)) return false;
  const p = Number(port);
  return p >= 1 && p <= 65535;
}

function isSecret(s: unknown): s is string {
  if (typeof s !== 'string') return false;
  const bytes = base64UrlDecode(s);
  return bytes !== null && bytes.length === 32;
}

/** Parses QR text. `nowSeconds` is given to check the expiry; leave it out to skip that check. */
export function parsePairingQr(text: string, nowSeconds?: number): QrResult {
  const trimmed = text.trim();
  if (!trimmed.startsWith(QR_PREFIX)) return { ok: false, reason: 'not_aios' };
  const bytes = base64UrlDecode(trimmed.slice(QR_PREFIX.length));
  if (bytes === null) return { ok: false, reason: 'malformed' };
  const json = utf8Decode(bytes);
  if (json === null) return { ok: false, reason: 'malformed' };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, reason: 'malformed' };
  }
  const o = raw as Record<string, unknown>;
  const { h, a, s, e, n } = o;
  const valid =
    typeof h === 'string' &&
    isHex(h, 64) &&
    Array.isArray(a) &&
    a.length >= 1 &&
    a.length <= MAX_ADDRESSES &&
    a.every((x) => typeof x === 'string' && isSocketAddress(x)) &&
    isSecret(s) &&
    typeof e === 'number' &&
    Number.isInteger(e) &&
    e > 0 &&
    typeof n === 'string' &&
    n.length >= 1 &&
    n.length <= MAX_HOST_NAME;
  if (!valid) return { ok: false, reason: 'malformed' };
  const payload: PairingPayload = {
    h: h as string,
    a: a as string[],
    s: s as string,
    e: e as number,
    n: n as string,
  };
  if (nowSeconds !== undefined && nowSeconds >= payload.e) return { ok: false, reason: 'expired' };
  return { ok: true, payload };
}
