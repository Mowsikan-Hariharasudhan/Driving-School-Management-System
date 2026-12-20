import { useEffect, useRef, useState } from 'react';
import { Renderer } from '@openuidev/react-lang';
import {
  Sparkles,
  Send,
  Trash2,
  Code2,
  Square,
  BarChart3,
  Plus,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { SkeletonBlock } from '../components/SkeletonLoader';
import { api, formatDateTime } from '../services/api';
import { firstGearLibrary } from '../openui/firstGearLibrary';

function getStarterPrompts(user) {
  if (user?.role === 'USER') {
    return [
      'Show my course progress and remaining lessons as charts',
      'Am I ready for my Learner’s Licence test?',
      'Show my skill ratings and weak areas to improve',
      'Show my invoice payments and balance due',
    ];
  }
  if (user?.subRole === 'INSTRUCTOR') {
    return [
      'Show a visual summary of my assigned lessons',
      'How many hours have I taught so far?',
      'Show my upcoming schedule and vehicles',
      'Summarize my leave requests and incidents',
    ];
  }
  return [
    'Give me a full business overview with charts and KPIs',
    'Compare revenue by course and keep govt RTO fees separate',
    'Analyze fleet running costs, breakdowns, and insurance expiry',
    'Show the 7-day planned vs actual lesson trend',
    'Which learners are ready for RTO tests right now?',
    'Show instructor workload and monthly payouts',
  ];
}

export default function AssistantPage() {
  const { user } = useAuth();
  const [status, setStatus] = useState({ configured: false, model: '', checked: false });
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [loadingConv, setLoadingConv] = useState(false);

  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [showCodeMap, setShowCodeMap] = useState({});
  const [error, setError] = useState('');
  const abortRef = useRef(null);
  const endRef = useRef(null);

  async function loadConversations() {
    try {
      const res = await api.get('/ai/conversations');
      setConversations(res.data || []);
    } catch {
      // Non-fatal on initial load
    }
  }

  useEffect(() => {
    api.get('/ai/status')
      .then((res) => setStatus({ ...res.data, checked: true }))
      .catch(() => setStatus({ configured: false, model: '', checked: true }));
    loadConversations();
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  function startNewChat() {
    stopStreaming();
    setActiveConvId(null);
    setMessages([]);
    setError('');
    setShowCodeMap({});
  }

  async function selectConversation(convId) {
    if (convId === activeConvId) return;
    stopStreaming();
    setError('');
    setShowCodeMap({});
    setLoadingConv(true);
    try {
      const res = await api.get(`/ai/conversations/${convId}`);
      setActiveConvId(convId);
      setMessages(
        (res.data?.messages || []).map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          model: m.model,
          isStreaming: false,
        }))
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingConv(false);
    }
  }

  async function deleteConversation(e, convId) {
    e.stopPropagation();
    try {
      await api.delete(`/ai/conversations/${convId}`);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        startNewChat();
      }
    } catch (err) {
      setError(err.message);
    }
  }

  async function sendPrompt(text) {
    const prompt = String(text || input).trim();
    if (!prompt || isStreaming) return;

    setError('');
    setInput('');

    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: prompt };
    const assistantId = `a-${Date.now() + 1}`;
    const placeholder = { id: assistantId, role: 'assistant', content: '', isStreaming: true, errors: [] };

    const historyForApi = [...messages, userMsg].map((m) => ({ role: m.role, content: m.content }));
    setMessages((prev) => [...prev, userMsg, placeholder]);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const token = localStorage.getItem('firstgear_token');
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          conversationId: activeConvId,
          messages: historyForApi,
          stream: true,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || `Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split('\n\n');
        buffer = frames.pop() || '';

        for (const frame of frames) {
          const line = frame.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;
          const evt = JSON.parse(jsonStr);

          if (evt.type === 'meta' && evt.conversationId) {
            setActiveConvId(evt.conversationId);
          } else if (evt.type === 'delta') {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: evt.content, isStreaming: true } : m))
            );
          } else if (evt.type === 'done') {
            if (evt.conversationId) setActiveConvId(evt.conversationId);
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: evt.content, isStreaming: false, model: evt.model } : m
              )
            );
            loadConversations();
          } else if (evt.type === 'error') {
            throw new Error(evt.message || 'Assistant failed to generate response.');
          }
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, isStreaming: false } : m)));
      } else {
        setError(err.message);
        setMessages((prev) => prev.filter((m) => m.id !== assistantId || m.content));
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  }

  function stopStreaming() {
    abortRef.current?.abort();
  }

  function handleOpenUIAction(event) {
    const prompt = event?.params?.prompt || event?.humanFriendlyMessage;
    if (prompt && !isStreaming) {
      sendPrompt(prompt);
    }
  }

  const starters = getStarterPrompts(user);
  const activeConv = conversations.find((c) => c.id === activeConvId);

  return (
    <div className="assistant-page">
      {/* Header Bar */}
      <div className="control-bar" style={{ marginBottom: 12 }}>
        <div className="page-title-row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setHistoryOpen((prev) => !prev)}
            title={historyOpen ? 'Hide chat history' : 'Show chat history'}
          >
            {historyOpen ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
          </button>
          <Sparkles size={20} color="#624461" />
          <h1 className="page-title">Analytics Assistant</h1>
          <span className="badge badge-purple">OpenUI Lang</span>
        </div>
        <div className="control-actions">
         
          <button className="btn btn-primary btn-sm" onClick={startNewChat}>
            <Plus size={14} /> New Chat
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      {/* Split Layout: History Sidebar + Chat Stream */}
      <div className={`assistant-workspace${historyOpen ? '' : ' history-collapsed'}`}>
        {historyOpen && (
          <aside className="assistant-history card">
            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%', justifyContent: 'center', marginBottom: 10 }}
              onClick={startNewChat}
            >
              <Plus size={14} /> New Chat
            </button>

            <div className="assistant-history-label">Chat History ({conversations.length})</div>

            <div className="assistant-history-list">
              {conversations.length === 0 ? (
                <div className="assistant-history-empty">No saved chats yet. Start a conversation!</div>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    className={`assistant-history-item${c.id === activeConvId ? ' active' : ''}`}
                    onClick={() => selectConversation(c.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter') selectConversation(c.id); }}
                  >
                    <MessageSquare size={13} style={{ flexShrink: 0, marginTop: 2, opacity: 0.7 }} />
                    <div className="assistant-history-meta">
                      <div className="assistant-history-title">{c.title}</div>
                      <div className="assistant-history-time">
                        {formatDateTime(c.updatedAt)} · {c._count?.messages || 0} msg
                      </div>
                    </div>
                    <button
                      type="button"
                      className="assistant-history-del"
                      title="Delete chat"
                      onClick={(e) => deleteConversation(e, c.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        <div className="assistant-main-col">
          {/* Chat Transcript */}
          <div className="assistant-stream card">
            {loadingConv ? (
              <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }} aria-busy="true" aria-label="Loading conversation">
                <SkeletonBlock width="45%" height={36} radius={10} style={{ alignSelf: 'flex-end' }} />
                <SkeletonBlock width="100%" height={90} radius={10} />
                <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                  <SkeletonBlock height={74} radius={10} />
                  <SkeletonBlock height={74} radius={10} />
                  <SkeletonBlock height={74} radius={10} />
                </div>
                <SkeletonBlock width="100%" height={180} radius={10} />
              </div>
            ) : messages.length === 0 ? (
              <div className="assistant-empty">
                <div className="assistant-hero-icon">
                  <BarChart3 size={28} />
                </div>
                <h2>Ask FirstGear Analytics</h2>
                <p>
                  Powered by <strong>Groq</strong> and <strong>OpenUI Lang</strong>. Every response queries live PostgreSQL data scoped to your role (<strong>{user?.subRole}</strong>) and renders interactive charts, KPI cards, and tables.
                </p>
                <div className="assistant-starter-grid">
                  {starters.map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="assistant-starter"
                      onClick={() => sendPrompt(q)}
                      disabled={isStreaming}
                    >
                      <Sparkles size={13} color="#624461" />
                      <span>{q}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="assistant-messages">
                {activeConv && (
                  <div style={{ fontSize: 11.5, color: '#7c8594', textAlign: 'center', paddingBottom: 2 }}>
                    {activeConv.title}
                  </div>
                )}
                {messages.map((m) => (
                  <div key={m.id} className={`assistant-msg assistant-msg-${m.role}`}>
                    {m.role === 'user' ? (
                      <div className="assistant-bubble-user">{m.content}</div>
                    ) : (
                      <div className="assistant-bubble-ai">
                        <div className="assistant-ai-meta">
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontWeight: 600, color: '#624461' }}>
                            <Sparkles size={13} /> FirstGear Analytics AI
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            {m.isStreaming && <span className="badge badge-blue">Streaming OpenUI...</span>}
                            {m.content && (
                              <button
                                type="button"
                                className="btn btn-sm"
                                style={{ padding: '2px 7px', fontSize: 11 }}
                                onClick={() => setShowCodeMap((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                              >
                                <Code2 size={12} /> {showCodeMap[m.id] ? 'Hide' : 'View'} OpenUI Lang
                              </button>
                            )}
                          </div>
                        </div>

                        {m.content ? (
                          <Renderer
                            response={m.content}
                            library={firstGearLibrary}
                            isStreaming={Boolean(m.isStreaming)}
                            onAction={handleOpenUIAction}
                            onError={(errs) => {
                              if (Array.isArray(errs) && errs.length > 0 && !m.isStreaming) {
                                setMessages((prev) =>
                                  prev.map((item) => (item.id === m.id ? { ...item, errors: errs } : item))
                                );
                              }
                            }}
                          />
                        ) : (
                          <div className="openui-empty">Querying live data and composing visualization...</div>
                        )}

                        {showCodeMap[m.id] && m.content && (
                          <pre className="openui-code-view">{m.content}</pre>
                        )}

                        {!m.isStreaming && m.errors?.length > 0 && (
                          <div style={{ marginTop: 8, fontSize: 11, color: '#b45309' }}>
                            Parser adjusted {m.errors.length} minor token(s) while rendering.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                <div ref={endRef} />
              </div>
            )}
          </div>

          {/* Composer */}
          <form
            className="assistant-composer card"
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt();
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for revenue charts, fleet cost comparisons, RTO readiness, instructor hours..."
              disabled={isStreaming}
            />
            {isStreaming ? (
              <button type="button" className="btn btn-danger" onClick={stopStreaming}>
                <Square size={14} /> Stop
              </button>
            ) : (
              <button type="submit" className="btn btn-primary" disabled={!input.trim()}>
                <Send size={14} /> Ask AI
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
