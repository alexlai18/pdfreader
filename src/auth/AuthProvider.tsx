import { useMemo, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import * as authService from '../services/authService';
import { AuthContext, type AuthState } from './AuthContext';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState(authService.getStoredUser);
  const queryClient = useQueryClient();

  const value = useMemo<AuthState>(
    () => ({
      user,
      signIn: (email) => setUser(authService.signIn(email)),
      signOut: () => {
        authService.signOut();
        queryClient.clear();
        setUser(null);
      },
    }),
    [user, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
