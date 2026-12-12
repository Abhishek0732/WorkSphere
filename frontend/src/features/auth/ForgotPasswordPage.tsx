import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckSquare, Mail, ArrowLeft, KeyRound } from 'lucide-react';
import { AuthThemeToggle } from './AuthThemeToggle';
import { authApi } from '../../api/endpoints';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMessage, setResultMessage] = useState<string | null>(null);
  const [devResetToken, setDevResetToken] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResultMessage(null);
    setDevResetToken(null);
    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword(email.trim());
      setResultMessage(res?.message || 'Password reset instructions have been processed.');
      if (res?.resetToken) {
        setDevResetToken(res.resetToken);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to request password reset');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <AuthThemeToggle />
      <div className="w-full max-w-md space-y-6 rounded-2xl bg-white p-8 shadow-sm border border-slate-200">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <CheckSquare className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">Forgot Password</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Enter your account email to generate a secure password reset token.
          </p>
        </div>

        {error && (
          <div className="rounded-lg bg-rose-50 p-3 text-xs font-medium text-rose-600 border border-rose-200">
            {error}
          </div>
        )}

        {resultMessage && (
          <div className="rounded-xl bg-emerald-50 p-4 text-xs text-emerald-800 border border-emerald-200 space-y-2">
            <p className="font-semibold">{resultMessage}</p>
            {devResetToken && (
              <div className="pt-1 space-y-2">
                <p className="text-[11px] text-emerald-700">
                  Local dev token ready — click below to jump straight to reset password:
                </p>
                <button
                  type="button"
                  onClick={() => navigate(`/reset-password?token=${encodeURIComponent(devResetToken)}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>Reset Password Now</span>
                </button>
              </div>
            )}
          </div>
        )}

        <form className="space-y-4" onSubmit={handleSubmit}>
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
                placeholder="developer@worksphere.io"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? 'Generating reset link...' : 'Send Reset Instructions'}
          </button>
        </form>

        <div className="text-center text-sm">
          <Link to="/login" className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-500">
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Sign In</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
