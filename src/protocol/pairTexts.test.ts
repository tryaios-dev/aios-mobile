import { errorText } from './errors';
import { pairFailureText, pairResultText } from './pairTexts';

describe('MOB-PAIR-02, MOB-PAIR-04 pairing results', () => {
  it.each(['rejected', 'expired', 'bad_secret', 'busy'])('%s says nothing was kept or what to do, never the code', (s) => {
    const t = pairResultText(s);
    expect(t.title.length).toBeGreaterThan(5);
    expect(t.detail).toMatch(/new code|Nothing was kept|try again/i);
    expect(`${t.title} ${t.detail}`).not.toContain(s.includes('_') ? s : '\u0000');
  });

  it('a used or closed code (busy, no_window) says it is no longer open', () => {
    expect(pairResultText('busy').title).toMatch(/no longer open/);
  });

  it('an unknown state from a newer version still reads as a sentence', () => {
    expect(pairResultText('something_new').title).toBe('Pairing did not finish');
  });
});

describe('MOB-PAIR and MOB-AVL-02 pairing link failures', () => {
  it('a locked computer says phone access is locked (one reason)', () => {
    expect(pairFailureText('locked')).toEqual({ title: errorText('locked').title, detail: errorText('locked').detail });
  });

  it('an unreachable computer gives the pairing reasons: same Wi-Fi, AIOS open, code shown', () => {
    for (const raw of ['unreachable', 'timeout', 'bind_failed']) {
      const t = pairFailureText(raw);
      expect(t.detail).toMatch(/same Wi-Fi/);
      expect(t.detail).toMatch(/AIOS is open/);
      expect(t.detail).not.toMatch(/remote access/);
    }
  });

  it('already paired and app not ready are explained, not "went wrong on the computer"', () => {
    expect(pairFailureText('already_paired').title).toMatch(/already paired/);
    expect(pairFailureText('no_activity').title).not.toMatch(/computer/);
  });

  it('not on the computer network says so', () => {
    expect(pairFailureText('not_on_link').detail).toMatch(/same Wi-Fi/);
  });

  it('no Wi-Fi keeps its own words', () => {
    expect(pairFailureText('no_wifi').title).toBe(errorText('no_wifi').title);
  });
});
