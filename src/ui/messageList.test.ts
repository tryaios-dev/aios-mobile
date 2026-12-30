import { FOLLOW_END_DP, isNearEnd, keepShown, messageKey, togglePassages } from './messageList';

describe('the conversation list follows the end only while the person is there', () => {
  it('is at the end when the bottom of the view is within the distance of the end', () => {
    expect(isNearEnd(880, 1000, 2000)).toBe(true); // 120 dp from the end
    expect(isNearEnd(1000, 1000, 2000)).toBe(true);
    expect(isNearEnd(879, 1000, 2000)).toBe(false);
    expect(isNearEnd(0, 1000, 2000)).toBe(false);
    expect(FOLLOW_END_DP).toBe(120);
  });

  it('is at the end when everything fits on the screen', () => {
    expect(isNearEnd(0, 1000, 400)).toBe(true);
  });
});

describe('quoted passages stay as the person left them while the list scrolls', () => {
  it('opens and closes one answer at a time, without changing the set it was given', () => {
    const none = new Set<string>();
    const one = togglePassages(none, 'm1');
    expect([...one]).toEqual(['m1']);
    expect(none.size).toBe(0);
    expect([...togglePassages(one, 'm2')].sort()).toEqual(['m1', 'm2']);
    expect(togglePassages(one, 'm1').size).toBe(0);
  });

  it('forgets answers no longer shown, and keeps the same set when nothing changed', () => {
    const open = new Set(['m1', 'm2']);
    expect([...keepShown(open, ['m2', 'm3'])]).toEqual(['m2']);
    expect(keepShown(open, ['m1', 'm2', 'm3'])).toBe(open);
    const empty = new Set<string>();
    expect(keepShown(empty, [])).toBe(empty);
  });
});

describe('list keys', () => {
  it('uses the message id, so a page added above keeps every key', () => {
    expect(messageKey({ id: 'abc' })).toBe('abc');
  });
});
