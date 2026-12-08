# WorkSphere – Project & Team Management SaaS Platform

WorkSphere is a full-stack, enterprise-grade project and team management SaaS platform built with **Java 21, Spring Boot 3.4, React, TypeScript, Tailwind CSS, and MySQL 8**. It enables teams to organize workspaces, assign projects, manage deliverables through interactive Kanban boards, discuss progress, track activity logs, and monitor productivity metrics.

---

## 1. Problem Statement

Modern software teams often juggle multiple disjointed tools for project tracking, task prioritization, team roles, and communication. WorkSphere provides a centralized, secure, multi-tenant workspace platform designed to maintain strict data isolation, role-based access control (RBAC), and real-time collaboration.

---

## 2. Key Features

- **Multi-Tenant Workspace Isolation**: Organizations can manage multiple isolated workspaces with dedicated teams and projects.
- **Role-Based Access Control (RBAC)**:
  - `SUPER_ADMIN`: Platform-level oversight.
  - `WORKSPACE_ADMIN`: Workspace configuration, invitations, and member role assignment.
  - `PROJECT_MANAGER`: Project creation, timeline management, and task oversight.
  - `TEAM_MEMBER`: Task updates and collaboration.
- **Secure Authentication**: Stateless JWT Bearer access tokens paired with cryptographically hashed opaque refresh tokens stored in secure `HttpOnly` cookies with automatic rotation and reuse detection.
- **Interactive Kanban Board & Custom Stages**: Customizable project stages with column reordering, drag-and-drop transitions, board search/priority/assignee filters, and quick stage selectors.
- **Concurrency & Lost-Update Prevention**: JPA `@Version` optimistic locking preventing silent overwrites during concurrent task updates.
- **Rich Text Editing, Discussions & Media**: Markdown descriptions and threaded comments featuring `@mention` autocomplete + notifications, inline image/screenshot pasting with compression, live attachment previews, image downloads, and inline comment editing.
- **WorkSphere AI Assistant (Gemini API + SSE)**: Context-aware floating AI drawer that streams answers in real time via Server-Sent Events using tenant-scoped read-only tool calling across workspaces, projects, tasks, comments, and analytics.
- **Audit Trails & In-App Notifications**: Workspace activity feeds, real-time unread bell indicator, and user profile management with avatar uploads.
- **Mobile-Friendly Responsive UI**: Slide-out navigation drawer on small screens, snap-scrolling Kanban columns, viewport-safe dropdowns, and a unified custom confirmation modal.
- **Database Migrations**: Flyway schema versioning (`V1`–`V7`) ensuring reproducible database migrations.

---

## 3. Technology Stack

| Layer | Technologies |
|---|---|
| **Backend** | Java 21, Spring Boot 3.4.5, Spring Security, Spring Data JPA, Hibernate |
| **AI Integration** | Google Gemini API (`gemini-2.5-flash`), Function Calling, Server-Sent Events (SSE) |
| **Database** | MySQL 8.x (InnoDB, UUID `CHAR(36)` Primary Keys), Flyway Migrations (`V1`–`V7`) |
| **Security** | JWT (io.jsonwebtoken JJWT 0.12.6), BCrypt Password Hashing, CORS, HttpOnly Cookies |
| **API Documentation** | OpenAPI 3.0, Swagger UI (`springdoc-openapi`) |
| **Testing** | JUnit 5, Mockito, Spring Security Test, H2 In-Memory DB (MySQL Mode) |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, React Router v7, Lucide Icons |
| **DevOps & Containers** | Docker, Multi-Stage Dockerfiles, Docker Compose, GitHub Actions CI |

---

## 4. Architecture & Data Flow

WorkSphere is structured as a **Modular Monolith** for maintainability, clean domain boundaries, and high cohesion:

```
[ React + TypeScript SPA ] (Vite / Tailwind CSS)
            │
            ▼ HTTP / REST (JSON + JWT Bearer + HttpOnly Cookie)
┌────────────────────────────────────────────────────────┐
│ Spring Boot 3.4 Modular Backend                        │
│ ┌────────────────────────────────────────────────────┐ │
│ │ Security Filter Chain (JwtAuthenticationFilter)   │ │
│ └─────────────────────────┬──────────────────────────┘ │
│                           ▼                            │
│  Controllers (Auth, Workspace, Project, Task, etc.)   │
│                           │                            │
│                           ▼                            │
│  Services (AuthService, WorkspaceAccessService, etc.)  │
│  - RBAC verification                                   │
│  - Domain rules & concurrency checks                   │
│                           │                            │
│                           ▼                            │
│  Repositories (Spring Data JPA / Hibernate)            │
└───────────────────────────┬────────────────────────────┘
                            ▼
              [ MySQL 8 Relational Database ]
```

---

## 5. Relational Database Design (ER Diagram)

The database schema utilizes UUIDs (`CHAR(36)`) for all primary keys with strict foreign key constraints and indexes on lookup paths:

