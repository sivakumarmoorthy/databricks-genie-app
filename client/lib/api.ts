import type { GenieContext } from '../../shared/types';

const API = '/api';

export interface Conversation {
  conversation_id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface Message {
  message_id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  created_at: string;
  sql?: string;
  attachment_ids?: string;
  suggested_questions?: string[];
}

/** Empty context – no scope injection; Genie uses only the user prompt. */
export const emptyContext: GenieContext = {};

/** Default context with channel loyalty scope (use when needed). */
export const defaultContext: GenieContext = {
  tenant_id: 'dealer_123',
  allowed_catalogs: ['sales_uc'],
  allowed_schemas: ['channel_loyalty'],
  time_range: 'last_90_days',
  user_role: 'regional_manager',
  metrics: ['revenue', 'points_earned', 'redemption_rate'],
};


export async function listConversations(userId = 'default_user'): Promise<{ conversations: Conversation[] }> {
  const res = await fetch(`${API}/conversations?user_id=${encodeURIComponent(userId)}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function createConversation(
  context: GenieContext = emptyContext,
  title = 'New Chat'
): Promise<{ conversation_id: string; title: string; created_at: string }> {
  const res = await fetch(`${API}/conversations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, context }),
  });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function getConversation(id: string): Promise<{
  conversation_id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
  context_json: string;
  messages: Message[];
}> {
  const res = await fetch(`${API}/conversations/${id}`);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

export async function renameConversation(id: string, title: string): Promise<void> {
  const res = await fetch(`${API}/conversations/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) throw new Error(await res.text());
}

export async function deleteConversation(id: string): Promise<void> {
  const res = await fetch(`${API}/conversations/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(await res.text());
}

export async function sendMessage(
  conversationId: string,
  prompt: string,
  context: GenieContext = emptyContext,
  options?: { debug?: boolean }
): Promise<{
  user_message: Message;
  assistant_message: Message;
  genie_raw_response?: unknown;
}> {
  const res = await fetch(`${API}/conversations/${conversationId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, context, debug: options?.debug }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(err || `HTTP ${res.status}`);
  }
  return res.json();
}
