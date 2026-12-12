#!/usr/bin/env node
/**
 * Secure First-Administrator Bootstrap Script (Server-side CLI ONLY).
 *
 * Never expose SUPABASE_SERVICE_ROLE_KEY in frontend code or VITE_* env vars.
 * Usage:
 *   SUPABASE_URL=https://xxx.supabase.co \
 *   SUPABASE_SERVICE_ROLE_KEY=eyJ... \
 *   INITIAL_ADMIN_EMAIL=owner@yourdomain.com \
 *   INITIAL_ADMIN_PASSWORD=YourStrongPassword123! \
 *   INITIAL_ADMIN_NAME="Store Owner" \
 *   npm run admin:bootstrap
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.INITIAL_ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.INITIAL_ADMIN_PASSWORD;
const fullName = process.env.INITIAL_ADMIN_NAME?.trim() || 'Store Administrator';

if (!url || !serviceRoleKey) {
  console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY environment variables.');
  process.exit(1);
}

if (!email || !password || password.length < 12) {
  console.error('Provide INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD (minimum 12 characters).');
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function main() {
  // Check if an admin already exists to prevent accidental overwrite
  const { data: existingAdmins, error: checkErr } = await supabase
    .from('user_roles')
    .select('id, user_id')
    .eq('role', 'admin')
    .limit(1);

  if (checkErr) {
    console.error('Failed to query user_roles. Ensure migrations 001–003 are applied first:', checkErr.message);
    process.exit(1);
  }

  let userId;
  const { data: listed, error: listErr } = await supabase.auth.admin.listUsers();
  if (listErr) {
    console.error('Failed to list auth users:', listErr.message);
    process.exit(1);
  }

  const existingUser = listed.users.find((u) => u.email?.toLowerCase() === email);
  if (existingUser) {
    userId = existingUser.id;
    console.log(`Found existing auth user for ${email} (${userId}).`);
  } else {
    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (createErr || !created.user) {
      console.error('Failed to create admin auth user:', createErr?.message);
      process.exit(1);
    }
    userId = created.user.id;
    console.log(`Created auth user ${email} (${userId}).`);
  }

  const { error: profileErr } = await supabase
    .from('profiles')
    .upsert({ id: userId, email, full_name: fullName }, { onConflict: 'id' });

  if (profileErr) {
    console.error('Warning: profile upsert failed:', profileErr.message);
  }

  const { error: roleErr } = await supabase
    .from('user_roles')
    .upsert({ user_id: userId, role: 'admin' }, { onConflict: 'user_id,role' });

  if (roleErr) {
    console.error('Failed to assign admin role:', roleErr.message);
    process.exit(1);
  }

  if (existingAdmins && existingAdmins.length > 0) {
    console.log(`Granted additional administrator privileges to ${email}.`);
  } else {
    console.log(`First administrator ${email} initialized successfully.`);
  }
  console.log('You can now sign in at /admin/login.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
