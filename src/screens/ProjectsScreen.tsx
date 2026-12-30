import { StyleSheet, View } from 'react-native';
import { useNav } from '../nav';
import { useSession } from '../state/session';
import { useLoad } from '../state/useLoad';
import { Badge, Body, Button, EmptyState, Label, Notice, Row, RowIcon, Screen, SkeletonList, styles as ui } from '../ui/components';
import { newConversationProject } from '../ui/navLogic';
import { weight } from '../ui/theme';
import { Header, HeaderAction } from '../ui/Header';
import { ErrorView } from './ErrorView';

/** A first question to try, shown once after pairing (MOB-ONB-03). */
export const FIRST_QUESTION = 'What are the next steps in this project?';

export function ProjectsScreen() {
  const { client, hostName, firstRun, dismissFirstRun, demo } = useSession();
  const nav = useNav();
  const load = useLoad(() => client.call('projects', {}));
  const projects = load.data?.projects ?? [];
  // Straight to the new conversation screen: with one project it is chosen, else asked there.
  const newConversation = () => nav.push({ name: 'new', project: newConversationProject(null, projects) });

  return (
    <View style={ui.fill}>
      <Header
        title="Projects"
        actions={
          <>
            <HeaderAction icon="search" label="Search" onPress={() => nav.push({ name: 'search' })} />
            <HeaderAction icon="settings" label="Settings" onPress={() => nav.push({ name: 'settings' })} />
          </>
        }
        onCompose={projects.length > 0 ? newConversation : undefined}
      />
      <Screen onRefresh={load.reload} refreshing={load.loading && load.data !== null}>
        {demo ? (
          <Notice
            title="This is the demo"
            detail="An invented computer with sample projects. The demo contacts nothing and keeps nothing. Leave it in Settings."
          />
        ) : null}
        {firstRun ? (
          <View style={styles.firstRun}>
            <Notice
              title={`Connected to ${hostName ?? 'your computer'}`}
              detail={
                projects.length > 0
                  ? `These are the projects this phone may use. Open one and try a first question, for example: “${FIRST_QUESTION}”`
                  : 'No projects are shared with this phone yet. Choose them at the computer, on the Phones and tablets page.'
              }
            />
            <Button kind="link" label="Got it" onPress={dismissFirstRun} />
          </View>
        ) : null}
        {projects.length > 0 ? <Label>{`Projects on this phone · ${projects.length}`}</Label> : null}
        {load.loading && load.data === null ? <SkeletonList label="Loading projects" /> : null}
        {load.error ? <ErrorView code={load.error} onRetry={load.reload} /> : null}
        {load.data && projects.length === 0 ? (
          <EmptyState
            icon="folder"
            title="No projects here yet"
            detail="No projects are shared with this phone. Choose them at the computer, on the Phones and tablets page in AIOS."
          />
        ) : null}
        {projects.map((p) => (
          <Row
            key={p.id}
            label={`${p.name}, ${p.classification}`}
            onPress={() => nav.push({ name: 'conversations', project: p })}
            leading={<RowIcon name="folder" />}
          >
            <Body style={styles.name} numberOfLines={2}>
              {p.name}
            </Body>
            <Badge label={p.classification} />
          </Row>
        ))}
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  firstRun: { gap: 8 },
  name: { fontWeight: weight.medium },
});
