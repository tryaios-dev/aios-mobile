// The message bar: notes above, a "My knowledge" chip, then one rounded field that grows with the
// text, with a round Send button inside it on the right. While an answer is written the same
// button is Stop (composerButton.ts).

import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { errorText } from '../protocol/errors';
import type { Collection, AnyErrorCode } from '../protocol/types';
import { pickCollection } from '../state/conversationLogic';
import { Body, Button } from './components';
import { composerButton } from './composerButton';
import { Icon } from './icons';
import { colors, font, radius, space, weight } from './theme';

export const MAX_TEXT = 20000;

export interface ComposerProps {
  /** Room to leave below the composer: navigation bar and keyboard (bottomInset.ts). */
  bottomInset: number;
  /** The computer cannot be reached now: the text stays a draft until Send (MOB-OFF-01). */
  offline: boolean;
  text: string;
  onText(t: string): void;
  failure: string | null;
  busy: boolean;
  /** Wait was chosen: the same question is tried again by itself. */
  waiting: boolean;
  sending: boolean;
  writing: boolean;
  collections: Collection[];
  /** The collections could not be loaded (yet): say so, instead of "none on this phone". */
  collectionsUnknown?: boolean;
  /** The keyboard is open: the text box is kept smaller so Send stays on screen (landscape). */
  compact?: boolean;
  onSend(knowledge: boolean, collection: string | null): void;
  onWait(knowledge: boolean, collection: string | null): void;
  onCancelBusy(): void;
  onStop(): void;
  /** Stop was asked and the computer is still ending the answer (`stopping`): said, not an error. */
  stopNote?: AnyErrorCode | null;
}

