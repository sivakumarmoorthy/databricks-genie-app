import Database from 'better-sqlite3';
import { join } from 'path';
import { mkdirSync, existsSync } from 'fs';

const dataDir = join(process.cwd(), 'data');
if (!existsSync(dataDir)) mkdirSync(dataDir, { recursive: true });

const dbPath = process.env.DB_PATH || join(dataDir, 'genie.db');
const db = new Database(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS conversation (
    conversation_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT 'New Chat',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    context_json TEXT,
    genie_conversation_id TEXT
  );

  CREATE TABLE IF NOT EXISTS message (
    message_id TEXT PRIMARY KEY,
    conversation_id TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant', 'system')),
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    sql TEXT,
    attachment_ids TEXT,
    FOREIGN KEY (conversation_id) REFERENCES conversation(conversation_id)
  );

  CREATE INDEX IF NOT EXISTS idx_message_conversation ON message(conversation_id);
  CREATE INDEX IF NOT EXISTS idx_conversation_user ON conversation(user_id);
`);

try {
  db.prepare('ALTER TABLE message ADD COLUMN suggested_questions TEXT').run();
} catch {
  // Column may already exist
}

console.log('Database initialized at', dbPath);
db.close();
