import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail, RotateCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { authApi } from '../../api/endpoints';
import { AuthThemeToggle } from './AuthThemeToggle';

export const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const { verifyEmail } = useAuth();
  const navigate = useNavigate();

  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(token ? 'verifying' : 'error');
  const [errorMessage, setErrorMessage] = useState<string>(
    token ? '' : 'Missing verification token in link.'
  );
  const [resendEmail, setResendEmail] = useState('');
  const [resending, setResending] = useState(false);
  const [resendSuccess, setResendSuccess] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);

  const attemptedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!token || attemptedTokenRef.current === token) {
      return;
    }
    attemptedTokenRef.current = token;

    verifyEmail(token)
      .then(() => {
        setStatus('success');
      })
      .catch((err: unknown) => {
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : 'Verification link is invalid or has expired.'
        );
      });
  }, [token, verifyEmail]);

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resendEmail.trim() || resending) return;
    setResending(true);
    setResendSuccess(null);
    try {
      const res = await authApi.resendVerification(resendEmail.trim());
      setResendSuccess(res?.message || 'Verification email sent.');
      if (res?.verificationToken) {
        setDevToken(res.verificationToken);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to resend verification email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <AuthThemeToggle />
      <div className="w-full max-w-md space-y-6 rounded-2xl bg-white p-6 sm:p-8 shadow-sm border border-slate-200 text-center">
        {status === 'verifying' && (
          <div className="space-y-4 py-4">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-3 border-indigo-600 border-t-transparent" />
            <h2 className="text-xl font-bold text-slate-900">Verifying your email...</h2>
            <p className="text-xs text-slate-500">Please wait a moment while we activate your account.</p>
          </div>
        )}

        {status === 'success' && (
          <div className="space-y-4 py-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Email Verified</h2>
            <p className="text-sm text-slate-500">
              Your WorkSphere account is now active and signed in.
            </p>
            <button
              type="button"
              onClick={() => navigate('/dashboard', { replace: true })}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 cursor-pointer"
            >
              Continue to Dashboard
            </button>
          </div>
        )}

        {status === 'error' && (
          <div className="space-y-4">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600 border border-rose-200">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">Verification Failed</h2>
              <p className="mt-1.5 text-xs text-rose-600 font-medium">{errorMessage}</p>
            </div>

            {resendSuccess && (
              <div className="rounded-xl bg-emerald-50 p-3.5 text-xs text-emerald-800 border border-emerald-200 space-y-2 text-left">
                <p className="font-semibold">{resendSuccess}</p>
                {devToken && (
                  <button
                    type="button"
                    onClick={() => {
                      attemptedTokenRef.current = null;
                      setStatus('verifying');
                      navigate(`/verify-email?token=${encodeURIComponent(devToken)}`, { replace: true });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Verify Account Now</span>
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleResend} className="space-y-3 text-left pt-2 border-t border-slate-100">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                Request a fresh link
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-indigo-500 focus:outline-hidden"
                />
              </div>
              <button
                type="submit"
                disabled={resending}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
              >
                <RotateCw className={`h-3.5 w-3.5 ${resending ? 'animate-spin' : ''}`} />
                <span>{resending ? 'Sending...' : 'Resend Verification Email'}</span>
              </button>
            </form>

            <div className="pt-1">
              <Link
                to="/login"
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-500"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Sign In</span>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
