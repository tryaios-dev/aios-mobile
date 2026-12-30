import { parseDraft } from '../state/drafts';
import { isFrameId } from './frames';
import { acceptedPending, beginSend, editPending, emptyPending, failPending, makeId } from './requestId';

let counter = 0;
const random = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + counter++) & 0xff);

describe('ids', () => {
  it('makes 22-character ids that are valid frame ids', () => {
    const id = makeId(random);
    expect(id).toHaveLength(22);
    expect(isFrameId(id)).toBe(true);
  });

  it('differs for different random bytes', () => {
    expect(makeId(random)).not.toBe(makeId(random));
  });

  it('refuses a random source of the wrong length', () => {
    expect(() => makeId(() => new Uint8Array(3))).toThrow();
  });
});

describe('request_id for a question (DEV-07, MOB-CHAT-04)', () => {
  it('is made when Send is first tapped', () => {
    const p = editPending(emptyPending(), 'Hello');
    expect(p.requestId).toBeNull();
    const sent = beginSend(p, random);
    expect(isFrameId(sent.requestId)).toBe(true);
    expect(sent.sentText).toBe('Hello');
  });

  it('is reused for every retry of the same text', () => {
    const first = beginSend(editPending(emptyPending(), 'Hello'), random);
    const failed = failPending(first, 'unreachable');
    expect(failed.failure).toBe('unreachable');
    const retry = beginSend(failed, random);
    expect(retry.requestId).toBe(first.requestId);
    expect(retry.failure).toBeNull();
  });

  it('is new once the text is changed: that is a new question', () => {
    const first = beginSend(editPending(emptyPending(), 'Hello'), random);
    const edited = editPending(failPending(first, 'unreachable'), 'Hello again');
    expect(edited.failure).toBeNull();
    const second = beginSend(edited, random);
    expect(second.requestId).not.toBe(first.requestId);
    expect(second.sentText).toBe('Hello again');
  });

  it('keeps the id when the text is edited back to what was sent', () => {
    const first = beginSend(editPending(emptyPending(), 'Hello'), random);
    const back = editPending(editPending(first, 'Hell'), 'Hello');
    expect(beginSend(back, random).requestId).toBe(first.requestId);
  });

  it('is dropped once the host accepted the question', () => {
    expect(acceptedPending()).toEqual(emptyPending());
  });
});

describe('drafts (MOB-OFF-01)', () => {
  it('reads back what was saved, with its request id', () => {
    const d = parseDraft(JSON.stringify({ text: 'Hi', requestId: 'abc', sentText: 'Hi' }));
    expect(d).toEqual({ text: 'Hi', requestId: 'abc', sentText: 'Hi', failure: null });
  });

  it('drops a malformed draft or request id', () => {
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft('nope')).toBeNull();
    expect(parseDraft('{"text":5}')).toBeNull();
    expect(parseDraft(JSON.stringify({ text: 'Hi', requestId: 'bad id', sentText: 'Hi' }))).toEqual({
      text: 'Hi',
      requestId: null,
      sentText: null,
      failure: null,
    });
  });
});
