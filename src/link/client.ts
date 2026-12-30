// The device API client: builds request frames, sends them over a Transport and checks the
// replies. The Transport is the Kotlin link module in the app and a fake in tests.

import { FrameError, decodeReply, encodeRequest, isLastFrame } from '../protocol/frames';
import { makeId, type RandomBytes } from '../protocol/requestId';
import type {
  AnyErrorCode,
  CallMap,
  LocalErrorCode,
  SendArgs,
  SendEvent,
  UnaryCall,
} from '../protocol/types';

export interface Transport {
  call(request: string): Promise<string>;
  /** Resolves after the last frame of the stream was handed to onFrame. */
  stream(request: string, streamId: string, onFrame: (frame: string) => void): Promise<void>;
  randomBytes: RandomBytes;
}

export class LinkFailure extends Error {
  constructor(
    public readonly code: AnyErrorCode,
    public readonly data: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = 'LinkFailure';
  }
}

const LOCAL_CODES: readonly LocalErrorCode[] = [
  'no_wifi',
  'not_on_link',
  'unreachable',
  'timeout',
  'auth_required',
  'key_invalidated',
  'not_paired',
  'too_large',
  'bad_reply',
];

/** Maps a code from the native module to one the app shows. */
export function fromNativeCode(code: string): AnyErrorCode {
  if ((LOCAL_CODES as readonly string[]).includes(code)) return code as LocalErrorCode;
  // The computer closed the link and said why (Link.kt, refusal()): phone access is locked or
  // off there, AIOS is starting there, or this phone is not paired there (MOB-AVL-02, DEV-01).
  // The one reason is shown; only `device` can mean the pairing is gone.
  if (code === 'locked' || code === 'device' || code === 'off' || code === 'starting' || code === 'disconnected') return code;
  if (code === 'cancelled') return 'auth_required';
  if (code === 'bind_failed') return 'unreachable';
  return 'internal';
}

export type NativeCodeOf = (e: unknown) => string;

export class DeviceClient {
  constructor(
    private readonly transport: Transport,
    private readonly codeOf: NativeCodeOf,
    /** Told about every failure, so the session can update the status line or clean up. */
    private readonly onFailure: (code: AnyErrorCode) => void = () => {},
    private readonly onSuccess: () => void = () => {},
  ) {}

  /** The transport's random source, for request ids (DEV-07). */
  get random(): RandomBytes {
    return this.transport.randomBytes;
  }

  private fail(code: AnyErrorCode, data?: Record<string, unknown>): never {
    this.onFailure(code);
    throw new LinkFailure(code, data);
  }

  private request(call: string, args: object): { id: string; json: string } {
    const id = makeId(this.transport.randomBytes);
    try {
      return { id, json: encodeRequest(id, call, args) };
    } catch (e) {
      if (e instanceof FrameError) this.fail(e.code === 'too_large' ? 'too_large' : 'internal');
      throw e;
    }
  }

  async call<K extends UnaryCall>(name: K, args: CallMap[K]['args']): Promise<CallMap[K]['data']> {
    const { id, json } = this.request(name, args);
    let raw: string;
    try {
      raw = await this.transport.call(json);
    } catch (e) {
      this.fail(fromNativeCode(this.codeOf(e)));
    }
    const reply = decodeReply(raw, id);
    if (reply === null || reply.kind === 'event') this.fail('bad_reply');
    if (reply.kind === 'error') this.fail(reply.code, reply.data);
    this.onSuccess();
    return reply.data as CallMap[K]['data'];
  }

  /**
   * `send`. Events go to onEvent as they come. Resolves after `done`; throws LinkFailure for an
   * error reply (`duplicate`, `busy`, `read_only` …), an `error` event, or a broken link.
   */
  async send(args: SendArgs, onEvent: (e: SendEvent) => void): Promise<void> {
    const { id, json } = this.request('send', args);
    let failure: LinkFailure | null = null;
    let finished = false;
    try {
      await this.transport.stream(json, id, (frame) => {
        if (finished) return;
        const reply = decodeReply(frame, id);
        if (reply === null) {
          failure = new LinkFailure('bad_reply');
          finished = true;
          return;
        }
        if (reply.kind === 'error') {
          failure = new LinkFailure(reply.code, reply.data);
        } else if (reply.kind === 'event') {
          if (reply.event === 'error') {
            const code = typeof reply.data.error === 'string' ? reply.data.error : 'internal';
            failure = new LinkFailure(
              (['busy', 'unavailable', 'locked', 'off', 'device', 'read_only', 'invalid', 'not_found'] as const).find(
                (c) => c === code,
              ) ?? 'internal',
              reply.data,
            );
          } else {
            onEvent({ event: reply.event, data: reply.data } as SendEvent);
          }
        } else {
          failure = new LinkFailure('bad_reply');
        }
        if (isLastFrame(reply)) finished = true;
      });
    } catch (e) {
      this.fail(fromNativeCode(this.codeOf(e)));
    }
    const f = failure as LinkFailure | null;
    if (f !== null) this.fail(f.code, f.data);
    if (!finished) this.fail('unreachable');
    this.onSuccess();
  }
}
