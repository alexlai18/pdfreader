import { useContext } from 'react';
import { AuthContext } from './AuthContext';

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export function useUser() {
  const { user } = useAuth();
  if (!user) throw new Error('useUser requires an authenticated route');
  return user;
}
