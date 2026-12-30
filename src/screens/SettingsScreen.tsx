import { useState, type ReactNode } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { AiosLink } from '../../modules/aios-link';
import { parsePath, pathDetail } from '../protocol/path';
import { API_MAJOR } from '../protocol/types';
import { useSession } from '../state/session';
import { useLoad } from '../state/useLoad';
import { Body, Button, Notice, Screen, SkeletonList, styles as ui } from '../ui/components';
import { Header } from '../ui/Header';
import { Icon, type IconName } from '../ui/icons';
import { colors, radius, space, weight } from '../ui/theme';

/** A group of settings on a soft white card, under a small icon and title. */
function Section({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.sectionIcon}>
          <Icon name={icon} size={18} color={colors.green} />
        </View>
        <Text selectable={false} accessibilityRole="header" style={styles.sectionTitle}>
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

/** What protects a lost phone, said plainly (MOB-DEV-04). AIOS cannot erase a phone. */
export const LOST_PHONE_HELP =
  `AIOS cannot erase a phone. To erase it from any browser, use Google's own lost-device service (Find Hub, formerly Find My Device); the phone needs power and a connection. Someone at home can lock phone access in AIOS on the computer, or switch the computer off. Back at the computer, remove this phone on the Phones and tablets page. Meanwhile the app lock, the fact that nothing is stored here, and a key that opens nothing once removed protect your content.`;

/** How the link runs now (MOB-CONN-04); a failed native read says not connected. */
function currentPath() {
  try {
    return parsePath(AiosLink.path());
  } catch {
    return null;
  }
}

export function SettingsScreen() {
  const { client, hostName, forget, lock, demo, endDemo } = useSession();
  const [busy, setBusy] = useState(false);
  const hello = useLoad(() => client.call('hello', { api: [API_MAJOR] }));

  const disconnect = async () => {
    setBusy(true);
    try {
      // Tell the computer first; the phone forgets its keys whether or not it can be reached.
      await client.call('disconnect', {});
    } catch {
      // Not reachable: the pairing then stays listed at the computer until removed there.
    }
    await forget(null);
  };

  const confirm = () =>
    Alert.alert(
      'Disconnect this phone?',
      'The phone forgets its key and its pairing with this computer, and deletes its unsent drafts. The computer is asked to remove it. To use AIOS here again, pair it at the computer.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Disconnect', style: 'destructive', onPress: () => void disconnect() },
      ],
    );

  if (demo) {
    return (
      <View style={ui.fill}>
        <Header title="Settings" />
        <Screen>
          <Section icon="phone" title="Demo">
            <Body>
              You are using the demo: an invented computer with sample data, built into the app. It contacts nothing
              and keeps nothing.
            </Body>
            <Body muted style={styles.small}>
              With AIOS on your own computer, this phone shows your real conversations while it is on the same Wi-Fi
              network, and keeps nothing.
            </Body>
            <Button label="Leave the demo" onPress={endDemo} />
          </Section>
        </Screen>
      </View>
    );
  }

  // Read only outside the demo: the demo never asks the native module (MOB-ONB-04).
  const status = AiosLink.status();
  return (
    <View style={ui.fill}>
      <Header title="Settings" />
      <Screen>
        <Section icon="phone" title="This phone">
          <Body>Paired with {hostName ?? 'your computer'}.</Body>
          {hello.data ? (
            <Body muted style={styles.small}>
              Known at the computer as “{hello.data.device_name}”. It may use {hello.data.projects}{' '}
              {hello.data.projects === 1 ? 'project' : 'projects'} and {hello.data.collections} knowledge{' '}
              {hello.data.collections === 1 ? 'collection' : 'collections'}. These are chosen at the computer.
            </Body>
          ) : hello.error ? (
            <Body muted style={styles.small}>
              What this phone may use is shown when the computer can be reached.
            </Body>
          ) : (
            <SkeletonList label="Loading this phone's details" rows={1} />
          )}
        </Section>
        <Section icon="lock" title="App lock">
          <Body muted style={styles.small}>
            {status.authMode === 'biometric'
              ? 'AIOS opens with your fingerprint or face. If one is added or changed, the phone must be paired again.'
              : 'AIOS opens with your screen lock, because this phone has no fingerprint or face set up.'}
          </Body>
          <Body muted style={styles.small}>AIOS locks after five minutes in the background.</Body>
          <Button kind="secondary" icon="lock" label="Lock now" onPress={() => void lock()} />
        </Section>
        <Section icon="wifi" title="Connection">
          <Notice
            title={status.remote ? 'Remote access is on at the computer' : 'Same network only'}
            detail={
              status.remote
                ? 'Away from the computer, this phone connects directly if it can, otherwise through the AIOS relay. Encrypted end to end: the relay cannot read it.'
                : 'This phone reaches the computer on the same Wi-Fi network. Remote access is off at the computer; it can be turned on there.'
            }
          />
          <Body muted style={styles.small}>{pathDetail(currentPath())}</Body>
        </Section>
        <Notice
          title="Nothing is kept on this phone"
          detail="Conversations are shown, not stored. They are cleared when the app locks. Only text you have not sent yet is kept, encrypted, until you send it. Screenshots of AIOS are blocked."
        />
        <Notice
          title="Recorded at the computer"
          detail="AIOS on the computer records what this phone does in its Activity page, with this phone's name: when it connected and what it asked for, never the text itself."
        />
        <Section icon="shield" title="If this phone is lost">
          <Body muted style={styles.small}>{LOST_PHONE_HELP}</Body>
          <Button kind="danger" icon="link" label="Disconnect this phone" busy={busy} onPress={confirm} />
        </Section>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    backgroundColor: colors.white,
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: space.l,
    gap: space.m,
  },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  sectionIcon: {
    width: 32,
    height: 32,
    borderRadius: radius.md,
    backgroundColor: colors.greenWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 17, lineHeight: 24, fontWeight: weight.semibold, color: colors.ink },
  small: { fontSize: 14, lineHeight: 21 },
});
