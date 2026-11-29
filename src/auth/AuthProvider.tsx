import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authService } from '../services/authService';
import type { User } from '../types/user';
import { AuthContext, type AuthState } from './AuthContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    let cancelled = false;
    void authService.getUser().then((current) => {
      if (cancelled) return;
      setUser(current);
      setReady(true);
    });
    // Token refreshes and sign-outs from other tabs arrive here.
    const unsubscribe = authService.onChange((next) => {
      setUser((prev) => (prev?.id === next?.id ? prev : next));
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      ready,
      requiresPassword: authService.requiresPassword,
      signIn: async (email, password) => setUser(await authService.signIn(email, password)),
      signUp: async (email, password) => setUser(await authService.signUp(email, password)),
      signOut: async () => {
        await authService.signOut();
        queryClient.clear();
        setUser(null);
      },
    }),
    [user, ready, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
