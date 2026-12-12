import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, matchPath, useLocation } from 'react-router-dom';
import {
  Sparkles,
  X,
  Send,
  Loader2,
  RotateCcw,
  ArrowUpRight,
  AlertCircle,
  Building2,
  FolderKanban,
  CheckSquare2,
  Square,
  History,
  Trash2,
  CheckCircle2,
  Play,
} from 'lucide-react';
import { aiApi } from '../../api/endpoints';
import { RichCommentContent } from '../comments/RichCommentContent';
import type {
  AiActionProposal,
  AiChatMessage,
  AiConversationSummary,
  AiReference,
  AiStatus,
} from '../../types';

interface UiMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  references?: AiReference[];
  proposedActions?: AiActionProposal[];
  executedActionIndexes?: number[];
  streaming?: boolean;
  error?: boolean;
}

const getRefIcon = (type: AiReference['type']) => {
  switch (type) {
    case 'WORKSPACE':
      return <Building2 className="h-3 w-3 text-indigo-600 shrink-0" />;
    case 'PROJECT':
      return <FolderKanban className="h-3 w-3 text-indigo-600 shrink-0" />;
    case 'TASK':
    default:
      return <CheckSquare2 className="h-3 w-3 text-indigo-600 shrink-0" />;
  }
};

export const AiAssistantWidget: React.FC = () => {
  const { pathname } = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState<AiStatus | null>(null);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [conversations, setConversations] = useState<AiConversationSummary[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [executingKey, setExecutingKey] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [streamStatus, setStreamStatus] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const routeContext = useMemo(() => {
    const taskMatch = matchPath('/projects/:id/tasks/:taskId', pathname);
    if (taskMatch?.params.id && taskMatch.params.taskId) {
      return {
        projectId: taskMatch.params.id,
        taskId: taskMatch.params.taskId,
        label: 'Scoped to open task',
      };
    }

    const projectMatch = matchPath('/projects/:id', pathname);
    if (projectMatch?.params.id) {
      return {
        projectId: projectMatch.params.id,
        label: 'Scoped to current project',
      };
    }

    const workspaceMatch = matchPath('/workspaces/:id', pathname);
    if (workspaceMatch?.params.id) {
      return {
        workspaceId: workspaceMatch.params.id,
        label: 'Scoped to current workspace',
      };
    }

    return { label: 'All your workspaces & tasks' };
  }, [pathname]);

  const starterPrompts = useMemo(() => {
    if (routeContext.taskId) {
      return [
        'Summarize this task and its discussion',
        'Who is assigned to this task and when is it due?',
        'What other tasks are overdue in this project?',
      ];
    }
    if (routeContext.projectId) {
      return [
        'Give me a status summary of this project',
        'Which tasks are overdue or urgent here?',
        'How are tasks distributed across stages?',
      ];
    }
    if (routeContext.workspaceId) {
      return [
        'Summarize this workspace health and analytics',
        'List all active projects and their leads here',
        'Which tasks are overdue in this workspace?',
      ];
    }
    return [
      'What are my overdue tasks?',
      'Summarize my assigned tasks by priority',
      'List my workspaces and my roles',
    ];
  }, [routeContext]);

  useEffect(() => {
    if (!isOpen) return;
    aiApi
      .status()
      .then(setStatus)
      .catch(() => null);
    aiApi
      .listConversations()
      .then(setConversations)
      .catch(() => null);
    setTimeout(() => inputRef.current?.focus(), 50);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: isSending ? 'auto' : 'smooth' });
  }, [messages, isSending, streamStatus, isOpen]);

  const stopStreaming = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
  };

  const resetConversation = () => {
    stopStreaming();
    setMessages([]);
    setConversationId(undefined);
    setShowHistory(false);
    setStreamStatus(null);
    setIsSending(false);
  };

  const handleLoadConversation = async (id: string) => {
    try {
      stopStreaming();
      const detail = await aiApi.getConversation(id);
      setConversationId(detail.id);
      setMessages(
        detail.messages.map((m) => ({
          id: m.id,
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
          references: m.references,
        }))
      );
      setShowHistory(false);
    } catch {
      // ignore
    }
  };

  const handleDeleteConversation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    try {
      await aiApi.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) {
        resetConversation();
      }
    } catch {
      // ignore
    }
  };

  const handleExecuteProposal = async (msgId: string, actionIdx: number, proposal: AiActionProposal) => {
    const key = `${msgId}:${actionIdx}`;
    setExecutingKey(key);
    try {
      const res = await aiApi.executeAction(proposal.actionType, proposal.payload);
      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                executedActionIndexes: [...(m.executedActionIndexes || []), actionIdx],
              }
            : m
        ),
        {
          id: `exec-${Date.now()}`,
          role: 'assistant',
          content: `Executed: **${res.message || proposal.summary}**`,
        },
      ]);
      window.dispatchEvent(new CustomEvent('board:updated'));
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : 'Failed to execute proposed action');
    } finally {
      setExecutingKey(null);
    }
  };

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || isSending) return;

    const now = Date.now();
    const userMsg: UiMessage = {
      id: `user-${now}`,
      role: 'user',
      content: question,
    };
    const assistantMsgId = `assistant-${now + 1}`;
    const placeholderAssistantMsg: UiMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      streaming: true,
    };

    const history: AiChatMessage[] = messages
      .filter((m) => !m.error && m.content.trim().length > 0)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg, placeholderAssistantMsg]);
    setInput('');
    setIsSending(true);
    setStreamStatus('Connecting to WorkSphere AI...');

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      await aiApi.queryStream(
        {
          question,
          workspaceId: routeContext.workspaceId,
          projectId: routeContext.projectId,
          taskId: routeContext.taskId,
          conversationId,
          history,
        },
        {
          onStatus: (msg) => {
            setStreamStatus(msg);
          },
          onToken: (chunk) => {
            setStreamStatus(null);
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantMsgId ? { ...m, content: `${m.content}${chunk}` } : m))
            );
          },
          onDone: (payload) => {
            if (payload.conversationId) {
              setConversationId(payload.conversationId);
              aiApi.listConversations().then(setConversations).catch(() => null);
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId
                  ? {
                      ...m,
                      streaming: false,
                      references: payload.references,
                      proposedActions: payload.proposedActions,
                    }
                  : m
              )
            );
          },
        },
        controller.signal
      );

      setMessages((prev) =>
        prev.map((m) => (m.id === assistantMsgId ? { ...m, streaming: false } : m))
      );
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        setMessages((prev) =>
          prev
            .map((m) =>
              m.id === assistantMsgId
                ? {
                    ...m,
                    streaming: false,
                    content: m.content || 'Response stopped.',
                  }
                : m
            )
            .filter((m) => m.id !== assistantMsgId || m.content.length > 0)
        );
      } else {
        const message = err instanceof Error ? err.message : 'Unable to reach AI assistant right now.';
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantMsgId
              ? {
                  ...m,
                  streaming: false,
                  error: !m.content,
                  content: m.content ? `${m.content}\n\n_${message}_` : message,
                }
              : m
          )
        );
      }
    } finally {
      abortControllerRef.current = null;
      setStreamStatus(null);
      setIsSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendQuestion(input);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendQuestion(input);
    }
  };

  return (
    <>
      {/* Floating Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close WorkSphere AI Assistant' : 'Open WorkSphere AI Assistant'}
        className={`fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold shadow-lg transition-all cursor-pointer ${
          isOpen
            ? 'bg-slate-900 text-white hover:bg-slate-800'
            : 'bg-indigo-600 text-white hover:bg-indigo-700 hover:shadow-xl'
        }`}
      >
        {isOpen ? <X className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
        <span>{isOpen ? 'Close AI' : 'Ask AI'}</span>
      </button>

      {/* AI Drawer / Widget */}
      {isOpen && (
        <section
          aria-label="WorkSphere AI Assistant"
          className="fixed inset-2 bottom-16 sm:inset-auto sm:bottom-20 sm:right-6 z-40 flex flex-col sm:w-[420px] sm:h-[580px] sm:max-h-[calc(100vh-6.5rem)] rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="shrink-0 flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-4 py-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-2xs">
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 truncate">WorkSphere AI</h2>
                <p className="text-[11px] text-slate-500 truncate">{routeContext.label}</p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowHistory((prev) => !prev)}
                title="Saved conversations"
                aria-label="Saved conversations"
                className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
                  showHistory
                    ? 'bg-indigo-100 text-indigo-700'
                    : 'text-slate-400 hover:bg-slate-200/70 hover:text-slate-700'
                }`}
              >
                <History className="h-4 w-4" />
              </button>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={resetConversation}
                  title="New conversation"
                  aria-label="New conversation"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close"
                aria-label="Close AI Assistant"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Unconfigured Notice */}
          {status && (!status.enabled || !status.configured) && (
            <div className="shrink-0 flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-[11px] text-amber-800">
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {!status.enabled
                  ? 'AI Assistant is disabled on the server.'
                  : 'Gemini API key is not configured yet. Set GEMINI_API_KEY on the backend to enable live answers.'}
              </span>
            </div>
          )}

          {/* History Drawer */}
          {showHistory ? (
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2 bg-white">
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-bold text-slate-700 uppercase tracking-wider">Recent Chats</p>
                <button
                  type="button"
                  onClick={resetConversation}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-700 cursor-pointer"
                >
                  + New Chat
                </button>
              </div>
              {conversations.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No saved conversations yet.</p>
              ) : (
                conversations.map((conv) => (
                  <div
                    key={conv.id}
                    onClick={() => handleLoadConversation(conv.id)}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors ${
                      conversationId === conv.id
                        ? 'border-indigo-300 bg-indigo-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 truncate">{conv.title}</p>
                      <p className="text-[10px] text-slate-400">
                        {new Date(conv.updatedAt || conv.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteConversation(e, conv.id)}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer shrink-0"
                      title="Delete conversation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : (
          /* Conversation Messages */
          <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 bg-white">
            {messages.length === 0 ? (
              <div className="space-y-4 py-2">
                <div className="rounded-xl bg-indigo-50/70 border border-indigo-100 p-3.5 text-xs text-slate-700 leading-relaxed">
                  Ask anything about your workspaces, project progress, overdue tasks, assignees, or recent task discussions. Answers respect your workspace permissions.
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Try asking
                  </p>
                  <div className="flex flex-col gap-1.5">
                    {starterPrompts.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => sendQuestion(prompt)}
                        disabled={isSending}
                        className="text-left rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-indigo-600 text-white rounded-br-md shadow-2xs whitespace-pre-wrap'
                        : msg.error
                          ? 'bg-rose-50 text-rose-700 border border-rose-200 rounded-bl-md'
                          : 'bg-slate-50 text-slate-800 border border-slate-200/80 rounded-bl-md'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      msg.content
                    ) : msg.error ? (
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{msg.content}</span>
                      </div>
                    ) : msg.content ? (
                      <div>
                        <RichCommentContent content={msg.content} />
                        {msg.streaming && (
                          <span className="inline-block h-3.5 w-1.5 ml-0.5 align-middle bg-indigo-500 animate-pulse rounded-xs" />
                        )}
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-2 text-slate-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                        <span>{streamStatus || 'Thinking...'}</span>
                      </div>
                    )}
                  </div>

                  {msg.streaming && msg.content && streamStatus && (
                    <div className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                      <Loader2 className="h-3 w-3 animate-spin text-indigo-500" />
                      <span>{streamStatus}</span>
                    </div>
                  )}

                  {msg.proposedActions && msg.proposedActions.length > 0 && (
                    <div className="mt-2 space-y-2 w-full max-w-[95%]">
                      {msg.proposedActions.map((proposal, idx) => {
                        const alreadyExecuted = msg.executedActionIndexes?.includes(idx);
                        const isRunning = executingKey === `${msg.id}:${idx}`;
                        return (
                          <div
                            key={`${msg.id}-act-${idx}`}
                            className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-2.5 text-xs space-y-2"
                          >
                            <p className="font-semibold text-indigo-900">{proposal.summary}</p>
                            {alreadyExecuted ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>Applied to board</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={isRunning}
                                onClick={() => handleExecuteProposal(msg.id, idx, proposal)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                              >
                                <Play className="h-3 w-3" />
                                <span>{isRunning ? 'Applying...' : 'Confirm & Execute'}</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {msg.references && msg.references.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5 max-w-[95%]">
                      {msg.references.map((ref) => (
                        <Link
                          key={`${ref.type}-${ref.id}`}
                          to={ref.url}
                          onClick={() => {
                            if (window.innerWidth < 640) {
                              setIsOpen(false);
                            }
                          }}
                          title={ref.subtitle}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-700 transition-colors max-w-[200px]"
                        >
                          {getRefIcon(ref.type)}
                          <span className="truncate">{ref.title}</span>
                          <ArrowUpRight className="h-3 w-3 text-slate-400 shrink-0" />
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}

            <div ref={scrollEndRef} />
          </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 border-t border-slate-200 bg-slate-50/70 p-2.5 flex items-end gap-2"
          >
            <textarea
              ref={inputRef}
              rows={1}
              maxLength={1000}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              placeholder="Ask about your tasks, projects, analytics..."
              className="flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-hidden max-h-24 leading-relaxed disabled:opacity-60"
            />
            {isSending ? (
              <button
                type="button"
                onClick={stopStreaming}
                aria-label="Stop response"
                title="Stop response"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white hover:bg-rose-700 transition-colors cursor-pointer shadow-2xs"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="Send question"
                title="Send question"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 transition-colors cursor-pointer shadow-2xs"
              >
                <Send className="h-4 w-4" />
              </button>
            )}
          </form>
        </section>
      )}
    </>
  );
};
