import type { PendingSend } from '../protocol/requestId';
import { isFrameId } from '../protocol/frames';

/** Reads a stored draft; anything malformed is dropped rather than trusted. */
export function parseDraft(raw: string | null): PendingSend | null {
  if (raw === null) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (typeof o.text !== 'string') return null;
    const requestId = typeof o.requestId === 'string' && isFrameId(o.requestId) ? o.requestId : null;
    const sentText = typeof o.sentText === 'string' ? o.sentText : null;
    return {
      text: o.text,
      requestId: requestId !== null && sentText !== null ? requestId : null,
      sentText: requestId !== null ? sentText : null,
      failure: null,
    };
  } catch {
    return null;
  }
}

/**
 * Runs draft writes one after another, in the order asked. The native module runs each call on
 * a thread of its own, so a save and the remove right after it (the host accepted the question)
 * could otherwise land the other way round and keep a question that was already sent. A failed
 * write does not stop the ones after it.
 */
export function serialQueue(): (op: () => Promise<void>) => Promise<void> {
  let last: Promise<void> = Promise.resolve();
  return (op) => {
    last = last.then(op).catch(() => {});
    return last;
  };
}
