// The app session: paired or not, locked or not, and whether the computer can be reached.
// Content lives only in screen state, in memory; locking unmounts every content screen, so
// nothing stays on screen or in the JS heap's live objects (MOB-TPD-03).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { AiosLink, nativeCode } from '../../modules/aios-link';
import { DeviceClient, LinkFailure, fromNativeCode } from '../link/client';
import { DEMO_HOST, createDemoTransport } from '../link/demoTransport';
import { nativeTransport } from '../link/nativeTransport';
import { endsPairing } from '../protocol/errors';
import { API_MAJOR, type AnyErrorCode } from '../protocol/types';
import { LOCK_AFTER_MS, awaySince, lockOnReturn, showCover } from './appLock';
import { confirmRemoved } from './removal';

export { LOCK_AFTER_MS };
const RETRY_MS = 15_000;
/** AIOS on the computer is starting: tried again sooner than other failures. */
const STARTING_RETRY_MS = 3_000;
/**
 * Failures that say why the computer cannot be used now; the status line shows them. `off` and
 * `starting` keep the pairing: only `device` can mean it was removed (MOB-AVL-02).
 */
const OFFLINE_CODES: readonly AnyErrorCode[] = [
  'no_wifi',
  'not_on_link',
  'unreachable',
  'timeout',
  'locked',
  'off',
  'starting',
  'update_app',
];
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** `disconnected`: "Disconnect now" at the computer ended the session; the pairing stays. */
export type Phase = 'starting' | 'no_screen_lock' | 'unpaired' | 'locked' | 'ready' | 'disconnected';

/** Where unsent text is kept: encrypted on the phone (MOB-OFF-01), or nowhere in the demo. */
export interface DraftStore {
  save(conversationId: string, json: string): Promise<void>;
  load(conversationId: string): Promise<string | null>;
  remove(conversationId: string): Promise<void>;
}

const nativeDrafts: DraftStore = {
  save: (id, json) => AiosLink.draftSave(id, json),
  load: (id) => AiosLink.draftLoad(id),
  remove: (id) => AiosLink.draftDelete(id),
};

/** The demo keeps nothing (MOB-ONB-04). */
const noDrafts: DraftStore = {
  save: async () => {},
  load: async () => null,
  remove: async () => {},
};

export type Connection =
  | { state: 'unknown' }
  | { state: 'online'; hostName: string }
  | { state: 'offline'; code: AnyErrorCode };

export interface Session {
  phase: Phase;
  connection: Connection;
  hostName: string | null;
  /** Why the phone is unpaired again, shown on the welcome screen. */
  unpairedReason: AnyErrorCode | null;
  client: DeviceClient;
  unlock(): Promise<AnyErrorCode | null>;
  lock(): Promise<void>;
  paired(hostName: string): void;
  /** Removes keys and local data (Disconnect, or the host said the pairing is gone). */
  forget(reason: AnyErrorCode | null): Promise<void>;
  checkConnection(): Promise<void>;
  /** Bumped on every lock, so screens that hold content are thrown away. */
  epoch: number;
  /** The built-in demo is open: sample data, nothing contacted, nothing kept (MOB-ONB-04). */
  demo: boolean;
  startDemo(): void;
  endDemo(): void;
  drafts: DraftStore;
  /** Just paired: the first screen shows what to try first (MOB-ONB-03). */
  firstRun: boolean;
  dismissFirstRun(): void;
  /** The app is not in front, or is locking on return: a plain cover hides the content. */
  covered: boolean;
  /** The computer said this phone was removed; asked again with the screens closed (removal.ts). */
  checkingRemoval: boolean;
  /** After "Disconnect now" at the computer: open the screens and connect again. */
  reconnect(): void;
}

/** The phase to return to from the demo, from what the native module knows. */
function restingPhase(): Phase {
  const s = AiosLink.status();
  if (!s.deviceSecure) return 'no_screen_lock';
  return s.paired ? 'locked' : 'unpaired';
}

