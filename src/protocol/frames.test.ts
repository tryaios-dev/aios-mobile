import { base64UrlDecode, base64UrlEncode, utf8Decode, utf8Encode, utf8Length } from './bytes';
import { FrameError, MAX_FRAME_BYTES, decodeReply, encodeRequest, isFrameId, isLastFrame, toErrorCode } from './frames';
import { isSocketAddress } from './qr';
import { sha256 } from './sha256';

describe('bytes', () => {
  it('encodes UTF-8 like the platform does', () => {
    for (const s of ['', 'abc', 'é日🙂', 'Grüße — “quotes”']) {
      expect(Array.from(utf8Encode(s))).toEqual(Array.from(Buffer.from(s, 'utf8')));
      expect(utf8Length(s)).toBe(Buffer.byteLength(s, 'utf8'));
      expect(utf8Decode(utf8Encode(s))).toBe(s);
    }
  });

  it('hashes non-ASCII text by its UTF-8 bytes', () => {
    const hex = Array.from(sha256(utf8Encode('é日🙂')), (b) => b.toString(16).padStart(2, '0')).join('');
    expect(hex).toBe('ff7ba011e310a34506fe1a8b25cb0661b52404d4112cd925f36814d57a13d89a');
  });

  it('refuses malformed UTF-8', () => {
    expect(utf8Decode(Uint8Array.from([0xc3]))).toBeNull();
    expect(utf8Decode(Uint8Array.from([0xc0, 0x80]))).toBeNull(); // overlong
    expect(utf8Decode(Uint8Array.from([0xed, 0xa0, 0x80]))).toBeNull(); // surrogate
    expect(utf8Decode(Uint8Array.from([0xff]))).toBeNull();
  });

  it('round-trips base64url without padding and refuses other alphabets', () => {
    for (const n of [0, 1, 2, 3, 31, 32, 33]) {
      const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) & 0xff);
      const text = base64UrlEncode(bytes);
      expect(text).toBe(Buffer.from(bytes).toString('base64url'));
      expect(Array.from(base64UrlDecode(text) ?? [])).toEqual(Array.from(bytes));
    }
    expect(base64UrlDecode('ab+c')).toBeNull();
    expect(base64UrlDecode('abc=')).toBeNull();
    expect(base64UrlDecode('a')).toBeNull();
    expect(base64UrlDecode('AB')).toBeNull(); // non-zero leftover bits
  });
});

describe('socket addresses in the QR code', () => {
  it.each(['192.168.1.20:51234', '10.0.0.1:1', '[fe80::1]:51234', '[2001:db8::5]:65535'])('accepts %s', (a) =>
    expect(isSocketAddress(a)).toBe(true),
  );
  it.each(['192.168.1.20', '192.168.1.256:1', 'host:80', '[fe80::1]', '1.2.3.4:0', '1.2.3.4:65536', 'fe80::1:80'])(
    'refuses %s',
    (a) => expect(isSocketAddress(a)).toBe(false),
  );
});

describe('request frames', () => {
  it('writes the envelope of section 3', () => {
    const json = encodeRequest('abc_-1', 'open', { conversation_id: 'c1', before: null, limit: 30 });
    expect(JSON.parse(json)).toEqual({
      v: 1,
      id: 'abc_-1',
      call: 'open',
      args: { conversation_id: 'c1', before: null, limit: 30 },
    });
  });

  it('allows ids of 1 to 64 characters from [A-Za-z0-9_-] only', () => {
    expect(isFrameId('a')).toBe(true);
    expect(isFrameId('a'.repeat(64))).toBe(true);
    expect(isFrameId('')).toBe(false);
    expect(isFrameId('a'.repeat(65))).toBe(false);
    expect(isFrameId('a b')).toBe(false);
    expect(() => encodeRequest('bad id', 'hello', {})).toThrow(FrameError);
  });

  it('refuses a frame over 65536 bytes, counted in UTF-8', () => {
    const envelope = encodeRequest('x', 'send', { text: '' }).length;
    const fits = 'a'.repeat(MAX_FRAME_BYTES - envelope);
    expect(utf8Length(encodeRequest('x', 'send', { text: fits }))).toBe(MAX_FRAME_BYTES);
    expect(() => encodeRequest('x', 'send', { text: `${fits}a` })).toThrow(new FrameError('too_large'));
    // 20000 three-byte characters are 60000 bytes: a full-length message still fits.
    expect(() => encodeRequest('x', 'send', { text: '日'.repeat(20000) })).not.toThrow();
    expect(() => encodeRequest('x', 'send', { text: '日'.repeat(22000) })).toThrow(FrameError);
  });
});

describe('reply frames', () => {
  it('reads ok, error and event replies', () => {
    expect(decodeReply('{"id":"a","ok":true,"data":{"n":1}}', 'a')).toEqual({ kind: 'ok', id: 'a', data: { n: 1 } });
    expect(decodeReply('{"id":"a","ok":false,"error":"busy"}', 'a')).toEqual({
      kind: 'error',
      id: 'a',
      code: 'busy',
      data: {},
    });
    expect(decodeReply('{"id":"a","event":"delta","data":{"text":"Hi"}}', 'a')).toEqual({
      kind: 'event',
      id: 'a',
      event: 'delta',
      data: { text: 'Hi' },
    });
  });

  it('keeps extra fields of an error, such as the conversation of a duplicate', () => {
    const r = decodeReply('{"id":"a","ok":false,"error":"duplicate","conversation_id":"c9"}', 'a');
    expect(r).toEqual({ kind: 'error', id: 'a', code: 'duplicate', data: { conversation_id: 'c9' } });
  });

  it('reads an unknown error code as internal', () => {
    expect(toErrorCode('something_new')).toBe('internal');
    expect(toErrorCode(42)).toBe('internal');
    expect(toErrorCode('not_found')).toBe('not_found');
    expect(toErrorCode('stopping')).toBe('stopping');
    expect(decodeReply('{"id":"a1","ok":false,"error":"stopping"}', 'a1')).toEqual({ kind: 'error', id: 'a1', code: 'stopping', data: {} });
  });

  it('ignores unknown fields from a newer host', () => {
    expect(decodeReply('{"id":"a","ok":true,"data":{},"v2_hint":1}', 'a')).toEqual({ kind: 'ok', id: 'a', data: {} });
  });

  it('refuses frames that are not replies, or belong to another request', () => {
    expect(decodeReply('not json', 'a')).toBeNull();
    expect(decodeReply('[]', 'a')).toBeNull();
    expect(decodeReply('{"ok":true}', 'a')).toBeNull();
    expect(decodeReply('{"id":"b","ok":true}', 'a')).toBeNull();
    expect(decodeReply('{"id":"a","event":"surprise"}', 'a')).toBeNull();
    expect(decodeReply('{"id":"a"}', 'a')).toBeNull();
  });

  it('knows which frame ends a send stream', () => {
    const ev = (event: string) => decodeReply(`{"id":"a","event":"${event}","data":{}}`, 'a')!;
    expect(isLastFrame(ev('started'))).toBe(false);
    expect(isLastFrame(ev('phase'))).toBe(false);
    expect(isLastFrame(ev('delta'))).toBe(false);
    expect(isLastFrame(ev('done'))).toBe(true);
    expect(isLastFrame(ev('error'))).toBe(true);
    expect(isLastFrame(decodeReply('{"id":"a","ok":false,"error":"busy"}', 'a')!)).toBe(true);
  });
});
