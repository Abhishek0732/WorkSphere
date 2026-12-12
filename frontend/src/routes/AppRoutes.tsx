import React, { Suspense, lazy, useEffect } from 'react';
import { Routes, Route, Navigate, matchPath, useLocation } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { Layout } from '../components/Layout';
import { formatDocumentTitle } from '../hooks/useDocumentTitle';

const LoginPage = lazy(() =>
  import('../features/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('../features/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const VerifyEmailPage = lazy(() =>
  import('../features/auth/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage }))
);
const ForgotPasswordPage = lazy(() =>
  import('../features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import('../features/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage }))
);
const DashboardPage = lazy(() =>
  import('../features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const WorkspacesPage = lazy(() =>
  import('../features/workspace/WorkspacesPage').then((m) => ({ default: m.WorkspacesPage }))
);
const WorkspaceDetailsPage = lazy(() =>
  import('../features/workspace/WorkspaceDetailsPage').then((m) => ({
    default: m.WorkspaceDetailsPage,
  }))
);
const InvitationsPage = lazy(() =>
  import('../features/workspace/InvitationsPage').then((m) => ({ default: m.InvitationsPage }))
);
const ProjectsPage = lazy(() =>
  import('../features/projects/ProjectsPage').then((m) => ({ default: m.ProjectsPage }))
);
const ProjectDetailsPage = lazy(() =>
  import('../features/projects/ProjectDetailsPage').then((m) => ({
    default: m.ProjectDetailsPage,
  }))
);
const MyTasksPage = lazy(() =>
  import('../features/tasks/MyTasksPage').then((m) => ({ default: m.MyTasksPage }))
);
const NotificationsPage = lazy(() =>
  import('../features/notifications/NotificationsPage').then((m) => ({
    default: m.NotificationsPage,
  }))
);
const AnalyticsPage = lazy(() =>
  import('../features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const ProfilePage = lazy(() =>
  import('../features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);

const ROUTE_TITLES: Array<{ pattern: string; title: string }> = [
  { pattern: '/login', title: 'Sign In' },
  { pattern: '/register', title: 'Create Account' },
  { pattern: '/verify-email', title: 'Verify Email' },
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

const RouteFallback: React.FC = () => (
  <div className="flex min-h-[260px] items-center justify-center">
    <div className="h-7 w-7 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
  </div>
);

export const AppRoutes: React.FC = () => {
  return (
    <>
      <RouteTitleManager />
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Public Authentication Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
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
              <Route path="/projects/:id" element={<ProjectDetailsPage />}>
                <Route index element={null} />
                <Route path="tasks/:taskId" element={null} />
              </Route>
              <Route path="/my-tasks" element={<MyTasksPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>
          </Route>

          {/* Wildcard Fallback */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </>
  );
};
