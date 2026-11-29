import { createContext } from 'react';
import type { User } from '../types/user';

export interface AuthState {
  user: User | null;
  /** False until the stored session has been read; avoids a flash of the login page. */
  ready: boolean;
  requiresPassword: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);
