// The one round button at the end of the message field: Send, Retry or Stop. Pure, so tested.

export type ComposerButton =
  | { kind: 'stop'; label: 'Stop'; enabled: true }
  | { kind: 'send'; label: 'Send' | 'Retry'; enabled: boolean; busy: boolean };

export function composerButton(p: {
  text: string;
  writing: boolean;
  sending: boolean;
  busy: boolean;
  waiting: boolean;
  failed: boolean;
}): ComposerButton {
  // While an answer is being written the same button stops it (the text so far is kept).
  if (p.writing) return { kind: 'stop', label: 'Stop', enabled: true };
  return {
    kind: 'send',
    label: p.failed ? 'Retry' : 'Send',
    enabled: p.text.trim() !== '' && !p.busy && !p.waiting && !p.sending,
    busy: p.sending,
  };
}
