import { Alert } from 'react-native';
import { AiosLink } from '../../modules/aios-link';

const NOTE_FLAG = 'copy_note_shown';

/**
 * Copy through the app's own button only, marked sensitive (MOB-TPD-07). The first copy
 * explains that copied text is outside AIOS. `onCopied` runs once the text is on the clipboard.
 */
export function copyText(text: string, onCopied?: () => void): void {
  const doCopy = () =>
    void AiosLink.copy(text).then(
      () => onCopied?.(),
      () => {},
    );
  if (AiosLink.getFlag(NOTE_FLAG)) {
    doCopy();
    return;
  }
  Alert.alert(
    'Copy this text?',
    'Copied text is outside AIOS. Other apps on this phone can read it. It is marked as sensitive, so Android 13 and later hide it in the clipboard preview.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Copy',
        onPress: () => {
          AiosLink.setFlag(NOTE_FLAG);
          doCopy();
        },
      },
    ],
  );
}
