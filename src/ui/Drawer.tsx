// The side menu: slides in from the left over the screen. New conversation, Search, the projects
// (each opens, or unfolds to its latest conversations), Settings and the connection. The lists
// are loaded only while it is open, and kept in its memory only (nothing is stored).

import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNav, type Route } from '../nav';
import type { Project } from '../protocol/types';
import { useSession } from '../state/session';
import { useLoad } from '../state/useLoad';
import { Wordmark } from './Brand';
import { Badge, Body, Button, IconButton } from './components';
import { Icon, type IconName } from './icons';
import { newConversationProject } from './navLogic';
import { StatusPill } from './StatusLine';
import { colors, font, radius, space, weight } from './theme';

const DURATION = 240;

function currentProject(r: Route): Project | null {
  switch (r.name) {
    case 'conversations':
    case 'new':
      return r.project;
    case 'conversation':
      return r.project;
    default:
      return null;
  }
}

export function Drawer() {
  const nav = useNav();
  const { width } = useWindowDimensions();
  const panel = Math.min(320, Math.round(width * 0.84));
  const x = useRef(new Animated.Value(-panel)).current;
  const [shown, setShown] = useState(nav.drawerOpen);

  useEffect(() => {
    if (nav.drawerOpen) setShown(true);
    Animated.timing(x, {
      toValue: nav.drawerOpen ? 0 : -panel,
      duration: DURATION,
      easing: nav.drawerOpen ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished && !nav.drawerOpen) setShown(false);
    });
  }, [nav.drawerOpen, panel, x]);

  if (!shown) return null;
  const backdrop = x.interpolate({ inputRange: [-panel, 0], outputRange: [0, 1], extrapolate: 'clamp' });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={nav.drawerOpen ? 'auto' : 'none'}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, { opacity: backdrop }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={nav.closeDrawer}
          accessibilityRole="button"
          accessibilityLabel="Close the menu"
        />
      </Animated.View>
      <Animated.View
        style={[styles.panel, { width: panel, transform: [{ translateX: x }] }]}
        accessibilityViewIsModal
      >
        <DrawerContent />
      </Animated.View>
    </View>
  );
}

