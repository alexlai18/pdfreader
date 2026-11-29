import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../../auth/useAuth';
import { Button } from '../../components/ui/Button';
import styles from './LoginPage.module.scss';

type Mode = 'signIn' | 'signUp';

export function LoginPage() {
  const { user, ready, requiresPassword, signIn, signUp } = useAuth();
  const location = useLocation();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  if (!ready) return null;
  if (user) return <Navigate to={from} replace />;

  const canSubmit = email.trim() && (!requiresPassword || password.length >= 6) && !busy;

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await (mode === 'signIn' ? signIn : signUp)(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.page}>
      <form className={styles.card} onSubmit={(e) => void onSubmit(e)}>
        <div className={styles.mark} aria-hidden />
        <h1 className={styles.title}>Folio</h1>
        <p className={styles.subtitle}>Your PDFs, read like books.</p>

        <label className={styles.field}>
          <span>Email</span>
          <input
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        {requiresPassword && (
          <label className={styles.field}>
            <span>Password</span>
            <input
              type="password"
              autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
              placeholder={mode === 'signUp' ? 'At least 6 characters' : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </label>
        )}

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <Button type="submit" className={styles.submit} disabled={!canSubmit}>
          {busy ? 'Please wait…' : mode === 'signIn' ? (requiresPassword ? 'Sign in' : 'Continue') : 'Create account'}
        </Button>

        {requiresPassword ? (
          <button
            type="button"
            className={styles.switch}
            onClick={() => {
              setMode(mode === 'signIn' ? 'signUp' : 'signIn');
              setError(null);
            }}
          >
            {mode === 'signIn' ? 'New here? Create an account' : 'Already have an account? Sign in'}
          </button>
        ) : (
          <p className={styles.note}>Local preview mode — your books stay in this browser.</p>
        )}
      </form>
    </div>
  );
}
