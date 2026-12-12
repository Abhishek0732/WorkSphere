# WorkSphere – Project & Team Management SaaS Platform

WorkSphere is a full-stack, enterprise-grade project and team management SaaS platform built with **Java 21, Spring Boot 3.4, React 19, TypeScript, Tailwind CSS v4, and MySQL 8**. It enables teams to organize multi-tenant workspaces, manage projects across Kanban, List, and Calendar views, collaborate in real time via Server-Sent Events (SSE), track productivity analytics, and query or execute confirmed actions with the **WorkSphere Gemini AI Assistant**.

---

## 1. Problem Statement

Modern software teams often juggle disconnected tools for project tracking, task prioritization, checklists, documentation, team roles, and status reporting. WorkSphere unifies these workflows into a centralized, multi-tenant SaaS workspace platform with strict tenant isolation, role-based access control (RBAC), optimistic concurrency control, real-time synchronization, and confirmation-gated AI assistance.

---

## 2. Key Features

### Multi-Tenant Workspaces, RBAC & Invitations
- **Workspace Isolation**: Isolated workspaces for teams, projects, members, invitations, and audit trails verified at the service layer via `WorkspaceAccessService`.
- **Role-Based Access Control (RBAC)**:
  - `SUPER_ADMIN`: Platform-level oversight.
  - `WORKSPACE_ADMIN`: Workspace settings, member invitations, role assignment, and analytics.
  - `PROJECT_MANAGER`: Project creation, team/stage management, and deliverable tracking.
  - `TEAM_MEMBER`: Task execution, checklists, attachments, and discussions.
- **Project-Level Team Membership**: Fine-grained `MANAGER`, `MEMBER`, and `VIEWER` roles per project (`ProjectTeamModal`).
- **Shareable Invitations & Workspace Exit**: Copyable external invite links (`/invitations?token=...`), token-aware acceptance/decline UI, confirmation-guarded revocation, and self-service **Leave Workspace** support for non-owners.

### Project Views, Task Power Features & Concurrency
- **Multi-View Delivery Workspace & Keyboard Speed**: Switch seamlessly between **Kanban Board** (with intra-stage vertical drag-and-drop ordering, mobile `←` / `→` stage buttons, and keyboard navigation: `Enter`/`Space` to open, `Shift+Arrows` to move across/within stages), **Sortable List View**, and **Monthly Calendar View**.
- **URL-Synced & Saved Board Views**: Persist filter presets (`view`, search, priority, assignee, label, overdue, blocked, hide-done) in URL query params and per-user named saved views (`saved_board_views`).
- **Task Dependencies & Soft-Delete Undo/Trash**: Cycle-checked `Blocked by` / `Blocking` dependency links (`task_dependencies`) with open blocker badges on cards, plus soft-delete with an 8-second **Undo** toast and project **Trash** restore modal.
- **Custom Stages & Reordering**: User-defined project stages with position reordering and configurable `done` flags for analytics accuracy.
- **Readable Project & Task Keys**: Automatic project key prefixes (`projects.project_key`) and sequential task keys (`[WEB-1]`, `[ALP-7]`, etc.).
- **Subtasks, Labels, Attachments, Watchers & Cloning**:
  - Task checklists/subtasks (`task_subtasks`) with completion progress indicators.
  - Custom colored project labels (`project_labels` & `task_labels`) with board and card filtering.
  - Non-image file attachments up to 2 MB (`task_attachments`) stored securely with authenticated download and delete.
  - Task Watchers (`task_watchers`) to opt in/out of task update alerts, plus one-click **Clone Task** duplication.
- **Quick Filters & Change History**: Filter boards by priority, assignee, label, **Overdue**, or **Hide Done**, sort **My Tasks** by due date/priority/newest, and inspect per-task change history alongside comments.
- **Lost-Update Prevention**: JPA `@Version` optimistic locking returning HTTP `409 Conflict` instead of overwriting concurrent edits.

