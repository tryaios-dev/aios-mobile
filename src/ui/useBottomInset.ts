import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { bottomPadding } from './bottomInset';

/**
 * The padding a screen's bottom bar needs so the navigation bar and the keyboard never cover it.
 * Put `onLayout` on the screen's outer view (the one that fills the window).
 */
export function useBottomInset(): { bottom: number; keyboardOpen: boolean; onLayout: (e: LayoutChangeEvent) => void } {
  const insets = useSafeAreaInsets();
  const [keyboard, setKeyboard] = useState(0);
  const [height, setHeight] = useState(0);
  const base = useRef(0);
  const width = useRef(0);
  const keyboardRef = useRef(0);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (e) => {
      const h = Math.max(0, e.endCoordinates?.height ?? 0);
      keyboardRef.current = h;
      setKeyboard(h);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      keyboardRef.current = 0;
      setKeyboard(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { height: h, width: w } = e.nativeEvent.layout;
    // The full height: learnt again after a rotation, otherwise the largest seen with the
    // keyboard closed (the window may shrink a moment before keyboardDidShow arrives).
    if (w !== width.current) {
      width.current = w;
      base.current = h;
    } else if (keyboardRef.current === 0) {
      base.current = Math.max(base.current, h);
    }
    setHeight(h);
  }, []);

  const shrunk = keyboard > 0 && base.current > 0 ? base.current - height : 0;
  return { bottom: bottomPadding({ keyboard, inset: insets.bottom, shrunk }), keyboardOpen: keyboard > 0, onLayout };
}
