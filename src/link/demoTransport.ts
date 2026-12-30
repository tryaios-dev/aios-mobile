// The demo (MOB-ONB-04): an invented computer with sample projects, conversations and knowledge
// answers, built into the app. It is a Transport like the real link, so every screen runs the
// same code, but it contacts nothing and keeps nothing: its data lives in this object only and
// is thrown away when the demo ends.

import type { Transport } from './client';
import type { Collection, Conversation, Message, Project, Source } from '../protocol/types';

export const DEMO_HOST = 'Demo computer';

interface DemoConversation extends Conversation {
  projectId: string;
  messages: Message[];
}

interface Running {
  conversationId: string;
  messageId: string;
  phase: string | null;
  text: string;
  stopped: boolean;
}

export interface DemoOptions {
  /** Milliseconds between streamed pieces of an answer. */
  stepMs?: number;
  now?: () => Date;
}

const PROJECTS: Project[] = [
  { id: 'demo-p1', name: 'Sample: Product launch', classification: 'Internal' },
  { id: 'demo-p2', name: 'Sample: Budget 2027', classification: 'Confidential' },
];

const COLLECTIONS: Collection[] = [{ name: 'Sample handbook', documents: 3, level: 'Restricted' }];

const HANDBOOK_SOURCES: Source[] = [
  { n: 1, name: 'Sample travel policy', page: 4, place: 'Section 2.1', text: 'Book economy for trips under six hours.' },
  { n: 2, name: 'Sample expenses guide', page: null, place: 'Receipts', text: 'Keep every receipt over 25 euros.' },
];

function msg(
  id: string,
  role: 'user' | 'assistant',
  text: string,
  at: string,
  classification: string,
  extra: Partial<Message> = {},
): Message {
  return {
    id,
    role,
    text,
    status: 'complete',
    created_at: at,
    classification,
    knowledge: false,
    sources: [],
    lines: [],
    // The desktop badge's words for an answer (MOB-CHAT-07); a question has none.
    model: role === 'assistant' ? 'Light · MiniCPM5 2B' : null,
    place: role === 'assistant' ? 'This computer' : null,
    ...extra,
  };
}

function seed(): DemoConversation[] {
  return [
    {
      id: 'demo-c1',
      projectId: 'demo-p1',
      title: 'Launch checklist',
      classification: 'Internal',
      updated_at: '2026-12-20T10:15:00Z',
      preview: 'Here is a short checklist for the launch week.',
      read_only: false,
      messages: [
        msg('demo-m1', 'user', 'What should we check in the week before the launch?', '2026-12-20T10:14:00Z', 'Internal'),
        msg(
          'demo-m2',
          'assistant',
          'Here is a short checklist for the launch week:\n1. Confirm the date with the whole team.\n2. Test the sign-up page on a phone.\n3. Prepare the announcement text.\n4. Agree who answers questions on the day.',
          '2026-12-20T10:15:00Z',
          'Internal',
          { lines: ['Document: Launch plan (sample)'] },
        ),
      ],
    },
    {
      id: 'demo-c2',
      projectId: 'demo-p1',
      title: 'Travel for the launch',
      classification: 'Restricted',
      updated_at: '2026-12-21T09:02:00Z',
      preview: 'Trips under six hours are booked in economy.',
      read_only: false,
      messages: [
        msg('demo-m3', 'user', 'Which class do we book for the launch trip?', '2026-12-21T09:01:00Z', 'Restricted'),
        msg(
          'demo-m4',
          'assistant',
          'Trips under six hours are booked in economy [1]. Keep every receipt over 25 euros for your expenses [2].',
          '2026-12-21T09:02:00Z',
          'Restricted',
          { knowledge: true, sources: HANDBOOK_SOURCES },
        ),
      ],
    },
    {
      id: 'demo-c3',
      projectId: 'demo-p2',
      title: 'Budget summary (answered at the computer by another model)',
      classification: 'Confidential',
      updated_at: '2026-12-18T16:40:00Z',
      preview: 'The plan keeps spending flat next year.',
      read_only: true,
      messages: [
        msg('demo-m5', 'user', 'Summarise the budget plan in two lines.', '2026-12-18T16:39:00Z', 'Confidential'),
        msg('demo-m6', 'assistant', 'The plan keeps spending flat next year. Savings in travel pay for two new tools.', '2026-12-18T16:40:00Z', 'Confidential', {
          model: 'Company model (sample)',
          place: 'Company server',
        }),
      ],
    },
  ];
}

