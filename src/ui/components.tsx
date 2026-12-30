// Small building blocks shared by the screens: calm paper backgrounds, ink text, the AIOS green as
// the one accent, soft radii and hairlines instead of heavy outlines. Text is never selectable
// (MOB-TPD-07): copying goes only through the copy button.

import { useEffect, useRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type TextProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, type IconName } from './icons';
import {
  classificationColors,
  classificationLabel,
  colors,
  font,
  radius,
  space,
  tones,
  weight,
  type Tone,
} from './theme';
import { useBottomInset } from './useBottomInset';

export function Body(props: TextProps & { muted?: boolean }) {
  const { muted, style, ...rest } = props;
  return <Text {...rest} selectable={false} style={[styles.body, muted && styles.muted, style]} />;
}

/** A section heading. */
export function Title({ children }: { children: ReactNode }) {
  return (
    <Text selectable={false} accessibilityRole="header" style={styles.title}>
      {children}
    </Text>
  );
}

/** A small muted section label, in sentence case ("Conversations"). */
export function Label({ children, header = true }: { children: string; header?: boolean }) {
  return (
    <Text selectable={false} accessibilityRole={header ? 'header' : undefined} style={styles.label}>
      {children}
    </Text>
  );
}

/**
 * A screen's body. The bottom keeps clear of the navigation bar and of the keyboard, so the last
 * button can always be scrolled into view (see bottomInset.ts).
 */
export function Screen({
  children,
  scroll = true,
  onRefresh,
  refreshing = false,
  top = false,
  centered = false,
}: {
  children: ReactNode;
  scroll?: boolean;
  /** For screens without a Header: keep clear of the status bar too. */
  top?: boolean;
  /** Pull down to load again. */
  onRefresh?: () => void;
  refreshing?: boolean;
  /** The content sits in the middle of the screen (lock, no screen lock). */
  centered?: boolean;
}) {
  const { bottom, onLayout } = useBottomInset();
  const pad = { paddingBottom: space.xl + bottom };
  return (
    <SafeAreaView style={styles.screen} edges={top ? ['top', 'left', 'right'] : ['left', 'right']} onLayout={onLayout}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, centered && styles.centered, pad]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.green]} />
            ) : undefined
          }
        >
          <View style={styles.column}>{children}</View>
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill, pad]}>
          <View style={[styles.column, styles.fill]}>{children}</View>
        </View>
      )}
    </SafeAreaView>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'ghost' | 'link';

export function Button(props: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  disabled?: boolean;
  busy?: boolean;
  hint?: string;
  icon?: IconName;
}) {
  const { label, onPress, kind = 'primary', disabled = false, busy = false, hint, icon } = props;
  const off = disabled || busy;
  const textColor =
    kind === 'primary' ? (off ? colors.ink50 : colors.white) : kind === 'danger' ? colors.deny : kind === 'secondary' ? colors.ink : kind === 'ghost' ? colors.inkSoft : colors.green;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[kind],
        off && (kind === 'primary' ? styles.primaryOff : styles.disabled),
        pressed && styles[`${kind}Pressed`],
      ]}
    >
      <View style={styles.busyRow}>
        {/* Never a spinner alone (MOB-CONN-07): the label stays beside it. */}
        {busy ? <ActivityIndicator color={kind === 'primary' ? colors.ink50 : colors.green} size="small" /> : null}
        {!busy && icon ? <Icon name={icon} size={20} color={textColor} /> : null}
        <Text selectable={false} style={[styles.buttonText, { color: textColor }]}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

/** A round icon-only button: at least 44 dp, with its label for screen readers. */
export function IconButton(props: {
  icon: IconName;
  label: string;
  onPress: () => void;
  hint?: string;
  color?: string;
  size?: number;
  disabled?: boolean;
}) {
  const { icon, label, onPress, hint, color = colors.ink, size = 24, disabled = false } = props;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.iconButton, pressed && styles.iconButtonPressed, disabled && styles.disabled]}
    >
      <Icon name={icon} size={size} color={color} />
    </Pressable>
  );
}

/**
 * A small chip. Without a tone it is a classification chip, coloured and worded like the
 * desktop's ClassChip (`restricted` reads Sensitive); with a tone it is a plain badge.
 */
