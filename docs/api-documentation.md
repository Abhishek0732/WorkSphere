# WorkSphere REST API Documentation

Base URL: `/api/v1`  
Swagger UI: `http://localhost:8080/swagger-ui.html`  
OpenAPI JSON: `http://localhost:8080/v3/api-docs`

---

## 1. Authentication & Security

All private endpoints require an `Authorization: Bearer <JWT_ACCESS_TOKEN>` header.  
Refresh tokens are managed automatically via `HttpOnly` cookie named `worksphere_refresh_token` or through JSON request body.

### Endpoints

| Method | Endpoint | Description | Auth Required |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Register new user account | No |
| `POST` | `/api/v1/auth/login` | Sign in with email & password | No |
| `POST` | `/api/v1/auth/refresh` | Rotate access token via refresh token | No (Cookie) |
| `POST` | `/api/v1/auth/logout` | Revoke active refresh token | No (Cookie) |
| `GET` | `/api/v1/auth/me` | Fetch authenticated user profile | Yes |

---

## 2. Workspaces

| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `POST` | `/api/v1/workspaces` | Create new workspace | Authenticated |
| `GET` | `/api/v1/workspaces` | Paginated list of member workspaces | Authenticated |
| `GET` | `/api/v1/workspaces/{id}` | Workspace details | Workspace Member |
| `PUT` | `/api/v1/workspaces/{id}` | Update workspace name/description | `WORKSPACE_ADMIN` |
| `DELETE` | `/api/v1/workspaces/{id}` | Soft-delete workspace | Workspace Owner |
| `GET` | `/api/v1/workspaces/{id}/members` | Paginated workspace members | Workspace Member |
| `POST` | `/api/v1/workspaces/{id}/members` | Invite new member by email | `WORKSPACE_ADMIN` |
| `PUT` | `/api/v1/workspaces/{id}/members/{userId}` | Update member role | `WORKSPACE_ADMIN` |
| `DELETE` | `/api/v1/workspaces/{id}/members/{userId}` | Remove member | `WORKSPACE_ADMIN` or Self |
| `GET` | `/api/v1/workspaces/{id}/invitations` | List pending invitations | `WORKSPACE_ADMIN` |
| `DELETE` | `/api/v1/workspaces/{id}/invitations/{invId}` | Revoke pending invitation | `WORKSPACE_ADMIN` |

---

## 3. Invitations (Recipient)

| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `GET` | `/api/v1/invitations/my` | List invitations for current user email | Authenticated |
| `POST` | `/api/v1/invitations/{token}/accept` | Accept invitation and join workspace | Target User |
| `POST` | `/api/v1/invitations/{token}/decline` | Decline workspace invitation | Target User |

---

## 4. Projects

| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `POST` | `/api/v1/workspaces/{id}/projects` | Create project in workspace | Admin / Project Manager |
| `GET` | `/api/v1/workspaces/{id}/projects` | List projects in workspace | Workspace Member |
| `GET` | `/api/v1/projects/{id}` | Project details | Workspace Member |
| `PUT` | `/api/v1/projects/{id}` | Update project metadata | Project Manager / Admin |
| `DELETE` | `/api/v1/projects/{id}` | Soft-delete project | Project Manager / Admin |
| `GET` | `/api/v1/projects/{id}/members` | List members in project | Workspace Member |
| `POST` | `/api/v1/projects/{id}/members` | Add member to project | Project Manager / Admin |

---

## 5. Tasks (Kanban Board)

| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `POST` | `/api/v1/projects/{id}/tasks` | Create task | Workspace Member |
| `GET` | `/api/v1/projects/{id}/tasks` | List tasks (filters: `status`, `priority`) | Workspace Member |
| `GET` | `/api/v1/tasks/{id}` | Task details | Workspace Member |
| `PUT` | `/api/v1/tasks/{id}` | Update task details & version | Workspace Member |
| `PATCH` | `/api/v1/tasks/{id}/status` | Update Kanban status | Workspace Member |
| `PATCH` | `/api/v1/tasks/{id}/assignee` | Reassign task | Workspace Member |
| `DELETE` | `/api/v1/tasks/{id}` | Delete task | Creator / Manager / Admin |
| `GET` | `/api/v1/users/me/tasks` | Get tasks assigned to current user | Authenticated |

---

## 6. Comments, Notifications & Analytics

| Method | Endpoint | Description | Permissions |
|---|---|---|---|
| `POST` | `/api/v1/tasks/{id}/comments` | Add comment to task | Workspace Member |
| `GET` | `/api/v1/tasks/{id}/comments` | List comments for task | Workspace Member |
| `PUT` | `/api/v1/comments/{id}` | Edit comment | Comment Author |
| `DELETE` | `/api/v1/comments/{id}` | Delete comment | Author / Admin |
| `GET` | `/api/v1/notifications` | List user notifications | Authenticated |
| `PATCH` | `/api/v1/notifications/{id}/read` | Mark notification as read | Recipient |
| `PATCH` | `/api/v1/notifications/read-all` | Mark all notifications as read | Recipient |
| `GET` | `/api/v1/workspaces/{id}/activities` | Workspace activity audit trail | Workspace Member |
| `GET` | `/api/v1/workspaces/{id}/analytics` | Workspace aggregate analytics | Workspace Member |
| `GET` | `/api/v1/projects/{id}/analytics` | Project status & priority analytics | Workspace Member |

---

## 7. Standard JSON Envelopes

### Success Response
```json
{
  "success": true,
  "message": "Operation completed",
  "data": { ... },
  "timestamp": "2026-11-30T18:00:00Z"
}
```

### Error Response
```json
{
  "success": false,
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "path": "/api/v1/workspaces",
  "timestamp": "2026-11-30T18:00:00Z",
  "validationErrors": {
    "name": "Workspace name is required"
  }
}
```
