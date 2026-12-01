import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { Layout } from '../components/Layout';

import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { WorkspacesPage } from '../features/workspace/WorkspacesPage';
import { WorkspaceDetailsPage } from '../features/workspace/WorkspaceDetailsPage';
import { InvitationsPage } from '../features/workspace/InvitationsPage';
import { ProjectsPage } from '../features/projects/ProjectsPage';
import { ProjectDetailsPage } from '../features/projects/ProjectDetailsPage';
import { MyTasksPage } from '../features/tasks/MyTasksPage';
import { NotificationsPage } from '../features/notifications/NotificationsPage';
import { AnalyticsPage } from '../features/analytics/AnalyticsPage';

export const AppRoutes: React.FC = () => {
  return (
    <Routes>
      {/* Public Authentication Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Protected WorkSphere Application */}
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/workspaces" element={<WorkspacesPage />} />
          <Route path="/workspaces/:id" element={<WorkspaceDetailsPage />} />
          <Route path="/invitations" element={<InvitationsPage />} />
          <Route path="/projects" element={<ProjectsPage />} />
          <Route path="/projects/:id" element={<ProjectDetailsPage />} />
          <Route path="/projects/:id/tasks/:taskId" element={<ProjectDetailsPage />} />
          <Route path="/my-tasks" element={<MyTasksPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
        </Route>
      </Route>

      {/* Wildcard Fallback */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
};
