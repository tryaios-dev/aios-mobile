// Welcome and pairing (device-api v1 section 5; MOB-PAIR-01 to 08).

import { CameraView, useCameraPermissions } from 'expo-camera';
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AiosLink, nativeCode } from '../../modules/aios-link';
import { errorText } from '../protocol/errors';
import { pairFailureText, pairResultText } from '../protocol/pairTexts';
import { formatCode, matchingCode } from '../protocol/matchCode';
import { parsePairingQr, type PairingPayload, type QrError } from '../protocol/qr';
import { useSession } from '../state/session';
import { Body, Button, Loading, Notice, Screen, Title } from '../ui/components';
import { AppTile, Wordmark } from '../ui/Brand';
import { inputStyle } from '../ui/inputStyle';
import { colors, family, space } from '../ui/theme';

type Step =
  | { kind: 'intro' }
  | { kind: 'no_aios' }
  | { kind: 'scan' }
  | { kind: 'paste' }
  | { kind: 'confirm'; payload: PairingPayload }
  | { kind: 'working'; payload: PairingPayload }
  | { kind: 'waiting'; payload: PairingPayload; code: string }
  | { kind: 'failed'; title: string; detail: string };

const QR_ERRORS: Record<QrError, { title: string; detail: string }> = {
  not_aios: { title: 'Not an AIOS code', detail: 'Scan the code shown by AIOS on your computer, under Phones and tablets.' },
  malformed: { title: 'The code could not be read', detail: 'Make a new code at the computer and try again.' },
  expired: { title: 'This code has expired', detail: 'A code works once, for two minutes. Make a new one at the computer.' },
};

function defaultPhoneName(): string {
  const c = Platform.constants as { Model?: string; Brand?: string };
  const name = [c.Brand, c.Model].filter(Boolean).join(' ').trim();
  return (name || 'My phone').slice(0, 60);
}

export function PairScreen() {
  const session = useSession();
  const [step, setStep] = useState<Step>({ kind: 'intro' });
  const [paste, setPaste] = useState('');
  const [name, setName] = useState(defaultPhoneName);
  const scanned = useRef(false);
  /** One pairing at a time: a second tap on Pair must not make a second key. */
  const pairing = useRef(false);

  const readQr = (text: string) => {
    const r = parsePairingQr(text, Math.floor(Date.now() / 1000));
    if (r.ok) setStep({ kind: 'confirm', payload: r.payload });
    else setStep({ kind: 'failed', ...QR_ERRORS[r.reason] });
  };

  const pair = async (payload: PairingPayload) => {
    const phoneName = name.trim().slice(0, 60);
    if (phoneName === '') return;
    if (Date.now() / 1000 >= payload.e) {
      setStep({ kind: 'failed', ...QR_ERRORS.expired });
      return;
    }
    if (pairing.current) return;
    pairing.current = true;
    setStep({ kind: 'working', payload });
    let code = '';
    const sub = AiosLink.addListener('onPairState', (e) => {
      if (e.state === 'waiting') setStep({ kind: 'waiting', payload, code });
    });
    try {
      const phoneId = await AiosLink.beginPairing();
      code = matchingCode(payload.h, phoneId, payload.s);
      const result = await AiosLink.pair(JSON.stringify({ ...payload, name: phoneName }));
      if (result.state === 'approved') {
        session.paired(result.hostName ?? payload.n);
        return;
      }
      if (result.state === 'waiting') throw new Error('unexpected');
      setStep({ kind: 'failed', ...pairResultText(result.state) });
    } catch (e) {
      const raw = nativeCode(e);
      void AiosLink.cancelPairing().catch(() => {});
      if (raw === 'no_screen_lock') {
        setStep({
          kind: 'failed',
          title: 'Set a screen lock first',
          detail: 'A phone with no screen lock cannot pair. Set a PIN, pattern or password in the phone settings.',
        });
      } else if (raw === 'cancelled') {
        setStep({ kind: 'confirm', payload });
      } else {
        setStep({ kind: 'failed', ...pairFailureText(raw) });
      }
    } finally {
      sub.remove();
      pairing.current = false;
    }
  };

  const reason = session.unpairedReason ? errorText(session.unpairedReason) : null;

  if (step.kind === 'scan') return <Scanner onText={readQr} onCancel={() => setStep({ kind: 'intro' })} scanned={scanned} />;

  return (
    <Screen top>
      <View style={styles.brand} accessibilityRole="header" accessible accessibilityLabel="AIOS">
        <AppTile size={56} />
        <Wordmark large />
      </View>
      {step.kind === 'intro' ? (
        <>
          {reason ? <Notice tone="error" title={reason.title} detail={reason.detail} /> : null}
          <Title>Use AIOS from this phone</Title>
          <Body>
            Your conversations stay on your computer. This phone shows them while it is on the same Wi-Fi
            network, and keeps nothing.
          </Body>
          <Body muted>At the computer, open AIOS, go to Settings, Phones and tablets, and press Pair a phone.</Body>
          <Button
            label="Scan the code"
            icon="phone"
            onPress={() => {
              scanned.current = false;
              setStep({ kind: 'scan' });
            }}
          />
          <Button kind="secondary" label="Paste the code text instead" onPress={() => setStep({ kind: 'paste' })} />
          <Button kind="link" label="I do not have AIOS yet" onPress={() => setStep({ kind: 'no_aios' })} />
        </>
      ) : null}

      {step.kind === 'no_aios' ? (
        <>
          <Title>AIOS runs on your computer</Title>
          <Body>
            This app is a companion to AIOS on your own computer. Install AIOS there first, from the AIOS website or
            from the person who looks after AIOS for you. Then open Settings, Phones and tablets, and pair this phone.
          </Body>
          <Body muted>No name, e-mail address or account is needed.</Body>
          <Button label="Open the demo" hint="Sample data built into the app. Contacts nothing." onPress={session.startDemo} />
          <Button kind="link" icon="chevronLeft" label="Back" onPress={() => setStep({ kind: 'intro' })} />
        </>
      ) : null}

      {step.kind === 'paste' ? (
        <>
          <Title>Paste the code text</Title>
          <TextInput
            value={paste}
            onChangeText={setPaste}
            placeholder="aios-pair:1:…"
            placeholderTextColor={colors.ink50}
            accessibilityLabel="Pairing code text"
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            style={[inputStyle, { minHeight: 96 }]}
          />
          <Button label="Continue" disabled={paste.trim() === ''} onPress={() => readQr(paste)} />
          <Button kind="link" icon="chevronLeft" label="Back" onPress={() => setStep({ kind: 'intro' })} />
        </>
      ) : null}

      {step.kind === 'confirm' ? (
        <>
          <Title>Pair with {step.payload.n}</Title>
          <Body>Name this phone. The computer shows this name when you approve it.</Body>
          <TextInput
            value={name}
            onChangeText={setName}
            maxLength={60}
            accessibilityLabel="Phone name"
            style={inputStyle}
            autoCorrect={false}
          />
          <Body muted>You will be asked to confirm it is you. This sets up the phone's own key.</Body>
          <Button label="Pair" icon="link" disabled={name.trim() === ''} onPress={() => void pair(step.payload)} />
          <Button kind="link" label="Cancel" onPress={() => setStep({ kind: 'intro' })} />
        </>
      ) : null}

      {step.kind === 'working' ? <Loading label={`Contacting ${step.payload.n}`} /> : null}

      {step.kind === 'waiting' ? (
        <>
          <Title>Compare this code with the computer</Title>
          <View style={styles.codeBox} accessible accessibilityLabel={`Matching code ${step.code.split('').join(' ')}`}>
            <Text selectable={false} style={styles.code}>
              {formatCode(step.code)}
            </Text>
          </View>
          <Body>
            {step.payload.n} shows a code and the name “{name.trim()}”. If both match, approve the phone there
            and choose what it may use.
          </Body>
          <Loading label="Waiting for approval at the computer" />
          <Body muted>If the codes differ, reject it at the computer.</Body>
        </>
      ) : null}

      {step.kind === 'failed' ? (
        <>
          <Notice tone="error" title={step.title} detail={step.detail} />
          <Button label="Start again" icon="retry" onPress={() => setStep({ kind: 'intro' })} />
        </>
      ) : null}
    </Screen>
  );
}

