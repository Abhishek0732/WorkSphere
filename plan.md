# WorkSphere – Full Stack Project Plan

> **Implementation Status Snapshot (Synced with Main):**
> - **Implemented:** Multi-tenant Workspaces/Projects/Tasks, Custom Kanban Stages, List & Calendar Views, Subtasks, Labels, Attachments (MySQL `MEDIUMTEXT`), Task Watchers/Cloning/Keys, Comment Replies/Reactions/@mentions, Forgot/Reset Password + Active Sessions, Global Quick Search (`Ctrl+K`), User Preferences & Scheduled Due Reminders, Default Dark Mode, Analytics Charts & CSV Export, Gemini AI Streaming Assistant + History + Confirmed Actions, Flyway `V1`–`V8`, Docker Compose, GitHub Actions CI, **Redis** (Auth/AI rate limiting & SSE Pub/Sub), **Real-Time SSE** (implemented in place of WebSocket).
> - **Deferred / Not Implemented (Future Scale Phase):** Apache Kafka event streaming, S3/MinIO external Object Storage (currently Base64 in `MEDIUMTEXT` capped at 2 MB), Testcontainers & Playwright E2E suite.

## 1. Project Overview

**Project Name:** WorkSphere  
**Project Type:** Project and Team Management SaaS Platform  
**Backend:** Java 21 + Spring Boot 3.x  
**Frontend:** React + TypeScript  
**Database:** MySQL 8.x  
**Architecture:** Modular Monolith  
**Goal:** Build a production-style portfolio project for Java Backend Developer roles.

### Problem Statement

WorkSphere helps teams manage workspaces, projects, tasks, deadlines, members, notifications and project progress through one centralized platform.

### User Roles

| Role | Permissions |
|---|---|
| SUPER_ADMIN | Platform-level administration |
| WORKSPACE_ADMIN | Manage workspace and members |
| PROJECT_MANAGER | Manage assigned projects and tasks |
| TEAM_MEMBER | View projects and update assigned tasks |

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Language | Java 21 |
| Backend | Spring Boot 3.x |
| Security | Spring Security |
| Authentication | JWT + Refresh Tokens |
| ORM | Spring Data JPA / Hibernate |
| Database | MySQL 8.x |
| Migrations | Flyway |
| Caching | Redis |
| Real-time | WebSocket |
| Messaging | Apache Kafka (advanced phase) |
| Frontend | React + TypeScript |
| Styling | Tailwind CSS |
| API Documentation | Swagger / OpenAPI |
| Testing | JUnit 5, Mockito, Testcontainers |
| Build Tool | Maven |
| Deployment | Docker + GitHub Actions |

## 3. Architecture

Use a modular monolith architecture initially.

### Frontend
- React dashboard
- Workspace management
- Project management
- Task Kanban board
- Team management
- Notifications
- Analytics

### Backend Modules
- Authentication
- User Management
- Workspace Management
- Project Management
- Task Management
- Comments
- Attachments
- Notifications
- Activity Logs
- Analytics

### Infrastructure
- MySQL: Primary relational database
- Redis: Caching and temporary data
- Kafka: Asynchronous events (later phase)
- Email: Notification delivery

### Request Flow

1. React sends an HTTP request.
2. Spring Security validates authentication.
3. Controller validates request data.
4. Service performs business logic and authorization checks.
5. Repository communicates with MySQL.
6. Notification and activity events are generated.
7. React receives the response or real-time update.

## 4. Database Design – MySQL

Use MySQL 8.x with InnoDB storage engine and UUID primary keys.

### Main Tables

| Table | Purpose |
|---|---|
| users | User accounts |
| workspaces | Team workspaces |
| workspace_members | Workspace membership and roles |
| invitations | Workspace invitations |
| projects | Projects |
| project_members | Project membership |
| tasks | Tasks and assignments |
| comments | Task discussions |
| attachments | Uploaded files |
| notifications | User notifications |
| activity_logs | Audit history |
| refresh_tokens | Refresh token management |

### Entity Relationships

- One user can belong to multiple workspaces.
- One workspace can have multiple members.
- One workspace can contain multiple projects.
- One project can have multiple members.
- One project can have multiple tasks.
- One task can have multiple comments.
- One task can have multiple attachments.
- One user can be assigned multiple tasks.
- One user can receive multiple notifications.

### MySQL Schema Examples

#### Users

```sql
CREATE TABLE users (
    id CHAR(36) PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL
) ENGINE=InnoDB;
```

#### Workspaces

```sql
CREATE TABLE workspaces (
    id CHAR(36) PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    owner_id CHAR(36) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_workspace_owner
        FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB;
```

#### Workspace Members

