import { parseDraft, serialQueue } from './drafts';

describe('MOB-OFF-01 drafts', () => {
  it('reads a stored draft and keeps its request id only with the text it was made for', () => {
    expect(parseDraft(JSON.stringify({ text: 'hi', requestId: 'abc', sentText: 'hi' }))).toEqual({
      text: 'hi',
      requestId: 'abc',
      sentText: 'hi',
      failure: null,
    });
    expect(parseDraft(JSON.stringify({ text: 'hi', requestId: 'abc' }))?.requestId).toBeNull();
    expect(parseDraft(JSON.stringify({ text: 'hi', requestId: 'not an id!', sentText: 'hi' }))?.requestId).toBeNull();
    expect(parseDraft('{broken')).toBeNull();
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft(JSON.stringify({ text: 5 }))).toBeNull();
  });

  it('writes in the order asked, so a remove after a slow save wins', async () => {
    const store = new Map<string, string>();
    const run = serialQueue();
    const slowSave = () =>
      new Promise<void>((r) =>
        setTimeout(() => {
          store.set('c1', 'question');
          r();
        }, 20),
      );
    const remove = async () => {
      store.delete('c1');
    };
    void run(slowSave);
    await run(remove);
    expect(store.has('c1')).toBe(false);
  });

  it('goes on after a failed write', async () => {
    const run = serialQueue();
    const done: string[] = [];
    void run(async () => {
      throw new Error('native');
    });
    await run(async () => {
      done.push('second');
    });
    expect(done).toEqual(['second']);
  });
});
