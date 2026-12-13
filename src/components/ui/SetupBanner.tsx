import { useState } from 'react';
import { Database, RefreshCw } from 'lucide-react';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useStore } from '@/context/StoreContext';

export function SetupBanner() {
  const { schemaMissing, refreshSettings } = useStore();
  const [retrying, setRetrying] = useState(false);

  if (isSupabaseConfigured && !schemaMissing) return null;

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await refreshSettings();
    } finally {
      setRetrying(false);
    }
  };

  if (isSupabaseConfigured && schemaMissing) {
    return (
      <div className="bg-ink text-canvas border-b border-white/15 px-4 py-2 text-[11px]">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Database className="w-3.5 h-3.5 shrink-0 text-amber-300" />
            <span className="truncate sm:whitespace-normal">
              <strong>Supabase connected — run migrations:</strong> Paste{' '}
              <code className="bg-white/10 px-1 py-0.5">supabase/ALL_MIGRATIONS.sql</code> in{' '}
              <strong>Supabase SQL Editor</strong> once.
            </span>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="inline-flex items-center gap-1.5 border border-canvas/35 px-2.5 py-0.5 text-[10px] uppercase tracking-editorial hover:bg-canvas hover:text-ink transition-colors shrink-0"
          >
            <RefreshCw className={`w-3 h-3 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Checking...' : 'Retry'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-ink text-canvas border-b border-white/15 px-4 py-3 text-xs">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Database className="w-4 h-4 shrink-0 text-amber-300" />
          <span>
            <strong>Supabase not connected yet.</strong> Copy <code>.env.example</code> to{' '}
            <code>.env</code>, add <code>VITE_SUPABASE_URL</code> &amp;{' '}
            <code>VITE_SUPABASE_ANON_KEY</code>, and run{' '}
            <code>supabase/ALL_MIGRATIONS.sql</code> to load live database content.
          </span>
        </div>
      </div>
    </div>
  );
}