export function Badge({ label, a11yPrefix = 'Classification', tone }: { label: string; a11yPrefix?: string; tone?: Tone }) {
  const c = tone ? { ...tones[tone], border: 'transparent' } : classificationColors(label);
  const shown = tone ? label : classificationLabel(label);
  return (
    <View
      accessible
      accessibilityLabel={`${a11yPrefix}: ${shown}`}
      style={[styles.badge, { backgroundColor: c.bg, borderColor: c.border }]}
    >
      <Text selectable={false} numberOfLines={1} style={[styles.badgeText, { color: c.fg }]}>
        {shown}
      </Text>
    </View>
  );
}

export function Notice({ title, detail, tone = 'info' }: { title: string; detail?: string; tone?: 'info' | 'error' }) {
  const error = tone === 'error';
  return (
    <View accessible accessibilityRole={error ? 'alert' : 'summary'} style={[styles.notice, error && styles.noticeError]}>
      <View style={styles.noticeIcon}>
        <Icon name={error ? 'alert' : 'shield'} size={20} color={error ? colors.deny : colors.green} />
      </View>
      <View style={styles.noticeBody}>
        <Text selectable={false} style={styles.noticeTitle}>
          {title}
        </Text>
        {detail ? <Body style={styles.noticeDetail}>{detail}</Body> : null}
      </View>
    </View>
  );
}

/** A tappable row in a list: a leading mark, the content, and a chevron that says it opens. */
export function Row(props: { onPress: () => void; label: string; children: ReactNode; leading?: ReactNode }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.label}
      onPress={props.onPress}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      {props.leading}
      <View style={styles.rowBody}>{props.children}</View>
      <Icon name="chevronRight" size={20} color={colors.lineControl} />
    </Pressable>
  );
}

