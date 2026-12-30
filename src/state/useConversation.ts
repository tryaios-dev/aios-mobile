// One open conversation: its messages, the answer being written, and the unsent question.
// Everything here is in memory; only the unsent question is also kept, encrypted, as a draft
// (MOB-OFF-01), and removed as soon as the host has accepted it.

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { LinkFailure } from '../link/client';
import {
  acceptedPending,
  beginSend,
  editPending,
  emptyPending,
  failPending,
  type PendingSend,
} from '../protocol/requestId';
import type { AnyErrorCode, Conversation, Message } from '../protocol/types';
import { closesView, isLinkDown, mergeLatest, sendNotFoundNeedsCheck, stopOutcome, waitForEnd } from './conversationLogic';
import { parseDraft, serialQueue } from './drafts';
import { useSession } from './session';

const PAGE = 30;
const RESUME_POLL_MS = 1500;
const RESUME_RETRY_MS = 3000;
const BUSY_RETRY_MS = 5000;
const DRAFT_SAVE_MS = 600;
/** While the screen is open and idle, ask the host now and then what changed (C5). */
const IDLE_POLL_MS = 20_000;

export interface Live {
  phase: string | null;
  text: string;
}

/** idle; sending (asked, not yet accepted or streaming); busy (host writes another answer);
 * waiting (the person chose Wait: tried again by itself); resuming (following an answer). */
export type SendState = 'idle' | 'sending' | 'busy' | 'waiting' | 'resuming';

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const codeOf = (e: unknown): AnyErrorCode => (e instanceof LinkFailure ? e.code : 'internal');

