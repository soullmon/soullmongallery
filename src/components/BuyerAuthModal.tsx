import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Mail, ShieldCheck, X } from 'lucide-react';
import { api, setBuyerToken } from '../api';
import type { AuthSessionUser } from '../../shared/types';

interface BuyerAuthModalProps {
  open: boolean;
  promptNotice?: string;
  smtpConfigured?: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthSessionUser) => void;
}

export const BuyerAuthModal: React.FC<BuyerAuthModalProps> = ({
  open,
  promptNotice,
  smtpConfigured = false,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [registerStep, setRegisterStep] = useState<'details' | 'verify'>('details');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [pendingEmail, setPendingEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [infoMessage, setInfoMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) {
      setError('');
      setInfoMessage('');
      setOtpCode('');
      setRegisterStep('details');
      return;
    }
  }, [open]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  if (!open) return null;

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setRegisterStep('details');
    setOtpCode('');
    setError('');
    setInfoMessage('');
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setLoading(true);
    try {
      const res = await api.buyerLogin({ email: email.trim(), password });
      setBuyerToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (name.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
      setError('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and confirm password do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.buyerRegisterRequest({
        name: name.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      });
      setPendingEmail(res.email);
      setRegisterStep('verify');
      setResendCooldown(45);
      setOtpCode('');
      setInfoMessage(`A 6-digit verification code has been sent to ${res.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start email verification.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    const cleanCode = otpCode.replace(/\D/g, '');
    if (cleanCode.length !== 6) {
      setError('Please enter the 6-digit verification code sent to your email.');
      return;
    }

    setLoading(true);
    try {
      const res = await api.buyerRegisterVerify({
        email: pendingEmail || email.trim(),
        code: cleanCode,
      });
      setBuyerToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (resendCooldown > 0 || loading) return;
    setError('');
    setInfoMessage('');
    setLoading(true);
    try {
      const res = await api.buyerRegisterRequest({
        name: name.trim(),
        email: pendingEmail || email.trim(),
        password,
        confirmPassword,
      });
      setResendCooldown(45);
      setInfoMessage(`A new 6-digit verification code has been sent to ${res.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4">
      <div className="bg-white border border-stone-200 w-full max-w-md p-5 sm:p-8 relative shadow-xl max-h-[94vh] overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close authentication modal"
          className="absolute top-5 right-5 text-stone-500 hover:text-stone-900 p-1"
        >
          <X className="w-5 h-5" />
        </button>

        <p className="text-xs uppercase tracking-widest text-stone-500 mb-2">
          Collector &amp; Auction Bidder Access
        </p>
        <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 mb-4">
          {mode === 'login'
            ? 'Collector Sign In'
            : registerStep === 'verify'
              ? 'Verify Your Email'
              : 'Create Collector Account'}
        </h2>

        {promptNotice && (
          <div className="mb-5 bg-blue-50/70 border border-blue-200 px-3.5 py-2.5 text-xs text-[#1E3A8A]">
            {promptNotice}
          </div>
        )}

        <div className="flex border border-stone-200 mb-6 bg-[#FBF9F5] p-1">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`flex-1 py-2 text-xs font-medium transition-colors ${
              mode === 'login'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`flex-1 py-2 text-xs font-medium transition-colors ${
              mode === 'register'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Create Account
          </button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="collector@domain.com"
                className="w-full border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#1C1917] text-white py-3 text-xs font-semibold tracking-wider uppercase hover:bg-[#1E3A8A] transition-colors disabled:opacity-50"
            >
              {loading ? 'Signing In...' : 'Sign In & Continue'}
            </button>
          </form>
        ) : registerStep === 'details' ? (
          <form onSubmit={handleRegisterRequest} className="space-y-4">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200 pb-2.5">
              <span className="font-semibold text-[#1E3A8A]">1. Account Details</span>
              <span aria-hidden="true">/</span>
              <span>2. Email Verification Code</span>
            </div>

            {!smtpConfigured && (
              <div className="bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                Email verification (SMTP) is required to activate new accounts, but the mail server is not configured yet. Existing accounts can still Sign In.
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alexander Tan"
                className="w-full border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Verified Email Address
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
              <p className="text-[11px] text-stone-500 mt-1">
                Disposable or unreachable domains are rejected. We send a 6-digit code to verify your inbox.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 8 chars (letters & numbers)"
                className="w-full border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Confirm Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat your password"
                className="w-full border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#1C1917] text-white py-3 text-xs font-semibold tracking-wider uppercase hover:bg-[#1E3A8A] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <Mail className="w-3.5 h-3.5" />
              {loading ? 'Sending Verification Code...' : 'Send Verification Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyCode} className="space-y-4">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200 pb-2.5">
              <span>1. Account Details</span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#1E3A8A]">2. Email Verification Code</span>
            </div>

            <div className="bg-[#FBF9F5] border border-stone-200 p-3.5 text-xs text-stone-700 space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-stone-900">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Check your inbox</span>
              </div>
              <p>
                Enter the 6-digit code sent to <strong className="text-stone-900">{pendingEmail}</strong>.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                6-Digit Verification Code
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="123456"
                className="w-full border border-stone-300 px-3.5 py-2.5 text-center text-lg font-semibold tracking-[0.35em] tabular-nums focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>

            {infoMessage && (
              <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2">
                {infoMessage}
              </div>
            )}

            {error && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || otpCode.length !== 6}
              className="w-full bg-[#1E3A8A] text-white py-3 text-xs font-semibold tracking-wider uppercase hover:bg-blue-900 transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              {loading ? 'Verifying...' : 'Verify & Activate Account'}
            </button>

            <div className="flex items-center justify-between text-xs pt-1">
              <button
                type="button"
                onClick={() => {
                  setRegisterStep('details');
                  setError('');
                  setInfoMessage('');
                }}
                className="inline-flex items-center gap-1 text-stone-600 hover:text-stone-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Change Email
              </button>

              <button
                type="button"
                disabled={resendCooldown > 0 || loading}
                onClick={handleResendCode}
                className="text-[#1E3A8A] font-medium hover:underline disabled:text-stone-400 disabled:no-underline"
              >
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
