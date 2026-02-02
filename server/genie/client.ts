/**
 * Databricks Genie API client
 * Docs: https://docs.databricks.com/en/genie/conversation-api.html
 */

const GENIE_BASE = '/api/2.0/genie';

export interface GenieStartResponse {
  conversation: {
    id: string;
    space_id: string;
    title: string;
    created_timestamp: number;
    last_updated_timestamp: number;
    user_id: number;
  };
  message: {
    id: string;
    conversation_id: string;
    content: string;
    status: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
    created_timestamp: number;
    error: string | null;
    attachments: GenieAttachment[] | null;
    query_result: unknown;
  };
}

export interface GenieAttachment {
  attachment_id: string;
  type?: string;
  text?: string;
  query?: string;
}

export interface GenieMessageResponse {
  id: string;
  conversation_id: string;
  content: string;
  status: 'IN_PROGRESS' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  created_timestamp: number;
  error: string | null;
  attachments: GenieAttachment[] | null;
}

export class GenieClient {
  private host: string;
  private token: string;
  private spaceId: string;

  constructor(host: string, token: string, spaceId: string) {
    this.host = host.replace(/\/$/, '');
    this.token = token;
    this.spaceId = spaceId;
  }

  private async request<T>(
    method: string,
    path: string,
    body?: object
  ): Promise<T> {
    const url = `${this.host}${path}`;
    const res = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Genie API error ${res.status}: ${err}`);
    }
    return res.json() as Promise<T>;
  }

  /** Start a new conversation with initial question */
  async startConversation(content: string): Promise<GenieStartResponse> {
    return this.request('POST', `${GENIE_BASE}/spaces/${this.spaceId}/start-conversation`, {
      content,
    });
  }

  /** Send follow-up message in existing conversation */
  async sendMessage(conversationId: string, content: string): Promise<{ message: GenieMessageResponse }> {
    return this.request('POST', `${GENIE_BASE}/spaces/${this.spaceId}/conversations/${conversationId}/messages`, {
      content,
    });
  }

  /** Poll message status until COMPLETED, FAILED, or CANCELLED */
  async getMessage(conversationId: string, messageId: string): Promise<GenieMessageResponse> {
    return this.request('GET', `${GENIE_BASE}/spaces/${this.spaceId}/conversations/${conversationId}/messages/${messageId}`);
  }

  /** Poll until message is done (with exponential backoff) */
  async pollUntilComplete(
    conversationId: string,
    messageId: string,
    maxWaitMs = 10 * 60 * 1000
  ): Promise<GenieMessageResponse> {
    const start = Date.now();
    let delay = 1000;

    while (Date.now() - start < maxWaitMs) {
      const msg = await this.getMessage(conversationId, messageId);
      if (['COMPLETED', 'FAILED', 'CANCELLED'].includes(msg.status)) {
        return msg;
      }
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay * 1.5, 60000);
    }
    throw new Error('Genie response timeout');
  }

  /** Get query result for an attachment */
  async getQueryResult(
    conversationId: string,
    messageId: string,
    attachmentId: string
  ): Promise<unknown> {
    return this.request(
      'GET',
      `${GENIE_BASE}/spaces/${this.spaceId}/conversations/${conversationId}/messages/${messageId}/attachments/${attachmentId}/query-result`
    );
  }
}
