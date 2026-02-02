import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  listConversations,
  createConversation,
  getConversation,
  renameConversation,
  deleteConversation,
  sendMessage,
  emptyContext,
  type Conversation,
  type Message,
} from '../lib/api';

export default function ChatPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [current, setCurrent] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSql, setShowSql] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [editingTitle, setEditingTitle] = useState<string | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const { conversations: list } = await listConversations();
      setConversations(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load conversations');
    }
  }, []);

  const loadConversation = useCallback(
    async (id: string) => {
      try {
        setError(null);
        const data = await getConversation(id);
        setCurrent({
          conversation_id: data.conversation_id,
          user_id: data.user_id,
          title: data.title,
          created_at: data.created_at,
          updated_at: data.updated_at,
        });
        setMessages(data.messages || []);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load conversation');
      }
    },
    []
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (conversationId) {
      loadConversation(conversationId);
    } else {
      setCurrent(null);
      setMessages([]);
    }
  }, [conversationId, loadConversation]);

  const handleNewChat = async () => {
    try {
      setLoading(true);
      const { conversation_id } = await createConversation(emptyContext);
      navigate(`/chat/${conversation_id}`);
      loadConversations();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to create chat');
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? input).trim();
    if (!text || loading) return;

    let convId = conversationId;
    if (!convId) {
      try {
        const { conversation_id } = await createConversation(emptyContext, text.slice(0, 50));
        convId = conversation_id;
        navigate(`/chat/${convId}`);
        loadConversations();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to create conversation');
        return;
      }
    }

    if (!promptOverride) setInput('');
    setMessages((prev) => [...prev, { message_id: '', conversation_id: convId!, role: 'user', content: text, created_at: new Date().toISOString() }]);
    setLoading(true);
    setError(null);

    try {
      const { user_message, assistant_message } = await sendMessage(convId!, text, emptyContext);
      setMessages((prev) => {
        const withoutPlaceholder = prev.filter((m) => m.message_id || m.content !== text);
        return [...withoutPlaceholder, user_message, assistant_message];
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to get response');
      setMessages((prev) => prev.filter((m) => m.content !== text || m.message_id));
    } finally {
      setLoading(false);
    }
  };

  const handleRename = async (id: string, newTitle: string) => {
    try {
      await renameConversation(id, newTitle);
      setConversations((prev) => prev.map((c) => (c.conversation_id === id ? { ...c, title: newTitle } : c)));
      if (current?.conversation_id === id) setCurrent((c) => (c ? { ...c, title: newTitle } : null));
      setEditingTitle(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to rename');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.conversation_id !== id));
      if (conversationId === id) {
        navigate('/chat');
        setCurrent(null);
        setMessages([]);
      }
      setEditingTitle(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delete');
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-primary)]">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-0'
        } flex flex-col border-r border-[var(--border)] bg-[var(--bg-secondary)] transition-all duration-200 overflow-hidden shrink-0`}
      >
        <div className="p-3 flex items-center justify-between border-b border-[var(--border)]">
          <span className="font-semibold text-[var(--accent)]">Genie Chat</span>
          <button
            onClick={() => setSidebarOpen(false)}
            className="p-1.5 rounded hover:bg-[var(--bg-tertiary)] text-[var(--text-muted)]"
            aria-label="Close sidebar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <button
          onClick={handleNewChat}
          disabled={loading}
          className="m-3 py-2.5 px-4 rounded-lg bg-[var(--accent)] text-[var(--bg-primary)] font-medium hover:bg-[var(--accent-dim)] disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          New Chat
        </button>
        <div className="flex-1 overflow-y-auto p-2">
          {conversations.map((c) => (
            <div
              key={c.conversation_id}
              className={`group flex items-center gap-2 rounded-lg px-3 py-2 mb-1 cursor-pointer ${
                conversationId === c.conversation_id ? 'bg-[var(--bg-tertiary)]' : 'hover:bg-[var(--bg-tertiary)]'
              }`}
            >
              <button
                onClick={() => navigate(`/chat/${c.conversation_id}`)}
                className="flex-1 min-w-0 text-left truncate text-sm"
              >
                {editingTitle === c.conversation_id ? (
                  <input
                    type="text"
                    defaultValue={c.title}
                    className="w-full bg-transparent border-b border-[var(--accent)] outline-none py-0.5"
                    autoFocus
                    onBlur={(e) => {
                      const v = e.target.value.trim();
                      if (v) handleRename(c.conversation_id, v);
                      else setEditingTitle(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        const v = (e.target as HTMLInputElement).value.trim();
                        if (v) handleRename(c.conversation_id, v);
                        setEditingTitle(null);
                      }
                    }}
                  />
                ) : (
                  <span>{c.title}</span>
                )}
              </button>
              {editingTitle !== c.conversation_id && (
                <div className="flex opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => setEditingTitle(c.conversation_id)}
                    className="p-1 rounded hover:bg-[var(--border)] text-[var(--text-muted)]"
                    aria-label="Rename"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => handleDelete(c.conversation_id)}
                    className="p-1 rounded hover:bg-red-500/20 text-red-400"
                    aria-label="Delete"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </aside>

      {!sidebarOpen && (
        <button
          onClick={() => setSidebarOpen(true)}
          className="fixed left-0 top-1/2 -translate-y-1/2 z-10 p-2 bg-[var(--bg-secondary)] border border-[var(--border)] rounded-r-lg text-[var(--text-muted)] hover:text-[var(--accent)]"
          aria-label="Open sidebar"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      )}

      {/* Main chat area */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-[var(--border)] bg-[var(--bg-secondary)]">
          <h1 className="font-semibold text-lg truncate">{current?.title || 'New Chat'}</h1>
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-2 text-sm text-[var(--text-muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={showSql}
                onChange={(e) => setShowSql(e.target.checked)}
                className="rounded border-[var(--border)]"
              />
              Show SQL
            </label>
          </div>
        </header>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {error && (
            <div className="rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 text-sm">
              {error}
            </div>
          )}
          {messages.length === 0 && !loading && (
            <div className="flex flex-col items-center justify-center h-full text-center text-[var(--text-muted)]">
              <div className="w-16 h-16 rounded-full bg-[var(--bg-tertiary)] flex items-center justify-center mb-4">
                <svg className="w-8 h-8 text-[var(--accent)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
                </svg>
              </div>
              <p className="text-lg font-medium text-[var(--text-primary)] mb-1">Channel Loyalty Insights</p>
              <p className="text-sm max-w-md mb-6">
                Ask questions about revenue, points earned, redemption rates, and dealer performance. Try: &quot;Show top dealers by points redemption&quot; or &quot;Compare last month vs this month&quot;
              </p>
              <div className="flex flex-wrap gap-2 justify-center">
                {['Show top dealers by points redemption', 'Compare last month vs this month', 'Why did redemptions drop in South zone?'].map((q) => (
                  <button
                    key={q}
                    onClick={() => setInput(q)}
                    className="px-4 py-2 rounded-lg bg-[var(--bg-tertiary)] hover:bg-[var(--border)] text-sm transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <div
              key={m.message_id || m.content.slice(0, 20)}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                  m.role === 'user'
                    ? 'bg-[var(--accent)] text-[var(--bg-primary)]'
                    : 'bg-[var(--bg-tertiary)] border border-[var(--border)]'
                }`}
              >
                <div
                  className="whitespace-pre-wrap text-sm [&>strong]:font-semibold [&>strong]:text-[var(--accent)]"
                  dangerouslySetInnerHTML={{
                    __html: (m.content || '').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'),
                  }}
                />
                {m.role === 'assistant' && m.suggested_questions?.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-[var(--border)]">
                    <p className="text-xs text-[var(--text-muted)] mb-2">Suggested follow-ups:</p>
                    <div className="flex flex-wrap gap-2">
                      {m.suggested_questions.map((q) => (
                        <button
                          key={q}
                          onClick={() => handleSend(q)}
                          className="px-3 py-1.5 rounded-lg bg-[var(--bg-primary)] hover:bg-[var(--accent)] hover:text-[var(--bg-primary)] text-xs transition-colors text-left"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {m.role === 'assistant' && m.sql && showSql && (
                  <details className="mt-3 pt-3 border-t border-[var(--border)]">
                    <summary className="cursor-pointer text-xs text-[var(--accent)] font-mono">View SQL</summary>
                    <pre className="mt-2 p-3 rounded bg-[var(--bg-primary)] text-xs font-mono overflow-x-auto">{m.sql}</pre>
                  </details>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="rounded-2xl px-4 py-3 bg-[var(--bg-tertiary)] border border-[var(--border)]">
                <div className="flex gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        <div className="shrink-0 p-4 border-t border-[var(--border)] bg-[var(--bg-secondary)]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex gap-3 max-w-3xl mx-auto"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about revenue, points, redemptions..."
              disabled={loading}
              className="flex-1 px-4 py-3 rounded-xl bg-[var(--bg-tertiary)] border border-[var(--border)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] focus:border-transparent disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-6 py-3 rounded-xl bg-[var(--accent)] text-[var(--bg-primary)] font-medium hover:bg-[var(--accent-dim)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              Send
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
