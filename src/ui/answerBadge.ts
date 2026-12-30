// The words above an answer, as the desktop shows them (MOB-CHAT-07):
// "This computer · Light · MiniCPM5 2B · 17:46". Parts that are null are left out; a question
// has no badge. Pure, so it is unit-tested.

import type { Message, SearchHit } from '../protocol/types';

/** "17:46": hours and minutes, 24-hour, in the phone's time zone (desktop formatTime, en-GB). */
export function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function present(s: string | null | undefined): s is string {
  return typeof s === 'string' && s.trim() !== '';
}

export interface AnswerBadge {
  /** Where it ran, shown first in green when it is this computer; null when not sent. */
  place: string | null;
  /** The rest, already joined: model and time. */
  rest: string[];
  /** The whole line as read out. */
  text: string;
}

/**
 * The badge of an answer, or null for a question. A host older than these fields sends neither
 * `model` nor `place`; the answer is then still named, as before, "AIOS on <computer>".
 */
export function answerBadge(m: Message, hostName: string | null = null): AnswerBadge | null {
  if (m.role !== 'assistant') return null;
  const time = formatTime(m.created_at);
  const older = m.model === undefined && m.place === undefined;
  const place = older ? `AIOS${hostName ? ` on ${hostName}` : ''}` : present(m.place) ? m.place.trim() : null;
  const rest = [present(m.model) ? m.model.trim() : null, time || null].filter((x): x is string => x !== null);
  const parts = place ? [place, ...rest] : rest;
  return { place, rest, text: parts.join(' · ') };
}

/** A search hit's heading: its conversation's title (MOB-CHAT-02). */
export function hitTitle(h: SearchHit): string {
  return present(h.title) ? h.title.trim() : 'Untitled conversation';
}