```sql
CREATE TABLE workspace_members (
    id CHAR(36) PRIMARY KEY,
    workspace_id CHAR(36) NOT NULL,
    user_id CHAR(36) NOT NULL,
    role VARCHAR(30) NOT NULL,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_workspace_user (workspace_id, user_id),
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;
```

#### Projects

```sql
CREATE TABLE projects (
    id CHAR(36) PRIMARY KEY,
    workspace_id CHAR(36) NOT NULL,
    name VARCHAR(150) NOT NULL,
    description TEXT,
    status VARCHAR(30) NOT NULL,
    start_date DATE,
    end_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (workspace_id) REFERENCES workspaces(id)
) ENGINE=InnoDB;
```

#### Tasks

```sql
CREATE TABLE tasks (
    id CHAR(36) PRIMARY KEY,
    project_id CHAR(36) NOT NULL,
    assignee_id CHAR(36),
    created_by CHAR(36) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    status VARCHAR(30) NOT NULL,
    priority VARCHAR(20) NOT NULL,
    due_date DATETIME,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id),
    FOREIGN KEY (assignee_id) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id),
    INDEX idx_task_project_status (project_id, status),
    INDEX idx_task_assignee (assignee_id),
    INDEX idx_task_due_date (due_date)
) ENGINE=InnoDB;
```

### Database Best Practices

- Use InnoDB.
- Use Flyway for schema migrations.
- Use UUID primary keys.
- Add foreign key constraints.
- Add unique constraints for membership.
- Add indexes for frequently filtered columns.
- Use optimistic locking with JPA @Version.
- Use UTC consistently for timestamps.
- Use soft deletion where recovery is required.
- Store refresh token hashes rather than raw tokens.

## 5. MySQL Configuration

### Maven Dependencies

Add these dependencies:

```xml
<dependency>
    <groupId>com.mysql</groupId>
    <artifactId>mysql-connector-j</artifactId>
    <scope>runtime</scope>
</dependency>

<dependency>
    <groupId>org.flywaydb</groupId>
    <artifactId>flyway-core</artifactId>
</dependency>

<dependency>
    <groupId>org.flywaydb</groupId>
    <artifactId>flyway-mysql</artifactId>
</dependency>
```

Also include Spring Boot Data JPA and Spring Boot Validation.

### application.yml

```yaml
spring:
  datasource:
    url: jdbc:mysql://localhost:3306/worksphere?createDatabaseIfNotExist=true&serverTimezone=UTC
    username: ${DB_USERNAME:root}
    password: ${DB_PASSWORD:root}
    driver-class-name: com.mysql.cj.jdbc.Driver

  jpa:
    hibernate:
      ddl-auto: validate
    show-sql: false
    properties:
      hibernate:
        format_sql: true

  flyway:
    enabled: true
    locations: classpath:db/migration

server:
  port: 8080
```

Keep database credentials in environment variables outside source control.

## 6. Backend Folder Structure

```text
worksphere-backend/
├── src/main/java/com/worksphere/
│   ├── config/
│   ├── common/
│   ├── security/
│   ├── auth/
│   ├── user/
│   ├── workspace/
│   ├── project/
│   ├── task/
│   ├── comment/
│   ├── notification/
│   ├── activity/
│   └── analytics/
│
├── src/main/resources/
│   ├── application.yml
│   └── db/migration/
│
├── src/test/java/
├── pom.xml
└── Dockerfile
```

### Feature Package Example

```text
task/
├── controller/
├── service/
├── repository/
├── entity/
├── dto/
├── mapper/
└── enums/
```

### Backend Coding Standards

1. Never return JPA entities directly from controllers.
2. Use DTOs for requests and responses.
3. Keep business logic in service classes.
4. Use constructor injection.
5. Use @Transactional for multi-step operations.
6. Use @RestControllerAdvice for global exceptions.
7. Use Bean Validation.
8. Implement pagination and sorting.
9. Use MapStruct or explicit mappers.
10. Prevent N+1 queries.

## 7. REST API Design

Base URL: `/api/v1`

### Authentication

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /auth/register | Register |
| POST | /auth/login | Login |
| POST | /auth/refresh | Refresh token |
| POST | /auth/logout | Logout |
| GET | /auth/me | Current user |

### Workspaces

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /workspaces | Create workspace |
| GET | /workspaces | List workspaces |
| GET | /workspaces/{id} | Workspace details |
| PUT | /workspaces/{id} | Update workspace |
| DELETE | /workspaces/{id} | Delete workspace |
| POST | /workspaces/{id}/members | Invite member |
| GET | /workspaces/{id}/members | List members |
| PUT | /workspaces/{id}/members/{userId} | Update role |
| DELETE | /workspaces/{id}/members/{userId} | Remove member |

