import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env.js';
import { HttpError } from './http.js';

let client: SupabaseClient | null = null;

/** Resolves the caller's Supabase user id from their `Authorization: Bearer` token. */
export async function requireUserId(request: Request): Promise<string> {
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if (!token) throw new HttpError(401, 'Missing access token');

  client ??= createClient(env.supabaseUrl(), env.supabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, 'Invalid or expired access token');
  return data.user.id;
}
