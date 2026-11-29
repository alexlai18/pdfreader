import type { User as SupabaseUser } from '@supabase/supabase-js';
import { config } from '../config';
import type { User } from '../types/user';
import { supabase } from './supabaseClient';

export interface AuthService {
  /** Local mode has no real accounts, so the login form hides the password. */
  requiresPassword: boolean;
  getUser(): Promise<User | null>;
  onChange(callback: (user: User | null) => void): () => void;
  signIn(email: string, password: string): Promise<User>;
  signUp(email: string, password: string): Promise<User>;
  signOut(): Promise<void>;
}

function displayNameFor(email: string) {
  return email.split('@')[0] || email;
}

// ---- Local: any email "signs in"; books live in this browser only ----------

const STORAGE_KEY = 'folio.user';

function localSignIn(email: string): User {
  const normalised = email.trim().toLowerCase();
  const user: User = { id: `local:${normalised}`, email: normalised, displayName: displayNameFor(normalised) };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  return user;
}

const localAuth: AuthService = {
  requiresPassword: false,
  async getUser() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as User) : null;
    } catch {
      return null;
    }
  },
  onChange: () => () => {},
  signIn: async (email) => localSignIn(email),
  signUp: async (email) => localSignIn(email),
  async signOut() {
    localStorage.removeItem(STORAGE_KEY);
  },
};

// ---- Cloud: Supabase email + password ---------------------------------------

function toUser(user: SupabaseUser): User {
  const email = user.email ?? '';
  return { id: user.id, email, displayName: displayNameFor(email) };
}

const supabaseAuth: AuthService = {
  requiresPassword: true,
  async getUser() {
    const { data } = await supabase.auth.getSession();
    return data.session ? toUser(data.session.user) : null;
  },
  onChange(callback) {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      callback(session ? toUser(session.user) : null);
    });
    return () => data.subscription.unsubscribe();
  },
  async signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    return toUser(data.user);
  },
  async signUp(email, password) {
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
    if (error) throw error;
    // A null session means "Confirm email" is still on in the Supabase dashboard.
    if (!data.session || !data.user) {
      throw new Error('Check your inbox to confirm your email, then sign in.');
    }
    return toUser(data.user);
  },
  async signOut() {
    await supabase.auth.signOut();
  },
};

export const authService: AuthService = config.backend === 'local' ? localAuth : supabaseAuth;
