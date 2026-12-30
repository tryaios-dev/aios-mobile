// Pure rules behind the open conversation (useConversation), kept apart so Jest can test them.

import type { AnyErrorCode, Collection, Message } from '../protocol/types';

/**
 * Codes after which an open view must close and drop its content: the conversation or project
 * is gone, or this phone may no longer use it (MOB-TPD-06, C5 "Permission changes", DEV-02).
 * `device` is not one: the session asks again and, if the phone really was removed, deletes the
 * pairing and throws every screen away (state/removal.ts); a view must not say "no longer
 * paired" before that is known.
 */
export function closesView(code: AnyErrorCode): boolean {
  return code === 'not_found' || code === 'key_invalidated';
}

/**
 * `stop` answers not_found when nothing is being written any more (the answer ended just
 * before Stop, or a second tap): that is not a withdrawn conversation. The reload that follows
 * closes the view if the conversation really is gone (MOB-CHAT-03).
 */
export function stopFailureClosesView(code: AnyErrorCode): boolean {
  return code !== 'not_found' && closesView(code);
}

/** What the conversation does after Stop: reload it, close it, or wait for the host to end (MOB-CHAT-03). */
export type StopOutcome = 'reload' | 'close' | 'wait';

/**
 * `stopping` (504): Stop was asked, but the computer's AI is still ending the answer. The view
 * stays open with a note and asks `generation` until it has ended, then reloads.
 */
export function stopOutcome(code: AnyErrorCode | null): StopOutcome {
  if (code === 'stopping') return 'wait';
  if (code !== null && stopFailureClosesView(code)) return 'close';
  return 'reload';
}

/** One `generation` question while waiting: still writing, ended, or why it failed. */
export type GenerationCheck = { generating: boolean } | { failed: AnyErrorCode };

/**
 * Asks `generation` until the answer has ended. A lost link is waited out (the host finishes the
 * answer anyway, C5); any other failure, or the view going away, ends the wait. Returns the
 * failure code, or null once the answer has ended.
 */
export async function waitForEnd(
  ask: () => Promise<GenerationCheck>,
  sleep: (ms: number) => Promise<void>,
  stillWanted: () => boolean,
  pollMs: number,
  retryMs: number,
): Promise<AnyErrorCode | 'cancelled' | null> {
  while (stillWanted()) {
    const r = await ask();
    if (!stillWanted()) return 'cancelled';
    if ('failed' in r) {
      if (!isLinkDown(r.failed)) return r.failed;
      await sleep(retryMs);
      continue;
    }
    if (!r.generating) return null;
    await sleep(pollMs);
  }
  return 'cancelled';
}

/**
 * A `send` with knowledge on answers not_found also when the chosen collection was withdrawn
 * from this phone (DEV-02): the conversation is checked with a reload before the view closes.
 */
export function sendNotFoundNeedsCheck(code: AnyErrorCode, knowledge: boolean): boolean {
  return code === 'not_found' && knowledge;
}

/** Codes a lost or sleeping link gives; the app waits and tries again (MOB-CONN-07). */
export function isLinkDown(code: AnyErrorCode): boolean {
  return code === 'unreachable' || code === 'timeout' || code === 'no_wifi' || code === 'not_on_link' || code === 'locked' || code === 'off' || code === 'starting' || code === 'disconnected';
}

/**
 * The latest page from `open` replaces what is shown, but earlier pages the person already loaded
 * are kept when they still join up with it (the page's oldest message is among them). Messages
 * are always the host's copy: nothing is merged from the phone (C5, the host is the only writer).
 */
export function mergeLatest(current: Message[], latest: Message[], latestMore: boolean): { messages: Message[]; more: boolean } {
  const first = latest[0];
  if (!first || !latestMore) return { messages: latest, more: latestMore };
  const at = current.findIndex((m) => m.id === first.id);
  if (at <= 0) return { messages: latest, more: latestMore };
  return { messages: [...current.slice(0, at), ...latest], more: true };
}

/** What the person reads for a message's stored state (C5: complete, stopped, partial, error). */
export function statusLabel(status: string): string | null {
  switch (status) {
    case 'stopped':
      return 'Stopped';
    case 'partial':
      return 'Partly written';
    case 'failed':
    case 'error':
      return 'Not finished';
    default:
      return null;
  }
}

/** The project note for held-back conversations (MOB-KNOW-06): how many, and why. */
export function heldBackNote(n: number): string | null {
  if (!Number.isFinite(n) || n <= 0) return null;
  const what = n === 1 ? '1 conversation held back' : `${n} conversations held back`;
  return `${what}. They draw on knowledge collections this phone may not use, so they open only at the computer.`;
}

/**
 * The collection a knowledge question uses: the one chosen if this phone may still use it, else
 * the first permitted one, else none, and then the question is asked without knowledge
 * (MOB-KNOW-01, MOB-KNOW-05).
 */
export function pickCollection(collections: readonly Collection[], chosen: string | null): string | null {
  if (chosen !== null && collections.some((c) => c.name === chosen)) return chosen;
  return collections[0]?.name ?? null;
}
