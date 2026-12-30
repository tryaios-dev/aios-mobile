// Shapes of device-api v1 section 4. Later versions add optional fields only, so every reader
// ignores fields it does not know.

export const API_MAJOR = 1;

export type CallName =
  | 'hello'
  | 'projects'
  | 'conversations'
  | 'open'
  | 'new'
  | 'send'
  | 'generation'
  | 'stop'
  | 'search'
  | 'collections'
  | 'disconnect';

export type ErrorCode =
  | 'device'
  | 'locked'
  /** Phone access is off at the computer; the pairing stays (device API v1, DEV-01). */
  | 'off'
  /** AIOS on the computer is starting (a connector close reason, section 3); retried soon. */
  | 'starting'
  /** "Disconnect now" at the computer ended this session; the pairing stays (a close reason). */
  | 'disconnected'
  | 'not_found'
  | 'read_only'
  | 'busy'
  | 'duplicate'
  | 'invalid'
  | 'update_app'
  | 'unavailable'
  | 'internal'
  /** 504 from `stop`: Stop was asked, but the computer's AI is still ending the answer. */
  | 'stopping';

/** Errors made on the phone, never sent by the host. */
export type LocalErrorCode =
  | 'no_wifi'
  /** On Wi-Fi, but not on the computer's network, and remote access is off there. */
  | 'not_on_link'
  | 'unreachable'
  | 'timeout'
  | 'auth_required'
  | 'key_invalidated'
  | 'not_paired'
  | 'too_large'
  | 'bad_reply'
  /** A send with knowledge on found its collection withdrawn from this phone (DEV-02). */
  | 'collection_gone';

export type AnyErrorCode = ErrorCode | LocalErrorCode;

export interface Hello {
  api: number;
  host_name: string;
  device_name: string;
  locked: boolean;
  projects: number;
  collections: number;
  /** Remote access relays (DEV-10); read by the native module. Optional: older hosts omit it. */
  relays?: string[];
}

export interface Project {
  id: string;
  name: string;
  classification: string;
}

export interface Conversation {
  id: string;
  title: string;
  classification: string;
  updated_at: string;
  /** Null for a conversation with no messages yet (the host's last_message_preview). */
  preview: string | null;
  read_only: boolean;
}

export interface Source {
  n: number;
  name: string | null;
  page: number | string | null;
  place: string | null;
  text: string | null;
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  status: string;
  created_at: string;
  classification: string;
  knowledge: boolean;
  sources: Source[];
  lines: string[];
  /** The desktop badge's AI model words, e.g. "Light · MiniCPM5 2B"; null on a question or when unknown (MOB-CHAT-07). */
  model?: string | null;
  /** Where the answer ran: "This computer", "Company server" or "Linked AI model"; null on a question. */
  place?: string | null;
}

export interface Collection {
  name: string;
  documents: number;
  /** The collection's security level; null from a host that does not say. */
  level: string | null;
}

export interface SearchHit {
  conversation_id: string;
  /** The conversation's title (MOB-CHAT-02). Optional: older hosts do not send it. */
  title?: string;
  project_id: string;
  message_id: string;
  snippet: string;
  created_at: string;
}

export interface Generation {
  generating: boolean;
  message_id: string | null;
  phase: string | null;
  /** The text so far; null when nothing is being written. */
  text: string | null;
}

export interface CallMap {
  hello: { args: { api: number[] }; data: Hello };
  projects: { args: Record<string, never>; data: { projects: Project[] } };
  conversations: {
    args: { project_id: string };
    data: { conversations: Conversation[]; held_back: number };
  };
  open: {
    args: { conversation_id: string; before: string | null; limit: number };
    data: { conversation: Conversation; messages: Message[]; more: boolean };
  };
  new: { args: { project_id: string; title: string | null }; data: { conversation: Conversation } };
  generation: { args: { conversation_id: string }; data: Generation };
  stop: { args: { conversation_id: string }; data: { message: Message } };
  search: { args: { q: string }; data: { hits: SearchHit[] } };
  collections: { args: Record<string, never>; data: { collections: Collection[] } };
  disconnect: { args: Record<string, never>; data: Record<string, never> };
}

export type UnaryCall = keyof CallMap;

export interface SendArgs {
  conversation_id: string;
  request_id: string;
  text: string;
  knowledge: boolean;
  collection: string | null;
}

export type SendEvent =
  | { event: 'started'; data: Record<string, unknown> }
  | { event: 'phase'; data: { phase?: string } & Record<string, unknown> }
  | { event: 'delta'; data: { text?: string } & Record<string, unknown> }
  | { event: 'done'; data: { message: Message } }
  | { event: 'error'; data: { error?: string } & Record<string, unknown> };
