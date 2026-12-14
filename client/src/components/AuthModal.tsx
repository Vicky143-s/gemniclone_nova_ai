import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { getSupabaseClient } from '../lib/supabase';

type AuthModalProps = {
  open: boolean;
  onClose: () => void;
  onAuthenticated: () => void;
};

export function AuthModal({ open, onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const sb = getSupabaseClient();
    if (!sb) {
      setError('Supabase is not configured in client environment variables.');
      return;
    }

    setSubmitting(true);
    setError('');
    setInfo('');
    setNeedsConfirm(false);

    try {
      if (mode === 'signin') {
        const { error: signInErr } = await sb.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        onAuthenticated();
        onClose();
      } else {
        const { data, error: signUpErr } = await sb.auth.signUp({
          email: email.trim(),
          password,
        });
        if (signUpErr) throw signUpErr;
        if (data.session) {
          onAuthenticated();
          onClose();
        } else {
          setNeedsConfirm(true);
          setInfo(
            'Account created. Check your inbox (and spam folder) for the confirmation link before signing in.',
          );
        }
      }
    } catch (err) {
      const msg = (err as Error).message || 'Authentication failed.';
      if (/email not confirmed/i.test(msg)) {
        setNeedsConfirm(true);
        setError(
          'Email not confirmed yet. Click the link sent to your inbox, or turn off "Confirm email" in Supabase Auth → Providers → Email.',
        );
      } else {
        setError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    const sb = getSupabaseClient();
    if (!sb || !email.trim()) return;
    setResending(true);
    setError('');
    setInfo('');
    try {
      const { error: resendErr } = await sb.auth.resend({
        type: 'signup',
        email: email.trim(),
      });
      if (resendErr) throw resendErr;
      setInfo('Confirmation email sent. Check your inbox and spam folder.');
    } catch (err) {
      setError((err as Error).message || 'Could not resend confirmation email.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="auth-modal-title">
            {mode === 'signin' ? 'Sign in to NOVA AI' : 'Create a NOVA AI account'}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close sign-in dialog"
          >
            <X size={17} />
          </button>
        </div>

        <p className="modal-subtitle">
          Sync your conversations across devices using Supabase Auth &amp; Postgres.
        </p>

        <form onSubmit={handleSubmit} className="auth-form">
          <label>
            <span>Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </label>

          <label>
            <span>Password</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            />
          </label>

          {error && <div className="form-error" role="alert">{error}</div>}
          {info && <div className="form-info" role="status">{info}</div>}

          {needsConfirm && email.trim() && (
            <button
              type="button"
              className="popover-action"
              onClick={handleResend}
              disabled={resending}
            >
              {resending ? 'Sending…' : 'Resend confirmation email'}
            </button>
          )}

          <button type="submit" className="auth-submit" disabled={submitting}>
            {submitting
              ? 'Working…'
              : mode === 'signin'
                ? 'Sign in'
                : 'Create account'}
          </button>
        </form>

        <div className="auth-switch">
          {mode === 'signin' ? (
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
                setInfo('');
                setNeedsConfirm(false);
              }}
            >
              Need an account? Sign up
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError('');
                setInfo('');
                setNeedsConfirm(false);
              }}
            >
              Already have an account? Sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
