// Request and reply frames (device-api v1 section 3). The 4-byte length prefix is written and read
// by the Kotlin link module; this layer builds and checks the JSON inside each frame.

import { utf8Length } from './bytes';
import type { ErrorCode } from './types';

export const MAX_FRAME_BYTES = 65536;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

export const ERROR_CODES: readonly ErrorCode[] = [
  'device',
  'locked',
  'off',
  'not_found',
  'read_only',
  'busy',
  'duplicate',
  'invalid',
  'update_app',
  'unavailable',
  'internal',
  'stopping',
];

const EVENTS = ['started', 'phase', 'delta', 'done', 'error'] as const;
export type EventName = (typeof EVENTS)[number];

export class FrameError extends Error {
  constructor(public readonly code: 'too_large' | 'bad_id') {
    super(code);
  }
}

export function isFrameId(id: string): boolean {
  return ID_PATTERN.test(id);
}

/** Builds the request JSON. Throws FrameError if the id is not allowed or the frame is too big. */
export function encodeRequest(id: string, call: string, args: object): string {
  if (!isFrameId(id)) throw new FrameError('bad_id');
  const json = JSON.stringify({ v: 1, id, call, args });
  if (utf8Length(json) > MAX_FRAME_BYTES) throw new FrameError('too_large');
  return json;
}

export type Reply =
  | { kind: 'ok'; id: string; data: Record<string, unknown> }
  | { kind: 'error'; id: string; code: ErrorCode; data: Record<string, unknown> }
  | { kind: 'event'; id: string; event: EventName; data: Record<string, unknown> };

function asObject(v: unknown): Record<string, unknown> | null {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

/** An unknown error code from a newer host is read as `internal`, never dropped. */
export function toErrorCode(v: unknown): ErrorCode {
  return typeof v === 'string' && (ERROR_CODES as readonly string[]).includes(v)
    ? (v as ErrorCode)
    : 'internal';
}

/**
 * Parses one reply frame. Returns null when the frame is not a reply at all, or belongs to
 * another request (`expectedId`), so the caller can treat it as a broken link.
 */
export function decodeReply(json: string, expectedId?: string): Reply | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  const o = asObject(raw);
  if (o === null || typeof o.id !== 'string') return null;
  if (expectedId !== undefined && o.id !== expectedId) return null;
  const data = asObject(o.data) ?? {};
  if (typeof o.event === 'string') {
    if (!(EVENTS as readonly string[]).includes(o.event)) return null;
    return { kind: 'event', id: o.id, event: o.event as EventName, data };
  }
  if (o.ok === true) return { kind: 'ok', id: o.id, data };
  if (o.ok === false) {
    // Some hosts may put extra fields (the conversation id of a duplicate) beside the code.
    const extra: Record<string, unknown> = { ...data };
    for (const [k, v] of Object.entries(o)) {
      if (!['id', 'ok', 'error', 'data'].includes(k)) extra[k] = v;
    }
    return { kind: 'error', id: o.id, code: toErrorCode(o.error), data: extra };
  }
  return null;
}

/** True for the frames that end a `send` stream. */
export function isLastFrame(reply: Reply): boolean {
  return reply.kind !== 'event' || reply.event === 'done' || reply.event === 'error';
}
