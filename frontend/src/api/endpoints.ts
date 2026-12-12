import { apiFetch, getAccessToken, streamSseGet, streamSsePost } from './client';
import type {
  ActivityLogItem,
  AiActionProposal,
  AiChatMessage,
  AiConversationDetail,
  AiConversationSummary,
  AiQueryResponse,
  AiStatus,
  AttachmentItem,
  AuthResponse,
  Comment,
  GlobalSearchResult,
  Invitation,
  LabelItem,
  NotificationItem,
  PagedResponse,
  Project,
  ProjectAnalytics,
  ProjectMember,
  ProjectMemberRole,
  ProjectStage,
  ProjectStatus,
  ReactionSummary,
  Role,
  SavedBoardView,
  SessionInfo,
  SubtaskItem,
  Task,
  TaskDependencies,
  TaskPriority,
  TaskStatus,
  User,
  UserPreferences,
  Workspace,
  WorkspaceAnalytics,
  WorkspaceMember,
} from '../types';

export const authApi = {
  register: (body: { name: string; email: string; password: string }) =>
    apiFetch<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(body), skipAuth: true }),

  verifyEmail: (token: string) =>
    apiFetch<AuthResponse>('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
      skipAuth: true,
    }),

  resendVerification: (email: string) =>
    apiFetch<{ message: string; verificationToken?: string }>('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
      skipAuth: true,
    }),

  login: (body: { email: string; password: string }) =>
    apiFetch<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body), skipAuth: true }),

  me: () => apiFetch<User>('/auth/me'),

  updateProfile: (body: { name: string; avatarUrl?: string; removeAvatar?: boolean }) =>
    apiFetch<User>('/auth/me', { method: 'PUT', body: JSON.stringify(body) }),

  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    apiFetch<void>('/auth/password', { method: 'PUT', body: JSON.stringify(body) }),

  forgotPassword: (email: string) =>
    apiFetch<{ message: string; resetToken?: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
      skipAuth: true,
    }),

  resetPassword: (body: { token: string; newPassword: string }) =>
    apiFetch<void>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(body),
      skipAuth: true,
    }),

  listSessions: () => apiFetch<SessionInfo[]>('/auth/sessions'),

  revokeSession: (sessionId: string) =>
    apiFetch<void>(`/auth/sessions/${sessionId}`, { method: 'DELETE' }),

  revokeOtherSessions: () =>
    apiFetch<void>('/auth/sessions', { method: 'DELETE' }),

  logout: () => apiFetch<void>('/auth/logout', { method: 'POST' }),
};

export const workspaceApi = {
  list: (page = 0, size = 20) =>
    apiFetch<PagedResponse<Workspace>>(`/workspaces?page=${page}&size=${size}`),

  create: (body: { name: string; description?: string }) =>
    apiFetch<Workspace>('/workspaces', { method: 'POST', body: JSON.stringify(body) }),

  get: (id: string) => apiFetch<Workspace>(`/workspaces/${id}`),

  update: (id: string, body: { name: string; description?: string }) =>
    apiFetch<Workspace>(`/workspaces/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: string) => apiFetch<void>(`/workspaces/${id}`, { method: 'DELETE' }),

  listMembers: (id: string, page = 0, size = 50) =>
    apiFetch<PagedResponse<WorkspaceMember>>(`/workspaces/${id}/members?page=${page}&size=${size}`),

  inviteMember: (id: string, body: { email: string; role: Role }) =>
    apiFetch<Invitation>(`/workspaces/${id}/members`, { method: 'POST', body: JSON.stringify(body) }),

  updateMemberRole: (workspaceId: string, userId: string, role: Role) =>
    apiFetch<WorkspaceMember>(`/workspaces/${workspaceId}/members/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    }),

  removeMember: (workspaceId: string, userId: string) =>
    apiFetch<void>(`/workspaces/${workspaceId}/members/${userId}`, { method: 'DELETE' }),

  leave: (workspaceId: string) =>
    apiFetch<void>(`/workspaces/${workspaceId}/members/me`, { method: 'DELETE' }),

  listActivities: (workspaceId: string, page = 0, size = 30) =>
    apiFetch<PagedResponse<ActivityLogItem>>(`/workspaces/${workspaceId}/activities?page=${page}&size=${size}`),

  listInvitations: (workspaceId: string) =>
    apiFetch<PagedResponse<Invitation>>(`/workspaces/${workspaceId}/invitations`),

  revokeInvitation: (workspaceId: string, invitationId: string) =>
    apiFetch<void>(`/workspaces/${workspaceId}/invitations/${invitationId}`, { method: 'DELETE' }),

  listMyInvitations: () => apiFetch<PagedResponse<Invitation>>('/invitations/my'),

  acceptInvitation: (token: string) =>
    apiFetch<WorkspaceMember>(`/invitations/${token}/accept`, { method: 'POST' }),

  declineInvitation: (token: string) =>
    apiFetch<Invitation>(`/invitations/${token}/decline`, { method: 'POST' }),
};

