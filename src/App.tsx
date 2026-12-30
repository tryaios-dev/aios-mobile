import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavProvider, useNav } from './nav';
import { ConversationScreen } from './screens/ConversationScreen';
import { ConversationsScreen } from './screens/ConversationsScreen';
import { LockScreen, NoScreenLock } from './screens/LockScreen';
import { NewConversationScreen } from './screens/NewConversationScreen';
import { PairScreen } from './screens/PairScreen';
import { ProjectsScreen } from './screens/ProjectsScreen';
import { SearchScreen } from './screens/SearchScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { SessionProvider, useSession } from './state/session';
import { EmptyState, Loading, Screen, styles } from './ui/components';
import { Drawer } from './ui/Drawer';
import { PrivacyCover } from './ui/PrivacyCover';

/** The screens, hidden from screen readers while the side menu is over them. */
function Screens() {
  const { drawerOpen } = useNav();
  return (
    <>
      <View
        style={styles.screen}
        importantForAccessibility={drawerOpen ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={drawerOpen}
      >
        <Routes />
      </View>
      <Drawer />
    </>
  );
}

function Routes() {
  const { route } = useNav();
  switch (route.name) {
    case 'projects':
      return <ProjectsScreen />;
    case 'conversations':
      return <ConversationsScreen project={route.project} />;
    case 'conversation':
      return <ConversationScreen key={route.conversationId} conversationId={route.conversationId} />;
    case 'new':
      return <NewConversationScreen project={route.project} />;
    case 'search':
      return <SearchScreen />;
    case 'settings':
      return <SettingsScreen />;
  }
}

/** "Disconnect now" at the computer ended the session: nothing is shown until asked again. */
function Disconnected() {
  const { reconnect, hostName } = useSession();
  return (
    <Screen top>
      <EmptyState
        icon="link"
        title="Disconnected at the computer"
        detail={`${hostName ?? 'The computer'} ended this session. This phone is still paired and can connect again.`}
        action={{ label: 'Connect again', icon: 'retry', onPress: reconnect }}
      />
    </Screen>
  );
}

function Root() {
  const { phase, epoch, checkingRemoval } = useSession();
  switch (phase) {
    case 'starting':
      return <Loading label="Starting" />;
    case 'no_screen_lock':
      return <NoScreenLock />;
    case 'unpaired':
      return <PairScreen key={epoch} />;
    case 'locked':
      return <LockScreen key={epoch} />;
    case 'disconnected':
      return <Disconnected key={epoch} />;
    case 'ready':
      // Possibly removed at the computer: no screen stays open while the phone asks again.
      if (checkingRemoval) return <Loading label="Checking with the computer" />;
      // A new epoch (after a lock) starts a fresh navigator: no screen keeps old content.
      return (
        <NavProvider key={epoch}>
          <Screens />
        </NavProvider>
      );
  }
}

/**
 * Not in front, or locking on return: the cover is drawn over the screens, which stay mounted
 * (a short switch to another app keeps what was open) but are hidden from sight and from screen
 * readers. Locking itself unmounts every content screen (session.tsx).
 */
function Covered() {
  const { covered } = useSession();
  return (
    <>
      <View
        style={styles.screen}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
        accessibilityElementsHidden={covered}
      >
        <Root />
      </View>
      {covered ? <PrivacyCover /> : null}
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <View style={styles.screen}>
          <StatusBar style="dark" />
          <Covered />
        </View>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
