/**
 * Shared types for Databricks Genie Chat App
 */

/** Scope/context injected before every Genie call. All fields optional for empty context. */
export interface GenieContext {
  tenant_id?: string;
  allowed_catalogs?: string[];
  allowed_schemas?: string[];
  time_range?: string;
  user_role?: string;
  metrics?: string[];
}

/** Chat message role */
export type MessageRole = 'user' | 'assistant' | 'system';

/** Message in conversation history */
export interface Message {
  message_id: string;
  conversation_id: string;
  role: MessageRole;
  content: string;
  created_at: string;
  /** Generated SQL (if any) from Genie response */
  sql?: string;
  /** Attachment IDs for query results */
  attachment_ids?: string[];
}

/** Conversation metadata */
export interface Conversation {
  conversation_id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
  context_json: string;
  /** Databricks Genie conversation ID (for follow-ups) */
  genie_conversation_id?: string;
}
