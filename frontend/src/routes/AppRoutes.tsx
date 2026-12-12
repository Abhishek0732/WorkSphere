import React, { useEffect } from 'react';
import { Routes, Route, Navigate, matchPath, useLocation } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { Layout } from '../components/Layout';
import { formatDocumentTitle } from '../hooks/useDocumentTitle';

import { LoginPage } from '../features/auth/LoginPage';
import { RegisterPage } from '../features/auth/RegisterPage';
import { ForgotPasswordPage } from '../features/auth/ForgotPasswordPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { WorkspacesPage } from '../features/workspace/WorkspacesPage';
import { WorkspaceDetailsPage } from '../features/workspace/WorkspaceDetailsPage';
import { InvitationsPage } from '../features/workspace/InvitationsPage';
import { ProjectsPage } from '../features/projects/ProjectsPage';
import { ProjectDetailsPage } from '../features/projects/ProjectDetailsPage';
import { MyTasksPage } from '../features/tasks/MyTasksPage';
import { NotificationsPage } from '../features/notifications/NotificationsPage';
import { AnalyticsPage } from '../features/analytics/AnalyticsPage';
import { ProfilePage } from '../features/profile/ProfilePage';

const ROUTE_TITLES: Array<{ pattern: string; title: string }> = [
  { pattern: '/login', title: 'Sign In' },
  { pattern: '/register', title: 'Create Account' },
  { pattern: '/forgot-password', title: 'Forgot Password' },
  { pattern: '/reset-password', title: 'Reset Password' },
  { pattern: '/dashboard', title: 'Dashboard' },
  { pattern: '/workspaces', title: 'Workspaces' },
  { pattern: '/workspaces/:id', title: 'Workspace' },
  { pattern: '/invitations', title: 'Invitations' },
  { pattern: '/projects', title: 'Projects' },
  { pattern: '/projects/:id/tasks/:taskId', title: 'Task Details' },
  { pattern: '/projects/:id', title: 'Project Board' },
  { pattern: '/my-tasks', title: 'My Tasks' },
  { pattern: '/notifications', title: 'Notifications' },
  { pattern: '/analytics', title: 'Analytics' },
  { pattern: '/profile', title: 'My Profile' },
];

const RouteTitleManager: React.FC = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const matched = ROUTE_TITLES.find((entry) => matchPath({ path: entry.pattern, end: true }, pathname));
    document.title = formatDocumentTitle(matched?.title);
  }, [pathname]);

  return null;
};

export const AppRoutes: React.FC = () => {
  return (
    <>
      <RouteTitleManager />
      <Routes>
        {/* Public Authentication Routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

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
            <Route path="/profile" element={<ProfilePage />} />
          </Route>
        </Route>

        {/* Wildcard Fallback */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </>
  );
};