```mermaid
erDiagram
    users ||--o{ workspaces : owns
    users ||--o{ workspace_members : joins
    users ||--o{ refresh_tokens : owns
    users ||--o{ tasks : assigned
    users ||--o{ comments : writes
    users ||--o{ notifications : receives
    workspaces ||--o{ workspace_members : contains
    workspaces ||--o{ projects : contains
    workspaces ||--o{ invitations : issues
    workspaces ||--o{ activity_logs : tracks
    projects ||--o{ project_members : contains
    projects ||--o{ tasks : contains
    tasks ||--o{ comments : has
```

---

## 6. Project Structure

```
WorkSphere/
├── backend/
│   ├── src/main/java/com/worksphere/
│   │   ├── config/            # SecurityConfig, OpenApiConfig
│   │   ├── common/            # DTOs, GlobalExceptionHandler, Exceptions
│   │   ├── security/          # JwtService, Filter, UserPrincipal
│   │   ├── auth/              # AuthService, AuthController, Tokens
│   │   ├── user/              # User entity, UserRepository
│   │   ├── workspace/         # Workspaces, Members, Invitations
│   │   ├── project/           # Projects, ProjectMembers
│   │   ├── stage/             # Custom Kanban project stages
│   │   ├── task/              # Tasks, Kanban, @Version Concurrency
│   │   ├── comment/           # Task discussions & @mention notifications
│   │   ├── notification/      # Notifications
│   │   ├── activity/          # Activity audit logs
│   │   ├── analytics/         # Workspace & Project analytics
│   │   └── ai/                # Gemini AI client, tenant-scoped tools & SSE controller
│   ├── src/main/resources/
│   │   ├── application.yml
│   │   └── db/migration/      # Flyway SQL migrations (V1 to V7)
│   ├── src/test/java/         # JUnit & Mockito unit/integration test suites
│   ├── pom.xml
│   └── Dockerfile
│
├── frontend/
│   ├── src/
│   │   ├── api/               # API client (JWT refresh, SSE stream) and endpoints
│   │   ├── context/           # AuthContext (token handling, user state)
│   │   ├── components/        # Layout, Navbar, Sidebar, ConfirmDialog, RichTextEditor, etc.
│   │   ├── features/          # AI Assistant, Auth, Dashboard, Workspaces, Projects, Kanban, Tasks, Analytics, Profile
│   │   ├── routes/            # ProtectedRoute, AppRoutes
│   │   ├── types/             # TypeScript contract definitions
│   │   ├── utils/             # Media download helpers
│   │   └── App.tsx
│   ├── package.json
│   ├── vite.config.ts
│   └── Dockerfile
│
├── docs/
│   └── api-documentation.md   # Complete REST endpoint specifications
├── .github/workflows/ci.yml   # Automated GitHub Actions test pipeline
├── docker-compose.yml         # Full-stack container deployment
└── README.md
```

---

## 7. Getting Started

### Prerequisites

- **Java 21**
- **Node.js 20+**
- **MySQL 8.0+**

### Local Development Setup

#### 1. Backend

Navigate to `backend` and run the Spring Boot application:

```bash
cd backend

# Optional: enable the WorkSphere AI Assistant via Gemini API
export GEMINI_API_KEY="your-gemini-api-key"   # PowerShell: $env:GEMINI_API_KEY="your-gemini-api-key"

# Execute unit and integration tests (using embedded H2 in MySQL mode)
./mvnw test

# Start the Spring Boot backend
./mvnw spring-boot:run
```

The backend starts at `http://localhost:8080`.  
- Swagger UI: `http://localhost:8080/swagger-ui.html`
- Health check: `http://localhost:8080/actuator/health`

#### 2. Frontend

In a separate terminal, navigate to `frontend`:

```bash
cd frontend

# Install dependencies
npm install

# Start Vite development server
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## 8. Docker Deployment

To launch the full stack (MySQL, Redis, Spring Boot backend, and Nginx frontend) in containers (optionally place `GEMINI_API_KEY=...` in a root `.env` file first):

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

## 9. Interview Talking Points

- **Why Modular Monolith?** Avoids premature distributed-system complexity and network overhead while maintaining strict domain encapsulation that can be split into microservices if scaling requirements demand it.
- **JWT & Refresh Token Architecture**: Access tokens are short-lived (15 min) and held in client memory. Refresh tokens are cryptographically random opaque tokens stored as SHA-256 hashes in MySQL, rotated upon use, and transmitted via `HttpOnly`, `SameSite=Lax` cookies.
- **Cross-Workspace Data Isolation**: Workspace boundaries are verified at the service layer via `WorkspaceAccessService.requireMembership()` before performing any read or write operation.
- **Lost Update Prevention**: JPA `@Version` optimistic locking ensures concurrent edits to tasks fail fast with an HTTP 409 Conflict instead of silently overwriting teammate updates.
- **Database Evolution**: Zero schema drifts via Flyway migrations (`V1`–`V7`) with `ddl-auto: validate` in production.
- **Tenant-Safe AI Tool Calling & SSE Streaming**: Instead of raw text-to-SQL, the Gemini assistant invokes read-only Spring tools bounded by `WorkspaceAccessService` and `SecurityUtils`, strips base64 images before prompting, and streams live status + tokens over `SseEmitter`.
