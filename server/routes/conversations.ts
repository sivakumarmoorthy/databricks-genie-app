import { Router } from 'express';
import { z } from 'zod';
import { db, uuid } from '../db/index.js';
import { GenieClient } from '../genie/client.js';
import { injectContext } from '../genie/context.js';
import type { GenieContext } from '../../shared/types.js';

const router = Router();

const contextSchema = z.object({
  tenant_id: z.string().optional(),
  allowed_catalogs: z.array(z.string()).optional(),
  allowed_schemas: z.array(z.string()).optional(),
  time_range: z.string().optional(),
  user_role: z.string().optional(),
  metrics: z.array(z.string()).optional(),
});

const sendMessageSchema = z.object({
  prompt: z.string().min(1),
  context: contextSchema.optional(),
  debug: z.boolean().optional(),
});

const createConversationSchema = z.object({
  title: z.string().optional(),
  context: contextSchema.optional(),
});

/** Empty context – no scope injection */
const emptyContext: GenieContext = {};

function getGenieClient(): GenieClient {
  const host = process.env.DATABRICKS_HOST;
  const token = process.env.DATABRICKS_TOKEN;
  const spaceId = process.env.GENIE_SPACE_ID;
  if (!host || !token || !spaceId) {
    throw new Error('Missing DATABRICKS_HOST, DATABRICKS_TOKEN, or GENIE_SPACE_ID');
  }
  return new GenieClient(host, token, spaceId);
}

/** List conversations for a user */
router.get('/conversations', (req, res) => {
  const userId = (req.query.user_id as string) || 'default_user';
  const rows = db.prepare(`
    SELECT conversation_id, user_id, title, created_at, updated_at
    FROM conversation
    WHERE user_id = ?
    ORDER BY updated_at DESC
    LIMIT 50
  `).all(userId) as Array<{ conversation_id: string; user_id: string; title: string; created_at: string; updated_at: string }>;
  res.json({ conversations: rows });
});

/** Create new conversation */
router.post('/conversations', (req, res) => {
  const parsed = createConversationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { title = 'New Chat', context } = parsed.data;
  const userId = (req.query.user_id as string) || 'default_user';
  const convId = uuid();
  const contextJson = JSON.stringify(context ?? emptyContext);

  db.prepare(`
    INSERT INTO conversation (conversation_id, user_id, title, context_json)
    VALUES (?, ?, ?, ?)
  `).run(convId, userId, title, contextJson);

  res.status(201).json({
    conversation_id: convId,
    title,
    created_at: new Date().toISOString(),
  });
});

/** Get conversation with messages */
router.get('/conversations/:id', (req, res) => {
  const { id } = req.params;
  const conv = db.prepare('SELECT * FROM conversation WHERE conversation_id = ?').get(id) as Record<string, unknown> | undefined;
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });

  let rawMessages: Array<Record<string, unknown>>;
  try {
    rawMessages = db.prepare(`
      SELECT message_id, conversation_id, role, content, created_at, sql, attachment_ids, suggested_questions
      FROM message
      WHERE conversation_id = ?
      ORDER BY created_at ASC
    `).all(id) as Array<Record<string, unknown>>;
  } catch {
    rawMessages = db.prepare(`
      SELECT message_id, conversation_id, role, content, created_at, sql, attachment_ids
      FROM message
      WHERE conversation_id = ?
      ORDER BY created_at ASC
    `).all(id) as Array<Record<string, unknown>>;
  }

  const messages = rawMessages.map((m) => {
    const sug = m.suggested_questions;
    if (typeof sug === 'string') {
      try {
        m.suggested_questions = JSON.parse(sug) as string[];
      } catch {
        m.suggested_questions = [];
      }
    }
    return m;
  });

  res.json({
    ...conv,
    messages,
  });
});

/** Rename conversation */
router.patch('/conversations/:id', (req, res) => {
  const { id } = req.params;
  const { title } = req.body;
  if (!title || typeof title !== 'string') {
    return res.status(400).json({ error: 'title required' });
  }
  const result = db.prepare(`
    UPDATE conversation SET title = ?, updated_at = datetime('now') WHERE conversation_id = ?
  `).run(title, id);
  if (result.changes === 0) return res.status(404).json({ error: 'Conversation not found' });
  res.json({ ok: true });
});

/** Delete conversation */
router.delete('/conversations/:id', (req, res) => {
  const { id } = req.params;
  db.prepare('DELETE FROM message WHERE conversation_id = ?').run(id);
  const result = db.prepare('DELETE FROM conversation WHERE conversation_id = ?').run(id);
  if (result.changes === 0) return res.status(404).json({ error: 'Conversation not found' });
  res.json({ ok: true });
});

