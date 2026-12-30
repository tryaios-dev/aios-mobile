import { composerButton } from './composerButton';

const base = { text: 'hi', writing: false, sending: false, busy: false, waiting: false, failed: false };

describe('composerButton', () => {
  it('is Send, enabled, with text', () => {
    expect(composerButton(base)).toEqual({ kind: 'send', label: 'Send', enabled: true, busy: false });
  });
  it('is greyed when the text is empty or only spaces', () => {
    expect(composerButton({ ...base, text: '   ' }).enabled).toBe(false);
  });
  it('becomes Stop while an answer is written, even with no text', () => {
    expect(composerButton({ ...base, text: '', writing: true })).toEqual({ kind: 'stop', label: 'Stop', enabled: true });
  });
  it('reads Retry after a failure', () => {
    expect(composerButton({ ...base, failed: true }).label).toBe('Retry');
  });
  it('is off while busy, waiting or sending', () => {
    expect(composerButton({ ...base, busy: true }).enabled).toBe(false);
    expect(composerButton({ ...base, waiting: true }).enabled).toBe(false);
    const s = composerButton({ ...base, sending: true });
    expect(s.enabled).toBe(false);
    expect(s.kind === 'send' && s.busy).toBe(true);
  });
});