function Scanner(props: { onText(t: string): void; onCancel(): void; scanned: { current: boolean } }) {
  const [permission, requestPermission] = useCameraPermissions();
  // Asked once each time the scanner opens: a "Don't allow" must not bring the dialog straight
  // back (Android still says it may ask again after the first refusal).
  const askedCamera = useRef(false);

  useEffect(() => {
    if (!permission || permission.granted || !permission.canAskAgain || askedCamera.current) return;
    askedCamera.current = true;
    void requestPermission().catch(() => {});
  }, [permission, requestPermission]);

  if (!permission) return <Loading label="Opening the camera" />;
  if (!permission.granted) {
    return (
      <Screen top>
        <Notice
          tone="error"
          title="The camera is needed to scan"
          detail="AIOS uses the camera only to scan the pairing code on your computer screen. Allow it in the phone settings, or paste the code text instead."
        />
        <Button label="Open phone settings" onPress={() => void Linking.openSettings().catch(() => {})} />
        <Button kind="secondary" icon="chevronLeft" label="Back" onPress={props.onCancel} />
      </Screen>
    );
  }
  return (
    <SafeAreaView style={styles.scanner}>
      <CameraView
        style={styles.camera}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          if (props.scanned.current) return;
          props.scanned.current = true;
          props.onText(data);
        }}
        accessibilityLabel="Camera. Point it at the code on the computer screen."
      />
      <View style={styles.scanBar}>
        <Body style={{ color: '#fff' }}>Point the camera at the code on the computer screen.</Body>
        <Button kind="secondary" icon="close" label="Cancel" onPress={props.onCancel} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  brand: { paddingTop: space.xl, paddingBottom: space.s, gap: space.l, alignItems: 'center', flexDirection: 'row' },
  codeBox: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: 16, padding: space.xl, alignItems: 'center' },
  code: { fontFamily: family.mono, fontSize: 40, fontWeight: '600', letterSpacing: 4, color: colors.green, fontVariant: ['tabular-nums'] },
  scanner: { flex: 1, backgroundColor: '#000' },
  camera: { flex: 1 },
  scanBar: { padding: space.l, gap: space.m, backgroundColor: 'rgba(0,0,0,0.6)' },
});
