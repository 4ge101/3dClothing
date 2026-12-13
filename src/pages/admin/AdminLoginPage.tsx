import React, { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Lock, RefreshCw, UserPlus } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useStore } from '@/context/StoreContext';
import { adminLoginSchema } from '@/lib/validation';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export function AdminLoginPage() {
  const { user, isAdmin, loading, signIn, createFirstAdmin } = useAuth();
  const { settings, schemaMissing, refreshSettings } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/admin';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsFirstAdmin, setNeedsFirstAdmin] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || schemaMissing) {
      setNeedsFirstAdmin(false);
      return;
    }
    let active = true;
    supabase.rpc('has_any_admin').then(({ data, error: rpcErr }) => {
      if (!active || rpcErr) return;
      setNeedsFirstAdmin(data === false);
    });
    return () => {
      active = false;
    };
  }, [schemaMissing]);

  if (!loading && user && isAdmin) {
    return <Navigate to={redirectTo} replace />;
  }

  const handleRecheck = async () => {
    setRechecking(true);
    setError(null);
    try {
      await refreshSettings();
    } finally {
      setRechecking(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsed = adminLoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Enter valid administrator credentials.');
      return;
    }

    setSubmitting(true);
    try {
      const res = needsFirstAdmin
        ? await createFirstAdmin(parsed.data.email, parsed.data.password)
        : await signIn(parsed.data.email, parsed.data.password);

      if (res.error) {
        setError(res.error);
      } else {
        navigate(redirectTo, { replace: true });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-md border border-hairline bg-white p-8 sm:p-10">
        <div className="text-center mb-8">
          <div className="w-10 h-10 border border-hairline bg-linen flex items-center justify-center mx-auto mb-4">
            {needsFirstAdmin ? (
              <UserPlus className="w-4 h-4 text-ink" />
            ) : (
              <Lock className="w-4 h-4 text-ink" />
            )}
          </div>
          <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">
            {settings?.brand_name || 'Store Control Center'}
          </p>
          <h1 className="font-display text-3xl font-medium">
            {needsFirstAdmin ? 'Create First Admin' : 'Administrator Sign In'}
          </h1>
          <p className="text-xs text-muted mt-2">
            {needsFirstAdmin
              ? 'No admin exists yet. Enter an email and password to create your owner account.'
              : 'Restricted access. Authorized administrators only.'}
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-6 border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 leading-relaxed">
            <strong>Supabase not configured.</strong> Set <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> in <code>.env</code>, then run{' '}
            <code>supabase/ALL_MIGRATIONS.sql</code> in Supabase SQL Editor.
          </div>
        )}

        {isSupabaseConfigured && schemaMissing && (
          <div className="mb-6 border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 leading-relaxed space-y-3">
            <p>
              <strong>Step 1 — Run SQL once:</strong> Open <strong>Supabase → SQL Editor</strong>,
              paste <code>supabase/ALL_MIGRATIONS.sql</code>, and click <strong>Run</strong>. Then
              click Check Again below to create your Admin account right here.
            </p>
            <button
              type="button"
              onClick={handleRecheck}
              disabled={rechecking}
              className="btn-secondary py-1.5 px-3 text-[10px]"
            >
              <RefreshCw className={`w-3 h-3 ${rechecking ? 'animate-spin' : ''}`} />
              {rechecking ? 'Checking...' : 'Check Again'}
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-email" className="editorial-label">
              Administrator Email
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="editorial-input"
              placeholder="owner@yourdomain.com"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="editorial-label">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              autoComplete={needsFirstAdmin ? 'new-password' : 'current-password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="editorial-input"
              placeholder="••••••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !isSupabaseConfigured || schemaMissing}
            className="btn-primary w-full py-3.5 mt-2"
          >
            {submitting
              ? needsFirstAdmin
                ? 'Creating Admin...'
                : 'Authenticating...'
              : needsFirstAdmin
              ? 'Create Admin Account'
              : 'Sign In to Dashboard'}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-hairline text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Return to Customer Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}