### Projects

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /workspaces/{id}/projects | Create project |
| GET | /workspaces/{id}/projects | List projects |
| GET | /projects/{id} | Project details |
| PUT | /projects/{id} | Update project |
| DELETE | /projects/{id} | Delete project |
| POST | /projects/{id}/members | Add project member |
| GET | /projects/{id}/members | List members |

### Tasks

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /projects/{id}/tasks | Create task |
| GET | /projects/{id}/tasks | List project tasks |
| GET | /tasks/{id} | Task details |
| PUT | /tasks/{id} | Update task |
| PATCH | /tasks/{id}/status | Change status |
| PATCH | /tasks/{id}/assignee | Assign task |
| DELETE | /tasks/{id} | Delete task |
| GET | /users/me/tasks | My tasks |

### Comments and Attachments

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /tasks/{id}/comments | Add comment |
| GET | /tasks/{id}/comments | List comments |
| PUT | /comments/{id} | Edit comment |
| DELETE | /comments/{id} | Delete comment |
| POST | /tasks/{id}/attachments | Upload file |
| GET | /tasks/{id}/attachments | List files |

### Notifications and Analytics

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /notifications | List notifications |
| PATCH | /notifications/{id}/read | Mark as read |
| PATCH | /notifications/read-all | Mark all read |
| GET | /workspaces/{id}/analytics | Workspace analytics |
| GET | /projects/{id}/analytics | Project analytics |
| GET | /workspaces/{id}/activities | Activity history |

### API Best Practices

- Use consistent response structures.
- Use meaningful HTTP status codes.
- Implement pagination and sorting.
- Validate request data.
- Verify workspace and project membership.
- Enforce role-based permissions.
- Never trust user IDs supplied by the frontend.

## 8. React Frontend

Technology:
- React
- TypeScript
- Vite
- Tailwind CSS
- React Router
- Axios
- TanStack Query
- React Hook Form
- Zod
- Zustand
- dnd-kit
- Recharts

### Folder Structure

```text
worksphere-frontend/
├── src/
│   ├── api/
│   ├── components/
│   ├── features/
│   │   ├── auth/
│   │   ├── dashboard/
│   │   ├── workspace/
│   │   ├── projects/
│   │   ├── tasks/
│   │   ├── notifications/
│   │   └── analytics/
│   ├── hooks/
│   ├── context/
│   ├── routes/
│   ├── types/
│   ├── utils/
│   ├── App.tsx
│   └── main.tsx
├── public/
└── package.json
```

### Main Screens

1. Login and Registration
2. Dashboard
3. Workspace Management
4. Project Listing
5. Project Details
6. Kanban Board
7. Task Details
8. Team Management
9. Notifications
10. Analytics

Use secure HttpOnly cookies for refresh tokens and short-lived access tokens. Avoid storing long-lived credentials in localStorage.

## 9. Development Roadmap – 6 Weeks

### Week 1: Project Setup and Authentication

- Create Spring Boot project.
- Create React project.
- Configure MySQL.
- Configure Flyway.
- Create User entity and repository.
- Implement registration and login.
- Configure Spring Security and JWT.
- Add global exception handling.

**Deliverable:** Secure authentication module.

### Week 2: Workspace Management

- Create workspace APIs.
- Implement workspace membership.
- Implement role-based access.
- Create invitation workflow.
- Implement workspace listing and details.
- Write unit tests.

**Deliverable:** Multi-user workspace management.

### Week 3: Projects and Tasks

- Implement project CRUD.
- Implement project membership.
- Implement task CRUD.
- Implement task assignment.
- Add deadlines and priorities.
- Add filtering and pagination.
- Implement task status transitions.

**Deliverable:** Complete project and task backend.

### Week 4: React Frontend

- Create login and registration pages.
- Build dashboard.
- Implement workspace screens.
- Build project management pages.
- Build Kanban board.
- Connect backend APIs.
- Add frontend validation.

**Deliverable:** Working full-stack application.

### Week 5: Advanced Backend Features

- Implement comments and attachments.
- Add Redis caching.
- Implement WebSocket notifications.
- Add activity logs.
- Implement analytics.
- Add email notifications.

**Deliverable:** Advanced application features.

### Week 6: Testing and Deployment

- Write JUnit tests.
- Write Mockito tests.
- Add Testcontainers integration tests.
- Configure Swagger.
- Dockerize frontend and backend.
- Configure GitHub Actions.
- Deploy the application.
- Write README and add screenshots.

**Deliverable:** Deployed portfolio project.

## 10. Advanced Features

