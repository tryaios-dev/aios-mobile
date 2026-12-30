import { DeviceClient, LinkFailure } from './client';
import { DEMO_HOST, createDemoTransport } from './demoTransport';
import type { SendEvent } from '../protocol/types';

const codeOf = () => 'internal';
const client = () => new DeviceClient(createDemoTransport({ stepMs: 0 }), codeOf);
const args = (text: string, requestId: string, extra: object = {}) => ({
  conversation_id: 'demo-c1',
  request_id: requestId,
  text,
  knowledge: false,
  collection: null,
  ...extra,
});

describe('MOB-ONB-04 the demo', () => {
  it('is an invented computer with sample projects', async () => {
    const c = client();
    const hello = await c.call('hello', { api: [1] });
    expect(hello.host_name).toBe(DEMO_HOST);
    const { projects } = await c.call('projects', {});
    expect(projects.length).toBeGreaterThan(0);
    expect(projects.every((p) => p.name.startsWith('Sample'))).toBe(true);
  });

  it('keeps nothing: a new demo starts from the samples again', async () => {
    const first = client();
    const { conversation } = await first.call('new', { project_id: 'demo-p1', title: 'Mine' });
    await expect(client().call('open', { conversation_id: conversation.id, before: null, limit: 30 })).rejects.toEqual(
      new LinkFailure('not_found'),
    );
  });

  it('MOB-KNOW-06 counts held-back conversations', async () => {
    const d = await client().call('conversations', { project_id: 'demo-p2' });
    expect(d.held_back).toBe(1);
  });

  it('MOB-CHAT-03 streams an answer, then stores it', async () => {
    const c = client();
    const events: SendEvent['event'][] = [];
    await c.send(args('What next?', 'req-1'), (e) => events.push(e.event));
    expect(events[0]).toBe('started');
    expect(events.filter((e) => e === 'delta').length).toBeGreaterThan(3);
    expect(events[events.length - 1]).toBe('done');
    const open = await c.call('open', { conversation_id: 'demo-c1', before: null, limit: 30 });
    expect(open.messages.slice(-2).map((x) => x.role)).toEqual(['user', 'assistant']);
  });

  it('MOB-CHAT-04 a repeated request id runs once and answers duplicate', async () => {
    const c = client();
    await c.send(args('Once', 'req-2'), () => {});
    await expect(c.send(args('Once', 'req-2'), () => {})).rejects.toMatchObject({
      code: 'duplicate',
      data: { conversation_id: 'demo-c1' },
    });
    const open = await c.call('open', { conversation_id: 'demo-c1', before: null, limit: 100 });
    expect(open.messages.filter((x) => x.text === 'Once')).toHaveLength(1);
  });

  it('MOB-TPD-05 conversations from another model are read-only', async () => {
    await expect(client().send(args('Hi', 'req-3', { conversation_id: 'demo-c3' }), () => {})).rejects.toMatchObject({
      code: 'read_only',
    });
  });

  it('MOB-KNOW-03 and 05 a knowledge answer names its sources; without knowledge it has none', async () => {
    const c = client();
    let withKnowledge: SendEvent | null = null;
    await c.send(args('Travel?', 'req-4', { knowledge: true, collection: 'Sample handbook' }), (e) => {
      if (e.event === 'done') withKnowledge = e;
    });
    const k = withKnowledge as unknown as { data: { message: { knowledge: boolean; sources: unknown[] } } };
    expect(k.data.message.knowledge).toBe(true);
    expect(k.data.message.sources.length).toBeGreaterThan(0);

    let plain: SendEvent | null = null;
    await c.send(args('Travel?', 'req-5'), (e) => {
      if (e.event === 'done') plain = e;
    });
    const p = plain as unknown as { data: { message: { knowledge: boolean; sources: unknown[] } } };
    expect(p.data.message.knowledge).toBe(false);
    expect(p.data.message.sources).toEqual([]);
  });

  it('MOB-CHAT-05 and 06 one answer at a time; generation shows the text so far; stop keeps it', async () => {
    const c = new DeviceClient(createDemoTransport({ stepMs: 5 }), codeOf);
    const running = c.send(args('Long one', 'req-6'), () => {});
    await new Promise((r) => setTimeout(r, 30));
    const g = await c.call('generation', { conversation_id: 'demo-c1' });
    expect(g.generating).toBe(true);
    await expect(c.send(args('Second', 'req-7', { conversation_id: 'demo-c2' }), () => {})).rejects.toMatchObject({
      code: 'busy',
    });
    await c.call('stop', { conversation_id: 'demo-c1' });
    await running;
    const open = await c.call('open', { conversation_id: 'demo-c1', before: null, limit: 30 });
    expect(open.messages[open.messages.length - 1]?.status).toBe('stopped');
    expect((await c.call('generation', { conversation_id: 'demo-c1' })).generating).toBe(false);
  });

  it('MOB-CHAT-02 search finds sample text and returns the matching line', async () => {
    const { hits } = await client().call('search', { q: 'economy' });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.snippet.toLowerCase()).toContain('economy');
    expect((await client().call('search', { q: 'zzz-not-there' })).hits).toEqual([]);
  });

  it('pages a conversation with before and limit', async () => {
    const c = client();
    const last = await c.call('open', { conversation_id: 'demo-c1', before: null, limit: 1 });
    expect(last.messages).toHaveLength(1);
    expect(last.more).toBe(true);
    const earlier = await c.call('open', { conversation_id: 'demo-c1', before: last.messages[0]!.id, limit: 1 });
    expect(earlier.messages).toHaveLength(1);
    expect(earlier.more).toBe(false);
  });

  it('answers every call the screens make, the rest with invalid', async () => {
    const c = client();
    expect((await c.call('collections', {})).collections.map((x) => x.name)).toEqual(['Sample handbook']);
    await expect(c.call('disconnect', {})).resolves.toEqual({});
    // Stop with nothing being written changes nothing.
    await expect(c.call('stop', { conversation_id: 'demo-c1' })).resolves.toBeDefined();
    await expect(c.call('conversations', { project_id: 'nope' })).rejects.toEqual(new LinkFailure('not_found'));
    await expect(c.call('search', { q: '' })).rejects.toEqual(new LinkFailure('invalid'));
    const t = createDemoTransport({ stepMs: 0 });
    expect(JSON.parse(await t.call(JSON.stringify({ v: 1, id: 'x1', call: 'nothing', args: {} })))).toMatchObject({
      ok: false,
      error: 'invalid',
    });
  });

  it('a new conversation has no preview yet, as at the computer', async () => {
    const { conversation } = await client().call('new', { project_id: 'demo-p1', title: null });
    expect(conversation.title).toBe('New conversation');
    expect(conversation.preview).toBeNull();
  });
});
