// The connection, said compactly (MOB-CONN-07): a small dot and words under the screen title
// while all is well ("On this network · host", "Connecting…"), and a slim one-line strip under
// the header when it matters (not connected, the demo). The strip opens to the likely reasons.

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AiosLink } from '../../modules/aios-link';
import { errorText, offlineReasons } from '../protocol/errors';
import { parsePath, pathLabel } from '../protocol/path';
import { useSession } from '../state/session';
import { Body } from './components';
import { Icon } from './icons';
import { colors, font, radius, space, weight } from './theme';

/** How the link runs now and whether the computer has remote access on; a failed native read
 * only falls back to the plain words. */
function linkFacts(): { path: ReturnType<typeof parsePath>; remote: boolean } {
  try {
    return { path: parsePath(AiosLink.path()), remote: AiosLink.status().remote === true };
  } catch {
    return { path: null, remote: false };
  }
}

function Dot({ color }: { color: string }) {
  return <View style={[styles.dot, { backgroundColor: color }]} />;
}

/**
 * The compact status. In the header (`always` false) it shows only while connected or
 * connecting, as the strip says the rest; in the side menu (`always`) it shows every state.
 */
export function StatusPill({ always = false }: { always?: boolean }) {
  const { connection, demo } = useSession();
  if (demo) {
    if (!always) return null;
    return (
      <View style={styles.pill} accessible accessibilityRole="text" accessibilityLabel="Demo. Sample data. Nothing is sent anywhere.">
        <Dot color={colors.brass} />
        <Text selectable={false} numberOfLines={1} style={styles.pillText}>
          Demo · sample data
        </Text>
      </View>
    );
  }
  if (connection.state === 'online') {
    // MOB-CONN-04: the path is shown; connected but not yet reported reads as on this network.
    const label = pathLabel(linkFacts().path ?? 'local');
    return (
      <View style={styles.pill} accessible accessibilityRole="text" accessibilityLabel={`${label}, connected to ${connection.hostName}`}>
        <Dot color={colors.green} />
        <Text selectable={false} numberOfLines={1} style={styles.pillText}>
          {label} · {connection.hostName}
        </Text>
      </View>
    );
  }
  if (connection.state === 'unknown') {
    return (
      <View style={styles.pill} accessible accessibilityLabel="Connecting to the computer">
        <Dot color={colors.lineControl} />
        <Text selectable={false} numberOfLines={1} style={styles.pillText}>
          Connecting…
        </Text>
      </View>
    );
  }
  if (!always) return null;
  const t = errorText(connection.code);
  return (
    <View style={styles.pill} accessible accessibilityRole="text" accessibilityLabel={`Not connected. ${t.title}`}>
      <Dot color={colors.danger} />
      <Text selectable={false} numberOfLines={1} style={styles.pillText}>
        Not connected · {t.title}
      </Text>
    </View>
  );
}

/** The slim strip under the header: the demo, or not connected (tap for the reasons). */
export function StatusStrip() {
  const { connection, checkConnection, demo } = useSession();
  const [open, setOpen] = useState(false);

  if (demo) {
    // Every demo screen says it is a demo (MOB-ONB-04).
    return (
      <View style={[styles.strip, styles.demo]} accessible accessibilityRole="text"
        accessibilityLabel="Demo. Sample data. Nothing is sent anywhere.">
        <Dot color={colors.brass} />
        <Text selectable={false} numberOfLines={1} style={styles.stripText}>
          Demo · sample data, nothing is sent anywhere
        </Text>
      </View>
    );
  }
  if (connection.state !== 'offline') return null;

  const t = errorText(connection.code);
  // MOB-CONN-07, MOB-AVL-02: the one reason when the computer said it, else the likely ones.
  const { guessed, reasons } = offlineReasons(connection.code, linkFacts().remote);
  return (
    <View style={[styles.offline]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Not connected. ${t.title}`}
        accessibilityHint={open ? 'Hides the reasons' : 'Shows the likely reasons'}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={({ pressed }) => [styles.strip, styles.stripButton, pressed && styles.stripPressed]}
      >
        <Dot color={colors.danger} />
        <Text selectable={false} numberOfLines={1} style={styles.stripText}>
          Not connected · {t.title}
        </Text>
        <View style={open ? styles.chevronOpen : undefined}>
          <Icon name="chevronDown" size={16} color={colors.inkSoft} />
        </View>
      </Pressable>
      {open ? (
        <View style={styles.reasons}>
          {guessed ? <Body muted style={styles.reason}>The computer cannot be reached. Likely reasons:</Body> : null}
          {reasons.map((r) => (
            <Body key={r} muted style={styles.reason}>
              • {r}
            </Body>
          ))}
          <Body muted style={styles.reason}>The app tries again by itself while it is open.</Body>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Try now"
            onPress={() => void checkConnection()}
            style={({ pressed }) => [styles.retryButton, pressed && styles.retryPressed]}
          >
            <Icon name="retry" size={18} color={colors.green} />
            <Text selectable={false} style={styles.retry}>
              Try now
            </Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  pillText: { fontSize: 12, lineHeight: 16, color: colors.inkSoft, flexShrink: 1 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingHorizontal: space.l,
    paddingVertical: 6,
  },
  // The strip is a button (it shows the reasons): at least 44 dp tall.
  stripButton: { minHeight: 44 },
  stripPressed: { backgroundColor: colors.denyTint },
  stripText: { fontSize: font.small, lineHeight: 18, color: colors.ink, fontWeight: weight.medium, flex: 1 },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  demo: { backgroundColor: colors.brassSoft },
  offline: { backgroundColor: colors.denySoft },
  reasons: { gap: space.xs, paddingHorizontal: space.l, paddingBottom: space.m },
  reason: { fontSize: 14, lineHeight: 20 },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: space.l,
    marginTop: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.white,
  },
  retryPressed: { backgroundColor: colors.paperDeep },
  retry: { color: colors.green, fontSize: 15, fontWeight: weight.semibold },
});