function DrawerContent() {
  const nav = useNav();
  const { client } = useSession();
  const insets = useSafeAreaInsets();
  const load = useLoad(() => client.call('projects', {}));
  const projects = load.data?.projects ?? [];
  const [open, setOpen] = useState<string | null>(null);

  const go = (...routes: Route[]) => {
    nav.closeDrawer();
    nav.root(...routes);
  };
  // Straight to the new conversation screen; it asks for the project when none is known.
  const onNew = () => {
    const p = newConversationProject(currentProject(nav.route), projects);
    if (p) go({ name: 'conversations', project: p }, { name: 'new', project: p });
    else go({ name: 'new', project: null });
  };

  return (
    <View style={[styles.content, { paddingTop: insets.top + space.s, paddingBottom: insets.bottom + space.s }]}>
      <View style={styles.top}>
        <View style={styles.brand}>
          <Wordmark />
        </View>
        <IconButton icon="close" label="Close the menu" onPress={nav.closeDrawer} color={colors.inkSoft} />
      </View>
      <View style={styles.section}>
        <Button label="New conversation" icon="compose" onPress={onNew} />
        <MenuItem icon="home" label="Home" onPress={() => go({ name: 'projects' })} active={nav.route.name === 'projects'} />
        <MenuItem icon="search" label="Search" onPress={() => go({ name: 'search' })} active={nav.route.name === 'search'} />
      </View>
      <Text selectable={false} accessibilityRole="header" style={styles.label}>
        Projects
      </Text>
      <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
        {load.loading && load.data === null ? <Body muted style={styles.small}>Loading projects</Body> : null}
        {load.error ? (
          <View style={styles.small}>
            <Body muted style={styles.small}>The projects could not be loaded.</Body>
            <Button kind="link" label="Try again" onPress={load.reload} />
          </View>
        ) : null}
        {load.data && projects.length === 0 ? (
          <Body muted style={styles.small}>No projects are shared with this phone yet.</Body>
        ) : null}
        {projects.map((p) => {
          const expanded = open === p.id;
          const current = currentProject(nav.route)?.id === p.id;
          return (
            <View key={p.id}>
              <View style={styles.projectRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${p.name}, ${p.classification}`}
                  onPress={() => go({ name: 'conversations', project: p })}
                  style={({ pressed }) => [styles.item, styles.flex, current && styles.itemActive, pressed && styles.itemPressed]}
                >
                  <Icon name="folder" size={20} color={current ? colors.green : colors.inkSoft} />
                  <Text selectable={false} numberOfLines={1} style={[styles.itemText, current && styles.itemTextActive]}>
                    {p.name}
                  </Text>
                  <Badge label={p.classification} />
                </Pressable>
                <View style={expanded ? styles.turned : undefined}>
                  <IconButton
                    icon="chevronDown"
                    size={18}
                    color={colors.inkSoft}
                    label={expanded ? `Hide the conversations of ${p.name}` : `Show the conversations of ${p.name}`}
                    onPress={() => setOpen(expanded ? null : p.id)}
                  />
                </View>
              </View>
              {expanded ? <ProjectConversations project={p} onOpen={go} /> : null}
            </View>
          );
        })}
      </ScrollView>
      <View style={styles.bottom}>
        <MenuItem icon="settings" label="Settings" onPress={() => go({ name: 'settings' })} active={nav.route.name === 'settings'} />
        <View style={styles.status}>
          <StatusPill always />
        </View>
      </View>
    </View>
  );
}

function ProjectConversations({ project, onOpen }: { project: Project; onOpen: (...r: Route[]) => void }) {
  const { client } = useSession();
  const load = useLoad(() => client.call('conversations', { project_id: project.id }));
  const list = load.data?.conversations ?? [];
  return (
    <View style={styles.sub}>
      {load.loading && load.data === null ? <Body muted style={styles.small}>Loading conversations</Body> : null}
      {load.error ? <Body muted style={styles.small}>The conversations could not be loaded.</Body> : null}
      {load.data && list.length === 0 ? <Body muted style={styles.small}>No conversations yet</Body> : null}
      {list.slice(0, 8).map((c) => (
        <Pressable
          key={c.id}
          accessibilityRole="button"
          accessibilityLabel={`Open ${c.title || 'Untitled'}`}
          onPress={() =>
            onOpen({ name: 'conversations', project }, { name: 'conversation', conversationId: c.id, project })
          }
          style={({ pressed }) => [styles.item, styles.subItem, pressed && styles.itemPressed]}
        >
          <Icon name="chat" size={18} color={colors.ink50} />
          <Text selectable={false} numberOfLines={1} style={styles.subText}>
            {c.title || 'Untitled'}
          </Text>
        </Pressable>
      ))}
      {list.length > 8 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`All conversations in ${project.name}`}
          onPress={() => onOpen({ name: 'conversations', project })}
          style={({ pressed }) => [styles.item, styles.subItem, pressed && styles.itemPressed]}
        >
          <Text selectable={false} style={styles.more}>
            All conversations
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function MenuItem({ icon, label, onPress, active }: { icon: IconName; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active === true }}
      onPress={onPress}
      style={({ pressed }) => [styles.item, active && styles.itemActive, pressed && styles.itemPressed]}
    >
      <Icon name={icon} size={20} color={active ? colors.green : colors.inkSoft} />
      <Text selectable={false} style={[styles.itemText, active && styles.itemTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(22, 33, 27, 0.32)' },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.paperRaised,
    borderTopRightRadius: radius.xxl,
    borderBottomRightRadius: radius.xxl,
    shadowColor: colors.ink,
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 4, height: 0 },
    elevation: 12,
    overflow: 'hidden',
  },
  content: { flex: 1, paddingHorizontal: space.m },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: space.s, minHeight: 48 },
  brand: { minHeight: 44, justifyContent: 'center' },
  section: { gap: space.xs, paddingTop: space.m },
  label: { fontSize: font.small, fontWeight: weight.medium, color: colors.ink50, paddingHorizontal: space.s, paddingTop: space.l, paddingBottom: space.xs },
  list: { flex: 1 },
  listContent: { gap: 2, paddingBottom: space.m },
  projectRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  turned: { transform: [{ rotate: '180deg' }] },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.m,
    minHeight: 44,
    paddingHorizontal: space.s + 2,
    borderRadius: radius.lg,
  },
  itemActive: { backgroundColor: colors.greenSoft },
  itemPressed: { backgroundColor: colors.paperSunk },
  itemText: { flex: 1, fontSize: 15, color: colors.ink, fontWeight: weight.regular },
  itemTextActive: { color: colors.greenDark, fontWeight: weight.medium },
  sub: { paddingLeft: space.xl, gap: 2, paddingBottom: space.xs },
  subItem: { minHeight: 44 },
  subText: { flex: 1, fontSize: 14, color: colors.inkSoft },
  more: { fontSize: 14, color: colors.green, fontWeight: weight.medium },
  small: { fontSize: 14, lineHeight: 20, paddingHorizontal: space.s, paddingVertical: space.xs },
  bottom: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: space.s,
    gap: space.xs,
  },
  status: { paddingHorizontal: space.s + 2, minHeight: 32, justifyContent: 'center' },
});