const HELD_BACK: Record<string, number> = { 'demo-p1': 0, 'demo-p2': 1 };

function answerFor(text: string, knowledge: boolean): { answer: string; sources: Source[] } {
  if (knowledge) {
    return {
      answer:
        'This is a demo answer from the sample handbook. Trips under six hours are booked in economy [1], and receipts over 25 euros are kept [2].',
      sources: HANDBOOK_SOURCES,
    };
  }
  const words = text.trim().split(/\s+/).length;
  return {
    answer: `This is a demo answer, written by the app itself. With your own computer, the local model there answers your ${words}-word question, and nothing leaves your network.`,
    sources: [],
  };
}

const view = (c: DemoConversation): Conversation => ({
  id: c.id,
  title: c.title,
  classification: c.classification,
  updated_at: c.updated_at,
  preview: c.preview,
  read_only: c.read_only,
});

export function createDemoTransport(options: DemoOptions = {}): Transport {
  const stepMs = options.stepMs ?? 60;
  const now = options.now ?? (() => new Date());
  const conversations = seed();
  const seenRequests = new Map<string, string>();
  const running = new Map<string, Running>();
  let counter = 0;
  // Distinct from the seeded ids (demo-c1, demo-m1 …).
  const nextId = (p: string) => `demo-${p}-new${++counter}`;

  const ok = (id: string, data: object) => JSON.stringify({ id, ok: true, data });
  const err = (id: string, error: string, data: object = {}) => JSON.stringify({ id, ok: false, error, data });
  const find = (id: unknown) => conversations.find((c) => c.id === id);

  function unary(id: string, call: string, a: Record<string, unknown>): string {
    switch (call) {
      case 'hello':
        return ok(id, {
          api: 1,
          host_name: DEMO_HOST,
          device_name: 'This phone (demo)',
          locked: false,
          projects: PROJECTS.length,
          collections: COLLECTIONS.length,
        });
      case 'projects':
        return ok(id, { projects: PROJECTS });
      case 'conversations': {
        if (!PROJECTS.some((p) => p.id === a.project_id)) return err(id, 'not_found');
        const list = conversations
          .filter((c) => c.projectId === a.project_id)
          .sort((x, y) => y.updated_at.localeCompare(x.updated_at))
          .map(view);
        return ok(id, { conversations: list, held_back: HELD_BACK[a.project_id as string] ?? 0 });
      }
      case 'open': {
        const c = find(a.conversation_id);
        if (!c) return err(id, 'not_found');
        const limit = typeof a.limit === 'number' ? Math.min(100, Math.max(1, a.limit)) : 30;
        const end = typeof a.before === 'string' ? c.messages.findIndex((m) => m.id === a.before) : c.messages.length;
        const stop = end < 0 ? c.messages.length : end;
        const start = Math.max(0, stop - limit);
        return ok(id, { conversation: view(c), messages: c.messages.slice(start, stop), more: start > 0 });
      }
      case 'new': {
        const p = PROJECTS.find((x) => x.id === a.project_id);
        if (!p) return err(id, 'not_found');
        const title = typeof a.title === 'string' && a.title.trim() !== '' ? a.title.trim() : 'New conversation';
        const c: DemoConversation = {
          id: nextId('c'),
          projectId: p.id,
          title,
          classification: p.classification,
          updated_at: now().toISOString(),
          // As at the computer: null until it has a message.
          preview: null,
          read_only: false,
          messages: [],
        };
        conversations.push(c);
        return ok(id, { conversation: view(c) });
      }
      case 'generation': {
        if (!find(a.conversation_id)) return err(id, 'not_found');
        const r = running.get(a.conversation_id as string);
        return ok(id, r
          ? { generating: true, message_id: r.messageId, phase: r.phase, text: r.text }
          : { generating: false, message_id: null, phase: null, text: '' });
      }
      case 'stop': {
        const c = find(a.conversation_id);
        if (!c) return err(id, 'not_found');
        const r = running.get(c.id);
        if (r) r.stopped = true;
        const last = [...c.messages].reverse().find((m) => m.role === 'assistant');
        return ok(id, { message: last ?? null });
      }
      case 'search': {
        const q = typeof a.q === 'string' ? a.q.trim().toLowerCase() : '';
        if (q === '' || q.length > 200) return err(id, 'invalid');
        const hits = conversations.flatMap((c) =>
          c.messages
            .filter((m) => m.text.toLowerCase().includes(q))
            .map((m) => ({
              conversation_id: c.id,
              title: c.title,
              project_id: c.projectId,
              message_id: m.id,
              snippet: m.text.length > 140 ? `${m.text.slice(0, 140)}…` : m.text,
              created_at: m.created_at,
            })),
        );
        return ok(id, { hits });
      }
      case 'collections':
        return ok(id, { collections: COLLECTIONS });
      case 'disconnect':
        return ok(id, {});
      default:
        return err(id, 'invalid');
    }
  }

  async function send(id: string, a: Record<string, unknown>, onFrame: (f: string) => void): Promise<void> {
    const ev = (event: string, data: object) => onFrame(JSON.stringify({ id, event, data }));
    const c = find(a.conversation_id);
    if (!c) return onFrame(err(id, 'not_found'));
    const requestId = a.request_id;
    const text = a.text;
    if (typeof requestId !== 'string' || typeof text !== 'string' || text.trim() === '' || text.length > 20000) {
      return onFrame(err(id, 'invalid'));
    }
    if (seenRequests.has(requestId)) return onFrame(err(id, 'duplicate', { conversation_id: seenRequests.get(requestId) }));
    if (c.read_only) return onFrame(err(id, 'read_only'));
    if (running.size > 0) return onFrame(err(id, 'busy'));
    const knowledge = a.knowledge === true;
    if (knowledge && a.collection !== null && !COLLECTIONS.some((x) => x.name === a.collection)) {
      return onFrame(err(id, 'not_found'));
    }

    // Accepted: the question is stored, and the answer is written whether or not anyone waits.
    seenRequests.set(requestId, c.id);
    c.messages.push(msg(nextId('m'), 'user', text, now().toISOString(), c.classification));
    const r: Running = { conversationId: c.id, messageId: nextId('m'), phase: null, text: '', stopped: false };
    running.set(c.id, r);
    ev('started', { message_id: r.messageId });

    const { answer, sources } = answerFor(text, knowledge);
    const sleep = () => new Promise<void>((res) => setTimeout(res, stepMs));
    if (knowledge) {
      r.phase = 'Searching your documents';
      ev('phase', { phase: r.phase });
      await sleep();
    }
    r.phase = 'Writing';
    ev('phase', { phase: r.phase });
    for (const piece of answer.match(/\S+\s*/g) ?? []) {
      if (r.stopped) break;
      await sleep();
      if (r.stopped) break;
      r.text += piece;
      ev('delta', { text: piece });
    }
    const message = msg(r.messageId, 'assistant', r.text.trimEnd(), now().toISOString(), c.classification, {
      status: r.stopped ? 'stopped' : 'complete',
      knowledge,
      sources: knowledge && !r.stopped ? sources : [],
    });
    c.messages.push(message);
    c.updated_at = message.created_at;
    c.preview = message.text.slice(0, 120);
    running.delete(c.id);
    ev('done', { message });
  }

  return {
    // Ids for the demo only; they protect nothing.
    randomBytes: (n) => Uint8Array.from({ length: n }, () => Math.floor(Math.random() * 256)),
    async call(request) {
      const { id, call, args } = JSON.parse(request) as { id: string; call: string; args: Record<string, unknown> };
      return unary(id, call, args ?? {});
    },
    async stream(request, _streamId, onFrame) {
      const { id, call, args } = JSON.parse(request) as { id: string; call: string; args: Record<string, unknown> };
      if (call !== 'send') return onFrame(err(id, 'invalid'));
      await send(id, args ?? {}, onFrame);
    },
  };
}
