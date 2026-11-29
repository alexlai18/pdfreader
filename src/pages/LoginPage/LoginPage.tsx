import { useState, type FormEvent } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../../auth/useAuth';
import { Button } from '../../components/ui/Button';
import styles from './LoginPage.module.scss';

export function LoginPage() {
  const { user, signIn } = useAuth();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  if (user) return <Navigate to={from} replace />;

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (email.trim()) signIn(email);
  };

  return (
    <div className={styles.page}>
      <form className={styles.card} onSubmit={onSubmit}>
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
        <Button type="submit" className={styles.submit} disabled={!email.trim()}>
          Continue
        </Button>
        <p className={styles.note}>Local preview mode — your books stay in this browser.</p>
      </form>
    </div>
  );
}
