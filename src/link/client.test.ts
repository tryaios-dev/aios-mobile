import { DeviceClient, LinkFailure, type Transport } from './client';
import type { SendEvent } from '../protocol/types';

const codeOf = (e: unknown) => (e as { code?: string }).code ?? 'internal';

function fake(reply: (req: { id: string; call: string; args: Record<string, unknown> }) => string[] | Error) {
  const sent: string[] = [];
  let n = 0;
  const transport: Transport = {
    randomBytes: (k) => Uint8Array.from({ length: k }, (_, i) => (i + n++) & 0xff),
    async call(request) {
      sent.push(request);
      const r = reply(JSON.parse(request));
      if (r instanceof Error) throw r;
      return r[0] as string;
    },
    async stream(request, _streamId, onFrame) {
      sent.push(request);
      const r = reply(JSON.parse(request));
      if (r instanceof Error) throw r;
      r.forEach(onFrame);
    },
  };
  return { transport, sent };
}

describe('DeviceClient.call', () => {
  it('sends one request and returns its data', async () => {
    const { transport, sent } = fake((req) => [JSON.stringify({ id: req.id, ok: true, data: { projects: [] } })]);
    const c = new DeviceClient(transport, codeOf);
    await expect(c.call('projects', {})).resolves.toEqual({ projects: [] });
    expect(JSON.parse(sent[0] as string)).toMatchObject({ v: 1, call: 'projects', args: {} });
  });

  it('turns an error reply into a LinkFailure and reports it', async () => {
    const seen: string[] = [];
    const { transport } = fake((req) => [JSON.stringify({ id: req.id, ok: false, error: 'not_found' })]);
    const c = new DeviceClient(transport, codeOf, (code) => seen.push(code));
    await expect(c.call('open', { conversation_id: 'x', before: null, limit: 30 })).rejects.toEqual(
      new LinkFailure('not_found'),
    );
    expect(seen).toEqual(['not_found']);
  });

  it('refuses a reply to another request', async () => {
    const { transport } = fake(() => [JSON.stringify({ id: 'other', ok: true, data: {} })]);
    await expect(new DeviceClient(transport, codeOf).call('hello', { api: [1] })).rejects.toMatchObject({
      code: 'bad_reply',
    });
  });

  it('maps link failures from the native module', async () => {
    const { transport } = fake(() => Object.assign(new Error('x'), { code: 'no_wifi' }));
    await expect(new DeviceClient(transport, codeOf).call('hello', { api: [1] })).rejects.toMatchObject({
      code: 'no_wifi',
    });
  });

  it('reports the pairing as gone on `device`', async () => {
    const seen: string[] = [];
    const { transport } = fake((req) => [JSON.stringify({ id: req.id, ok: false, error: 'device' })]);
    await expect(new DeviceClient(transport, codeOf, (c) => seen.push(c)).call('projects', {})).rejects.toBeInstanceOf(
      LinkFailure,
    );
    expect(seen).toEqual(['device']);
  });
});

describe('DeviceClient.send', () => {
  const args = { conversation_id: 'c1', request_id: 'r1', text: 'Hi', knowledge: false, collection: null };

  it('passes events on and ends at done', async () => {
    const { transport, sent } = fake((req) => [
      JSON.stringify({ id: req.id, event: 'started', data: {} }),
      JSON.stringify({ id: req.id, event: 'delta', data: { text: 'Hel' } }),
      JSON.stringify({ id: req.id, event: 'delta', data: { text: 'lo' } }),
      JSON.stringify({ id: req.id, event: 'done', data: { message: { id: 'm1' } } }),
    ]);
    const events: SendEvent[] = [];
    await new DeviceClient(transport, codeOf).send(args, (e) => events.push(e));
    expect(events.map((e) => e.event)).toEqual(['started', 'delta', 'delta', 'done']);
    expect(JSON.parse(sent[0] as string).args).toEqual(args);
  });

  it('throws duplicate with the conversation id (DEV-07)', async () => {
    const { transport } = fake((req) => [
      JSON.stringify({ id: req.id, ok: false, error: 'duplicate', data: { conversation_id: 'c1' } }),
    ]);
    await expect(new DeviceClient(transport, codeOf).send(args, () => {})).rejects.toMatchObject({
      code: 'duplicate',
      data: { conversation_id: 'c1' },
    });
  });

  it('throws the code of an error event', async () => {
    const { transport } = fake((req) => [
      JSON.stringify({ id: req.id, event: 'started', data: {} }),
      JSON.stringify({ id: req.id, event: 'error', data: { error: 'unavailable' } }),
    ]);
    await expect(new DeviceClient(transport, codeOf).send(args, () => {})).rejects.toMatchObject({
      code: 'unavailable',
    });
  });

  it('treats a stream that ends before done as a lost link', async () => {
    const { transport } = fake((req) => [JSON.stringify({ id: req.id, event: 'started', data: {} })]);
    await expect(new DeviceClient(transport, codeOf).send(args, () => {})).rejects.toMatchObject({
      code: 'unreachable',
    });
  });
});

describe('MOB-AVL-02 the computer says why it closed the link (Link.kt refusal)', () => {
  it('an off error reply is off, not device', async () => {
    const seen: string[] = [];
    const { transport } = fake((req) => [JSON.stringify({ id: req.id, ok: false, error: 'off' })]);
    await expect(new DeviceClient(transport, codeOf, (c) => seen.push(c)).call('projects', {})).rejects.toMatchObject({
      code: 'off',
    });
    expect(seen).toEqual(['off']);
  });


  it.each(['locked', 'device', 'off', 'starting'] as const)('a native %s rejection of a call reaches the session as %s', async (code) => {
    const seen: string[] = [];
    const { transport } = fake(() => Object.assign(new Error(code), { code }));
    await expect(
      new DeviceClient(transport, codeOf, (c) => seen.push(c)).call('projects', {}),
    ).rejects.toMatchObject({ code });
    expect(seen).toEqual([code]);
  });

  it('a native locked rejection during an answer is locked, not "something went wrong"', async () => {
    const seen: string[] = [];
    const { transport } = fake(() => Object.assign(new Error('locked'), { code: 'locked' }));
    await expect(
      new DeviceClient(transport, codeOf, (c) => seen.push(c)).send(
        { conversation_id: 'c1', request_id: 'r1', text: 'Hi', knowledge: false, collection: null },
        () => {},
      ),
    ).rejects.toMatchObject({ code: 'locked' });
    expect(seen).toEqual(['locked']);
  });
});
