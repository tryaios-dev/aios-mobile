// A small stack navigator: enough for six screens, with the hardware Back button, and the side
// menu's open state (Back closes the menu first: ui/navLogic.ts).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler } from 'react-native';
import type { Project } from './protocol/types';
import { backAction } from './ui/navLogic';

export type Route =
  | { name: 'projects' }
  | { name: 'conversations'; project: Project }
  | { name: 'conversation'; conversationId: string; project: Project | null }
  /** `project` null: the new conversation screen asks which project first. */
  | { name: 'new'; project: Project | null }
  | { name: 'search' }
  | { name: 'settings' };

interface Nav {
  route: Route;
  depth: number;
  push(r: Route): void;
  replace(r: Route): void;
  back(): void;
  /** From the side menu: the first screen, then `routes` on top of it. */
  root(...routes: Route[]): void;
  drawerOpen: boolean;
  openDrawer(): void;
  closeDrawer(): void;
}

const NavContext = createContext<Nav | null>(null);

export function useNav(): Nav {
  const n = useContext(NavContext);
  if (n === null) throw new Error('useNav outside NavProvider');
  return n;
}

const FIRST: Route = { name: 'projects' };

export function NavProvider({ children }: { children: ReactNode }) {
  const [stack, setStack] = useState<Route[]>([FIRST]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const push = useCallback((r: Route) => setStack((s) => [...s, r]), []);
  const replace = useCallback((r: Route) => setStack((s) => [...s.slice(0, -1), r]), []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const root = useCallback((...routes: Route[]) => setStack([FIRST, ...routes.filter((r) => r.name !== 'projects')]), []);
  const openDrawer = useCallback(() => setDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  const state = useRef({ drawerOpen, depth: stack.length });
  state.current = { drawerOpen, depth: stack.length };
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      switch (backAction(state.current.drawerOpen, state.current.depth)) {
        case 'close_drawer':
          setDrawerOpen(false);
          return true;
        case 'pop':
          back();
          return true;
        case 'exit':
          return false;
      }
    });
    return () => sub.remove();
  }, [back]);

  const route = stack[stack.length - 1] ?? FIRST;
  const value = useMemo(
    () => ({ route, depth: stack.length, push, replace, back, root, drawerOpen, openDrawer, closeDrawer }),
    [route, stack.length, push, replace, back, root, drawerOpen, openDrawer, closeDrawer],
  );
  return <NavContext.Provider value={value}>{children}</NavContext.Provider>;
}
