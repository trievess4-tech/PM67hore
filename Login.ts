import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { username, password } = await req.json();
    const cleanUsername = String(username ?? '').trim().toLowerCase();
    const cleanPassword = String(password ?? '');

    if (!cleanUsername || !cleanPassword) {
      return new Response(
        JSON.stringify({ error: 'Username dan password wajib diisi.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: profile, error: profileErr } = await adminClient
      .from('user_profiles')
      .select('username, role, page_perms, email')
      .ilike('username', cleanUsername)
      .maybeSingle();

    if (profileErr || !profile) {
      return new Response(
        JSON.stringify({ error: 'Username atau password salah.' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Fallback email internal jika kolom email belum diisi
    const loginEmail = profile.email || `${profile.username.toLowerCase()}@internal.local`;

    const authClient = createClient(supabaseUrl, anonKey);
    const { data: sessionData, error: signInErr } = await authClient.auth.signInWithPassword({
      email: loginEmail,
      password: cleanPassword,
    });

    if (signInErr || !sessionData.session) {
      return new Response(
        JSON.stringify({ error: 'Username atau password salah.' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        session: sessionData.session,
        profile: {
          username: profile.username,
          role: profile.role,
          page_perms: profile.page_perms ?? {},
        },
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch {
    return new Response(
      JSON.stringify({ error: 'Terjadi kesalahan saat proses login.' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
