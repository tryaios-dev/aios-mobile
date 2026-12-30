import { StyleSheet, View } from 'react-native';
import { useNav } from '../nav';
import type { Project } from '../protocol/types';
import { heldBackNote } from '../state/conversationLogic';
import { useSession } from '../state/session';
import { useLoad } from '../state/useLoad';
import { Badge, Body, Button, EmptyState, Label, Notice, Row, RowIcon, Screen, SkeletonList, styles as ui } from '../ui/components';
import { relativeTime } from '../ui/relativeTime';
import { colors, weight } from '../ui/theme';
import { Header } from '../ui/Header';
import { ErrorView } from './ErrorView';

export { heldBackNote };

const when = (iso: string): string => relativeTime(iso);

export function ConversationsScreen({ project }: { project: Project }) {
  const { client } = useSession();
  const nav = useNav();
  const load = useLoad(() => client.call('conversations', { project_id: project.id }));
  const note = load.data ? heldBackNote(load.data.held_back) : null;
  // The project was removed from this phone at the computer: its view closes (MOB-TPD-06).
  const gone = load.error === 'not_found';

  return (
    <View style={ui.fill}>
      <Header title={project.name} onCompose={gone ? undefined : () => nav.push({ name: 'new', project })} />
      <Screen onRefresh={load.reload} refreshing={load.loading && load.data !== null}>
        <Badge label={project.classification} />
        {gone ? (
          <EmptyState
            alert
            tone="deny"
            icon="alert"
            title="This project is no longer on this phone"
            detail="It was removed, or this phone may no longer use it. Projects are chosen at the computer."
            action={{ label: 'Back', icon: 'chevronLeft', kind: 'secondary', onPress: nav.back }}
          />
        ) : (
          <Button label="New conversation" icon="compose" onPress={() => nav.push({ name: 'new', project })} />
        )}
        {load.loading && load.data === null ? <SkeletonList label="Loading conversations" /> : null}
        {load.error && !gone ? <ErrorView code={load.error} onRetry={load.reload} /> : null}
        {note ? <Notice title={note} /> : null}
        {load.data && load.data.conversations.length > 0 ? <Label>Conversations</Label> : null}
        {load.data && load.data.conversations.length === 0 ? (
          <EmptyState
            icon="chat"
            title="No conversations yet"
            detail="A conversation is one piece of work with the AI on your computer. Start one with New conversation."
          />
        ) : null}
        {load.data?.conversations.map((c) => (
          <Row
            key={c.id}
            label={`${c.title || 'Untitled'}${c.read_only ? ', read-only' : ''}, ${c.classification}`}
            onPress={() => nav.push({ name: 'conversation', conversationId: c.id, project })}
            leading={<RowIcon name={c.read_only ? 'lock' : 'chat'} tint={c.read_only ? 'neutral' : 'green'} />}
          >
            <View style={styles.titleLine}>
              <Body style={styles.title} numberOfLines={1}>
                {c.title || 'Untitled'}
              </Body>
              {when(c.updated_at) ? (
                <Body muted style={styles.when}>
                  {when(c.updated_at)}
                </Body>
              ) : null}
            </View>
            {c.preview ? (
              <Body muted numberOfLines={2} style={styles.preview}>
                {c.preview}
              </Body>
            ) : null}
            <View style={styles.badges}>
              <Badge label={c.classification} />
              {c.read_only ? <Badge label="Read-only" a11yPrefix="Status" /> : null}
            </View>
          </Row>
        ))}
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  title: { flex: 1, fontWeight: weight.medium },
  when: { fontSize: 12, color: colors.ink50 },
  preview: { fontSize: 14, lineHeight: 20 },
  badges: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' },
});
