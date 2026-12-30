// The Transport backed by the Kotlin link module.

import { AiosLink } from '../../modules/aios-link';
import { decodeReply, isLastFrame } from '../protocol/frames';
import type { Transport } from './client';

/** How long to wait for frame events that may trail the native promise. */
const TRAILING_FRAMES_MS = 500;

export const nativeTransport: Transport = {
  call: (request) => AiosLink.call(request),

  randomBytes: (n) => Uint8Array.from(AiosLink.randomBytes(n)),

  stream(request, streamId, onFrame) {
    return new Promise<void>((resolve, reject) => {
      let done = false;
      const sub = AiosLink.addListener('onFrame', (e) => {
        if (e.id !== streamId || done) return;
        onFrame(e.frame);
        const reply = decodeReply(e.frame);
        if (reply === null || isLastFrame(reply)) {
          done = true;
          sub.remove();
          resolve();
        }
      });
      AiosLink.stream(request, streamId).then(
        () => {
          // Events and the promise travel separately; give late frames a moment.
          setTimeout(() => {
            if (done) return;
            done = true;
            sub.remove();
            resolve();
          }, TRAILING_FRAMES_MS);
        },
        (err: unknown) => {
          if (done) return;
          done = true;
          sub.remove();
          reject(err);
        },
      );
    });
  },
};
