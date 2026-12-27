import { supabase } from './supabaseClient.js';

export const OPNAME_AREAS = [
  'line6_atas',
  'line6_bawah',
  'line7_atas',
  'line7_bawah',
  'ruang_antara',
  'stamping'
];

export const authService = {
  async signIn(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data.user;
  },
  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },
  async getSessionUser() {
    const { data } = await supabase.auth.getSession();
    return data.session?.user ?? null;
  },
  async getProfile(userId) {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('id, username, role, page_perms')
      .eq('id', userId)
      .single();
    if (error) return null;
    return data;
  }
};

export const dbService = {
  async fetchMasterItems() {
    const { data, error } = await supabase
      .from('master_items')
      .select('id, inventory, nama_item')
      .order('inventory', { ascending: true });
    if (error) throw error;
    return data ?? [];
  },

  async upsertMasterItems(rows) {
    const payload = rows.map(r => ({
      inventory: String(r.inventory || '').trim(),
      nama_item: String(r.namaItem ?? r.nama_item ?? '').trim(),
      updated_at: new Date().toISOString()
    })).filter(r => r.inventory);

    const { error } = await supabase
      .from('master_items')
      .upsert(payload, { onConflict: 'inventory' });
    if (error) throw error;
  },

  // 1) Total SO: kolom Item otomatis diambil dari master_items berdasarkan kode inventory
  async fetchTotalSoRows() {
    const [opnameRes, masterRows] = await Promise.all([
      supabase.from('stock_opname').select('*').in('subtab', OPNAME_AREAS),
      this.fetchMasterItems()
    ]);
    if (opnameRes.error) throw opnameRes.error;

    const itemByInv = new Map(
      masterRows.map(m => [m.inventory.trim().toLowerCase(), m.nama_item.trim()])
    );

    const totals = new Map();
    for (const r of (opnameRes.data ?? [])) {
      const inv = String(r.inventory || '').trim();
      if (!inv) continue;
      const key = inv.toLowerCase();
      const sum = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7']
        .reduce((acc, k) => acc + (Number(r[k]) || 0), 0);

      if (!totals.has(key)) {
        totals.set(key, {
          inventory: inv,
          produk: r.produk || '',
          item: itemByInv.get(key) || r.item || '-',
          stockTotal: 0
        });
      }
      const entry = totals.get(key);
      if (!entry.produk && r.produk) entry.produk = r.produk;
      if (itemByInv.has(key)) entry.item = itemByInv.get(key);
      entry.stockTotal += sum;
    }

    return Array.from(totals.values());
  },

  async loadSnapshot(tabKey, dateIso) {
    const { data, error } = await supabase
      .from('daily_snapshots')
      .select('payload')
      .eq('tab_key', tabKey)
      .eq('date_iso', dateIso)
      .maybeSingle();
    if (error) throw error;
    return data?.payload ?? null;
  },

  async saveSnapshot(tabKey, dateIso, payload) {
    const { error } = await supabase
      .from('daily_snapshots')
      .upsert({
        tab_key: tabKey,
        date_iso: dateIso,
        payload,
        updated_at: new Date().toISOString()
      });
    if (error) throw error;
  },

  // 2 & 3) Sinkronisasi Kunci Tabel & Tab Fill (running / done)
  async loadUiState() {
    const { data, error } = await supabase
      .from('app_settings')
      .select('key, value')
      .in('key', ['table_locked', 'row_fills']);
    if (error) throw error;

    const map = Object.fromEntries((data ?? []).map(d => [d.key, d.value]));
    return {
      tableLocked: map.table_locked?.locked ?? true,
      rowFills: map.row_fills ?? {}
    };
  },

  async saveTableLocked(locked) {
    const { error } = await supabase
      .from('app_settings')
      .upsert({ key: 'table_locked', value: { locked }, updated_at: new Date().toISOString() });
    if (error) throw error;
  },

  async saveRowFills(rowFills) {
    const { error } = await supabase
      .from('app_settings')
      .upsert({ key: 'row_fills', value: rowFills, updated_at: new Date().toISOString() });
    if (error) throw error;
  }
};
