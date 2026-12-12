import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, Lock } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useStore } from '@/context/StoreContext';
import { adminLoginSchema } from '@/lib/validation';
import { isSupabaseConfigured } from '@/lib/supabase';

export function AdminLoginPage() {
  const { user, isAdmin, loading, signIn } = useAuth();
  const { settings } = useStore();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = (location.state as { from?: string } | null)?.from || '/admin';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user && isAdmin) {
    return <Navigate to={redirectTo} replace />;
  }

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
      const res = await signIn(parsed.data.email, parsed.data.password);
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
            <Lock className="w-4 h-4 text-ink" />
          </div>
          <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">
            {settings?.brand_name || 'Store Control Center'}
          </p>
          <h1 className="font-display text-3xl font-medium">Administrator Sign In</h1>
          <p className="text-xs text-muted mt-2">
            Restricted access. Authorized administrators only.
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-6 border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 leading-relaxed">
            <strong>Supabase not configured.</strong> Set <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> in <code>.env</code>, apply the SQL migrations, and
            create your first admin with <code>npm run admin:bootstrap</code>.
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
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="editorial-input"
              placeholder="••••••••••••"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !isSupabaseConfigured}
            className="btn-primary w-full py-3.5 mt-2"
          >
            {submitting ? 'Authenticating...' : 'Sign In to Dashboard'}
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
