import { apiFetch, streamSsePost } from './client';
import type {
  AiChatMessage,
  AiQueryResponse,
  AiStatus,
  AuthResponse,
  Comment,
  Invitation,
  NotificationItem,
  PagedResponse,
  Project,
  ProjectAnalytics,
  ProjectMember,
  ProjectMemberRole,
  ProjectStage,
  ProjectStatus,
  Role,
  Task,
  TaskPriority,
  TaskStatus,
  User,
  Workspace,
  WorkspaceAnalytics,
  WorkspaceMember,
} from '../types';

export const authApi = {
  register: (body: { name: string; email: string; password: string }) =>
    apiFetch<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify(body), skipAuth: true }),

  login: (body: { email: string; password: string }) =>
    apiFetch<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify(body), skipAuth: true }),

  me: () => apiFetch<User>('/auth/me'),

  updateProfile: (body: { name: string; avatarUrl?: string; removeAvatar?: boolean }) =>
    apiFetch<User>('/auth/me', { method: 'PUT', body: JSON.stringify(body) }),

  changePassword: (body: { currentPassword: string; newPassword: string }) =>
    apiFetch<void>('/auth/password', { method: 'PUT', body: JSON.stringify(body) }),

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

  updateStatus: (id: string, body: { stageId?: string; status?: TaskStatus; version?: number }) =>
    apiFetch<Task>(`/tasks/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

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

  addComment: (taskId: string, content: string) =>
    apiFetch<Comment>(`/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  updateComment: (commentId: string, content: string) =>
    apiFetch<Comment>(`/comments/${commentId}`, {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),

  deleteComment: (commentId: string) =>
    apiFetch<void>(`/comments/${commentId}`, { method: 'DELETE' }),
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

  query: (body: {
    question: string;
    workspaceId?: string;
    projectId?: string;
    taskId?: string;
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
      history?: AiChatMessage[];
    },
    handlers: {
      onStatus?: (message: string) => void;
      onToken: (textChunk: string) => void;
      onDone?: (payload: { references: AiQueryResponse['references']; toolsUsed: string[] }) => void;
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
