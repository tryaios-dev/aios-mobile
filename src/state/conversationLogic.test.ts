import type { Message } from '../protocol/types';
import {
  closesView,
  heldBackNote,
  isLinkDown,
  mergeLatest,
  pickCollection,
  sendNotFoundNeedsCheck,
  statusLabel,
  stopFailureClosesView,
  stopOutcome,
  waitForEnd,
  type GenerationCheck,
} from './conversationLogic';

const m = (id: string): Message => ({
  id,
  role: 'assistant',
  text: id,
  status: 'complete',
  created_at: '2026-12-01T00:00:00Z',
  classification: 'Internal',
  knowledge: false,
  sources: [],
  lines: [],
});

describe('MOB-TPD-06 withdrawn access closes the open view', () => {
  it('closes on not_found and on a changed fingerprint', () => {
    expect(closesView('not_found')).toBe(true);
    expect(closesView('key_invalidated')).toBe(true);
  });

  it('MOB-DEV-03 leaves `device` to the session, which asks again before it unpairs', () => {
    expect(closesView('device')).toBe(false);
  });

  it('keeps the view on a lost link, a busy host or a failed send (MOB-CONN-07)', () => {
    for (const code of ['unreachable', 'timeout', 'no_wifi', 'locked', 'busy', 'read_only', 'internal'] as const) {
      expect(closesView(code)).toBe(false);
    }
  });

  it('treats a sleeping or locked computer as a link that may come back', () => {
    expect(isLinkDown('unreachable')).toBe(true);
    expect(isLinkDown('locked')).toBe(true);
    expect(isLinkDown('off')).toBe(true);
    expect(isLinkDown('starting')).toBe(true);
    expect(isLinkDown('not_found')).toBe(false);
  });
});

describe('C5 reloading keeps the host as the only source', () => {
  it('replaces the messages with the latest page', () => {
    expect(mergeLatest([m('a'), m('b')], [m('a'), m('b'), m('c')], false)).toEqual({
      messages: [m('a'), m('b'), m('c')],
      more: false,
    });
  });

  it('keeps earlier pages the person loaded when the latest page joins them', () => {
    const current = [m('1'), m('2'), m('3'), m('4')];
    const latest = [m('3'), m('4'), m('5')];
    expect(mergeLatest(current, latest, true)).toEqual({ messages: [m('1'), m('2'), m('3'), m('4'), m('5')], more: true });
  });

  it('drops earlier pages that no longer join up', () => {
    expect(mergeLatest([m('1'), m('2')], [m('7'), m('8')], true)).toEqual({ messages: [m('7'), m('8')], more: true });
  });

  it('shows the stored states of an answer', () => {
    expect(statusLabel('complete')).toBeNull();
    expect(statusLabel('stopped')).toBe('Stopped');
    expect(statusLabel('partial')).toBe('Partly written');
    expect(statusLabel('error')).toBe('Not finished');
  });
});

describe('MOB-KNOW-06 held-back conversations', () => {
  it('says nothing when none are held back', () => {
    expect(heldBackNote(0)).toBeNull();
    expect(heldBackNote(Number.NaN)).toBeNull();
  });

  it('says how many, and why', () => {
    expect(heldBackNote(1)).toMatch(/^1 conversation held back\. .*knowledge collections this phone may not use/);
    expect(heldBackNote(3)).toMatch(/^3 conversations held back\./);
  });
});

describe('MOB-CHAT-03 Stop', () => {
  it('a Stop that finds nothing running (not_found) does not close the conversation', () => {
    expect(stopFailureClosesView('not_found')).toBe(false);
  });

  it('a lost link on Stop keeps the view; a changed fingerprint closes it', () => {
    expect(stopFailureClosesView('unreachable')).toBe(false);
    expect(stopFailureClosesView('key_invalidated')).toBe(true);
  });
});

describe('MOB-KNOW-01, MOB-KNOW-05 the collection a question uses', () => {
  const col = (name: string) => ({ name, documents: 1, level: null });

  it('uses the chosen collection while this phone may use it', () => {
    expect(pickCollection([col('A'), col('B')], 'B')).toBe('B');
  });

  it('falls back to the first permitted one when the choice was withdrawn', () => {
    expect(pickCollection([col('A')], 'B')).toBe('A');
    expect(pickCollection([col('A')], null)).toBe('A');
  });

  it('none permitted: no collection, so the question is asked without knowledge', () => {
    expect(pickCollection([], 'B')).toBeNull();
  });

  it('a not_found on a knowledge send is checked before the view closes (DEV-02)', () => {
    expect(sendNotFoundNeedsCheck('not_found', true)).toBe(true);
    expect(sendNotFoundNeedsCheck('not_found', false)).toBe(false);
    expect(sendNotFoundNeedsCheck('busy', true)).toBe(false);
  });
});

describe('MOB-CHAT-03 Stop while the computer is still ending the answer (stopping, 504)', () => {
  it('waits on stopping, closes on a withdrawn conversation, otherwise reloads', () => {
    expect(stopOutcome('stopping')).toBe('wait');
    expect(stopOutcome(null)).toBe('reload');
    expect(stopOutcome('not_found')).toBe('reload'); // nothing was being written any more
    expect(stopOutcome('unreachable')).toBe('reload');
    expect(stopOutcome('key_invalidated')).toBe('close');
  });

  const run = (answers: GenerationCheck[], stillWanted: () => boolean = () => true) => {
    const waits: number[] = [];
    let asked = 0;
    const result = waitForEnd(
      async () => answers[Math.min(asked++, answers.length - 1)]!,
      async (ms) => {
        waits.push(ms);
      },
      stillWanted,
      1500,
      3000,
    );
    return { result, waits, asked: () => asked };
  };

  it('asks generation until the answer has ended', async () => {
    const r = run([{ generating: true }, { generating: true }, { generating: false }]);
    await expect(r.result).resolves.toBeNull();
    expect(r.asked()).toBe(3);
    expect(r.waits).toEqual([1500, 1500]);
  });

  it('waits out a lost link: the computer ends the answer anyway (C5)', async () => {
    const r = run([{ generating: true }, { failed: 'unreachable' }, { failed: 'timeout' }, { generating: false }]);
    await expect(r.result).resolves.toBeNull();
    expect(r.waits).toEqual([1500, 3000, 3000]);
  });

  it('ends on any other failure, with its code', async () => {
    await expect(run([{ failed: 'not_found' }]).result).resolves.toBe('not_found');
    await expect(run([{ generating: true }, { failed: 'internal' }]).result).resolves.toBe('internal');
  });

  it('stops asking once the view is gone', async () => {
    let wanted = true;
    const r = run([{ generating: true }], () => wanted);
    wanted = false;
    await expect(r.result).resolves.toBe('cancelled');
    await expect(run([{ generating: true }], () => false).result).resolves.toBe('cancelled');
  });
});
