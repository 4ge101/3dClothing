// Supabase Edge Function: bootstrap-admin
// One-time secure first-administrator setup protected by a server-side BOOTSTRAP_SECRET.
// Deploy with: supabase functions deploy bootstrap-admin
// Set secret:  supabase secrets set BOOTSTRAP_SECRET="your-high-entropy-secret"

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const bootstrapSecret = Deno.env.get('BOOTSTRAP_SECRET');
  const providedSecret = req.headers.get('x-bootstrap-secret');

  if (!bootstrapSecret || providedSecret !== bootstrapSecret) {
    return new Response(JSON.stringify({ error: 'Forbidden' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Lock out endpoint permanently once at least one admin exists
  const { data: existing, error: existingErr } = await adminClient
    .from('user_roles')
    .select('id')
    .eq('role', 'admin')
    .limit(1);

  if (existingErr) {
    return new Response(JSON.stringify({ error: existingErr.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  if (existing && existing.length > 0) {
    return new Response(
      JSON.stringify({ error: 'An administrator already exists. Bootstrap endpoint is locked.' }),
      { status: 409, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const body = await req.json();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const fullName = String(body.full_name || 'Store Owner').trim();

  if (!email.includes('@') || password.length < 12) {
    return new Response(
      JSON.stringify({ error: 'Valid email and password (min 12 chars) required.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (createErr || !created.user) {
    return new Response(JSON.stringify({ error: createErr?.message || 'User creation failed' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { error: roleErr } = await adminClient
    .from('user_roles')
    .insert({ user_id: created.user.id, role: 'admin' });

  if (roleErr) {
    return new Response(JSON.stringify({ error: roleErr.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response(
    JSON.stringify({ success: true, user_id: created.user.id, email }),
    { status: 201, headers: { 'Content-Type': 'application/json' } }
  );
});