export const projectApi = {
  list: (
    workspaceId: string,
    page = 0,
    size = 50,
    filters?: { status?: ProjectStatus; q?: string; managerId?: string; sort?: string }
  ) => {
    const params = new URLSearchParams();
    params.append('page', String(page));
    params.append('size', String(size));
    if (filters?.status) params.append('status', filters.status);
    if (filters?.q) params.append('q', filters.q);
    if (filters?.managerId) params.append('managerId', filters.managerId);
    if (filters?.sort) params.append('sort', filters.sort);
    return apiFetch<PagedResponse<Project>>(`/workspaces/${workspaceId}/projects?${params.toString()}`);
  },

  create: (workspaceId: string, body: {
    name: string;
    description?: string;
    status?: ProjectStatus;
    startDate?: string;
    endDate?: string;
    managerId?: string;
  }) => apiFetch<Project>(`/workspaces/${workspaceId}/projects`, { method: 'POST', body: JSON.stringify(body) }),

  get: (id: string) => apiFetch<Project>(`/projects/${id}`),

  update: (id: string, body: {
    name: string;
    description?: string;
    status: ProjectStatus;
    startDate?: string;
    endDate?: string;
    managerId?: string;
  }) => apiFetch<Project>(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  delete: (id: string) => apiFetch<void>(`/projects/${id}`, { method: 'DELETE' }),

  listMembers: (id: string) =>
    apiFetch<PagedResponse<ProjectMember>>(`/projects/${id}/members`),

  addMember: (id: string, body: { userId: string; role: ProjectMemberRole }) =>
    apiFetch<ProjectMember>(`/projects/${id}/members`, { method: 'POST', body: JSON.stringify(body) }),

  updateMemberRole: (id: string, userId: string, role: ProjectMemberRole) =>
    apiFetch<ProjectMember>(`/projects/${id}/members/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    }),

  removeMember: (id: string, userId: string) =>
    apiFetch<void>(`/projects/${id}/members/${userId}`, { method: 'DELETE' }),
};

export const stageApi = {
  list: (projectId: string) =>
    apiFetch<ProjectStage[]>(`/projects/${projectId}/stages`),

  create: (projectId: string, body: { name: string; done?: boolean }) =>
    apiFetch<ProjectStage>(`/projects/${projectId}/stages`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  update: (stageId: string, body: { name: string; done?: boolean }) =>
    apiFetch<ProjectStage>(`/stages/${stageId}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  reorder: (projectId: string, stageIds: string[]) =>
    apiFetch<ProjectStage[]>(`/projects/${projectId}/stages/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ stageIds }),
    }),

  delete: (stageId: string) =>
    apiFetch<void>(`/stages/${stageId}`, { method: 'DELETE' }),
};

export const taskApi = {
  list: (projectId: string, status?: TaskStatus, priority?: TaskPriority, page = 0, size = 100) => {
    const params = new URLSearchParams();
    if (status) params.append('status', status);
    if (priority) params.append('priority', priority);
    params.append('page', String(page));
    params.append('size', String(size));
    return apiFetch<PagedResponse<Task>>(`/projects/${projectId}/tasks?${params.toString()}`);
  },

  create: (projectId: string, body: {
    title: string;
    description?: string;
    priority?: TaskPriority;
    dueDate?: string;
    assigneeId?: string;
    stageId?: string;
  }) => apiFetch<Task>(`/projects/${projectId}/tasks`, { method: 'POST', body: JSON.stringify(body) }),

  get: (id: string) => apiFetch<Task>(`/tasks/${id}`),

  update: (id: string, body: {
    title: string;
    description?: string;
    status?: TaskStatus;
    stageId?: string;
    priority: TaskPriority;
    dueDate?: string;
    version?: number;
  }) => apiFetch<Task>(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(body) }),

  updateStatus: (
    id: string,
    body: { stageId?: string; status?: TaskStatus; version?: number; targetPosition?: number }
  ) =>
    apiFetch<Task>(`/tasks/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  reorder: (projectId: string, stageId: string, taskIds: string[]) =>
    apiFetch<void>(`/projects/${projectId}/tasks/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ stageId, taskIds }),
    }),

  listTrash: (projectId: string) =>
    apiFetch<Task[]>(`/projects/${projectId}/tasks/trash`),

  restore: (id: string) =>
    apiFetch<Task>(`/tasks/${id}/restore`, { method: 'POST' }),

  permanentDelete: (id: string) =>
    apiFetch<void>(`/tasks/${id}/permanent`, { method: 'DELETE' }),

  assign: (id: string, assigneeId: string | null, version?: number) =>
    apiFetch<Task>(`/tasks/${id}/assignee`, {
      method: 'PATCH',
      body: JSON.stringify({ assigneeId, version }),
    }),

  delete: (id: string) => apiFetch<void>(`/tasks/${id}`, { method: 'DELETE' }),

  myTasks: (options?: {
    status?: TaskStatus;
    priority?: TaskPriority;
    q?: string;
    page?: number;
    size?: number;
  }) => {
    const params = new URLSearchParams();
    if (options?.status) params.append('status', options.status);
    if (options?.priority) params.append('priority', options.priority);
    if (options?.q) params.append('q', options.q);
    if (options?.page !== undefined) params.append('page', String(options.page));
    if (options?.size !== undefined) params.append('size', String(options.size));
    const qs = params.toString();
    return apiFetch<PagedResponse<Task>>(`/users/me/tasks${qs ? `?${qs}` : ''}`);
  },

  listComments: (taskId: string) =>
    apiFetch<PagedResponse<Comment>>(`/tasks/${taskId}/comments`),

  addComment: (taskId: string, content: string, parentCommentId?: string | null) =>
    apiFetch<Comment>(`/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content, ...(parentCommentId ? { parentCommentId } : {}) }),
    }),

  updateComment: (commentId: string, content: string) =>
    apiFetch<Comment>(`/comments/${commentId}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),

  deleteComment: (commentId: string) =>
    apiFetch<void>(`/comments/${commentId}`, { method: 'DELETE' }),

  toggleCommentReaction: (commentId: string, emoji: string) =>
    apiFetch<ReactionSummary[]>(`/comments/${commentId}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ emoji }),
    }),

  listActivities: (taskId: string, page = 0, size = 30) =>
    apiFetch<PagedResponse<ActivityLogItem>>(`/tasks/${taskId}/activities?page=${page}&size=${size}`),

  watch: (taskId: string) =>
    apiFetch<Task>(`/tasks/${taskId}/watch`, { method: 'POST' }),

  unwatch: (taskId: string) =>
    apiFetch<Task>(`/tasks/${taskId}/watch`, { method: 'DELETE' }),

  clone: (taskId: string) =>
    apiFetch<Task>(`/tasks/${taskId}/clone`, { method: 'POST' }),
};

