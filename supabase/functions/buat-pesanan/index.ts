// POST { kelas: 1 | 2 | 3 }  (with the buyer's Supabase session token)
// Creates an order and a Midtrans Snap transaction; returns { pesanan, redirect_url }.
// A buyer who already has a lower class pays only the difference (upgrade).
//
// Secrets (supabase secrets set ...): MIDTRANS_SERVER_KEY, MIDTRANS_PRODUCTION (true/false),
// SITE_URL (e.g. https://rafaelfeng.github.io/blog1). SUPABASE_URL, SUPABASE_ANON_KEY and
// SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { authHeader, hosts, upgradePrice } from '../_shared/midtrans.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'POST saja' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const userClient = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: 'Masuk dulu untuk membeli.' }, 401);

  const { kelas } = await req.json().catch(() => ({}));
  if (![1, 2, 3].includes(Number(kelas))) return json({ error: 'Kelas harus 1, 2, atau 3.' }, 400);

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: produk } = await admin.from('produk').select('*').eq('aktif', true);
  const target = produk?.find((p) => p.kelas === Number(kelas));
  if (!target || !(target.harga > 0)) return json({ error: 'Kelas ini belum dijual.' }, 400);

  const { data: akses } = await admin.from('akses').select('kelas, berlaku_sampai, dicabut').eq('user_id', user.id);
  const now = Date.now();
  const owned = (akses || []).filter((a) => !a.dicabut && (!a.berlaku_sampai || Date.parse(a.berlaku_sampai) > now)).map((a) => a.kelas);
  const best = owned.length ? Math.min(...owned) : null;
  if (best !== null && best <= target.kelas) return json({ error: `Anda sudah punya ${best === target.kelas ? 'kelas ini' : 'kelas yang lebih lengkap'}.` }, 409);
  const ownedPrice = best === null ? null : produk?.find((p) => p.kelas === best)?.harga ?? null;
  const harga = upgradePrice(target.harga, ownedPrice);

  const { data: order, error } = await admin.from('pesanan').insert({ user_id: user.id, kelas: target.kelas, harga }).select().single();
  if (error) return json({ error: error.message }, 500);

  const production = Deno.env.get('MIDTRANS_PRODUCTION') === 'true';
  const site = (Deno.env.get('SITE_URL') || '').replace(/\/$/, '');
  const res = await fetch(hosts(production).snap, {
    method: 'POST',
    headers: { Authorization: authHeader(Deno.env.get('MIDTRANS_SERVER_KEY')!), Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transaction_details: { order_id: order.id, gross_amount: harga },
      item_details: [{ id: `kelas-${target.kelas}`, price: harga, quantity: 1, name: `${target.nama}${best ? ' (naik kelas)' : ''}`.slice(0, 50) }],
      customer_details: { email: user.email },
      callbacks: { finish: `${site}/akun.html?pesanan=${order.id}` },
    }),
  });
  const snap = await res.json();
  if (!res.ok || !snap.redirect_url) {
    await admin.from('pesanan').update({ status: 'gagal' }).eq('id', order.id);
    return json({ error: 'Gateway pembayaran menolak: ' + (snap.error_messages || [res.status]).join('; ') }, 502);
  }
  await admin.from('pesanan').update({ redirect_url: snap.redirect_url }).eq('id', order.id);
  return json({ pesanan: order.id, harga, redirect_url: snap.redirect_url });
});