### Real-Time Collaboration, Search & Rich Discussions
- **Live SSE Hub (`/api/v1/events/stream`)**: Real-time Server-Sent Events pushing instant unread notification updates and live project board refreshes (`board_updated`) across connected teammates, backed by **Redis Pub/Sub (`worksphere:events`)** for multi-instance fan-out with automatic local fallback.
- **Global Quick Search (`Ctrl+K` / `Cmd+K`)**: Instant tenant-scoped search across accessible workspaces, projects, and tasks (including task keys).
- **Rich Markdown & Discussions**:
  - Markdown text editor and comment composer featuring `@mention` autocomplete, pasted/embedded screenshot compression, lightbox preview, and image downloads.
  - Threaded **Reply Quotes** (`parentCommentId`), **Emoji Reactions** (`👍`, `❤️`, `🎉`, `👀`), and inline comment editing/deletion.

### Security, Preferences, Reminders & Theme UX
- **JWT + Cookie-Only Refresh Rotation**: Short-lived JWT access tokens stored strictly in client JavaScript memory (restored on page reload via the `/auth/refresh` `HttpOnly`, `SameSite=Lax` cookie — no browser Web Storage token persistence) paired with SHA-256 hashed opaque refresh tokens and reuse detection.
- **Production Secret Guard & Redis Rate Limiting**: Non-`dev` profiles fail fast on startup via `JwtSecretStartupValidator` if `JWT_SECRET` is missing or left at the dev default (and `AuthExposureStartupValidator` forbids exposing dev tokens outside `dev`/`test`), `COOKIE_SECURE` toggles HTTPS-only cookies, and `RateLimitService` enforces sliding-window rate limits on `/auth/login`, `/auth/register`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/verify-email`, `/auth/resend-verification`, and `/api/v1/ai/*` via Redis (with in-memory fallback when Redis is disabled).
- **Email Verification & Password Reset Flows**: Registration issues SHA-256 hashed 24-hour verification tokens (`email_verification_tokens`) over SMTP (`spring-boot-starter-mail` when `MAIL_HOST` is configured, with non-failing fallback logging in local dev), blocking unverified logins until confirmed via `/verify-email` or `/auth/resend-verification`; Forgot / Reset Password uses 30-minute expiring reset tokens (`password_reset_tokens`) that invalidate prior active sessions upon reset.
- **Active Session Management**: View active browser/device sessions (`GET /api/v1/auth/sessions`), identify the current session, revoke individual sessions, or sign out all other devices remotely.
- **Notification Preferences & Due-Date Reminders**: Per-user mute controls (`user_preferences`) respected by `NotificationService`, paired with a scheduled 24-hour due-date reminder job (`DueDateReminderScheduler` with `@EnableScheduling`).
- **Default Dark Mode & Viewport-Locked Scrollable Grids**: Opens cleanly in **Dark Mode** across all pages (including Auth screens with a quick Light/Dark toggle persisted via `ThemeContext` and `user_preferences`), paired with independently scrollable data grids and sticky headers so headers, filters, and pagination never scroll out of view.

### Analytics & WorkSphere Gemini AI Assistant
- **Visual Analytics & CSV Export**: Interactive inline SVG **Priority Donut Chart**, **Stage Distribution Bars**, and **Assignee Workload Bar Chart** (`tasksByAssignee`), plus one-click CSV export.
- **WorkSphere AI Assistant (Gemini API + SSE)**:
  - Context-aware floating assistant streaming status updates and Markdown tokens via SSE.
  - **Persistent Conversation History**: Save, revisit, continue, and delete past AI threads (`ai_conversations`, `ai_messages`).
  - **Confirmation-Gated AI Actions**: Read-only queries paired with safe `propose_create_task` and `propose_move_task_stage` tools that render preview cards requiring explicit user **Confirm & Execute** approval before modifying board state.

---

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| **Backend** | Java 21, Spring Boot 3.4.5, Spring Security, Spring Data JPA, Hibernate, Spring Scheduling, Spring Mail |
| **Real-Time & AI** | Google Gemini API (`gemini-2.5-flash`), Function Calling, Server-Sent Events (`SseEmitter`), Redis Pub/Sub (`worksphere:events`) |
| **Database & Cache** | MySQL 8.x (InnoDB, UUID `CHAR(36)` Primary Keys), Flyway Migrations (`V1`–`V10`), Redis 7 (Rate Limiting & SSE Pub/Sub) |
| **Security** | JWT (`jjwt` 0.12.6), Startup Secret Validator, BCrypt Hashing, CORS, Cookie-Only `HttpOnly` Refresh Tokens, Redis Rate Limiter |
| **API Documentation** | OpenAPI 3.0, Swagger UI (`springdoc-openapi`) |
| **Testing** | JUnit 5, Mockito, Spring Security Test, H2 In-Memory DB (`MODE=MySQL`) |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Lucide Icons |
| **DevOps & CI** | Docker, Multi-Stage Dockerfiles, Docker Compose, GitHub Actions CI (`ci.yml`) |

---

## 4. Architecture & Data Flow

WorkSphere is structured as a **Modular Monolith** for clean domain boundaries, transactional integrity, and straightforward deployment:

```
[ React 19 + TypeScript SPA ] (Vite / Tailwind CSS v4 / Dark Mode Default)
            │
            ├──► REST (JSON + JWT Bearer + HttpOnly Refresh Cookie)
            └──► SSE Streams (/api/v1/events/stream & /api/v1/ai/query/stream)
                        │
┌───────────────────────▼──────────────────────────────────────────────┐
│ Spring Boot 3.4 Modular Monolith                                     │
│ ┌──────────────────────────────────────────────────────────────────┐ │
│ │ Security Filter Chain (JwtAuthenticationFilter)                  │ │
│ └─────────────────────────────┬────────────────────────────────────┘ │
│                               ▼                                      │
│  Controllers (Auth, Workspace, Project, Stage, Task, Collaboration,  │
│               Comment, Search, Realtime, Preferences, Analytics, AI) │
│                               │                                      │
│                               ▼                                      │
│  Services & Schedulers (RBAC checks, @Version concurrency,           │
│                         ActivityLogService, DueDateReminderScheduler)│
│                               │                                      │
│                               ▼                                      │
│  Repositories (Spring Data JPA / Hibernate, ddl-auto: validate)      │
└───────────────────────────────┬──────────────────────────────────────┘
                                ▼
                  [ MySQL 8 Relational Database ] (Flyway V1–V10)
```

---

## 5. Relational Database Design (ER Overview)

All entities use UUID (`CHAR(36)`) primary keys with foreign keys, cascade rules, and query indexes managed via Flyway (`V1`–`V10`):

```mermaid
erDiagram
    users ||--o{ workspaces : owns
    users ||--o{ workspace_members : joins
    users ||--o{ refresh_tokens : holds
    users ||--o{ email_verification_tokens : verifies
    users ||--o{ password_reset_tokens : requests
    users ||--|| user_preferences : configures
    users ||--o{ ai_conversations : starts
    workspaces ||--o{ workspace_members : has
    workspaces ||--o{ projects : contains
    workspaces ||--o{ invitations : issues
    workspaces ||--o{ activity_logs : records
    projects ||--o{ project_members : has
    projects ||--o{ project_stages : defines
    projects ||--o{ project_labels : defines
    projects ||--o{ tasks : contains
    tasks ||--o{ task_subtasks : splits_into
    tasks ||--o{ task_attachments : stores
    tasks ||--o{ task_labels : tagged_with
    tasks ||--o{ task_watchers : watched_by
    tasks ||--o{ comments : has
    comments ||--o{ comment_reactions : receives
    ai_conversations ||--o{ ai_messages : stores
```

---

## 6. Project Structure

```
WorkSphere/
├── backend/
│   ├── src/main/java/com/worksphere/
│   │   ├── config/            # SecurityConfig, OpenApiConfig
│   │   ├── common/            # ApiResponse, PagedResponse, RateLimitService, GlobalExceptionHandler
│   │   ├── security/          # JwtService, JwtSecretStartupValidator, JwtAuthenticationFilter, UserPrincipal
│   │   ├── auth/              # Login, Register, Refresh Rotation, Forgot/Reset Password, Sessions
│   │   ├── user/              # User entity, UserPreferences & UserPreferencesController
│   │   ├── workspace/         # Workspaces, Members, Leave Workspace, Invitations
│   │   ├── project/           # Projects (Keys/Seq), ProjectMembers (CRUD + Roles)
│   │   ├── stage/             # Custom Kanban stages & reordering
│   │   ├── task/              # Tasks (@Version, Keys), TaskCollaborationController/Service
│   │   ├── comment/           # Threaded comments, @mentions, Emoji reactions
│   │   ├── notification/      # NotificationService, DueDateReminderScheduler
│   │   ├── activity/          # Workspace & Task activity audit logs
│   │   ├── search/            # Global tenant-scoped SearchController/Service
│   │   ├── realtime/          # SSE RealtimeEventService, RedisPubSubConfig & RealtimeController
│   │   ├── analytics/         # Workspace & Project analytics (incl. workload)
│   │   └── ai/                # Gemini client, persistent AI conversations & proposal tools
│   ├── src/main/resources/
│   │   ├── application.yml
│   │   └── db/migration/      # Flyway SQL migrations (V1 to V10)
│   ├── src/test/java/         # JUnit 5 & Mockito unit + integration tests (82 tests)
│   ├── pom.xml
│   └── Dockerfile
│
├── frontend/
│   ├── src/
│   │   ├── api/               # REST & SSE GET/POST fetch clients + endpoint wrappers
│   │   ├── context/           # AuthContext, ThemeContext (Dark default + synced prefs)
│   │   ├── components/        # Layout, Navbar, Sidebar, GlobalSearchModal, ConfirmDialog, RichTextEditor
│   │   ├── features/
│   │   │   ├── ai/            # AiAssistantWidget (streaming, history drawer, confirm actions)
│   │   │   ├── auth/          # Login, Register, VerifyEmail, ForgotPassword, ResetPassword, AuthThemeToggle
│   │   │   ├── dashboard/     # Workspace & deliverables overview
│   │   │   ├── workspace/     # WorkspacesPage, WorkspaceDetailsPage + modular Projects/Members/Activity/Invites/Analytics tabs, InvitationsPage
│   │   │   ├── projects/      # ProjectsPage, ProjectDetailsPage, KanbanBoard, TaskCard, TaskDetailModal, ProjectViews, ProjectTeamModal
│   │   │   ├── tasks/         # MyTasksPage (filters, sorting, task keys, subtasks/labels)
│   │   │   ├── comments/      # RichCommentEditor (@mentions, paste images) & RichCommentContent
│   │   │   ├── analytics/     # SVG Donut & Workload charts + CSV export
│   │   │   ├── notifications/ # In-app notifications center
│   │   │   └── profile/       # Avatar/password update, mute preferences & active sessions
│   │   ├── hooks/             # useProjectBoard and domain data/SSE hooks
│   │   ├── routes/            # ProtectedRoute, AppRoutes (React.lazy + Suspense route splitting)
│   │   ├── types/             # TypeScript API contracts
│   │   ├── utils/             # Media download helpers
│   │   ├── index.css          # Tailwind v4 setup, .app-scroll, comprehensive Dark Mode styles
│   │   └── App.tsx
│   ├── index.html             # Pre-render Dark Mode initialization
│   ├── package.json
│   ├── vite.config.ts
│   └── Dockerfile
│
├── docs/
│   └── api-documentation.md   # REST endpoint specifications
├── .github/workflows/ci.yml   # GitHub Actions CI (backend Maven test + frontend lint & build)
├── .env.example               # Template environment variables for local / Docker setup
├── docker-compose.yml         # Full-stack container orchestration (MySQL, Redis, Backend, Frontend)
└── README.md
```

---

## 7. Key API Modules Overview

- **Auth & Sessions (`/api/v1/auth`):** `/register`, `/verify-email`, `/resend-verification`, `/login`, `/refresh`, `/logout`, `/me`, `/password`, `/forgot-password`, `/reset-password`, `/sessions`, `/sessions/{id}`
- **Preferences (`/api/v1/users/me/preferences`):** `GET`, `PUT` (notification mutes & theme)
- **Workspaces & Invites (`/api/v1/workspaces`, `/api/v1/invitations`):** CRUD, member roles, `DELETE /workspaces/{id}/members/me`, `GET /workspaces/{id}/activities`, pending invites & token accept/decline
- **Projects & Stages (`/api/v1/projects`, `/api/v1/stages`):** CRUD, team members (`GET/POST/PUT/DELETE`), custom stage CRUD & reorder, project labels (`GET/POST /projects/{id}/labels`)
- **Tasks & Collaboration (`/api/v1/tasks`):** CRUD, stage/assignee updates, `POST /tasks/{id}/watch`, `POST /tasks/{id}/clone`, `GET /tasks/{id}/activities`, subtasks, labels, file attachments & downloads (`/attachments/{id}/download`), comments (`POST /tasks/{id}/comments`, `POST /comments/{id}/reactions`)
- **Search, Analytics, Real-Time & AI:**
  - `GET /api/v1/search?q=...`
  - `GET /api/v1/workspaces/{id}/analytics`, `GET /api/v1/projects/{id}/analytics`
  - `GET /api/v1/events/stream` (SSE live updates)
  - `GET /api/v1/ai/status`, `POST /api/v1/ai/query/stream`, `GET/DELETE /api/v1/ai/conversations`, `POST /api/v1/ai/actions/execute`

---

## 8. Getting Started

### Prerequisites
- **Java 21**
- **Node.js 20+**
- **MySQL 8.0+** (with database schema `worksphere` created)

### Local Development Setup

#### 1. Backend
```bash
cd backend

# Optional: enable the WorkSphere AI Assistant via Gemini API
export GEMINI_API_KEY="your-gemini-api-key"   # PowerShell: $env:GEMINI_API_KEY="your-gemini-api-key"

# Run all backend unit & integration tests (82 tests on embedded H2 in MySQL mode)
./mvnw test

# Start the Spring Boot backend
./mvnw spring-boot:run
```
- API Base URL: `http://localhost:8080/api/v1`
- Swagger UI: `http://localhost:8080/swagger-ui.html`
- Health Check: `http://localhost:8080/actuator/health`

#### 2. Frontend
```bash
cd frontend

# Install dependencies
npm install

# Start Vite development server (with proxy to backend)
npm run dev

# Production build & lint verification
npm run build
npm run lint
```
- Open `http://localhost:5173` in your browser.

---

## 9. Docker Deployment

To launch the full stack (MySQL, Redis, Spring Boot backend, and Nginx frontend) with containers, copy `.env.example` to `.env`, set required secrets (`JWT_SECRET` at least 32 chars, plus `DB_PASSWORD`, `COOKIE_SECURE=true` behind HTTPS, optional `MAIL_*` SMTP credentials + `APP_FRONTEND_URL` for email verification/reset links, and optional `GEMINI_API_KEY`):

```bash
docker compose up --build -d
```

- **Frontend App**: `http://localhost:3000`
- **Backend API**: `http://localhost:8080`
- **Swagger Documentation**: `http://localhost:8080/swagger-ui.html`

To stop:

```bash
docker compose down
```

---

## 10. Engineering & Architecture Highlights

- **Modular Monolith with Strict Tenant Isolation**: Every workspace, project, stage, task, search, and AI query enforces `WorkspaceAccessService.requireMembership()` before reading or writing domain entities.
- **Cryptographically Hardened Auth & Sessions**: Strictly in-memory short-lived JWTs paired with cookie-only SHA-256 hashed refresh tokens, reuse detection, startup `JWT_SECRET` validation on non-`dev` profiles, Redis auth/AI rate limiting, and per-device session revocation.
- **Horizontal-Ready Real-Time & Scalable Storage Trade-Offs**: Multi-node SSE fan-out via Redis Pub/Sub (`worksphere:events`); v1 media (attachments up to 2 MB, avatars, pasted screenshots) is intentionally stored in MySQL `MEDIUMTEXT` for self-contained deployment, with an S3/MinIO object-storage abstraction planned for high-volume scale.
- **Code-Split Frontend & Confirmation-Gated AI**: Lazy-loaded React routes with modular board/workspace tabs and safe confirmation-gated Gemini AI proposal cards (`propose_create_task`, `propose_move_task_stage`).
- **Schema Integrity & Future Verification Roadmap**: Flyway (`V1`–`V10`) with Hibernate `ddl-auto: validate` verified by 82 JUnit/Mockito/Spring integration tests on H2 `MODE=MySQL`; MySQL Testcontainers integration tests and Playwright E2E flows remain the next testing milestone.
