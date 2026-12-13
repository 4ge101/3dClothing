import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  isMissingSchemaError,
  isSupabaseConfigured,
  MISSING_SCHEMA_HELP,
  supabase,
} from '@/lib/supabase';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  createFirstAdmin: (
    email: string,
    password: string
  ) => Promise<{ error: string | null; needsEmailConfirm?: boolean }>;
  signOut: () => Promise<void>;
  refreshAdminRole: () => Promise<boolean>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  const verifyAdminRole = useCallback(
    async (activeSession: Session | null): Promise<{ allowed: boolean; schemaMissing?: boolean }> => {
      if (!isSupabaseConfigured || !activeSession?.user) {
        setIsAdmin(false);
        return { allowed: false };
      }
      try {
        const { data, error } = await supabase.rpc('is_admin');
        if (error) {
          setIsAdmin(false);
          return { allowed: false, schemaMissing: isMissingSchemaError(error) };
        }
        const allowed = Boolean(data);
        setIsAdmin(allowed);
        return { allowed };
      } catch {
        setIsAdmin(false);
        return { allowed: false };
      }
    },
    []
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      await verifyAdminRole(data.session);
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      void verifyAdminRole(nextSession);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [verifyAdminRole]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      if (!isSupabaseConfigured) {
        return { error: 'Supabase environment variables are not configured.' };
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) {
        return { error: error.message };
      }

      const roleCheck = await verifyAdminRole(data.session);
      if (!roleCheck.allowed) {
        if (roleCheck.schemaMissing) {
          await supabase.auth.signOut();
          return { error: MISSING_SCHEMA_HELP };
        }
        // If zero admins exist yet, automatically claim first admin on sign-in!
        const { data: claimed } = await supabase.rpc('claim_first_admin');
        if (claimed) {
          setIsAdmin(true);
          setSession(data.session);
          return { error: null };
        }
        await supabase.auth.signOut();
        return { error: 'This account does not have administrator privileges.' };
      }

      setSession(data.session);
      return { error: null };
    },
    [verifyAdminRole]
  );

  const createFirstAdmin = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ error: string | null; needsEmailConfirm?: boolean }> => {
      if (!isSupabaseConfigured) {
        return { error: 'Supabase environment variables are not configured.' };
      }
      const cleanEmail = email.trim().toLowerCase();

      // 1. Try creating account (or sign in if already registered)
      let activeSession: Session | null = null;
      const signUpRes = await supabase.auth.signUp({ email: cleanEmail, password });
      if (signUpRes.error) {
        if (signUpRes.error.message.toLowerCase().includes('already registered')) {
          const signInRes = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
          if (signInRes.error) return { error: signInRes.error.message };
          activeSession = signInRes.data.session;
        } else {
          return { error: signUpRes.error.message };
        }
      } else {
        activeSession = signUpRes.data.session;
        if (!activeSession) {
          return {
            error:
              'Account created! Check your email to confirm (or turn off "Confirm email" in Supabase Auth -> Providers -> Email), then Sign In.',
            needsEmailConfirm: true,
          };
        }
      }

      // 2. Claim first admin role via locked DB RPC
      const { error: claimErr } = await supabase.rpc('claim_first_admin');
      if (claimErr) {
        if (isMissingSchemaError(claimErr)) {
          return { error: MISSING_SCHEMA_HELP };
        }
        return { error: claimErr.message };
      }

      setSession(activeSession);
      setIsAdmin(true);
      return { error: null };
    },
    []
  );

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    await supabase.auth.signOut();
    setSession(null);
    setIsAdmin(false);
  }, []);

  const refreshAdminRole = useCallback(async () => {
    const res = await verifyAdminRole(session);
    return res.allowed;
  }, [session, verifyAdminRole]);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isAdmin,
        loading,
        signIn,
        createFirstAdmin,
        signOut,
        refreshAdminRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
