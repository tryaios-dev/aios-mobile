// How much room a bottom bar (the composer, the end of a scrolling screen) must leave below it.
//
// The app draws edge to edge (Expo SDK 58): the window reaches under the navigation bar, and
// Android no longer shrinks the window for the keyboard ("adjustResize" has no effect then). So
// the app itself keeps its bottom bar above both. React Native reports the keyboard height
// without the navigation bar (IME inset minus system-bar inset, ReactRootView), and
// react-native-safe-area-context reports the navigation bar as the bottom inset.
//
// Some phones or launch modes may still shrink the window; then the screen got smaller by itself
// and that part must not be added twice. `shrunk` is how much the screen's own height went down
// while the keyboard is open.

export interface BottomInputs {
  /** Keyboard height from keyboardDidShow, 0 when hidden. Excludes the navigation bar. */
  keyboard: number;
  /** The bottom safe-area inset (navigation bar or gesture area). */
  inset: number;
  /** How much the screen's height went down since the keyboard opened (0 when edge to edge). */
  shrunk: number;
}

export function bottomPadding({ keyboard, inset, shrunk }: BottomInputs): number {
  const safe = Math.max(0, inset);
  if (keyboard <= 0) return safe;
  // From the bottom of the screen to the top of the keyboard, less what the system already took.
  return Math.max(0, keyboard + safe - Math.max(0, shrunk));
}