export const dependencyApi = {
  list: (taskId: string) => apiFetch<TaskDependencies>(`/tasks/${taskId}/dependencies`),

  add: (taskId: string, dependsOnTaskId: string) =>
    apiFetch<TaskDependencies>(`/tasks/${taskId}/dependencies`, {
      method: 'POST',
      body: JSON.stringify({ dependsOnTaskId }),
    }),

  remove: (taskId: string, dependsOnTaskId: string) =>
    apiFetch<TaskDependencies>(`/tasks/${taskId}/dependencies/${dependsOnTaskId}`, {
      method: 'DELETE',
    }),
};

export const savedViewApi = {
  list: (projectId: string) => apiFetch<SavedBoardView[]>(`/projects/${projectId}/views`),

  create: (projectId: string, body: { name: string; filtersJson: string }) =>
    apiFetch<SavedBoardView>(`/projects/${projectId}/views`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  delete: (viewId: string) => apiFetch<void>(`/views/${viewId}`, { method: 'DELETE' }),
};

export const subtaskApi = {
  list: (taskId: string) => apiFetch<SubtaskItem[]>(`/tasks/${taskId}/subtasks`),

  create: (taskId: string, title: string) =>
    apiFetch<SubtaskItem>(`/tasks/${taskId}/subtasks`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),

  update: (subtaskId: string, body: { title?: string; completed?: boolean }) =>
    apiFetch<SubtaskItem>(`/subtasks/${subtaskId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  delete: (subtaskId: string) =>
    apiFetch<void>(`/subtasks/${subtaskId}`, { method: 'DELETE' }),
};

export const labelApi = {
  listForProject: (projectId: string) =>
    apiFetch<LabelItem[]>(`/projects/${projectId}/labels`),

  create: (projectId: string, body: { name: string; color: string }) =>
    apiFetch<LabelItem>(`/projects/${projectId}/labels`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  delete: (labelId: string) =>
    apiFetch<void>(`/labels/${labelId}`, { method: 'DELETE' }),

  setTaskLabels: (taskId: string, labelIds: string[]) =>
    apiFetch<LabelItem[]>(`/tasks/${taskId}/labels`, {
      method: 'PUT',
      body: JSON.stringify({ labelIds }),
    }),
};

export const attachmentApi = {
  list: (taskId: string) => apiFetch<AttachmentItem[]>(`/tasks/${taskId}/attachments`),

  upload: (
    taskId: string,
    body: { fileName: string; contentType: string; fileSize: number; dataBase64: string }
  ) =>
    apiFetch<AttachmentItem>(`/tasks/${taskId}/attachments`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  download: async (attachmentId: string, fallbackName: string) => {
    const token = getAccessToken();
    const res = await fetch(`/api/v1/attachments/${attachmentId}/download`, {
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Download failed');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fallbackName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  delete: (attachmentId: string) =>
    apiFetch<void>(`/attachments/${attachmentId}`, { method: 'DELETE' }),
};

export const searchApi = {
  global: (q: string) =>
    apiFetch<GlobalSearchResult>(`/search?q=${encodeURIComponent(q)}`),
};

export const preferencesApi = {
  get: () => apiFetch<UserPreferences>('/users/me/preferences'),

  update: (body: Partial<UserPreferences>) =>
    apiFetch<UserPreferences>('/users/me/preferences', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
};

export const realtimeApi = {
  subscribe: (
    onEvent: (event: string, data: unknown) => void,
    signal?: AbortSignal
  ) => streamSseGet('/events/stream', { onEvent }, signal),
};

export const notificationApi = {
  list: (page = 0, size = 20) =>
    apiFetch<PagedResponse<NotificationItem>>(`/notifications?page=${page}&size=${size}`),

  unreadCount: () => apiFetch<number>('/notifications/unread-count'),

  markRead: (id: string) =>
    apiFetch<NotificationItem>(`/notifications/${id}/read`, { method: 'PATCH' }),

  markAllRead: () => apiFetch<void>('/notifications/read-all', { method: 'PATCH' }),

  delete: (id: string) =>
    apiFetch<void>(`/notifications/${id}`, { method: 'DELETE' }),

  deleteAll: () =>
    apiFetch<void>('/notifications', { method: 'DELETE' }),
};

export const analyticsApi = {
  getWorkspaceAnalytics: (workspaceId: string) =>
    apiFetch<WorkspaceAnalytics>(`/workspaces/${workspaceId}/analytics`),

  getProjectAnalytics: (projectId: string) =>
    apiFetch<ProjectAnalytics>(`/projects/${projectId}/analytics`),
};

export const aiApi = {
  status: () => apiFetch<AiStatus>('/ai/status'),

  listConversations: () => apiFetch<AiConversationSummary[]>('/ai/conversations'),

  getConversation: (conversationId: string) =>
    apiFetch<AiConversationDetail>(`/ai/conversations/${conversationId}`),

  deleteConversation: (conversationId: string) =>
    apiFetch<void>(`/ai/conversations/${conversationId}`, { method: 'DELETE' }),

  executeAction: (actionType: string, payload: Record<string, unknown>) =>
    apiFetch<{ actionType: string; message: string; task?: Task }>('/ai/actions/execute', {
      method: 'POST',
      body: JSON.stringify({ actionType, payload }),
    }),

  query: (body: {
    question: string;
    workspaceId?: string;
    projectId?: string;
    taskId?: string;
    conversationId?: string;
    history?: AiChatMessage[];
  }) =>
    apiFetch<AiQueryResponse>('/ai/query', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  queryStream: (
    body: {
      question: string;
      workspaceId?: string;
      projectId?: string;
      taskId?: string;
      conversationId?: string;
      history?: AiChatMessage[];
    },
    handlers: {
      onStatus?: (message: string) => void;
      onToken: (textChunk: string) => void;
      onDone?: (payload: {
        references: AiQueryResponse['references'];
        toolsUsed: string[];
        conversationId?: string;
        proposedActions?: AiActionProposal[];
      }) => void;
    },
    signal?: AbortSignal
  ) =>
    streamSsePost(
      '/ai/query/stream',
      body,
      {
        onEvent: (event, data) => {
          const payload = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
          if (event === 'status' && typeof payload.message === 'string') {
            handlers.onStatus?.(payload.message);
          } else if (event === 'token' && typeof payload.text === 'string') {
            handlers.onToken(payload.text);
          } else if (event === 'done') {
            handlers.onDone?.({
              references: Array.isArray(payload.references)
                ? (payload.references as AiQueryResponse['references'])
                : [],
              toolsUsed: Array.isArray(payload.toolsUsed) ? (payload.toolsUsed as string[]) : [],
              conversationId:
                typeof payload.conversationId === 'string' ? payload.conversationId : undefined,
              proposedActions: Array.isArray(payload.proposedActions)
                ? (payload.proposedActions as AiActionProposal[])
                : [],
            });
          } else if (event === 'error') {
            throw new Error(
              typeof payload.message === 'string' ? payload.message : 'Unable to generate AI response.'
            );
          }
        },
      },
      signal
    ),
};