export function useConversation(conversationId: string) {
  const { client, drafts, connection } = useSession();
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<AnyErrorCode | null>(null);
  /** Set when the conversation is gone or no longer allowed: the view is closed (MOB-TPD-06). */
  const [gone, setGone] = useState<AnyErrorCode | null>(null);
  const [live, setLive] = useState<Live | null>(null);
  const [pending, setPendingState] = useState<PendingSend>(emptyPending);
  const [sendState, setSendStateRaw] = useState<SendState>('idle');
  /** The question being asked, shown until the reloaded conversation holds it. */
  const [asked, setAsked] = useState<string | null>(null);
  const mounted = useRef(true);
  const pendingRef = useRef(pending);
  const sendStateRef = useRef<SendState>('idle');
  const messagesRef = useRef<Message[]>([]);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resuming = useRef(false);
  const waitCancelled = useRef(false);
  const goneRef = useRef(false);
  /** Told when a send found its collection withdrawn, so the screen loads the collections again. */
  const onCollectionGone = useRef<(() => void) | null>(null);

  const setPending = useCallback((p: PendingSend) => {
    pendingRef.current = p;
    setPendingState(p);
  }, []);

  const setSendState = useCallback((s: SendState) => {
    sendStateRef.current = s;
    setSendStateRaw(s);
  }, []);

  const showMessages = useCallback((m: Message[]) => {
    messagesRef.current = m;
    setMessages(m);
  }, []);

  /** Closes the view and drops its content from memory. The unsent text stays a draft. */
  const close = useCallback(
    (code: AnyErrorCode) => {
      goneRef.current = true;
      setGone(code);
      setConversation(null);
      showMessages([]);
      setMore(false);
      setLive(null);
      setAsked(null);
      setSendState('idle');
    },
    [setSendState, showMessages],
  );

  /** Handles a failed call; returns the code. */
  const failed = useCallback(
    (e: unknown): AnyErrorCode => {
      const code = codeOf(e);
      if (mounted.current && closesView(code)) close(code);
      return code;
    },
    [close],
  );

  /** Draft writes run one after another, in the order asked (drafts.ts). */
  const [draftQueue] = useState(serialQueue);
  const queueDraft = useCallback((op: () => Promise<void>) => void draftQueue(op), [draftQueue]);

  const saveDraft = useCallback(
    (p: PendingSend) => {
      if (p.text.trim() === '' && p.requestId === null) queueDraft(() => drafts.remove(conversationId));
      else
        queueDraft(() =>
          drafts.save(conversationId, JSON.stringify({ text: p.text, requestId: p.requestId, sentText: p.sentText })),
        );
    },
    [conversationId, drafts, queueDraft],
  );

  /** A typed change not saved yet is dropped: what is saved now replaces it. */
  const cancelDraftTimer = useCallback(() => {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = null;
  }, []);

  const refresh = useCallback(async () => {
    try {
      const d = await client.call('open', { conversation_id: conversationId, before: null, limit: PAGE });
      if (!mounted.current) return;
      const merged = mergeLatest(messagesRef.current, d.messages, d.more);
      setConversation(d.conversation);
      showMessages(merged.messages);
      setMore(merged.more);
      setError(null);
      setAsked(null);
    } catch (e) {
      const code = failed(e);
      if (mounted.current && !closesView(code)) setError(code);
    }
  }, [client, conversationId, failed, showMessages]);

  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const loadingEarlierRef = useRef(false);
  const loadEarlier = useCallback(async () => {
    const first = messagesRef.current[0];
    // One page at a time: a second tap would add the same page twice.
    if (!first || loadingEarlierRef.current) return;
    loadingEarlierRef.current = true;
    setLoadingEarlier(true);
    try {
      const d = await client.call('open', { conversation_id: conversationId, before: first.id, limit: PAGE });
      if (!mounted.current) return;
      // Only messages not shown yet: a reload in between may already hold some of them.
      const shown = new Set(messagesRef.current.map((m) => m.id));
      showMessages([...d.messages.filter((m) => !shown.has(m.id)), ...messagesRef.current]);
      setMore(d.more);
    } catch (e) {
      // not_found here may only mean the oldest shown message was deleted at the computer
      // (`before` unknown): reload the latest page, which closes the view if the conversation
      // itself is gone (MOB-TPD-06).
      if (codeOf(e) === 'not_found') {
        await refresh();
        return;
      }
      const code = failed(e);
      if (mounted.current && !closesView(code)) setError(code);
    } finally {
      loadingEarlierRef.current = false;
      if (mounted.current) setLoadingEarlier(false);
    }
  }, [client, conversationId, failed, refresh, showMessages]);

  /** Follows an answer the host is still writing, through lost connections (MOB-CHAT-05). */
  const resume = useCallback(async () => {
    if (resuming.current) return;
    resuming.current = true;
    setSendState('resuming');
    try {
      while (mounted.current && !goneRef.current) {
        try {
          const g = await client.call('generation', { conversation_id: conversationId });
          if (!mounted.current) return;
          if (!g.generating) break;
          setLive({ phase: g.phase, text: g.text ?? '' });
          await sleep(RESUME_POLL_MS);
        } catch (e) {
          const code = failed(e);
          if (!isLinkDown(code)) break;
          await sleep(RESUME_RETRY_MS);
        }
      }
      if (mounted.current && !goneRef.current) await refresh();
    } finally {
      resuming.current = false;
      if (mounted.current) {
        setLive(null);
        if (sendStateRef.current === 'resuming') setSendState('idle');
      }
    }
  }, [client, conversationId, failed, refresh, setSendState]);

  /** Reloads and picks up an answer started elsewhere (at the computer, or before a break). */
  const catchUp = useCallback(async () => {
    if (goneRef.current || sendStateRef.current !== 'idle') return;
    try {
      const g = await client.call('generation', { conversation_id: conversationId });
      if (!mounted.current) return;
      if (g.generating) {
        void resume();
        return;
      }
    } catch (e) {
      failed(e);
      return;
    }
    await refresh();
  }, [client, conversationId, failed, refresh, resume]);

  useEffect(() => {
    mounted.current = true;
    goneRef.current = false;
    void (async () => {
      const raw = await drafts.load(conversationId).catch(() => null);
      const draft = parseDraft(raw);
      // Text typed while the draft was being read is newer than the draft: it is kept.
      const untouched = pendingRef.current.text === '' && pendingRef.current.requestId === null;
      if (draft && mounted.current && untouched) setPending(draft);
      await refresh();
      if (goneRef.current) return;
      try {
        const g = await client.call('generation', { conversation_id: conversationId });
        if (g.generating && mounted.current) void resume();
      } catch (e) {
        // The status line already says what is wrong; a gone conversation closes.
        failed(e);
      }
    })();
    return () => {
      mounted.current = false;
      waitCancelled.current = true;
      if (draftTimer.current) {
        clearTimeout(draftTimer.current);
        saveDraft(pendingRef.current);
      }
    };
  }, [client, conversationId, drafts, failed, refresh, resume, saveDraft, setPending]);

  // While on screen: catch up now and then, on return to the app, and when the link is back.
  useEffect(() => {
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void catchUp();
    }, IDLE_POLL_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void catchUp();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [catchUp]);

  const wasOnline = useRef(connection.state === 'online');
  useEffect(() => {
    const online = connection.state === 'online';
    if (online && !wasOnline.current) void catchUp();
    wasOnline.current = online;
  }, [connection.state, catchUp]);

  const setText = useCallback(
    (text: string) => {
      const p = editPending(pendingRef.current, text);
      setPending(p);
      if (draftTimer.current) clearTimeout(draftTimer.current);
      draftTimer.current = setTimeout(() => {
        draftTimer.current = null;
        saveDraft(p);
      }, DRAFT_SAVE_MS);
    },
    [saveDraft, setPending],
  );

  /** Sends the unsent text. Resolves with the failure code, or null once the host accepted it. */
  const send = useCallback(
    async (knowledge: boolean, collection: string | null): Promise<AnyErrorCode | null> => {
      if (pendingRef.current.text.trim() === '' || sendStateRef.current === 'sending' || goneRef.current) return null;
      const p = beginSend(pendingRef.current, client.random);
      setPending(p);
      // A save of the typed text still waiting would bring the question back after it was sent.
      cancelDraftTimer();
      saveDraft(p);
      setSendState('sending');
      setAsked(p.text);
      let accepted = false;
      // The host has the question: its draft goes, also when the screen was left meanwhile
      // (Back while "Sending…"), or it would come back as unsent text next time.
      const accept = () => {
        if (accepted) return;
        accepted = true;
        queueDraft(() => drafts.remove(conversationId));
        if (!mounted.current) return;
        cancelDraftTimer();
        setPending(acceptedPending());
      };
      try {
        await client.send(
          { conversation_id: conversationId, request_id: p.requestId, text: p.text, knowledge, collection },
          (ev) => {
            if (!mounted.current) {
              if (ev.event === 'started' || ev.event === 'delta' || ev.event === 'done') accept();
              return;
            }
            if (ev.event === 'started') {
              accept();
              setLive({ phase: null, text: '' });
            } else if (ev.event === 'phase') {
              setLive((l) => ({ phase: ev.data.phase ?? null, text: l?.text ?? '' }));
            } else if (ev.event === 'delta') {
              const piece = typeof ev.data.text === 'string' ? ev.data.text : typeof ev.data.delta === 'string' ? ev.data.delta : '';
              accept();
              setLive((l) => ({ phase: l?.phase ?? null, text: (l?.text ?? '') + piece }));
            } else if (ev.event === 'done') {
              accept();
            }
          },
        );
        if (!mounted.current) return null;
        await refresh();
        if (mounted.current) {
          setLive(null);
          setSendState('idle');
        }
        return null;
      } catch (e) {
        const code = codeOf(e);
        if (!mounted.current) {
          if (code === 'duplicate') accept();
          return code;
        }
        if (sendNotFoundNeedsCheck(code, knowledge) && !accepted) {
          // Maybe only the collection was withdrawn: the reload closes the view if the
          // conversation itself is gone; otherwise the question stays unsent, with the reason.
          setLive(null);
          setAsked(null);
          setSendState('idle');
          await refresh();
          if (!mounted.current || goneRef.current) return code;
          setPending(failPending(pendingRef.current, 'collection_gone'));
          onCollectionGone.current?.();
          return code;
        }
        if (closesView(code)) {
          close(code);
          return code;
        }
        if (code === 'duplicate' || accepted) {
          // The host has the question: follow its answer instead of asking again.
          accept();
          setSendState('idle');
          void resume();
          return null;
        }
        setLive(null);
        if (code === 'busy') {
          setSendState('busy');
          return code;
        }
        setPending(failPending(pendingRef.current, code));
        setAsked(null);
        setSendState('idle');
        if (code === 'read_only') void refresh();
        return code;
      }
    },
    [cancelDraftTimer, client, close, conversationId, drafts, queueDraft, refresh, resume, saveDraft, setPending, setSendState],
  );

  /** "Wait": tries the same question (same request id) until the host is free, or Cancel (MOB-CHAT-06). */
  const waitAndSend = useCallback(
    async (knowledge: boolean, collection: string | null) => {
      waitCancelled.current = false;
      setSendState('waiting');
      while (mounted.current && !waitCancelled.current) {
        await sleep(BUSY_RETRY_MS);
        if (!mounted.current || waitCancelled.current) return;
        setSendState('idle');
        const code = await send(knowledge, collection);
        if (code !== 'busy') return;
        if (!waitCancelled.current) setSendState('waiting');
      }
    },
    [send, setSendState],
  );

  const cancelBusy = useCallback(() => {
    waitCancelled.current = true;
    setAsked(null);
    setSendState('idle');
  }, [setSendState]);

  const stopping = useRef(false);
  /** Shown while Stop waits for the computer to end the answer (`stopping`, 504). */
  const [stopNote, setStopNote] = useState<AnyErrorCode | null>(null);
  const stop = useCallback(async () => {
    // One Stop at a time: a second tap would find nothing running.
    if (stopping.current) return;
    stopping.current = true;
    try {
      let code: AnyErrorCode | null = null;
      try {
        await client.call('stop', { conversation_id: conversationId });
      } catch (e) {
        code = codeOf(e);
      }
      if (!mounted.current || goneRef.current) return;
      // not_found: the answer had already ended (MOB-CHAT-03); the reload below shows it, and
      // closes the view if the conversation is really gone. A lost link is in the status line.
      const outcome = stopOutcome(code);
      if (outcome === 'close' && code !== null) {
        close(code);
        return;
      }
      if (outcome === 'wait') {
        // The computer's AI is still ending the answer: say so, and ask until it has.
        setStopNote('stopping');
        const end = await waitForEnd(
          async () => {
            try {
              const g = await client.call('generation', { conversation_id: conversationId });
              return { generating: g.generating };
            } catch (e) {
              return { failed: failed(e) };
            }
          },
          sleep,
          () => mounted.current && !goneRef.current,
          RESUME_POLL_MS,
          RESUME_RETRY_MS,
        );
        if (mounted.current) setStopNote(null);
        if (end === 'cancelled' || !mounted.current || goneRef.current) return;
      }
      await refresh();
    } finally {
      stopping.current = false;
    }
  }, [client, close, conversationId, failed, refresh]);

  return {
    conversation,
    messages,
    more,
    loadingEarlier,
    error,
    gone,
    live,
    pending,
    sendState,
    asked,
    refresh,
    loadEarlier,
    setText,
    send,
    waitAndSend,
    cancelBusy,
    stop,
    stopNote,
    onCollectionGone,
  };
}
