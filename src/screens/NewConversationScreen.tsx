import { useRef, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { LinkFailure } from '../link/client';
import { useNav } from '../nav';
import type { AnyErrorCode, Project } from '../protocol/types';
import { useSession } from '../state/session';
import { useLoad } from '../state/useLoad';
import { Badge, Body, Button, EmptyState, Label, Row, RowIcon, Screen, SkeletonList, styles as ui } from '../ui/components';
import { Header } from '../ui/Header';
import { inputStyle } from '../ui/inputStyle';
import { colors, weight } from '../ui/theme';
import { ErrorView } from './ErrorView';

/**
 * A new conversation. Opened with a project (from inside one, or when the phone has only one),
 * or with none: then the projects this phone may use are listed here to choose from, on this
 * screen, so the pencil and "New conversation" always open this screen.
 */
export function NewConversationScreen({ project: given }: { project: Project | null }) {
  const { client } = useSession();
  const nav = useNav();
  const [project, setProject] = useState<Project | null>(given);
  const [choosing, setChoosing] = useState(given === null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AnyErrorCode | null>(null);
  const projects = useLoad(() => client.call('projects', {}));
  const list = projects.data?.projects ?? [];

  // A second tap before the first answer must not make a second conversation.
  const creating = useRef(false);

  const choose = (p: Project) => {
    setProject(p);
    setChoosing(false);
    setError(null);
  };

  const create = async () => {
    if (creating.current || project === null) return;
    creating.current = true;
    setBusy(true);
    setError(null);
    try {
      const t = title.trim();
      const d = await client.call('new', { project_id: project.id, title: t === '' ? null : t });
      nav.replace({ name: 'conversation', conversationId: d.conversation.id, project });
    } catch (e) {
      setError(e instanceof LinkFailure ? e.code : 'internal');
      setBusy(false);
      creating.current = false;
    }
  };

  return (
    <View style={ui.fill}>
      <Header title="New conversation" />
      <Screen>
        <Label>Project</Label>
        {project && !choosing && list.length > 1 ? (
          <Row label={`In ${project.name}. Change the project`} onPress={() => setChoosing(true)} leading={<RowIcon name="folder" />}>
            <Body style={styles.name} numberOfLines={1}>
              {project.name}
            </Body>
            <Body muted style={styles.change}>
              Tap to change
            </Body>
          </Row>
        ) : null}
        {project && !choosing && list.length <= 1 ? (
          <View style={styles.line} accessible accessibilityLabel={`In ${project.name}`}>
            <RowIcon name="folder" />
            <Body style={styles.name} numberOfLines={1}>
              {project.name}
            </Body>
          </View>
        ) : null}
        {choosing ? (
          <>
            <Body muted>Which project is this conversation for?</Body>
            {projects.loading && projects.data === null ? <SkeletonList label="Loading projects" rows={2} /> : null}
            {projects.error ? <ErrorView code={projects.error} onRetry={projects.reload} /> : null}
            {projects.data && list.length === 0 ? (
              <EmptyState
                icon="folder"
                title="No projects on this phone"
                detail="Projects are chosen at the computer, on the Phones and tablets page."
              />
            ) : null}
            {list.map((p) => (
              <Row key={p.id} label={`Start in ${p.name}`} onPress={() => choose(p)} leading={<RowIcon name="folder" />}>
                <View style={styles.line}>
                  <Body style={[styles.name, styles.flex]} numberOfLines={1}>
                    {p.name}
                  </Body>
                  <Badge label={p.classification} />
                </View>
              </Row>
            ))}
          </>
        ) : null}
        {project && !choosing ? (
          <>
            <Body muted>It is answered by the local model on your computer.</Body>
            <TextInput
              value={title}
              onChangeText={setTitle}
              maxLength={200}
              placeholder="Title (optional)"
              placeholderTextColor={colors.ink50}
              accessibilityLabel="Title, optional"
              style={inputStyle}
              autoCorrect={false}
            />
            {error ? <ErrorView code={error} /> : null}
            <Button label="Start" icon="chat" busy={busy} onPress={() => void create()} />
          </>
        ) : null}
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  name: { fontWeight: weight.medium },
  change: { fontSize: 13 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
