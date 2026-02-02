# Databricks Genie Chat App

A React + Node.js application that integrates with **Databricks Genie** (Research Agent) for natural language data insights. Features a ChatGPT-like UI, conversation history, context injection, and SQL transparency.

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────────┐
│   React Client  │────▶│  Node.js API    │────▶│  Databricks Genie   │
│   (Chat UI)     │     │  (Express)      │     │  (Unity Catalog)    │
└─────────────────┘     └────────┬────────┘     └─────────────────────┘
                                  │
                                  ▼
                         ┌─────────────────┐
                         │  SQLite (DB)    │
                         │  Conversations  │
                         │  Messages       │
                         └─────────────────┘
```

## Prerequisites

- Node.js 18+
- Databricks workspace with Genie enabled
- A configured Genie space with annotated data
- Personal Access Token (PAT) or OAuth token

## Setup

1. **Clone and install**

   ```bash
   cd databricks-genie-app
   npm install
   ```

2. **Configure environment**

   ```bash
   cp .env.example .env
   ```

   Edit `.env` with your Databricks credentials:

   ```
   DATABRICKS_HOST=https://your-workspace.cloud.databricks.com
   DATABRICKS_TOKEN=your-personal-access-token
   GENIE_SPACE_ID=your-genie-space-id
   PORT=3001
   ```

   > ⚠️ **Never** expose `DATABRICKS_TOKEN` in the browser. The backend owns all Genie API calls.

3. **Initialize database**

   ```bash
   npm run db:init
   ```

4. **Run development**

   ```bash
   npm run dev
   ```

   - Frontend: http://localhost:5174  
   - Backend API: http://localhost:3001

## Features

- **Chat UI** – ChatGPT-style interface with message history
- **Context injection** – Tenant, catalogs, schemas, time range, and role scoped per request
- **Conversation history** – Stored in SQLite; resume, rename, delete
- **SQL transparency** – Toggle to view generated SQL for power users
- **Governance** – Unity Catalog enforces row-level security; backend controls context

## Context Object

Scope is maintained via a context object injected before every Genie call:

```json
{
  "tenant_id": "dealer_123",
  "allowed_catalogs": ["sales_uc"],
  "allowed_schemas": ["channel_loyalty"],
  "time_range": "last_90_days",
  "user_role": "regional_manager",
  "metrics": ["revenue", "points_earned", "redemption_rate"]
}
```

Customize this in `client/lib/api.ts` (defaultContext) and when calling `sendMessage`.

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/conversations` | List conversations |
| POST | `/api/conversations` | Create conversation |
| GET | `/api/conversations/:id` | Get conversation + messages |
| PATCH | `/api/conversations/:id` | Rename conversation |
| DELETE | `/api/conversations/:id` | Delete conversation |
| POST | `/api/conversations/:id/messages` | Send message, get Genie response |

## Production Build

```bash
npm run build
npm start
```

Serves the built client from `dist/client` and API from the same process.

## References

- [Databricks Genie Conversation API](https://docs.databricks.com/en/genie/conversation-api.html)
- [Research Agent in Genie](https://docs.databricks.com/en/genie/research-agent.html)
