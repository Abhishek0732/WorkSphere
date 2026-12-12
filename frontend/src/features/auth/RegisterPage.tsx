import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/endpoints';
import { AuthThemeToggle } from './AuthThemeToggle';
import { CheckCircle2, CheckSquare, Lock, Mail, MailCheck, RotateCw, User as UserIcon } from 'lucide-react';

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [devVerificationToken, setDevVerificationToken] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('Password must be at least 8 characters long');
      return;
    }

    setSubmitting(true);
    try {
      const res = await register(name, email, password);
      if (res.verificationRequired) {
        setPendingVerificationEmail(res.user?.email || email.trim());
        setDevVerificationToken(res.devVerificationToken || null);
        setResendMessage(null);
        return;
      }
      navigate('/dashboard');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!pendingVerificationEmail || resending) return;
    setResending(true);
    setResendMessage(null);
    setError(null);
    try {
      const res = await authApi.resendVerification(pendingVerificationEmail);
      setResendMessage(res?.message || 'Verification email sent.');
      if (res?.verificationToken) {
        setDevVerificationToken(res.verificationToken);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not resend verification email');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8 sm:py-12 sm:px-6 lg:px-8">
      <AuthThemeToggle />
      <div className="w-full max-w-md space-y-6 sm:space-y-8 rounded-2xl bg-white p-5 sm:p-8 shadow-sm border border-slate-200">
        {pendingVerificationEmail ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 border border-indigo-200">
              <MailCheck className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Verify your email
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                We sent a verification link to{' '}
                <span className="font-semibold text-slate-800">{pendingVerificationEmail}</span>.
                Open the link within 24 hours to activate your account.
              </p>
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 p-3 text-xs font-medium text-rose-700 border border-rose-200 text-left">
                {error}
              </div>
            )}

            {resendMessage && (
              <div className="rounded-lg bg-emerald-50 p-3 text-xs font-medium text-emerald-700 border border-emerald-200 text-left">
                {resendMessage}
              </div>
            )}

            {devVerificationToken && (
              <div className="rounded-xl bg-emerald-50 p-4 text-xs text-emerald-800 border border-emerald-200 space-y-2 text-left">
                <p className="font-semibold">Local dev token ready — verify directly:</p>
                <button
                  type="button"
                  onClick={() => navigate(`/verify-email?token=${encodeURIComponent(devVerificationToken)}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Verify Account Now</span>
                </button>
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              >
                <RotateCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                <span>{resending ? 'Sending...' : 'Resend Verification Email'}</span>
              </button>

              <Link
                to="/login"
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 pt-1"
              >
                Back to Sign In
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                <CheckSquare className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
                Create an Account
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Join WorkSphere and collaborate with your team
              </p>
            </div>

            {error && (
              <div className="rounded-lg bg-rose-50 p-3.5 text-sm text-rose-700 border border-rose-200">
                {error}
              </div>
            )}

            <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Full Name
                </label>
                <div className="relative mt-1">
                  <UserIcon className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Email Address
                </label>
                <div className="relative mt-1">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-700">
                  Password (min 8 chars)
                </label>
                <div className="relative mt-1">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 focus:outline-hidden disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Creating account...' : 'Create Account'}
              </button>
            </form>

            <div className="text-center text-sm text-slate-500">
              Already have an account?{' '}
              <Link to="/login" className="font-semibold text-indigo-600 hover:text-indigo-500">
                Sign in
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
