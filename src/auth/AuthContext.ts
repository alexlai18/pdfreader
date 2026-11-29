import { createContext } from 'react';
import type { User } from '../types/user';

export interface AuthState {
  user: User | null;
  signIn: (email: string) => void;
  signOut: () => void;
}

export const AuthContext = createContext<AuthState | null>(null);
