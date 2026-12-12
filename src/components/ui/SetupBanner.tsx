import { Database } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/supabase';

export function SetupBanner() {
  if (isSupabaseConfigured) return null;

  return (
    <div className="bg-ink text-canvas border-b border-white/15 px-4 py-3 text-xs">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Database className="w-4 h-4 shrink-0 text-amber-300" />
          <span>
            <strong>Supabase not connected yet.</strong> Copy <code>.env.example</code> to{' '}
            <code>.env</code>, add <code>VITE_SUPABASE_URL</code> &amp;{' '}
            <code>VITE_SUPABASE_ANON_KEY</code>, and apply migrations in{' '}
            <code>supabase/migrations/</code> to load live database content.
          </span>
        </div>
      </div>
    </div>
  );
}
