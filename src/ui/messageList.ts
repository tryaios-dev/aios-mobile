// Pure rules behind the conversation's message list (ConversationScreen), kept apart so Jest can
// test them without React Native.

/** Within this distance of the end the list follows new text; further up it stays put. */
export const FOLLOW_END_DP = 120;

/** True while the person is at (or near) the end of the list: new text is then followed. */
export function isNearEnd(
  offsetY: number,
  visibleHeight: number,
  contentHeight: number,
  threshold: number = FOLLOW_END_DP,
): boolean {
  return offsetY + visibleHeight >= contentHeight - threshold;
}

/** The answers whose quoted passages are open, by message id: one more open, or closed again. */
export function togglePassages(open: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(open);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

/** Keeps only the ids still shown, so a closed or reloaded conversation keeps nothing it lost. */
export function keepShown(open: ReadonlySet<string>, shownIds: readonly string[]): ReadonlySet<string> {
  if (open.size === 0) return open;
  const shown = new Set(shownIds);
  let changed = false;
  const next = new Set<string>();
  for (const id of open) {
    if (shown.has(id)) next.add(id);
    else changed = true;
  }
  return changed ? next : open;
}

/** The list's key for a message: the host's id, never its place in the list (pages are added above). */
export function messageKey(m: { id: string }): string {
  return m.id;
}
