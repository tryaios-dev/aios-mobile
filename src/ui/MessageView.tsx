// One message: a question is a rounded bubble on the right; an answer runs full width with no
// bubble, and under it a small row of actions: copy, then "This computer · model · 17:46".

import { memo, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Message, Source } from '../protocol/types';
import { statusLabel } from '../state/conversationLogic';
import { answerBadge } from './answerBadge';
import { copyText } from './copy';
import { Badge, Body, Button, Label } from './components';
import { Icon } from './icons';
import { colors, font, radius, space, weight, type Tone } from './theme';

export function sourcePlace(s: Source): string | null {
  const parts: string[] = [];
  if (s.page !== null && s.page !== undefined && s.page !== '') parts.push(`page ${s.page}`);
  if (s.place) parts.push(s.place);
  return parts.length ? parts.join(', ') : null;
}

/** Status badges take the desktop's tones: stopped neutral, cut off brass, failed red. */
function statusTone(status: string): Tone {
  if (status === 'partial') return 'brass';
  if (status === 'failed' || status === 'error') return 'deny';
  return 'neutral';
}

function BadgeLine({ m, hostName }: { m: Message; hostName: string | null }) {
  const badge = answerBadge(m, hostName);
  if (!badge) return null;
  const local = badge.place === 'This computer';
  return (
    <View style={styles.badgeLine} accessible accessibilityLabel={`Answer. ${badge.text}`}>
      {badge.place ? (
        <View style={styles.placeWrap}>
          <View style={[styles.dot, { backgroundColor: local ? colors.green : colors.inkSoft }]} />
          <Text selectable={false} style={[styles.place, local && styles.placeLocal]}>
            {badge.place}
          </Text>
        </View>
      ) : null}
      {badge.rest.map((part, i) => (
        <Text key={`${i}-${part}`} selectable={false} style={styles.meta}>
          {badge.place || i > 0 ? '· ' : ''}
          {part}
        </Text>
      ))}
    </View>
  );
}

/** The copy icon: a check and "Copied" for a moment once the text is on the clipboard. */
function CopyButton({ text, mine }: { text: string; mine: boolean }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  const onCopied = () => {
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 1800);
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={copied ? 'Copied' : mine ? 'Copy your message' : 'Copy the answer'}
      accessibilityHint="Copies this message"
      onPress={() => copyText(text, onCopied)}
      style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
    >
      <Icon name={copied ? 'check' : 'copy'} size={18} color={copied ? colors.green : colors.inkSoft} />
      {copied ? (
        <Text selectable={false} style={styles.copied} accessibilityLiveRegion="polite">
          Copied
        </Text>
      ) : null}
    </Pressable>
  );
}

export interface MessageViewProps {
  m: Message;
  hostName: string | null;
  /**
   * Whether the quoted passages are open, when the list keeps it (a virtualised list unmounts
   * messages scrolled far away). Without it the message keeps it itself.
   */
  passagesOpen?: boolean;
  onTogglePassages?: (id: string) => void;
}