/** Send message and get Genie response */
router.post('/conversations/:id/messages', async (req, res) => {
  const { id: conversationId } = req.params;
  const parsed = sendMessageSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const { prompt, context, debug } = parsed.data;
  const ctx = context ?? emptyContext;

  const conv = db.prepare('SELECT * FROM conversation WHERE conversation_id = ?').get(conversationId) as Record<string, unknown> | undefined;
  if (!conv) return res.status(404).json({ error: 'Conversation not found' });

  const userMessageId = uuid();
  db.prepare(`
    INSERT INTO message (message_id, conversation_id, role, content)
    VALUES (?, ?, 'user', ?)
  `).run(userMessageId, conversationId, prompt);

  const contentForGenie = injectContext(prompt, ctx);

  try {
    const client = getGenieClient();
    let genieConvId = conv.genie_conversation_id as string | undefined;

    let genieMessage: { id: string; status: string } | undefined;

    if (!genieConvId) {
      const startRes = await client.startConversation(contentForGenie);
      const convObj = startRes?.conversation;
      const msgObj = startRes?.message;
      if (!convObj?.id || !msgObj?.id) {
        throw new Error(`Unexpected Genie start-conversation response: ${JSON.stringify(startRes)}`);
      }
      genieConvId = convObj.id;
      genieMessage = msgObj;
      db.prepare(`
        UPDATE conversation SET genie_conversation_id = ?, updated_at = datetime('now') WHERE conversation_id = ?
      `).run(genieConvId, conversationId);
    } else {
      const msgRes = await client.sendMessage(genieConvId, contentForGenie);
      genieMessage = msgRes?.message ?? (msgRes as unknown as { id?: string; status?: string });
      if (!genieMessage?.id) {
        throw new Error(`Unexpected Genie send-message response: ${JSON.stringify(msgRes)}`);
      }
    }

    const completed = await client.pollUntilComplete(genieConvId, genieMessage.id);

    let assistantContent = '';
    let sql: string | undefined;
    const attachmentIds: string[] = [];
    let suggestedQuestions: string[] = [];

    if (completed.status === 'FAILED') {
      assistantContent = `Error: ${completed.error || 'Unknown error'}`;
    } else if (completed.attachments?.length) {
      for (const att of completed.attachments) {
        const a = att as Record<string, unknown>;
        const attId = a.attachment_id ?? a.id;
        if (typeof attId === 'string') attachmentIds.push(attId);
        // text can be object { content: "..." } or string
        const attText = a.text;
        if (typeof attText === 'string') {
          assistantContent += attText + '\n\n';
        } else if (attText && typeof attText === 'object' && typeof (attText as Record<string, unknown>).content === 'string') {
          assistantContent += (attText as Record<string, string>).content + '\n\n';
        }
        // query can be object { query: "SELECT ..." }
        const attQuery = a.query;
        if (typeof attQuery === 'string') {
          sql = attQuery;
        } else if (attQuery && typeof attQuery === 'object' && typeof (attQuery as Record<string, unknown>).query === 'string') {
          sql = (attQuery as Record<string, string>).query;
        }
        // suggested_questions: { questions: ["...", ...] }
        const sug = a.suggested_questions;
        if (sug && typeof sug === 'object' && Array.isArray((sug as Record<string, unknown>).questions)) {
          suggestedQuestions = (sug as Record<string, string[]>).questions.filter((q): q is string => typeof q === 'string');
        }
      }
      assistantContent = assistantContent.trim() || 'No response.';
    } else {
      assistantContent = 'No response.';
    }

    const assistantMessageId = uuid();
    const attachmentIdsJson = JSON.stringify(attachmentIds);
    const suggestedQuestionsJson = JSON.stringify(suggestedQuestions);
    const contentToStore = String(assistantContent ?? '');
    const sqlToStore = sql ?? null;
    try {
      db.prepare(`
        INSERT INTO message (message_id, conversation_id, role, content, sql, attachment_ids, suggested_questions)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(assistantMessageId, conversationId, 'assistant', contentToStore, sqlToStore, attachmentIdsJson, suggestedQuestionsJson);
    } catch {
      db.prepare(`
        INSERT INTO message (message_id, conversation_id, role, content, sql, attachment_ids)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(assistantMessageId, conversationId, 'assistant', contentToStore, sqlToStore, attachmentIdsJson);
    }

    db.prepare(`UPDATE conversation SET updated_at = datetime('now') WHERE conversation_id = ?`).run(conversationId);

    const payload: Record<string, unknown> = {
      user_message: { message_id: userMessageId, role: 'user', content: prompt, created_at: new Date().toISOString() },
      assistant_message: {
        message_id: assistantMessageId,
        role: 'assistant',
        content: assistantContent,
        sql,
        suggested_questions: suggestedQuestions,
        created_at: new Date().toISOString(),
      },
    };
    if (debug || req.query.debug === '1') {
      payload.genie_raw_response = completed;
    }
    res.json(payload);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    const assistantMessageId = uuid();
    db.prepare(`
      INSERT INTO message (message_id, conversation_id, role, content)
      VALUES (?, ?, ?, ?)
    `).run(assistantMessageId, conversationId, 'assistant', `Error: ${msg}`);
    res.status(500).json({ error: msg });
  }
});

export default router;
