import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { LinkFailure } from '../link/client';
import { useNav } from '../nav';
import type { AnyErrorCode, SearchHit } from '../protocol/types';
import { useSession } from '../state/session';
import { useLoad } from '../state/useLoad';
import { Button, EmptyState, Label, Row, RowIcon, Screen, SkeletonList, styles as ui, Body } from '../ui/components';
import { hitTitle } from '../ui/answerBadge';
import { Header } from '../ui/Header';
import { inputStyle } from '../ui/inputStyle';
import { Icon } from '../ui/icons';
import { relativeTime } from '../ui/relativeTime';
import { colors, radius, space, weight } from '../ui/theme';
import { ErrorView } from './ErrorView';
import { MIN_QUERY, TYPE_PAUSE_MS, matchingProjects } from './searchLogic';

export { MIN_QUERY, TYPE_PAUSE_MS, matchingProjects };

export function SearchScreen() {
  const { client } = useSession();
  const nav = useNav();
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AnyErrorCode | null>(null);
  // Only to name the project of each hit; a hit's project is always one this phone may use.
  const projects = useLoad(() => client.call('projects', {}));
  const projectOf = (id: string) => projects.data?.projects.find((p) => p.id === id) ?? null;

  // Only the latest search may show its answer: an older one that returns late is dropped.
  const latest = useRef(0);
  const tooShort = q.trim().length < MIN_QUERY;

  const search = async (text: string = q) => {
    const query = text.trim();
    if (query.length < MIN_QUERY) return;
    const mine = ++latest.current;
    setBusy(true);
    setError(null);
    try {
      const d = await client.call('search', { q: query.slice(0, 200) });
      if (mine === latest.current) setHits(d.hits);
    } catch (e) {
      if (mine === latest.current) setError(e instanceof LinkFailure ? e.code : 'internal');
    } finally {
      if (mine === latest.current) setBusy(false);
    }
  };

  // Searches by itself once typing pauses; the Search button and the keyboard's key still work.
  useEffect(() => {
    const query = q.trim();
    if (query.length < MIN_QUERY) {
      latest.current++;
      setHits(null);
      setBusy(false);
      setError(null);
      return;
    }
    const t = setTimeout(() => void search(query), TYPE_PAUSE_MS);
    return () => clearTimeout(t);
    // search reads the latest client; only the text starts a new search.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const foundProjects = matchingProjects(projects.data?.projects ?? [], q);

  return (
    <View style={ui.fill}>
      <Header title="Search" />
      <Screen>
        <View style={styles.field}>
          <Icon name="search" size={20} color={colors.ink50} />
          <TextInput
          value={q}
          onChangeText={setQ}
          maxLength={200}
          placeholder="Search all projects and conversations"
          placeholderTextColor={colors.ink50}
          accessibilityLabel="Search words"
          returnKeyType="search"
          onSubmitEditing={() => void search()}
          style={[inputStyle, styles.input]}
          autoCorrect={false}
        />
        </View>
        <Button label="Search" busy={busy} disabled={tooShort} onPress={() => void search()} />
        {q.trim().length === 1 ? <Body muted>Type at least two letters.</Body> : null}
        {foundProjects.length > 0 ? <Label>{`Projects · ${foundProjects.length}`}</Label> : null}
        {foundProjects.map((p) => (
          <Row key={`project-${p.id}`} label={`Open the project ${p.name}`} onPress={() => nav.push({ name: 'conversations', project: p })} leading={<RowIcon name="folder" />}>
            <Body style={styles.title} numberOfLines={2}>
              {p.name}
            </Body>
          </Row>
        ))}
        {busy && hits === null ? <SkeletonList label="Searching" rows={2} /> : null}
        {error ? <ErrorView code={error} onRetry={() => void search()} /> : null}
        {hits === null && !busy && !error ? (
          <EmptyState
            icon="search"
            title="Search all your projects"
            detail="Type two letters or more. Search runs on your computer, over every project and conversation this phone may show."
          />
        ) : null}
        {hits && hits.length === 0 && foundProjects.length === 0 ? <EmptyState icon="search" title="Nothing found" detail="Try other words, or fewer of them." /> : null}
        {hits && hits.length > 0 ? <Label>{`Conversations · ${hits.length}`}</Label> : null}
        {hits?.map((h) => {
          const project = projectOf(h.project_id);
          const title = hitTitle(h);
          return (
            <Row
              key={`${h.conversation_id}-${h.message_id}`}
              label={`Open ${title}${project ? `, in ${project.name}` : ''}: ${h.snippet}`}
              onPress={() => nav.push({ name: 'conversation', conversationId: h.conversation_id, project })}
              leading={<RowIcon name="chat" />}
            >
              {project ? (
                <Text selectable={false} numberOfLines={1} style={styles.project}>
                  {project.name}
                </Text>
              ) : null}
              <Body style={styles.title} numberOfLines={2}>
                {title}
              </Body>
              <Body muted numberOfLines={3} style={styles.snippet}>
                {h.snippet}
              </Body>
              {Number.isNaN(new Date(h.created_at).getTime()) ? null : (
                <Body muted style={styles.when}>
                  {relativeTime(h.created_at)}
                </Body>
              )}
            </Row>
          );
        })}
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingLeft: space.m,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.lineControl,
    backgroundColor: colors.white,
  },
  input: { flex: 1, borderWidth: 0, paddingLeft: 0, backgroundColor: 'transparent' },
  project: { fontSize: 12, fontWeight: weight.medium, color: colors.green },
  title: { fontWeight: weight.medium },
  snippet: { fontSize: 14, lineHeight: 20 },
  when: { fontSize: 12 },
});
