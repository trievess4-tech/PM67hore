import { supabase } from './supabaseClient.js';

export async function loginWithUsername(username, password) {
  const { data, error } = await supabase.functions.invoke('login-username', {
    body: { username, password },
  });

  if (error) {
    throw new Error(error.message || 'Gagal menghubungi server login.');
  }
  if (data?.error) {
    throw new Error(data.error);
  }

  const { error: setSessErr } = await supabase.auth.setSession({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
  });
  if (setSessErr) throw setSessErr;

  return data.profile;
}

export function bindUsernameLoginForm() {
  const form = document.getElementById('loginForm');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const username = document.getElementById('loginUsername')?.value.trim() || '';
    const password = document.getElementById('loginPassword')?.value || '';
    const errEl = document.getElementById('loginError');

    try {
      errEl?.classList.add('hidden');
      const profile = await loginWithUsername(username, password);
      window.dispatchEvent(new CustomEvent('smp:logged-in', { detail: profile }));
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Username atau password salah.';
        errEl.classList.remove('hidden');
      }
    }
  });
}
