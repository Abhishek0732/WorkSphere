export type Role = 'SUPER_ADMIN' | 'WORKSPACE_ADMIN' | 'PROJECT_MANAGER' | 'TEAM_MEMBER';
export type UserStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  status: UserStatus;
  emailVerified?: boolean;
  avatarUrl?: string;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string | null;
  tokenType: string | null;
  expiresInMs: number;
  verificationRequired?: boolean;
  devVerificationToken?: string | null;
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
  projectKey?: string;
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

export interface LabelItem {
  id: string;
  projectId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface SubtaskItem {
  id: string;
  taskId: string;
  title: string;
  completed: boolean;
  position: number;
  createdAt: string;
  updatedAt?: string;
}

export interface AttachmentItem {
  id: string;
  taskId: string;
  uploadedById: string;
  uploadedByName: string;
  fileName: string;
  contentType: string;
  fileSize: number;
  createdAt: string;
}

export interface ReactionSummary {
  emoji: string;
  count: number;
  reactedByMe: boolean;
}

export interface TaskDependencyItem {
  taskId: string;
  taskKey?: string;
  title: string;
  status: string;
  done: boolean;
  priority: TaskPriority;
}

export interface TaskDependencies {
  blockedBy: TaskDependencyItem[];
  blocking: TaskDependencyItem[];
}

export interface SavedBoardView {
  id: string;
  projectId: string;
  name: string;
  filtersJson: string;
  createdAt: string;
}

export interface Task {
  id: string;
  projectId: string;
  projectName?: string;
  stageId?: string | null;
  stageDone?: boolean;
  position?: number;
  taskKey?: string;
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
  subtaskCount?: number;
  completedSubtaskCount?: number;
  attachmentCount?: number;
  watcherCount?: number;
  watching?: boolean;
  blockedByCount?: number;
  blockingCount?: number;
  labels?: LabelItem[];
  deleted?: boolean;
  deletedAt?: string;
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
  parentCommentId?: string | null;
  reactions?: ReactionSummary[];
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
  tasksByAssignee?: Record<string, number>;
}

export interface ActivityLogItem {
  id: string;
  workspaceId: string;
  userId: string;
  userName: string;
  userEmail: string;
  userAvatarUrl?: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: string;
  createdAt: string;
}

export interface SearchHit {
  type: 'WORKSPACE' | 'PROJECT' | 'TASK' | string;
  id: string;
  title: string;
  subtitle: string;
  url: string;
}

export interface GlobalSearchResult {
  workspaces: SearchHit[];
  projects: SearchHit[];
  tasks: SearchHit[];
}

export interface UserPreferences {
  muteTaskAssigned: boolean;
  muteTaskUpdated: boolean;
  muteTaskStatus: boolean;
  muteCommentMention: boolean;
  muteTaskComment: boolean;
  muteDueReminder: boolean;
  emailDigestEnabled: boolean;
  theme: 'light' | 'dark' | string;
}

export interface SessionInfo {
  id: string;
  current: boolean;
  createdAt: string;
  expiresAt: string;
}

export interface AiActionProposal {
  actionType: 'CREATE_TASK' | 'MOVE_TASK_STAGE' | string;
  summary: string;
  payload: Record<string, unknown>;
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
  conversationId?: string;
  proposedActions?: AiActionProposal[];
}

export interface AiConversationSummary {
  id: string;
  title: string;
  workspaceId?: string;
  projectId?: string;
  taskId?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AiStoredMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  references: AiReference[];
  createdAt: string;
}

export interface AiConversationDetail extends AiConversationSummary {
  messages: AiStoredMessage[];
}

export interface AiStatus {
  enabled: boolean;
  configured: boolean;
  model: string;
}
