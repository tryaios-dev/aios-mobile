import { bottomPadding } from './bottomInset';

// Reported on an Android 12 phone with three-button navigation: the composer and Send sat
// under the navigation bar, and under the keyboard while typing.
describe('bottom bar room (composer footer)', () => {
  it('keeps clear of the navigation bar with the keyboard closed', () => {
    expect(bottomPadding({ keyboard: 0, inset: 48, shrunk: 0 })).toBe(48);
  });

  it('keeps clear of the gesture area on phones without buttons', () => {
    expect(bottomPadding({ keyboard: 0, inset: 16, shrunk: 0 })).toBe(16);
  });

  it('sits on top of the keyboard when the window is drawn edge to edge', () => {
    // React Native reports the keyboard without the navigation bar below it.
    expect(bottomPadding({ keyboard: 300, inset: 48, shrunk: 0 })).toBe(348);
  });

  it('does not count the keyboard twice when the system already shrank the window', () => {
    expect(bottomPadding({ keyboard: 300, inset: 48, shrunk: 348 })).toBe(0);
    expect(bottomPadding({ keyboard: 300, inset: 48, shrunk: 300 })).toBe(48);
  });

  it('never returns a negative padding', () => {
    expect(bottomPadding({ keyboard: 300, inset: 0, shrunk: 500 })).toBe(0);
    expect(bottomPadding({ keyboard: 0, inset: -5, shrunk: 0 })).toBe(0);
  });
});
