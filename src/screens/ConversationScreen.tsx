import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
  type ListRenderItem,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { errorText } from '../protocol/errors';
import type { Message } from '../protocol/types';
import { useNav } from '../nav';
import { useSession } from '../state/session';
import { useConversation } from '../state/useConversation';
import { useLoad } from '../state/useLoad';
import { Badge, Body, Button, EmptyState, Loading, Notice, styles as ui } from '../ui/components';
import { Composer } from '../ui/Composer';
import { Header } from '../ui/Header';
import { LiveAnswer, MessageView } from '../ui/MessageView';
import { colors, radius, space } from '../ui/theme';
import { isNearEnd, keepShown, messageKey, togglePassages } from '../ui/messageList';
import { useBottomInset } from '../ui/useBottomInset';
import { ErrorView } from './ErrorView';

/** Space between messages, as the list's gap was before it was virtualised. */
function Gap() {
  return <View style={styles.gap} />;
}

export function ConversationScreen({ conversationId }: { conversationId: string }) {
  const { client, hostName, connection } = useSession();
  const nav = useNav();
  const c = useConversation(conversationId);
  const collections = useLoad(() => client.call('collections', {}));
  const scroll = useRef<FlatList<Message>>(null);
  const [pulling, setPulling] = useState(false);
  // The composer sits above the navigation bar and the keyboard (bottomInset.ts).
  const { bottom, keyboardOpen, onLayout } = useBottomInset();
  // Follow the end only while the person is there: loading earlier messages or opening the
  // quoted passages must not jump to the bottom.
  const atEnd = useRef(true);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    atEnd.current = isNearEnd(contentOffset.y, layoutMeasurement.height, contentSize.height);
  };
  // Which answers have their quoted passages open: kept here, because the list unmounts messages
  // scrolled far away. Ids only; the passages themselves stay in the messages (MOB-KNOW-03).
  const [openPassages, setOpenPassages] = useState<ReadonlySet<string>>(() => new Set());
  const onTogglePassages = useCallback((id: string) => setOpenPassages((o) => togglePassages(o, id)), []);
  useEffect(() => {
    setOpenPassages((o) => keepShown(o, c.messages.map(messageKey)));
  }, [c.messages]);
  const renderItem = useCallback<ListRenderItem<Message>>(
    ({ item }) => (
      <MessageView m={item} hostName={hostName} passagesOpen={openPassages.has(item.id)} onTogglePassages={onTogglePassages} />
    ),
    [hostName, openPassages, onTogglePassages],
  );
  // A collection was withdrawn from this phone: load them again, so the knowledge switch shows
  // what it may use now. (A load that failed offline is retried by useLoad when the link is back.)
  const reloadCollections = collections.reload;
  useEffect(() => {
    c.onCollectionGone.current = reloadCollections;
  }, [c.onCollectionGone, reloadCollections]);
  const conv = c.conversation;
  const project = nav.route.name === 'conversation' ? nav.route.project : null;
  const onCompose = project ? () => nav.push({ name: 'new', project }) : undefined;
  const sentText = c.asked;
  const canSend = conv !== null && !conv.read_only && c.gone === null;

  // When the keyboard opens the list gets shorter: keep the latest message in view.
  useEffect(() => {
    if (atEnd.current) scroll.current?.scrollToEnd({ animated: true });
  }, [bottom]);

  const pull = async () => {
    setPulling(true);
    await c.refresh();
    setPulling(false);
  };

  if (c.gone) {
    // MOB-TPD-06: the view closes and its content is dropped.
    return (
      <View style={[ui.fill, { backgroundColor: colors.paperRaised }]} onLayout={onLayout}>
        <Header title="Conversation" />
        <View style={[styles.list, styles.goneBox, { paddingBottom: space.l + bottom }]}>
          <EmptyState
            alert
            tone="deny"
            icon="alert"
            title={c.gone === 'not_found' ? 'This conversation is no longer on this phone' : errorText(c.gone).title}
            detail={
              c.gone === 'not_found'
                ? 'It was removed, or this phone may no longer use it. Permissions are chosen at the computer.'
                : errorText(c.gone).detail
            }
            action={{ label: 'Back', icon: 'chevronLeft', kind: 'secondary', onPress: nav.back }}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={[ui.fill, { backgroundColor: colors.paperRaised }]} onLayout={onLayout}>
      <Header title={conv?.title || 'Conversation'} onCompose={onCompose} />
      <FlatList
        ref={scroll}
        style={ui.fill}
        data={c.messages}
        keyExtractor={messageKey}
        renderItem={renderItem}
        extraData={openPassages}
        ItemSeparatorComponent={Gap}
        // A page of messages is drawn at once; earlier pages are drawn as they scroll into view.
        initialNumToRender={20}
        maxToRenderPerBatch={10}
        windowSize={11}
        contentContainerStyle={[styles.list, !canSend && { paddingBottom: space.l + bottom }]}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => {
          if (atEnd.current) scroll.current?.scrollToEnd({ animated: false });
        }}
        onScroll={onScroll}
        scrollEventThrottle={100}
        refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => void pull()} colors={[colors.green]} />}
        ListHeaderComponent={
          <View style={[styles.part, c.messages.length > 0 && styles.headerGap]}>
            {conv ? (
              <View style={styles.meta}>
                <Badge label={conv.classification} />
                {conv.read_only ? <Badge label="Read-only" a11yPrefix="Status" /> : null}
              </View>
            ) : null}
            {c.error && !conv ? <ErrorView code={c.error} onRetry={() => void c.refresh()} /> : null}
            {!conv && !c.error ? <Loading label="Opening the conversation" /> : null}
            {c.more ? <Button kind="link" label="Show earlier messages" busy={c.loadingEarlier} onPress={() => void c.loadEarlier()} /> : null}
            {conv && c.messages.length === 0 && !sentText && !c.live ? (
              <EmptyState
                icon="chat"
                title="No messages yet"
                detail={conv.read_only ? undefined : 'Ask your first question below. The local model on your computer answers it.'}
              />
            ) : null}
          </View>
        }
        ListFooterComponent={
          <View style={[styles.part, (sentText || c.live || c.sendState === 'resuming' || conv?.read_only) && styles.footerGap]}>
            {sentText ? (
              <View style={styles.sendingWrap}>
                <View style={styles.sending} accessible accessibilityLabel="Your message">
                  <Body>{sentText}</Body>
                </View>
                <Body muted style={styles.sendingNote}>
                  {c.live || c.sendState === 'resuming' ? 'You' : 'Sending…'}
                </Body>
              </View>
            ) : null}
            {c.live ? <LiveAnswer text={c.live.text} phase={c.live.phase} /> : null}
            {c.sendState === 'resuming' && !c.live ? <Loading label="Getting the answer from the computer" /> : null}
            {conv?.read_only ? (
              <Notice
                title="Read-only on this phone"
                detail="This conversation was answered by a model other than the local one, such as a linked model or the Company server. Continue it at the computer."
              />
            ) : null}
          </View>
        }
      />
      {canSend ? (
        <Composer
          bottomInset={bottom}
          offline={connection.state === 'offline'}
          text={c.pending.text}
          onText={c.setText}
          failure={c.pending.failure}
          busy={c.sendState === 'busy'}
          waiting={c.sendState === 'waiting'}
          sending={c.sendState === 'sending' && c.live === null}
          writing={c.live !== null}
          collections={collections.data?.collections ?? []}
          collectionsUnknown={collections.data === null}
          compact={keyboardOpen}
          onSend={(k, col) => {
            // A question just sent is followed to its answer, wherever the list was.
            atEnd.current = true;
            void c.send(k, col);
          }}
          onWait={(k, col) => void c.waitAndSend(k, col)}
          onCancelBusy={c.cancelBusy}
          onStop={() => void c.stop()}
          stopNote={c.stopNote}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l, width: '100%', maxWidth: 760, alignSelf: 'center' },
  // The header and the footer hold several parts, each a gap apart, and are a gap from the messages.
  part: { gap: space.m },
  headerGap: { marginBottom: space.m },
  footerGap: { marginTop: space.m },
  gap: { height: space.l },
  meta: { flexDirection: 'row', gap: space.s, flexWrap: 'wrap' },
  goneBox: { flex: 1, justifyContent: 'center', gap: space.m },
  // Like a question (MessageView): a rounded bubble on the right.
  sendingWrap: { alignItems: 'flex-end', gap: 2, paddingTop: space.s },
  sending: {
    maxWidth: '85%',
    paddingHorizontal: space.l,
    paddingVertical: 10,
    borderRadius: radius.xxl,
    borderBottomRightRadius: radius.sm,
    backgroundColor: colors.greenSoft,
  },
  sendingNote: { fontSize: 12, paddingRight: space.xs },
});
