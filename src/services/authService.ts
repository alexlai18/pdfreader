import type { User } from '../types/user';

// Phase 1–2 stand-in for Supabase Auth: any email "signs in" locally.
const STORAGE_KEY = 'folio.user';

export function getStoredUser(): User | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function signIn(email: string): User {
  const normalised = email.trim().toLowerCase();
  const user: User = {
    id: `local:${normalised}`,
    email: normalised,
    displayName: normalised.split('@')[0] ?? normalised,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
  return user;
}

export function signOut(): void {
  localStorage.removeItem(STORAGE_KEY);
}
