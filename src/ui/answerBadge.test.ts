import { DeviceClient } from '../link/client';
import { createDemoTransport } from '../link/demoTransport';
import type { Message, SearchHit } from '../protocol/types';
import { answerBadge, formatTime, hitTitle } from './answerBadge';
import { classificationLabel } from './theme';

// 17:46 in the time zone the tests run in, as the phone shows it.
const AT = new Date(2026, 11, 20, 17, 46).toISOString();

function message(extra: Partial<Message> = {}): Message {
  return {
    id: 'm1',
    role: 'assistant',
    text: 'An answer',
    status: 'complete',
    created_at: AT,
    classification: 'internal',
    knowledge: false,
    sources: [],
    lines: [],
    model: 'Light · MiniCPM5 2B',
    place: 'This computer',
    ...extra,
  };
}

describe('the answer badge (MOB-CHAT-07)', () => {
  it('reads like the desktop: place · model · time', () => {
    const b = answerBadge(message());
    expect(b?.text).toBe('This computer · Light · MiniCPM5 2B · 17:46');
    expect(b?.place).toBe('This computer');
    expect(b?.rest).toEqual(['Light · MiniCPM5 2B', '17:46']);
  });

  it('leaves out a model that is null', () => {
    expect(answerBadge(message({ model: null }))?.text).toBe('This computer · 17:46');
  });

  it('leaves out a place that is null', () => {
    const b = answerBadge(message({ place: null }));
    expect(b?.text).toBe('Light · MiniCPM5 2B · 17:46');
    expect(b?.place).toBeNull();
  });

  it('shows only the time when both are null', () => {
    expect(answerBadge(message({ model: null, place: null }))?.text).toBe('17:46');
  });

  it('treats empty words as missing', () => {
    expect(answerBadge(message({ model: '  ', place: '' }))?.text).toBe('17:46');
  });

  it('names other places as sent', () => {
    expect(answerBadge(message({ place: 'Company server', model: 'Company model' }))?.text).toBe(
      'Company server · Company model · 17:46',
    );
  });

  it('gives a question no badge', () => {
    expect(answerBadge(message({ role: 'user', model: null, place: null }))).toBeNull();
  });

  it('still names the answer when an older host sends neither field', () => {
    const { model: _m, place: _p, ...older } = message();
    expect(answerBadge(older as Message, 'Office PC')?.text).toBe('AIOS on Office PC · 17:46');
    expect(answerBadge(older as Message, null)?.text).toBe('AIOS · 17:46');
  });

  it('formats the time as hours and minutes, and drops a bad date', () => {
    expect(formatTime(new Date(2026, 0, 2, 9, 5).toISOString())).toBe('09:05');
    expect(formatTime('not a date')).toBe('');
    expect(answerBadge(message({ created_at: 'not a date' }))?.text).toBe('This computer · Light · MiniCPM5 2B');
  });
});

describe('the search result title (MOB-CHAT-02)', () => {
  const hit: SearchHit = {
    conversation_id: 'c1',
    project_id: 'p1',
    message_id: 'm1',
    snippet: 'a snippet',
    created_at: AT,
  };

  it('shows the conversation title', () => {
    expect(hitTitle({ ...hit, title: 'Launch checklist' })).toBe('Launch checklist');
    expect(hitTitle({ ...hit, title: '  Launch checklist ' })).toBe('Launch checklist');
  });

  it('falls back when the title is empty or not sent', () => {
    expect(hitTitle({ ...hit, title: '' })).toBe('Untitled conversation');
    expect(hitTitle({ ...hit, title: '   ' })).toBe('Untitled conversation');
    expect(hitTitle(hit)).toBe('Untitled conversation');
  });
});

describe('classification words, as on the desktop', () => {
  it('reads restricted as Sensitive and capitalises the rest', () => {
    expect(classificationLabel('restricted')).toBe('Sensitive');
    expect(classificationLabel('Restricted')).toBe('Sensitive');
    expect(classificationLabel('internal')).toBe('Internal');
    expect(classificationLabel('public')).toBe('Public');
    expect(classificationLabel('confidential')).toBe('Confidential');
    expect(classificationLabel('Read-only')).toBe('Read-only');
  });
});

describe('the demo sends the new fields', () => {
  const client = () => new DeviceClient(createDemoTransport({ stepMs: 0 }), () => 'internal');

  it('MOB-CHAT-07 answers carry place and model; questions carry neither', async () => {
    const { messages } = await client().call('open', { conversation_id: 'demo-c1', before: null, limit: 30 });
    const question = messages.find((m) => m.role === 'user');
    const answer = messages.find((m) => m.role === 'assistant');
    expect(question && answerBadge(question)).toBeNull();
    expect(question?.model ?? null).toBeNull();
    expect(answer?.place).toBe('This computer');
    expect(answer?.model).toBe('Light · MiniCPM5 2B');
    expect(answer && answerBadge(answer)?.text).toMatch(/^This computer · Light · MiniCPM5 2B · \d\d:\d\d$/);
  });

  it('MOB-CHAT-02 search hits carry the conversation title', async () => {
    const { hits } = await client().call('search', { q: 'launch' });
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.map(hitTitle)).toContain('Launch checklist');
  });
});
