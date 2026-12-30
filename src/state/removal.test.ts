import type { AnyErrorCode } from '../protocol/types';
import { CONFIRM_REMOVED_MS, confirmRemoved } from './removal';

const noWait = jest.fn(async (_ms: number) => {});

function probes(...answers: (AnyErrorCode | null)[]) {
  const fn = jest.fn(async () => {
    const next = answers.shift();
    return next === undefined ? null : next;
  });
  return fn;
}

describe('MOB-DEV-03 a removed pairing is confirmed before the phone forgets it', () => {
  beforeEach(() => noWait.mockClear());

  it('forgets only when every fresh try is refused with device', async () => {
    const probe = probes('device', 'device');
    await expect(confirmRemoved(probe, noWait, () => true)).resolves.toEqual({ removed: true });
    expect(probe).toHaveBeenCalledTimes(2);
    expect(noWait).toHaveBeenCalledWith(CONFIRM_REMOVED_MS);
  });

  it('keeps the pairing when a try gets through (AIOS just started, MOB-AVL table)', async () => {
    await expect(confirmRemoved(probes(null), noWait, () => true)).resolves.toEqual({ removed: false, code: null });
  });

  it('keeps the pairing when phone access was switched off: the computer is then unreachable', async () => {
    await expect(confirmRemoved(probes('device', 'unreachable'), noWait, () => true)).resolves.toEqual({
      removed: false,
      code: 'unreachable',
    });
  });

  it('keeps the pairing when phone access is locked (MOB-AVL-02): lock never unpairs', async () => {
    await expect(confirmRemoved(probes('locked'), noWait, () => true)).resolves.toEqual({
      removed: false,
      code: 'locked',
    });
  });

  it.each(['off', 'starting'] as const)(
    'keeps the pairing when the computer answers %s (MOB-AVL-02: only device means removed)',
    async (code) => {
      await expect(confirmRemoved(probes('device', code), noWait, () => true)).resolves.toEqual({
        removed: false,
        code,
      });
      await expect(confirmRemoved(probes(code), noWait, () => true)).resolves.toEqual({ removed: false, code });
    },
  );

  it('decides nothing once the app locked or left meanwhile', async () => {
    let wanted = true;
    const probe = jest.fn(async () => {
      wanted = false;
      return 'device' as const;
    });
    await expect(confirmRemoved(probe, noWait, () => wanted)).resolves.toEqual({ removed: false, code: 'cancelled' });
    expect(probe).toHaveBeenCalledTimes(1);
  });
});
