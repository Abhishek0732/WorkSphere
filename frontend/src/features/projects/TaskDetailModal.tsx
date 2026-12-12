import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CopyPlus,
  Eye,
  EyeOff,
  History,
  Link2,
  MessageSquare,
  Pencil,
  Reply,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { UserAvatar } from '../../components/UserAvatar';
import { AssigneeDropdown, CustomSelect } from '../../components/TaskDetailControls';
import { RichTextEditor } from '../../components/RichTextEditor';
import { RichCommentEditor } from '../comments/RichCommentEditor';
import { RichCommentContent, stripMarkdown } from '../comments/RichCommentContent';
import { TaskExtrasPanel } from './TaskExtrasPanel';
import { getPriorityBadge } from './TaskCard';
import type {
  ActivityLogItem,
  Comment,
  LabelItem,
  ProjectStage,
  Task,
  TaskPriority,
  User,
  WorkspaceMember,
} from '../../types';

interface TaskDetailModalProps {
  task: Task | null;
  projectName: string;
  stages: ProjectStage[];
  members: WorkspaceMember[];
  projectLabels: LabelItem[];
  projectTasks?: Task[];
  comments: Comment[];
  taskActivities: ActivityLogItem[];
  loadingActivities: boolean;
  currentUser: User | null;
  errorBanner: string | null;
  onClose: () => void;
  onOpenTask?: (task: Task) => void;
  onLoadActivities: (taskId: string) => void;
  onRefreshBoard: () => Promise<void> | void;
  onToggleWatch: () => Promise<void>;
  onCloneTask: () => Promise<void>;
  onUpdateTaskFields: (
    task: Task,
    overrides: Partial<{
      title: string;
      description: string;
      priority: TaskPriority;
      dueDate: string | undefined;
    }>
  ) => Promise<void>;
  onStageChange: (taskId: string, stageId: string, version: number) => Promise<void>;
  onAssigneeChange: (taskId: string, assigneeId: string | null, version: number) => Promise<void>;
  onDeleteTask: (taskId: string) => Promise<void>;
  onAddComment: (content: string, parentCommentId?: string | null) => Promise<void>;
  onUpdateComment: (commentId: string, content: string) => Promise<void>;
  onDeleteComment: (commentId: string) => Promise<void>;
  onToggleReaction: (commentId: string, emoji: string) => Promise<void>;
}

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  task,
  projectName,
  stages,
  members,
  projectLabels,
  projectTasks = [],
  comments,
  taskActivities,
  loadingActivities,
  currentUser,
  errorBanner,
  onClose,
  onOpenTask,
  onLoadActivities,
  onRefreshBoard,
  onToggleWatch,
  onCloneTask,
  onUpdateTaskFields,
  onStageChange,
  onAssigneeChange,
  onDeleteTask,
  onAddComment,
  onUpdateComment,
  onDeleteComment,
  onToggleReaction,
}) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [editDesc, setEditDesc] = useState('');
  const [isSavingDetails, setIsSavingDetails] = useState(false);

  const [modalFeedTab, setModalFeedTab] = useState<'comments' | 'history'>('comments');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [replyToComment, setReplyToComment] = useState<Comment | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!task) return;
    setEditTitle(task.title);
    setEditDesc(task.description || '');
    setIsEditingTitle(false);
    setIsEditingDesc(false);
    setModalFeedTab('comments');
    setEditingCommentId(null);
    setReplyToComment(null);
    setCopiedLink(false);
  }, [task?.id]);

  if (!task) return null;

  const handleSaveTitle = async () => {
    if (!editTitle.trim()) return;
    if (editTitle.trim() === task.title) {
      setIsEditingTitle(false);
      return;
    }
    setIsSavingDetails(true);
    try {
      await onUpdateTaskFields(task, { title: editTitle.trim() });
      setIsEditingTitle(false);
    } finally {
      setIsSavingDetails(false);
    }
  };

  const handleSaveDesc = async () => {
    setIsSavingDetails(true);
    try {
      await onUpdateTaskFields(task, { description: editDesc.trim() });
      setIsEditingDesc(false);
    } finally {
      setIsSavingDetails(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 sm:px-6 sm:py-4 bg-slate-50/50">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 truncate max-w-[140px] sm:max-w-xs">
              {projectName}
            </span>
            <span className="text-slate-300 shrink-0">/</span>
            {task.taskKey && (
              <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[11px] font-bold text-slate-700 shrink-0">
                {task.taskKey}
              </span>
            )}
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700 truncate">
              {task.status}
            </span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleWatch}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                task.watching
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
              }`}
              title={task.watching ? 'Unwatch task' : 'Watch task for notifications'}
            >
              {task.watching ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{task.watching ? 'Watching' : 'Watch'}</span>
              <span className="text-[11px]">({task.watcherCount ?? 0})</span>
            </button>
            <button
              type="button"
              onClick={onCloneTask}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
              title="Duplicate task"
            >
              <CopyPlus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clone</span>
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-indigo-600 transition-colors cursor-pointer"
              title="Copy direct link to this task"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-600">Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Copy link</span>
                </>
              )}
            </button>
            <button
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {errorBanner && (
          <div className="flex items-center gap-2 bg-amber-50 px-6 py-2.5 text-xs font-medium text-amber-800 border-b border-amber-200">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>{errorBanner}</span>
          </div>
        )}

        {/* Modal Body: 2 Columns */}
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 overflow-y-auto flex-1">
          {/* Main Content */}
          <div className="md:col-span-2 p-4 sm:p-6 space-y-5 sm:space-y-6">
            <div>
              {isEditingTitle ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    autoFocus
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveTitle();
                      if (e.key === 'Escape') {
                        setEditTitle(task.title);
                        setIsEditingTitle(false);
                      }
                    }}
                    disabled={isSavingDetails}
                    className="w-full rounded-lg border-2 border-indigo-500 bg-white px-3 py-1.5 text-xl font-bold text-slate-900 shadow-xs focus:outline-hidden"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveTitle}
                      disabled={isSavingDetails || !editTitle.trim()}
                      className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer shadow-2xs"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{isSavingDetails ? 'Saving...' : 'Save'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditTitle(task.title);
                        setIsEditingTitle(false);
                      }}
                      disabled={isSavingDetails}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => {
                    setEditTitle(task.title);
                    setIsEditingTitle(true);
                  }}
                  className="group relative cursor-pointer rounded-lg p-2 -ml-2 hover:bg-slate-100 transition-colors"
                  title="Click to edit task title"
                >
                  <h2 className="text-xl font-bold tracking-tight text-slate-900 break-words pr-6">
                    {task.title}
                  </h2>
                  <div className="absolute right-2 top-3 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400">
                    <Pencil className="h-4 w-4" />
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between pb-1.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Description</h4>
                {!isEditingDesc && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditDesc(task.description || '');
                      setIsEditingDesc(true);
                    }}
                    className="text-xs font-medium text-slate-500 hover:text-indigo-600 flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>Edit</span>
                  </button>
                )}
              </div>

              {isEditingDesc ? (
                <div className="space-y-2">
                  <RichTextEditor
                    rows={5}
                    maxLength={5000}
                    autoFocus
                    value={editDesc}
                    onChange={setEditDesc}
                    onEscape={() => {
                      setEditDesc(task.description || '');
                      setIsEditingDesc(false);
                    }}
                    placeholder="Add a more detailed description..."
                    disabled={isSavingDetails}
                    members={members}
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveDesc}
                      disabled={isSavingDetails}
                      className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer shadow-2xs"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{isSavingDetails ? 'Saving...' : 'Save'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditDesc(task.description || '');
                        setIsEditingDesc(false);
                      }}
                      disabled={isSavingDetails}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => {
                    setEditDesc(task.description || '');
                    setIsEditingDesc(true);
                  }}
                  className="group cursor-pointer rounded-xl bg-slate-50 p-4 text-sm text-slate-700 border border-slate-200/80 hover:border-indigo-400 hover:bg-slate-100/50 transition-all min-h-[90px]"
                  title="Click to edit description"
                >
                  {task.description ? (
                    <RichCommentContent content={task.description} members={members} />
                  ) : (
                    <p className="text-slate-400 italic">Add a description...</p>
                  )}
                </div>
              )}
            </div>

            <TaskExtrasPanel
              task={task}
              projectLabels={projectLabels}
              projectTasks={projectTasks}
              onOpenTask={onOpenTask}
              onProjectLabelsChanged={onRefreshBoard}
              onTaskMetaChanged={onRefreshBoard}
            />

            {/* Activity & Comments */}
            <div className="space-y-3.5 pt-2">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalFeedTab('comments')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      modalFeedTab === 'comments'
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span>Comments ({comments.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setModalFeedTab('history');
                      onLoadActivities(task.id);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                      modalFeedTab === 'history'
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>History</span>
                  </button>
                </div>
              </div>

              {modalFeedTab === 'history' ? (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {loadingActivities ? (
                    <p className="text-xs text-slate-400 py-3">Loading change history...</p>
                  ) : taskActivities.length === 0 ? (
                    <p className="text-xs text-slate-400 italic py-3">No activity recorded for this task yet.</p>
                  ) : (
                    taskActivities.map((act) => (
                      <div key={act.id} className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 border border-slate-100">
                        <UserAvatar name={act.userName} avatarUrl={act.userAvatarUrl} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs text-slate-800">
                            <span className="font-semibold">{act.userName}</span>{' '}
                            <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-600 mx-1">
                              {act.action.replace(/_/g, ' ')}
                            </span>
                            {act.details}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5">
                            {new Date(act.createdAt).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                    {comments.length === 0 ? (
                      <p className="text-xs text-slate-400 italic py-2">No comments yet. Start the conversation!</p>
                    ) : (
                      comments.map((c) => {
                        const parent = c.parentCommentId
                          ? comments.find((p) => p.id === c.parentCommentId)
                          : undefined;
                        return (
                          <div
                            key={c.id}
                            className="group relative flex items-start gap-3 rounded-xl bg-slate-50 p-3.5 border border-slate-100 hover:border-slate-200 transition-colors"
                          >
                            <UserAvatar name={c.authorName} avatarUrl={c.authorAvatarUrl} size="md" />
                            <div className="flex-1 space-y-1.5 min-w-0">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-900">{c.authorName}</span>
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] text-slate-400">
                                    {new Date(c.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}{' '}
                                    •{' '}
                                    {new Date(c.createdAt).toLocaleDateString([], {
                                      month: 'short',
                                      day: 'numeric',
                                    })}
                                    {c.updatedAt && c.updatedAt !== c.createdAt && (
                                      <span className="ml-1 italic text-slate-400">(edited)</span>
                                    )}
                                  </span>
                                  <div className="flex items-center gap-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                                    <button
                                      type="button"
                                      onClick={() => setReplyToComment(c)}
                                      className="rounded p-1 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                                      title="Reply to comment"
                                    >
                                      <Reply className="h-3 w-3" />
                                    </button>
                                    {currentUser && currentUser.id === c.authorId && editingCommentId !== c.id && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => setEditingCommentId(c.id)}
                                          className="rounded p-1 text-slate-400 hover:bg-indigo-50 hover:text-indigo-600 transition-colors cursor-pointer"
                                          title="Edit comment"
                                          aria-label="Edit comment"
                                        >
                                          <Pencil className="h-3 w-3" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => onDeleteComment(c.id)}
                                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition-colors cursor-pointer"
                                          title="Delete comment"
                                          aria-label="Delete comment"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {parent && (
                                <div className="rounded-lg border-l-2 border-indigo-400 bg-white/80 px-2.5 py-1 text-[11px] text-slate-500 line-clamp-1">
                                  Replying to <span className="font-semibold text-slate-700">{parent.authorName}</span>: {stripMarkdown(parent.content)}
                                </div>
                              )}

                              {editingCommentId === c.id ? (
                                <RichCommentEditor
                                  key={`edit-${c.id}`}
                                  members={members}
                                  currentUser={currentUser}
                                  initialContent={c.content}
                                  initialExpanded
                                  submitLabel="Save"
                                  onCancel={() => setEditingCommentId(null)}
                                  onSubmit={async (updatedContent) => {
                                    await onUpdateComment(c.id, updatedContent);
                                    setEditingCommentId(null);
                                  }}
                                />
                              ) : (
                                <RichCommentContent content={c.content} members={members} />
                              )}

                              <div className="flex flex-wrap items-center gap-1 pt-1">
                                {['👍', '❤️', '🎉', '👀'].map((emoji) => {
                                  const existing = (c.reactions || []).find((r) => r.emoji === emoji);
                                  const count = existing?.count ?? 0;
                                  const active = Boolean(existing?.reactedByMe);
                                  if (count === 0) {
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onClick={() => onToggleReaction(c.id, emoji)}
                                        className="rounded-full border border-transparent px-1.5 py-0.5 text-[11px] opacity-0 group-hover:opacity-100 hover:border-slate-200 hover:bg-white transition-all cursor-pointer"
                                        title={`React with ${emoji}`}
                                      >
                                        {emoji}
                                      </button>
                                    );
                                  }
                                  return (
                                    <button
                                      key={emoji}
                                      type="button"
                                      onClick={() => onToggleReaction(c.id, emoji)}
                                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                                        active
                                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                                      }`}
                                    >
                                      <span>{emoji}</span>
                                      <span>{count}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="pt-2 space-y-1.5">
                    {replyToComment && (
                      <div className="flex items-center justify-between rounded-lg bg-indigo-50 px-3 py-1.5 text-xs text-indigo-700">
                        <span className="truncate">
                          Replying to <strong>{replyToComment.authorName}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setReplyToComment(null)}
                          className="text-indigo-500 hover:text-indigo-800 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                    <RichCommentEditor
                      members={members}
                      currentUser={currentUser}
                      onSubmit={async (content) => {
                        await onAddComment(content, replyToComment?.id ?? null);
                        setReplyToComment(null);
                      }}
                      placeholder="Add a comment... (Type @ to mention, paste images directly)"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Sidebar Details */}
          <div className="p-4 sm:p-6 space-y-5 bg-slate-50/40">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">Details</h4>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600">Stage</label>
              <CustomSelect
                value={task.stageId || ''}
                options={stages.map((s) => ({ value: s.id, label: s.name }))}
                onChange={(stageId) => onStageChange(task.id, stageId, task.version)}
                disabled={stages.length === 0}
                placeholder={`Unstaged (${task.status})`}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-600">Assignee</label>
                {currentUser && task.assigneeId !== currentUser.id && (
                  <button
                    type="button"
                    onClick={() => onAssigneeChange(task.id, currentUser.id, task.version)}
                    className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <UserCheck className="h-3 w-3" />
                    <span>Assign to me</span>
                  </button>
                )}
              </div>

              <AssigneeDropdown
                value={task.assigneeId || null}
                members={members}
                currentUser={currentUser}
                selectedName={task.assigneeName}
                selectedEmail={task.assigneeEmail}
                selectedAvatarUrl={task.assigneeAvatarUrl}
                onChange={(nextId) => onAssigneeChange(task.id, nextId, task.version)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600">Reporter</label>
              <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white p-2.5">
                <UserAvatar name={task.createdByName} avatarUrl={task.createdByAvatarUrl} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-slate-900 truncate">{task.createdByName}</p>
                  <p className="text-[10px] text-slate-400">Creator</p>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600">Priority</label>
              <CustomSelect<TaskPriority>
                dropUp
                value={task.priority}
                options={[
                  { value: 'LOW', label: 'Low', badgeClass: getPriorityBadge('LOW') },
                  { value: 'MEDIUM', label: 'Medium', badgeClass: getPriorityBadge('MEDIUM') },
                  { value: 'HIGH', label: 'High', badgeClass: getPriorityBadge('HIGH') },
                  { value: 'URGENT', label: 'Urgent', badgeClass: getPriorityBadge('URGENT') },
                ]}
                onChange={(p) => onUpdateTaskFields(task, { priority: p })}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600">Due Date</label>
              <input
                type="date"
                value={task.dueDate ? task.dueDate.substring(0, 10) : ''}
                onChange={(e) =>
                  onUpdateTaskFields(task, {
                    dueDate: e.target.value ? new Date(e.target.value).toISOString() : undefined,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 shadow-2xs focus:border-indigo-500 focus:outline-hidden cursor-pointer"
              />
            </div>

            <div className="pt-3 border-t border-slate-200 text-[11px] text-slate-400 space-y-1">
              <div className="flex justify-between">
                <span>Created</span>
                <span>{new Date(task.createdAt).toLocaleDateString()}</span>
              </div>
              <div className="flex justify-between">
                <span>Version</span>
                <span className="font-mono">v{task.version}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-3.5 bg-slate-50/50">
          <button
            onClick={() => onDeleteTask(task.id)}
            className="flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer"
          >
            <Trash2 className="h-4 w-4" />
            <span>Delete Task</span>
          </button>
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
