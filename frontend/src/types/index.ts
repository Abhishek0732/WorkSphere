export type Role = 'SUPER_ADMIN' | 'WORKSPACE_ADMIN' | 'PROJECT_MANAGER' | 'TEAM_MEMBER';
export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  avatarUrl?: string;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  tokenType: string;
  expiresInMs: number;
  user: User;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  timestamp: string;
}

export interface PagedResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  last: boolean;
}

export interface Workspace {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  ownerName: string;
  ownerAvatarUrl?: string;
  currentUserRole?: Role;
  createdAt: string;
  updatedAt?: string;
}

export interface WorkspaceMember {
  id: string;
  userId: string;
  name: string;
  email: string;
  avatarUrl?: string;
  role: Role;
  joinedAt: string;
}

export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'REVOKED' | 'EXPIRED';

export interface Invitation {
  id: string;
  workspaceId: string;
  workspaceName: string;
  invitedById: string;
  invitedByName: string;
  email: string;
  role: Role;
  token: string;
  status: InvitationStatus;
  expiresAt: string;
  createdAt: string;
  respondedAt?: string;
}

export type ProjectStatus = 'PLANNED' | 'IN_PROGRESS' | 'ON_HOLD' | 'COMPLETED' | 'ARCHIVED';
export type ProjectMemberRole = 'MANAGER' | 'MEMBER' | 'VIEWER';

export interface Project {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  status: ProjectStatus;
  startDate?: string;
  endDate?: string;
  managerId?: string;
  managerName?: string;
  managerAvatarUrl?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  userName: string;
  userEmail: string;
  avatarUrl?: string;
  role: ProjectMemberRole;
  joinedAt: string;
}

export type TaskStatus = string;
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

export interface ProjectStage {
  id: string;
  projectId: string;
  name: string;
  position: number;
  done: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface Task {
  id: string;
  projectId: string;
  projectName?: string;
  stageId?: string | null;
  stageDone?: boolean;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate?: string;
  assigneeId?: string;
  assigneeName?: string;
  assigneeEmail?: string;
  assigneeAvatarUrl?: string;
  createdById: string;
  createdByName: string;
  createdByAvatarUrl?: string;
  version: number;
  createdAt: string;
  updatedAt?: string;
}

export interface Comment {
  id: string;
  taskId: string;
  authorId: string;
  authorName: string;
  authorAvatarUrl?: string;
  content: string;
  createdAt: string;
  updatedAt?: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  referenceId?: string;
  createdAt: string;
}

export interface WorkspaceAnalytics {
  workspaceId: string;
  totalProjects: number;
  totalMembers: number;
  totalTasks: number;
  completedTasks: number;
  overdueTasks: number;
  completionRate: number;
  tasksByStatus: Record<string, number>;
}

export interface ProjectAnalytics {
  projectId: string;
  totalTasks: number;
  completedTasks: number;
  overdueTasks: number;
  completionRate: number;
  totalMembers: number;
  tasksByStatus: Record<string, number>;
  tasksByPriority: Record<TaskPriority, number>;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface AiReference {
  type: 'WORKSPACE' | 'PROJECT' | 'TASK';
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

export interface AiQueryResponse {
  answer: string;
  references: AiReference[];
  toolsUsed: string[];
}

export interface AiStatus {
  enabled: boolean;
  configured: boolean;
  model: string;
}
