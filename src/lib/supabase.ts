import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-ref')
);

// Use safe placeholder URL only when unconfigured so client import never throws at module load;
// every service checks `isSupabaseConfigured` cleanly before executing queries.
export const supabase: SupabaseClient = createClient(
  isSupabaseConfigured ? supabaseUrl : 'https://placeholder.supabase.co',
  isSupabaseConfigured ? supabaseAnonKey : 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

/**
 * Detects PostgREST / PostgreSQL errors caused by connecting to a fresh Supabase
 * project before the SQL migrations in supabase/migrations/ have been executed.
 */
export function isMissingSchemaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string; details?: string };
  const code = String(e.code || '').toUpperCase();
  if (code === 'PGRST205' || code === 'PGRST202' || code === '42P01' || code === '42883') {
    return true;
  }
  const msg = `${e.message || ''} ${e.details || ''}`.toLowerCase();
  return (
    msg.includes('could not find the table') ||
    msg.includes('could not find the function') ||
    msg.includes('in the schema cache') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}

export const MISSING_SCHEMA_HELP =
  'Your Supabase URL and key are connected, but the database tables have not been created yet. Run supabase/ALL_MIGRATIONS.sql once in your Supabase SQL Editor, then refresh.';
