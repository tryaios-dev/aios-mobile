// The Kotlin link module (android/src/main/java/expo/modules/aioslink). Every function rejects
// with a code only: see LinkError.kt and src/protocol/types.ts (LocalErrorCode).

import { requireNativeModule, type EventSubscription } from 'expo';
import type { LinkPath } from '../../src/protocol/path';

export interface LinkStatus {
  paired: boolean;
  hostName: string | null;
  unlocked: boolean;
  deviceSecure: boolean;
  wifi: boolean;
  authMode: 'biometric' | 'credential' | null;
  /** The computer's last hello named relays: remote access is on there (DEV-10). */
  remote?: boolean;
}

/** `busy`: the window was already used or is taken by another phone (the connector's answer). */
export type PairState = 'waiting' | 'approved' | 'rejected' | 'expired' | 'bad_secret' | 'busy';

type Events = {
  onFrame(e: { id: string; frame: string }): void;
  onPairState(e: { state: PairState }): void;
  onNetwork(e: { wifi: boolean }): void;
  /** The computer closed the link and said why (Link.kt): a close reason code. */
  onLinkClosed(e: { code: string }): void;
};

interface AiosLinkNative {
  status(): LinkStatus;
  randomBytes(n: number): number[];
  unlock(): Promise<null>;
  lock(): Promise<null>;
  beginPairing(): Promise<string>;
  pair(argsJson: string): Promise<{ state: PairState; hostName: string | null }>;
  cancelPairing(): Promise<null>;
  call(request: string): Promise<string>;
  stream(request: string, streamId: string): Promise<null>;
  /** How the link runs now (MOB-CONN-04); null when not connected. See src/protocol/path.ts. */
  path(): LinkPath | null;
  forget(): Promise<null>;
  copy(text: string): Promise<void>;
  getFlag(name: string): boolean;
  setFlag(name: string): void;
  draftSave(conversationId: string, json: string): Promise<void>;
  draftLoad(conversationId: string): Promise<string | null>;
  draftDelete(conversationId: string): Promise<void>;
  addListener<K extends keyof Events>(name: K, listener: Events[K]): EventSubscription;
}

export const AiosLink = requireNativeModule<AiosLinkNative>('AiosLink');

/** The code a native rejection carries (Expo puts it in `code`). */
export function nativeCode(e: unknown): string {
  if (typeof e === 'object' && e !== null && 'code' in e) {
    const code = (e as { code: unknown }).code;
    if (typeof code === 'string') return code;
  }
  return 'internal';
}
