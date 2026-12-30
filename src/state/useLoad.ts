import { useCallback, useEffect, useRef, useState } from 'react';
import { LinkFailure } from '../link/client';
import type { AnyErrorCode } from '../protocol/types';
import { closesView } from './conversationLogic';
import { useSession } from './session';

export interface Load<T> {
  data: T | null;
  error: AnyErrorCode | null;
  loading: boolean;
  reload(): void;
}

/** Loads once on mount and on reload(); the result stays in this screen's memory only. */
export function useLoad<T>(load: () => Promise<T>): Load<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<AnyErrorCode | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let live = true;
    setLoading(true);
    loadRef.current().then(
      (d) => {
        if (!live) return;
        setData(d);
        setError(null);
        setLoading(false);
      },
      (e: unknown) => {
        if (!live) return;
        const code = e instanceof LinkFailure ? e.code : 'internal';
        // Gone or no longer allowed: what was shown goes too (MOB-TPD-06). A lost link keeps it.
        if (closesView(code)) setData(null);
        setError(code);
        setLoading(false);
      },
    );
    return () => {
      live = false;
    };
  }, [tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);

  // MOB-CONN-07: a load that failed while the computer could not be reached is tried again by
  // itself when the link is back, instead of leaving the error on screen.
  const { connection } = useSession();
  const online = connection.state === 'online';
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current && error !== null && !closesView(error) && !loading) reload();
    wasOnline.current = online;
  }, [online, error, loading, reload]);

  return { data, error, loading, reload };
}
