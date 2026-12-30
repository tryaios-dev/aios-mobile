// Shown over everything while the app is not in front, and while it locks on return: plain paper
// and the AIOS mark, never content (MOB-PAIR-08, MOB-TPD-03).

import { StyleSheet, View } from 'react-native';
import { AppTile, Wordmark } from './Brand';
import { colors, space } from './theme';

export function PrivacyCover() {
  return (
    <View style={styles.cover} accessibilityLabel="AIOS" accessible>
      <AppTile size={64} />
      <View style={styles.gap} />
      <Wordmark large />
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    elevation: 1000,
  },
  gap: { height: space.l },
});
