// Shown while the app is locked: no content at all (MOB-PAIR-08).

import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, Text, View } from 'react-native';
import { errorText } from '../protocol/errors';
import type { AnyErrorCode } from '../protocol/types';
import { isAway } from '../state/appLock';
import { useSession } from '../state/session';
import { Body, Button, Notice, Screen } from '../ui/components';
import { AppTile } from '../ui/Brand';
import { colors, font, space, weight } from '../ui/theme';

export function LockScreen() {
  const { unlock } = useSession();
  const [error, setError] = useState<AnyErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);

  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  /** One unlock sheet at a time: a second tap while it is up would cancel the first. */
  const unlocking = useRef(false);

  const go = useCallback(async () => {
    if (unlocking.current) return;
    unlocking.current = true;
    setBusy(true);
    setError(null);
    try {
      const code = await unlock();
      if (!mounted.current) return;
      if (code) setError(code);
    } finally {
      unlocking.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [unlock]);

  // Ask once on its own when the lock screen appears, but only in front: locked in the
  // background (the key dropped while away), the sheet is asked for on return. Only once: the
  // sheet itself takes the app from the front, and asking on every return would loop.
  useEffect(() => {
    if (asked.current) return;
    // 'unknown' (before React Native knows, at start) counts as in front.
    if (!isAway(AppState.currentState ?? 'active')) {
      asked.current = true;
      void go();
      return;
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || asked.current) return;
      asked.current = true;
      sub.remove();
      void go();
    });
    return () => sub.remove();
  }, [go]);

  return (
    <Screen top centered>
      <View style={styles.hero}>
        <AppTile size={72} />
        <Text selectable={false} accessibilityRole="header" style={styles.brand}>
          AIOS is locked
        </Text>
        <Body muted style={styles.center}>Confirm it is you to open AIOS.</Body>
      </View>
      {error && error !== 'auth_required' ? <Notice tone="error" {...errorText(error)} /> : null}
      <Button label="Unlock" icon="lock" busy={busy} onPress={() => void go()} />
    </Screen>
  );
}

export function NoScreenLock() {
  const { startDemo } = useSession();
  return (
    <Screen top centered>
      <View style={styles.hero}>
        <AppTile size={72} />
        <Text selectable={false} accessibilityRole="header" style={styles.brand}>
          Set a screen lock first
        </Text>
        <Body style={styles.center}>
          AIOS needs this phone to have a screen lock (a PIN, pattern or password), and works best with a
          fingerprint or face. A phone with no screen lock cannot pair.
        </Body>
        <Body muted style={styles.center}>Set it in the phone settings, then come back to this app.</Body>
      </View>
      <Button kind="secondary" icon="settings" label="Open phone settings" onPress={() => void Linking.openSettings().catch(() => {})} />
      <Button kind="link" label="Open the demo instead" onPress={startDemo} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.m, paddingBottom: space.l },
  brand: { fontSize: font.big, lineHeight: 32, fontWeight: weight.semibold, color: colors.ink, textAlign: 'center', marginTop: space.s },
  center: { textAlign: 'center' },
});
