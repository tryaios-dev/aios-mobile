// The AIOS logo, as the desktop shows it: the Soft Square wordmark (Sidebar, Welcome) and the
// white A on a green tile (the app icon). PNGs rendered from apps/ui/src/assets/brand at
// @1x/@2x/@3x, since the app has no SVG renderer.

import { Image, StyleSheet, View } from 'react-native';
import { colors, radius } from './theme';

const WORDMARK = require('../../assets/aios-wordmark.png');
const WORDMARK_LARGE = require('../../assets/aios-wordmark-large.png');
const MARK_WHITE = require('../../assets/aios-mark-white.png');

/** The AIOS wordmark in brand green. `large` is 32 dp tall, otherwise 18 dp. */
export function Wordmark({ large = false }: { large?: boolean }) {
  return (
    <Image
      source={large ? WORDMARK_LARGE : WORDMARK}
      accessible
      accessibilityRole="image"
      accessibilityLabel="AIOS"
      style={large ? styles.wordmarkLarge : styles.wordmark}
      resizeMode="contain"
    />
  );
}

/** The app icon: a white A on a rounded green tile. Decorative: the screen names AIOS in words. */
export function AppTile({ size = 56 }: { size?: number }) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.26) }]}
    >
      <Image source={MARK_WHITE} style={{ width: size * 0.5, height: size * 0.425 }} resizeMode="contain" />
    </View>
  );
}

const styles = StyleSheet.create({
  wordmark: { width: 67, height: 18 },
  wordmarkLarge: { width: 119, height: 32 },
  tile: {
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.xl,
    shadowColor: colors.ink,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
});
