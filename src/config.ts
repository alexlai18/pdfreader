/**
 * Placeholder values keep the app booting before accounts exist; replace them
 * via environment variables (see .env.example), not by editing this file.
 */
export const config = {
  /** `local` keeps everything in this browser (IndexedDB); `cloud` uses Supabase + S3. */
  backend: (import.meta.env.VITE_BACKEND === 'local' ? 'local' : 'cloud') as 'local' | 'cloud',
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL ?? 'https://abcdefghijklmnop.supabase.co',
  supabaseAnonKey:
    import.meta.env.VITE_SUPABASE_ANON_KEY ??
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.placeholder-anon-key.replace-me',
  cdnUrl: (import.meta.env.VITE_CDN_URL ?? 'https://d1234567890abc.cloudfront.net').replace(/\/$/, ''),
  /** Same-origin by default (Vercel); point at a deployed URL to use cloud mode under `npm run dev`. */
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, ''),
};