| Feature | Technology | Purpose |
|---|---|---|
| Caching | Redis | Improve performance |
| Messaging | Kafka | Event-driven processing |
| Real-time | WebSocket | Live notifications |
| Scheduled jobs | Spring Scheduler | Background processing |
| Concurrency | JPA @Version | Prevent lost updates |
| Rate limiting | Redis | API protection |
| Audit logging | Spring events | Track changes |
| Integration testing | Testcontainers | Real MySQL testing |
| CI/CD | GitHub Actions | Automated builds |

### Kafka Use Case

When a task is assigned:

1. Publish TaskAssignedEvent.
2. Notification consumer creates in-app notification.
3. Email consumer sends an email.
4. Activity consumer records the assignment.

Use Kafka only when there is a genuine need for asynchronous event processing.

## 11. Testing Strategy

| Test | Tool | Purpose |
|---|---|---|
| Unit tests | JUnit 5 | Business logic |
| Mock tests | Mockito | Service dependencies |
| Repository tests | @DataJpaTest | Database operations |
| Integration tests | Testcontainers | MySQL integration |
| Security tests | Spring Security Test | Authorization |
| API tests | MockMvc | REST endpoints |

### Important Test Cases

- Duplicate email registration must fail.
- Invalid login must fail.
- Users cannot access another workspace.
- Members cannot access unauthorized projects.
- Tasks cannot be assigned to users outside the project.
- Unauthorized task deletion must fail.
- Concurrent task updates must not silently overwrite each other.
- Pagination must return the expected results.

## 12. GitHub Repository Structure

```text
WorkSphere/
├── backend/
├── frontend/
├── docs/
│   ├── architecture.png
│   ├── database-er.png
│   └── api-documentation.md
├── docker-compose.yml
├── README.md
└── .github/
    └── workflows/
        └── ci.yml
```

Suggested repository name:

`worksphere-project-management`

### README Must Include

1. Project introduction.
2. Problem statement.
3. Features.
4. Technology stack.
5. Architecture diagram.
6. MySQL ER diagram.
7. Screenshots.
8. API documentation.
9. Setup instructions.
10. Deployment link.
11. Future enhancements.

### Suggested Commit Messages

```text
feat: implement JWT authentication
feat: add workspace management
feat: implement project creation APIs
feat: add task assignment functionality
test: add task service unit tests
fix: resolve workspace authorization issue
```

## 13. Interview Preparation

Be ready to explain:

- Why modular monolith instead of microservices?
- How does JWT authentication work?
- Authentication vs authorization?
- How does role-based access control work?
- How do you prevent cross-workspace data access?
- What is the N+1 query problem?
- Lazy loading vs eager loading?
- What is JOIN FETCH?
- Why use Redis?
- Why use Kafka?
- How does optimistic locking work?
- How do you implement pagination?
- How do Flyway migrations work?
- How do you handle concurrent updates?

## 14. First Development Sprint

Start with the following tasks:

- [ ] Install Java 21 and Maven.
- [ ] Create Spring Boot project.
- [ ] Configure MySQL database.
- [ ] Add Flyway migration.
- [ ] Create User entity.
- [ ] Create UserRepository.
- [ ] Create registration DTOs.
- [ ] Implement registration API.
- [ ] Add global exception handling.
- [ ] Write registration tests.

### Spring Initializr Configuration

| Setting | Value |
|---|---|
| Project | Maven |
| Language | Java |
| Spring Boot | Latest stable 3.x |
| Group | com.worksphere |
| Artifact | worksphere |
| Name | WorkSphere |
| Packaging | Jar |
| Java | 21 |

### Dependencies

- Spring Web
- Spring Data JPA
- Spring Security
- MySQL Driver
- Validation
- Flyway Migration
- Lombok
- Spring Boot DevTools
- Spring Boot Actuator

Add a compatible JWT library separately.

## 15. Development Principles

1. Build the backend before the frontend.
2. Complete one module before moving to another.
3. Write tests while developing.
4. Use clean architecture and proper DTOs.
5. Keep database credentials outside Git.
6. Use Flyway for every schema change.
7. Avoid unnecessary microservices.
8. Deploy a working version early.
9. Document important architectural decisions.
10. Make sure you can explain every technology used.

---

## Final Goal

At the end of this project, you should have:

- A complete Spring Boot REST API backend.
- A React + TypeScript frontend.
- A MySQL relational database.
- Secure JWT authentication and role-based authorization.
- Workspace, project and task management.
- Real-time notifications.
- Redis caching and Kafka integration.
- Automated tests and CI/CD.
- Dockerized deployment.
- Professional GitHub documentation.

**Recommended development order:**

Spring Boot → MySQL → Authentication → Workspace → Projects → Tasks → React → Redis → WebSocket → Kafka → Docker → Deployment.

The focus should be on building a reliable, secure and well-tested application that you can confidently demonstrate in Java Backend Developer interviews.