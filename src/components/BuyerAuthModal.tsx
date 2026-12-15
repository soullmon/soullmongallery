import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api, setBuyerToken } from '../api';
import type { AuthSessionUser } from '../../shared/types';

interface BuyerAuthModalProps {
  open: boolean;
  promptNotice?: string;
  onClose: () => void;
  onAuthenticated: (user: AuthSessionUser) => void;
}

export const BuyerAuthModal: React.FC<BuyerAuthModalProps> = ({
  open,
  promptNotice,
  onClose,
  onAuthenticated,
}) => {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await api.buyerAuth({ mode, name, email, password });
      setBuyerToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-4">
      <div className="bg-white border border-stone-200 w-full max-w-md p-5 sm:p-8 relative shadow-xl max-h-[94vh] overflow-y-auto">
        <button
          onClick={onClose}
          aria-label="Close authentication modal"
          className="absolute top-5 right-5 text-stone-500 hover:text-stone-900 p-1"
        >
          <X className="w-5 h-5" />
        </button>

        <p className="text-xs uppercase tracking-widest text-stone-500 mb-2">
          Collector & Auction Bidder Access
        </p>
        <h2 className="font-serif-display uppercase text-2xl font-semibold text-stone-900 mb-4">
          {mode === 'register' ? 'Create Collector Account' : 'Collector Sign In'}
        </h2>

        {promptNotice && (
          <div className="mb-5 bg-blue-50/70 border border-blue-200 px-3.5 py-2.5 text-xs text-[#1E3A8A]">
            {promptNotice}
          </div>
        )}

        <div className="flex border border-stone-200 mb-6 bg-[#FBF9F5] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`flex-1 py-2 text-xs font-medium transition-colors ${
              mode === 'register'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            New Account
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`flex-1 py-2 text-xs font-medium transition-colors ${
              mode === 'login'
                ? 'bg-white text-stone-900 shadow-sm'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Existing Collector
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-stone-700 mb-1.5">
                Full Name / Collector Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Alexander Tan"
                className="w-full border border-stone-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#1E3A8A]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="collector@email.com"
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
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 4 characters"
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
            {loading
              ? 'Processing...'
              : mode === 'register'
                ? 'Activate Collector Account'
                : 'Sign In & Continue'}
          </button>
        </form>
      </div>
    </div>
  );
};