export function Composer(p: ComposerProps) {
  const [knowledge, setKnowledge] = useState(false);
  const [collection, setCollection] = useState<string | null>(null);
  const hasCollections = p.collections.length > 0;
  // MOB-KNOW-01: only a collection this phone may use now; a withdrawn choice falls back.
  const chosen = knowledge ? pickCollection(p.collections, collection) : null;
  // Knowledge only with a collection to ask: no collections left means a plain question.
  const useKnowledge = chosen !== null;
  const failure = p.failure ? errorText(p.failure as AnyErrorCode) : null;
  const stopNote = p.stopNote ? errorText(p.stopNote) : null;
  const on = knowledge && hasCollections;
  const button = composerButton({
    text: p.text,
    writing: p.writing,
    sending: p.sending,
    busy: p.busy,
    waiting: p.waiting,
    failed: p.failure !== null,
  });

  return (
    <View style={[styles.box, { paddingBottom: space.s + p.bottomInset }]}>
      <View style={styles.column}>
        {/* Notes and the knowledge chip scroll on a short screen (landscape with the keyboard
            open); the field and its button below always stay in view. */}
        <ScrollView style={styles.extras} contentContainerStyle={styles.extrasContent} keyboardShouldPersistTaps="handled">
          {p.offline && !p.writing ? (
            <View accessible accessibilityRole="text" style={[styles.note, styles.offline]}>
              <Body style={styles.noteText}>
                Not connected. What you type is kept as an encrypted draft on this phone. It is sent only when you tap
                Send, once the computer can be reached.
              </Body>
            </View>
          ) : null}
          {failure ? (
            <View accessible accessibilityRole="alert" style={[styles.note, styles.failure]}>
              <Body style={styles.noteTitle}>Not sent · {failure.title}</Body>
              <Body muted style={styles.noteText}>{failure.detail}</Body>
            </View>
          ) : null}
          {p.busy ? (
            // Not one `accessible` group: Wait and Cancel must stay reachable with TalkBack.
            <View accessibilityLiveRegion="polite" style={[styles.note, styles.failure]}>
              <Body style={styles.noteTitle}>{errorText('busy').title}</Body>
              <Body muted style={styles.noteText}>
                AIOS writes one answer at a time. Wait, and this question is sent when it is free, or cancel.
              </Body>
              <View style={styles.row}>
                <Button kind="secondary" label="Wait" onPress={() => p.onWait(useKnowledge, chosen)} />
                <Button kind="link" label="Cancel" onPress={p.onCancelBusy} />
              </View>
            </View>
          ) : null}
          {stopNote ? (
            <View accessible accessibilityRole="text" accessibilityLiveRegion="polite" style={[styles.note, styles.waiting]}>
              <Body style={styles.noteTitle}>{stopNote.title}</Body>
              <Body muted style={styles.noteText}>{stopNote.detail}</Body>
            </View>
          ) : null}
          {p.waiting ? (
            <View accessibilityLiveRegion="polite" style={[styles.note, styles.waiting]}>
              <Body style={styles.noteTitle}>Waiting for AIOS to be free</Body>
              <Body muted style={styles.noteText}>Your question is sent as soon as the computer finishes the other answer.</Body>
              <Button kind="link" label="Cancel" onPress={p.onCancelBusy} />
            </View>
          ) : null}
          <View style={styles.row}>
            {hasCollections ? (
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: on }}
                accessibilityLabel="Use My secure knowledge"
                accessibilityHint="Lets AIOS find documents for the answer"
                onPress={() => setKnowledge((k) => !k)}
                hitSlop={{ top: 6, bottom: 6 }}
                style={({ pressed }) => [styles.knowChip, on && styles.knowChipOn, pressed && styles.knowChipPressed]}
              >
                <Icon name="book" size={16} color={on ? colors.white : colors.inkSoft} />
                <Text selectable={false} style={[styles.knowText, on && styles.knowTextOn]}>
                  {on ? 'My knowledge · on' : 'My knowledge · off'}
                </Text>
              </Pressable>
            ) : (
              <View
                style={styles.knowNone}
                accessible
                accessibilityLabel={p.collectionsUnknown ? 'Knowledge collections not loaded yet' : 'No knowledge collections on this phone'}
              >
                <Icon name="book" size={14} color={colors.ink50} />
                <Text selectable={false} style={styles.knowNoneText}>
                  {p.collectionsUnknown ? 'Knowledge collections not loaded yet' : 'No knowledge collections on this phone'}
                </Text>
              </View>
            )}
          </View>
          {on ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Collection">
                {p.collections.map((c) => {
                  const picked = c.name === chosen;
                  return (
                    <Pressable
                      key={c.name}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: picked }}
                      accessibilityLabel={`${c.name}, ${c.documents} ${c.documents === 1 ? 'document' : 'documents'}${c.level ? `, ${c.level}` : ''}`}
                      onPress={() => setCollection(c.name)}
                      style={({ pressed }) => [styles.chip, picked && styles.chipOn, pressed && !picked && styles.knowChipPressed]}
                    >
                      {picked ? <Icon name="check" size={14} color={colors.greenDark} /> : null}
                      <Text selectable={false} numberOfLines={1} style={[styles.chipText, picked && styles.chipTextOn]}>
                        {c.name}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          ) : null}
        </ScrollView>
        <View style={styles.pill}>
          <TextInput
            value={p.text}
            onChangeText={p.onText}
            multiline
            maxLength={MAX_TEXT}
            placeholder="Ask AIOS on your computer"
            placeholderTextColor={colors.ink50}
            accessibilityLabel="Message"
            style={[styles.input, p.compact && styles.inputCompact]}
            editable={!p.sending}
            // No suggestions learned from what is typed here.
            autoCorrect={false}
            autoComplete="off"
            importantForAutofill="no"
          />
          {button.kind === 'stop' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Stop"
              accessibilityHint="Stops the answer at the computer and keeps the text so far"
              onPress={p.onStop}
              style={({ pressed }) => [styles.round, styles.roundStop, pressed && styles.roundPressed]}
            >
              <Icon name="stop" size={22} color={colors.white} />
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={button.label}
              accessibilityState={{ disabled: !button.enabled, busy: button.busy }}
              disabled={!button.enabled}
              onPress={() => p.onSend(useKnowledge, chosen)}
              style={({ pressed }) => [
                styles.round,
                button.enabled ? styles.roundOn : styles.roundOff,
                pressed && styles.roundPressed,
              ]}
            >
              {button.busy ? (
                <ActivityIndicator size="small" color={colors.ink50} />
              ) : (
                <Icon name={button.label === 'Retry' ? 'retry' : 'send'} size={20} color={button.enabled ? colors.white : colors.ink50} strokeWidth={2.4} />
              )}
            </Pressable>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexShrink: 1,
    backgroundColor: colors.paperRaised,
    paddingHorizontal: space.m,
    paddingTop: space.s,
  },
  column: { width: '100%', maxWidth: 720, alignSelf: 'center', gap: space.s, flexShrink: 1 },
  extras: { flexGrow: 0, flexShrink: 1 },
  extrasContent: { gap: space.s },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s, flexWrap: 'wrap' },
  note: { borderRadius: radius.lg, paddingHorizontal: space.m, paddingVertical: space.s, gap: 2 },
  noteTitle: { fontSize: 14, lineHeight: 20, fontWeight: weight.semibold },
  noteText: { fontSize: 13, lineHeight: 18 },
  failure: { backgroundColor: colors.denySoft },
  offline: { backgroundColor: colors.brassSoft },
  waiting: { backgroundColor: colors.greenWash },
  knowChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 32,
    paddingHorizontal: space.m,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    backgroundColor: colors.white,
  },
  knowChipOn: { backgroundColor: colors.green, borderColor: colors.green },
  knowChipPressed: { opacity: 0.75 },
  knowText: { fontSize: 13, color: colors.inkSoft, fontWeight: weight.medium },
  knowTextOn: { color: colors.white },
  knowNone: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.xs },
  knowNoneText: { fontSize: 12, color: colors.ink50 },
  chips: { flexDirection: 'row', gap: space.s },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: space.m,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    backgroundColor: colors.white,
  },
  chipOn: { backgroundColor: colors.greenTint, borderColor: colors.greenTint },
  chipText: { color: colors.ink, fontSize: 14 },
  chipTextOn: { color: colors.greenDark, fontWeight: weight.medium },
  pill: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.xs,
    backgroundColor: colors.white,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.lineStrong,
    paddingLeft: space.l,
    paddingRight: 4,
    paddingVertical: 4,
    shadowColor: colors.ink,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 160,
    paddingTop: 11,
    paddingBottom: 11,
    paddingHorizontal: 0,
    fontSize: font.body,
    lineHeight: 22,
    color: colors.ink,
    textAlignVertical: 'center',
  },
  inputCompact: { maxHeight: 96 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  roundOn: { backgroundColor: colors.green },
  roundOff: { backgroundColor: colors.paperDeep },
  roundStop: { backgroundColor: colors.ink },
  roundPressed: { opacity: 0.8 },
});