/** The icon at the start of a row: a folder for a project, a bubble for a conversation. */
export function RowIcon({ name, tint = 'green' }: { name: IconName; tint?: 'green' | 'neutral' }) {
  return (
    <View
      style={[styles.rowIcon, tint === 'neutral' && styles.rowIconNeutral]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Icon name={name} size={20} color={tint === 'green' ? colors.green : colors.inkSoft} />
    </View>
  );
}

/** A centred icon in a soft round tile, for empty, error and locked views. */
export function HeroIcon({ name, tone = 'green' }: { name: IconName; tone?: 'green' | 'deny' }) {
  return (
    <View
      style={[styles.hero, tone === 'deny' && styles.heroDeny]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <Icon name={name} size={28} color={tone === 'deny' ? colors.deny : colors.green} />
    </View>
  );
}

/** What a list says when it has nothing in it: an icon, a title, a line of help and maybe an action. */
export function EmptyState({
  title,
  detail,
  mark,
  icon = 'chat',
  action,
  tone = 'green',
  alert = false,
}: {
  title: string;
  detail?: string;
  mark?: ReactNode;
  icon?: IconName;
  action?: { label: string; onPress: () => void; icon?: IconName; kind?: ButtonKind };
  tone?: 'green' | 'deny';
  /** An error: read out at once by screen readers. */
  alert?: boolean;
}) {
  return (
    <View style={styles.empty}>
      <View
        accessible
        accessibilityRole={alert ? 'alert' : undefined}
        accessibilityLabel={detail ? `${title}. ${detail}` : title}
        style={styles.emptyText}
      >
        {mark ?? <HeroIcon name={icon} tone={tone} />}
        <Text selectable={false} style={styles.emptyTitle}>
          {title}
        </Text>
        {detail ? <Body style={styles.emptyDetail}>{detail}</Body> : null}
      </View>
      {action ? (
        <View style={styles.emptyAction}>
          <Button kind={action.kind} label={action.label} icon={action.icon} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <View style={styles.loading} accessible accessibilityLabel={label}>
      <ActivityIndicator color={colors.green} />
      <Body muted style={styles.loadingText}>
        {label}
      </Body>
    </View>
  );
}

/** Placeholder rows while a list loads, with its label for screen readers and in small text. */
export function SkeletonList({ label, rows = 3 }: { label: string; rows?: number }) {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View accessible accessibilityLabel={label} style={styles.skeletons}>
      {Array.from({ length: rows }, (_, i) => (
        <Animated.View key={i} style={[styles.row, styles.skeletonRow, { opacity: pulse }]}>
          <View style={[styles.rowIcon, styles.skeletonBlock]} />
          <View style={styles.rowBody}>
            <View style={[styles.skeletonLine, { width: `${70 - i * 12}%` }]} />
            <View style={[styles.skeletonLine, styles.skeletonShort]} />
          </View>
        </Animated.View>
      ))}
      <Body muted style={styles.loadingText}>
        {label}
      </Body>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  content: { paddingHorizontal: space.l, paddingTop: space.l, gap: space.m, flexGrow: 1 },
  centered: { justifyContent: 'center' },
  /** Keeps lines readable on tablets and in landscape. */
  column: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: space.m },
  fill: { flex: 1 },
  body: { fontSize: font.body, color: colors.ink, lineHeight: 24, fontWeight: weight.regular },
  muted: { color: colors.inkSoft },
  title: {
    fontSize: font.title,
    lineHeight: 28,
    fontWeight: weight.semibold,
    color: colors.ink,
    marginTop: space.s,
  },
  label: {
    fontSize: font.small,
    fontWeight: weight.medium,
    color: colors.ink50,
    paddingTop: space.s,
    paddingHorizontal: space.xs,
  },
  button: {
    minHeight: 48,
    paddingHorizontal: space.l,
    paddingVertical: space.s,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  primary: { backgroundColor: colors.green, borderColor: colors.green },
  primaryPressed: { backgroundColor: colors.greenDark, borderColor: colors.greenDark },
  primaryOff: { backgroundColor: colors.paperSunk, borderColor: colors.paperSunk },
  secondary: { backgroundColor: colors.white, borderColor: colors.line },
  secondaryPressed: { backgroundColor: colors.paperDeep },
  danger: { backgroundColor: colors.white, borderColor: '#E3C3BB' },
  dangerPressed: { backgroundColor: colors.denySoft },
  ghost: { backgroundColor: 'transparent', minHeight: 44, paddingHorizontal: space.s },
  ghostPressed: { backgroundColor: colors.paperSunk },
  link: { backgroundColor: 'transparent', minHeight: 44, paddingHorizontal: space.s },
  linkPressed: { backgroundColor: colors.greenWash },
  disabled: { opacity: 0.45 },
  buttonText: { fontSize: font.body, fontWeight: weight.semibold, textAlign: 'center', flexShrink: 1 },
  busyRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, maxWidth: '100%' },
  iconButton: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonPressed: { backgroundColor: colors.paperSunk },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1,
    maxWidth: '100%',
  },
  badgeText: { fontSize: 11, lineHeight: 16, fontWeight: weight.medium, letterSpacing: 0.2 },
  notice: {
    flexDirection: 'row',
    gap: space.m,
    backgroundColor: colors.greenWash,
    borderRadius: radius.xl,
    padding: space.l,
  },
  noticeError: { backgroundColor: colors.denySoft },
  noticeIcon: { paddingTop: 2 },
  noticeBody: { flex: 1, gap: space.xs },
  noticeTitle: { fontSize: font.body, lineHeight: 22, fontWeight: weight.semibold, color: colors.ink },
  noticeDetail: { color: colors.inkSoft, fontSize: 14, lineHeight: 20 },
  row: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    paddingHorizontal: space.m,
    paddingVertical: space.m,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    minHeight: 64,
  },
  rowPressed: { backgroundColor: colors.greenWash },
  rowBody: { flex: 1, minWidth: 0, gap: space.xs },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    backgroundColor: colors.greenWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconNeutral: { backgroundColor: colors.paperDeep },
  hero: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.greenSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.s,
  },
  heroDeny: { backgroundColor: colors.denyTint },
  empty: { alignItems: 'center', paddingVertical: space.xxl, paddingHorizontal: space.l, gap: space.l },
  emptyText: { alignItems: 'center', gap: space.s },
  emptyTitle: {
    fontSize: font.subtitle,
    lineHeight: 26,
    fontWeight: weight.semibold,
    color: colors.ink,
    textAlign: 'center',
  },
  emptyDetail: { color: colors.inkSoft, textAlign: 'center', fontSize: 15, lineHeight: 22, maxWidth: 360 },
  emptyAction: { alignSelf: 'stretch', alignItems: 'center', minWidth: 200 },
  loading: { padding: space.xl, alignItems: 'center', gap: space.s },
  loadingText: { fontSize: font.small, lineHeight: 18, textAlign: 'center' },
  skeletons: { gap: space.s },
  skeletonRow: { borderColor: colors.lineSoft },
  skeletonBlock: { backgroundColor: colors.paperDeep },
  skeletonLine: { height: 12, borderRadius: 6, backgroundColor: colors.paperDeep },
  skeletonShort: { width: '35%' },
});
