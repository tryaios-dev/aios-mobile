// The top bar: a menu icon on the first screen (opens the side menu) or a back chevron, the title
// with the connection under it, and icon actions on the right. A slim strip follows when the
// connection matters (StatusLine.tsx).

import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNav } from '../nav';
import { IconButton } from './components';
import type { IconName } from './icons';
import { StatusPill, StatusStrip } from './StatusLine';
import { colors, font, space, weight } from './theme';

export function HeaderAction({ icon, label, onPress, hint }: { icon: IconName; label: string; onPress: () => void; hint?: string }) {
  return <IconButton icon={icon} label={label} hint={hint} onPress={onPress} />;
}

export function Header({
  title,
  actions,
  onCompose,
}: {
  title: string;
  actions?: ReactNode;
  /** Shows the new-conversation icon on the right. */
  onCompose?: () => void;
}) {
  const nav = useNav();
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.wrap}>
      <View
        style={[
          styles.bar,
          { paddingTop: insets.top + space.xs, paddingLeft: space.xs + insets.left, paddingRight: space.xs + insets.right },
        ]}
      >
        {nav.depth > 1 ? (
          <IconButton icon="chevronLeft" label="Back" onPress={nav.back} />
        ) : (
          <IconButton icon="menu" label="Open the menu" hint="Projects, search and settings" onPress={() => nav.openDrawer()} />
        )}
        <View style={styles.titleBox}>
          <Text
            selectable={false}
            accessibilityRole="header"
            accessibilityLabel={title}
            numberOfLines={1}
            ellipsizeMode="tail"
            style={styles.title}
          >
            {title}
          </Text>
          <StatusPill />
        </View>
        <View style={styles.actions}>
          {actions}
          {onCompose ? <IconButton icon="compose" label="New conversation" onPress={onCompose} /> : null}
        </View>
      </View>
      <StatusStrip />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: colors.paper, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  bar: {
    paddingBottom: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 56,
  },
  titleBox: { flex: 1, minWidth: 0, paddingHorizontal: space.xs, gap: 1 },
  title: { color: colors.ink, fontSize: font.subtitle, lineHeight: 24, fontWeight: weight.semibold },
  actions: { flexDirection: 'row', alignItems: 'center', flexShrink: 0 },
});
