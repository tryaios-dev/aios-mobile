// What the hardware Back button does, and where "New conversation" in the side menu goes. Pure,
// so it is unit-tested; nav.tsx and Drawer.tsx only apply the answer.

import type { Project } from '../protocol/types';

export type BackAction = 'close_drawer' | 'pop' | 'exit';

/** Back closes the side menu first, then goes one screen back; on the first screen it leaves. */
export function backAction(drawerOpen: boolean, depth: number): BackAction {
  if (drawerOpen) return 'close_drawer';
  if (depth > 1) return 'pop';
  return 'exit';
}

/**
 * The project a new conversation from the side menu belongs to: the one open now, else the only
 * one this phone may use. Null means the person is asked to choose a project first.
 */
export function newConversationProject(current: Project | null, projects: readonly Project[]): Project | null {
  if (current) return current;
  return projects.length === 1 ? (projects[0] ?? null) : null;
}