const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (s === null) throw new Error('useSession outside SessionProvider');
  return s;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('starting');
  const [connection, setConnection] = useState<Connection>({ state: 'unknown' });
  const [hostName, setHostName] = useState<string | null>(null);
  const [unpairedReason, setUnpairedReason] = useState<AnyErrorCode | null>(null);
  const [epoch, setEpoch] = useState(0);
  const [demoClient, setDemoClient] = useState<DeviceClient | null>(null);
  const [firstRun, setFirstRun] = useState(false);
  const demo = demoClient !== null;
  const demoRef = useRef(demo);
  demoRef.current = demo;
  const backgroundAt = useRef<number | null>(null);
  const [appState, setAppState] = useState<string>(AppState.currentState ?? 'active');
  const [locking, setLocking] = useState(false);
  const [checkingRemoval, setCheckingRemoval] = useState(false);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const endDemo = useCallback(() => {
    setDemoClient(null);
    setEpoch((e) => e + 1);
    setConnection({ state: 'unknown' });
    setHostName(AiosLink.status().hostName);
    setPhase(restingPhase());
  }, []);

  const startDemo = useCallback(() => {
    const c = new DeviceClient(createDemoTransport(), () => 'internal');
    setDemoClient(c);
    setEpoch((e) => e + 1);
    setHostName(DEMO_HOST);
    setConnection({ state: 'online', hostName: DEMO_HOST });
    setPhase('ready');
  }, []);

  const forget = useCallback(async (reason: AnyErrorCode | null) => {
    // The demo never touches the real pairing.
    if (demoRef.current) {
      endDemo();
      return;
    }
    try {
      await AiosLink.forget();
    } catch {
      // The screens below still forget everything they hold; nothing is left to show.
    } finally {
      setEpoch((e) => e + 1);
      setHostName(null);
      setConnection({ state: 'unknown' });
      setUnpairedReason(reason);
      setPhase('unpaired');
    }
  }, [endDemo]);

  const forgetRef = useRef(forget);
  forgetRef.current = forget;
  const hostNameRef = useRef(hostName);
  hostNameRef.current = hostName;
  const connectionRef = useRef(connection);
  connectionRef.current = connection;

  // `device`: asked again on a fresh connection before the pairing is deleted (removal.ts).
  const confirming = useRef(false);
  const epochRef = useRef(epoch);
  epochRef.current = epoch;
  const confirmRemoval = useCallback(async () => {
    if (confirming.current || demoRef.current) return;
    confirming.current = true;
    const startEpoch = epochRef.current;
    // A client of its own: its failures must not start this again or change the status line.
    const probeClient = new DeviceClient(nativeTransport, nativeCode);
    // Nothing stays on screen while it is asked again: the pairing may be gone (MOB-SEC-04).
    setCheckingRemoval(true);
    try {
      setConnection({ state: 'unknown' });
      const result = await confirmRemoved(
        async () => {
          try {
            const hello = await probeClient.call('hello', { api: [API_MAJOR] });
            hostNameRef.current = hello.host_name;
            setHostName(hello.host_name);
            return null;
          } catch (e) {
            return e instanceof LinkFailure ? e.code : 'internal';
          }
        },
        sleep,
        () => phaseRef.current === 'ready' && !demoRef.current && epochRef.current === startEpoch,
      );
      if (result.removed) {
        await forgetRef.current('device');
      } else if (result.code === null) {
        setConnection({ state: 'online', hostName: hostNameRef.current ?? '' });
      } else if (result.code !== 'cancelled' && OFFLINE_CODES.includes(result.code)) {
        setConnection({ state: 'offline', code: result.code });
      } else if (result.code === 'auth_required' && phaseRef.current === 'ready' && epochRef.current === startEpoch) {
        setEpoch((e) => e + 1);
        setPhase('locked');
      }
    } finally {
      confirming.current = false;
      setCheckingRemoval(false);
    }
  }, []);
  const confirmRemovalRef = useRef(confirmRemoval);
  confirmRemovalRef.current = confirmRemoval;

  /** "Disconnect now" at the computer: every screen closes; the pairing and the key stay. */
  const endedAtComputer = useCallback(() => {
    if (phaseRef.current !== 'ready' || demoRef.current) return;
    phaseRef.current = 'disconnected';
    setEpoch((e) => e + 1);
    setConnection({ state: 'unknown' });
    setPhase('disconnected');
  }, []);

  const nativeClient = useMemo(
    () =>
      new DeviceClient(
        nativeTransport,
        nativeCode,
        (code) => {
          if (code === 'disconnected') {
            endedAtComputer();
            return;
          }
          if (code === 'device') {
            void confirmRemovalRef.current();
            return;
          }
          if (endsPairing(code)) {
            void forgetRef.current(code);
            return;
          }
          if (code === 'auth_required') {
            // Only while open: a call still running when the app locked (an answer being
            // streamed) fails like this too, and must not throw the lock screen away under the
            // unlock sheet, which would ask a second time.
            if (phaseRef.current !== 'ready' || demoRef.current) return;
            setEpoch((e) => e + 1);
            setPhase('locked');
            return;
          }
          // A call that ends after the lock must not change the status line of the next unlock.
          if (phaseRef.current !== 'ready') return;
          if (OFFLINE_CODES.includes(code)) {
            setConnection({ state: 'offline', code });
          }
        },
        () => setConnection((c) => (c.state === 'online' ? c : { state: 'online', hostName: hostNameRef.current ?? '' })),
      ),
    [],
  );
  const client = demoClient ?? nativeClient;
  const checkConnection = useCallback(async () => {
    if (phaseRef.current !== 'ready') return;
    try {
      const hello = await client.call('hello', { api: [API_MAJOR] });
      if (hello.locked) {
        setConnection({ state: 'offline', code: 'locked' });
        return;
      }
      setHostName(hello.host_name);
      setConnection({ state: 'online', hostName: hello.host_name });
    } catch {
      // The client already set the state from the failure code.
    }
  }, [client]);

  const lock = useCallback(async () => {
    if (demoRef.current) {
      endDemo();
      return;
    }
    setEpoch((e) => e + 1);
    setConnection({ state: 'unknown' });
    if (phaseRef.current === 'ready') {
      // Set now, not at the next render: a call failing meanwhile must already see it locked.
      phaseRef.current = 'locked';
      setPhase('locked');
    }
    try {
      await AiosLink.lock();
    } catch {
      // The key is dropped with the link; the screens are already gone.
    }
  }, [endDemo]);

  const unlock = useCallback(async (): Promise<AnyErrorCode | null> => {
    try {
      await AiosLink.unlock();
      setPhase('ready');
      return null;
    } catch (e) {
      const code = nativeCode(e);
      if (code === 'key_invalidated' || code === 'not_paired') {
        setEpoch((x) => x + 1);
        setUnpairedReason(code === 'key_invalidated' ? 'key_invalidated' : null);
        setPhase('unpaired');
        return code;
      }
      return 'auth_required';
    }
  }, []);

  const paired = useCallback((name: string) => {
    setHostName(name);
    setUnpairedReason(null);
    setFirstRun(true);
    setPhase('ready');
  }, []);

  const dismissFirstRun = useCallback(() => setFirstRun(false), []);

  const reconnect = useCallback(() => {
    if (phaseRef.current !== 'disconnected') return;
    setEpoch((e) => e + 1);
    setPhase('ready');
  }, []);

  // The computer closed the link (Link.kt): told at once, not at the next call (MOB-DEV-02).
  useEffect(() => {
    const sub = AiosLink.addListener('onLinkClosed', (e) => {
      if (phaseRef.current !== 'ready' || demoRef.current) return;
      const code = fromNativeCode(e.code);
      if (code === 'disconnected') endedAtComputer();
      else if (code === 'device') void confirmRemovalRef.current();
      else if (code === 'locked' || code === 'off' || code === 'starting') setConnection({ state: 'offline', code });
    });
    return () => sub.remove();
  }, [endedAtComputer]);

  // First look: is there a screen lock, a pairing?
  useEffect(() => {
    const s = AiosLink.status();
    setHostName(s.hostName);
    if (!s.deviceSecure) setPhase('no_screen_lock');
    else if (!s.paired) setPhase('unpaired');
    else setPhase('locked');
  }, []);

  // Away from the front the content is covered (appLock.ts). Back after five minutes, or with
  // the key already dropped by the native timer, the app locks before the cover goes; otherwise
  // it checks the link again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      // Counted only while content is open: the unlock sheet takes the app from the front too.
      backgroundAt.current = awaySince(state, backgroundAt.current, Date.now(), phaseRef.current === 'ready');
      if (state !== 'active') {
        setAppState(state);
        return;
      }
      const since = backgroundAt.current;
      backgroundAt.current = null;
      const unlockedNow = phaseRef.current !== 'ready' || demoRef.current || AiosLink.status().unlocked;
      if (phaseRef.current === 'ready' && lockOnReturn(since, Date.now(), unlockedNow)) {
        setLocking(true);
        setAppState(state);
        void lock().finally(() => setLocking(false));
      } else {
        setAppState(state);
        void checkConnection();
      }
      if (phaseRef.current === 'no_screen_lock' && AiosLink.status().deviceSecure) setPhase('unpaired');
    });
    return () => sub.remove();
  }, [lock, checkConnection]);

  // AIOS on the computer is starting: try again soon, not in RETRY_MS.
  useEffect(() => {
    if (phase !== 'ready' || connection.state !== 'offline' || connection.code !== 'starting') return;
    const timer = setTimeout(() => {
      if (AppState.currentState === 'active') void checkConnection();
    }, STARTING_RETRY_MS);
    return () => clearTimeout(timer);
  }, [phase, connection, checkConnection]);

  // Retry quietly while open and not connected (MOB-CONN-07), and on Wi-Fi changes. While
  // connected, failures of ordinary calls update the status line instead.
  useEffect(() => {
    if (phase !== 'ready') return;
    void checkConnection();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active' && connectionRef.current.state !== 'online') {
        void checkConnection();
      }
    }, RETRY_MS);
    const sub = AiosLink.addListener('onNetwork', () => void checkConnection());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [phase, checkConnection]);

  const value: Session = {
    phase,
    connection,
    hostName,
    unpairedReason,
    client,
    unlock,
    lock,
    paired,
    forget,
    checkConnection,
    epoch,
    demo,
    startDemo,
    endDemo,
    drafts: demo ? noDrafts : nativeDrafts,
    firstRun: firstRun && !demo,
    checkingRemoval,
    reconnect,
    dismissFirstRun,
    covered: showCover(appState, locking, phase === 'ready'),
  };
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