/** Drawn again only when its message, the host name or its passages change (long conversations). */
export const MessageView = memo(function MessageView({ m, hostName, passagesOpen, onTogglePassages }: MessageViewProps) {
  const mine = m.role === 'user';
  const status = statusLabel(m.status);
  // Quoted passages are content too (MOB-KNOW-03): shown only when asked for, never kept.
  const [ownPassages, setOwnPassages] = useState(false);
  const controlled = passagesOpen !== undefined && onTogglePassages !== undefined;
  const passages = controlled ? passagesOpen : ownPassages;
  const togglePassages = () => (controlled ? onTogglePassages(m.id) : setOwnPassages((v) => !v));
  const hasPassages = m.sources.some((s) => s.text);

  const chips = (
    <>
      <Badge label={m.classification} />
      {!mine && m.knowledge ? <Badge label="Used knowledge" a11yPrefix="Answer" tone="green" /> : null}
      {status ? <Badge label={status} a11yPrefix="Status" tone={statusTone(m.status)} /> : null}
    </>
  );
  const copy = m.text ? <CopyButton text={m.text} mine={mine} /> : null;

  if (mine) {
    return (
      <View style={styles.question}>
        <View style={styles.bubble} accessible accessibilityLabel={`You: ${m.text}`}>
          <Body>{m.text}</Body>
        </View>
        <View style={[styles.footer, styles.footerEnd]}>
          {chips}
          {copy}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.answer}>
      {m.text ? <Body style={styles.answerText}>{m.text}</Body> : (
        <Body muted>{m.status === 'stopped' ? 'Stopped before anything was written.' : 'No answer was written.'}</Body>
      )}
      {m.lines.map((line, i) => (
        // Two files may have the same name: the place in the list keeps the keys apart.
        <View key={`${i}-${line}`} style={styles.lineChip}>
          <Body style={styles.line}>{line} · opens at the computer</Body>
        </View>
      ))}
      {m.sources.length > 0 ? (
        <View style={styles.sources}>
          <Label>{`Sources (${m.sources.length})`}</Label>
          {m.sources.map((s) => {
            const place = sourcePlace(s);
            return (
              <View key={`${s.n}-${s.name ?? ''}`} style={styles.source}>
                <Body style={styles.sourceName}>
                  <Text style={styles.sourceN}>[{s.n}] </Text>
                  {s.name ?? 'Document'}
                  {place ? <Text style={styles.sourcePlace}>{` (${place})`}</Text> : null}
                </Body>
                {passages && s.text ? <Body style={styles.passage}>“{s.text}”</Body> : null}
              </View>
            );
          })}
          {hasPassages ? (
            <Button
              kind="link"
              label={passages ? 'Hide the quoted passages' : 'Show the quoted passages'}
              onPress={togglePassages}
            />
          ) : null}
        </View>
      ) : null}
      <View style={styles.footer}>
        {copy}
        <BadgeLine m={m} hostName={hostName} />
        <View style={styles.chipRow}>{chips}</View>
      </View>
    </View>
  );
});

/** A small dot that breathes while AIOS writes. */
function Pulse() {
  const v = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0.35, duration: 600, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[styles.dot, { backgroundColor: colors.green, opacity: v }]} />;
}

export function LiveAnswer({ text, phase }: { text: string; phase: string | null }) {
  return (
    <View style={styles.answer} accessibilityLiveRegion="polite">
      {text ? <Body style={styles.answerText}>{text}</Body> : null}
      <View style={styles.writing}>
        <Pulse />
        <Text selectable={false} style={styles.writingText}>
          AIOS is writing
          {phase ? ` · ${phase}…` : ''}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  question: { alignItems: 'flex-end', gap: 2, paddingTop: space.s },
  bubble: {
    maxWidth: '85%',
    backgroundColor: colors.greenSoft,
    borderRadius: radius.xxl,
    borderBottomRightRadius: radius.sm,
    paddingHorizontal: space.l,
    paddingVertical: 10,
  },
  answer: { gap: space.s, paddingTop: space.s },
  badgeLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, rowGap: 2, flexShrink: 1 },
  placeWrap: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  place: { fontSize: 12, fontWeight: weight.medium, color: colors.inkSoft },
  placeLocal: { color: colors.greenDark },
  meta: { fontSize: 12, color: colors.ink50, fontVariant: ['tabular-nums'] },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  answerText: { lineHeight: 25 },
  writing: { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: space.xs },
  writingText: { fontSize: 13, color: colors.ink50 },
  lineChip: {
    alignSelf: 'flex-start',
    backgroundColor: colors.greenWash,
    borderRadius: radius.sm,
    paddingHorizontal: space.s,
    paddingVertical: 2,
    maxWidth: '100%',
  },
  line: { fontSize: font.small, color: colors.greenDark },
  sources: {
    backgroundColor: colors.white,
    borderColor: colors.lineSoft,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
    padding: space.m,
    gap: space.xs,
  },
  source: { gap: 2 },
  sourceName: { fontSize: 14, lineHeight: 20, color: colors.ink },
  sourceN: { fontWeight: weight.semibold, color: colors.green },
  sourcePlace: { color: colors.inkSoft },
  passage: { fontStyle: 'italic', paddingLeft: space.m, color: colors.inkSoft, fontSize: 14, lineHeight: 20 },
  footer: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.s, rowGap: 2, marginLeft: -10 },
  footerEnd: { justifyContent: 'flex-end', marginLeft: 0, marginRight: -10 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: 22,
  },
  actionPressed: { backgroundColor: colors.paperSunk },
  copied: { fontSize: 12, color: colors.green, fontWeight: weight.medium },
});
