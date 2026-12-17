// Midtrans payment notification (set as "Payment Notification URL" in the Midtrans
// dashboard: https://<project>.supabase.co/functions/v1/midtrans-notifikasi).
// Deployed with --no-verify-jwt: Midtrans has no Supabase session. Instead the request
// is checked with its signature_key, and the status is read again from Midtrans itself.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { authHeader, hosts, sameAmount, statusOf, validSignature } from '../_shared/midtrans.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('POST saja', { status: 405 });
  const serverKey = Deno.env.get('MIDTRANS_SERVER_KEY')!;
  const n = await req.json().catch(() => null);
  if (!n || !(await validSignature(n, serverKey))) return new Response('tanda tangan tidak cocok', { status: 403 });

  // trust Midtrans' own status API, not the body we were sent
  const production = Deno.env.get('MIDTRANS_PRODUCTION') === 'true';
  const r = await fetch(`${hosts(production).api}/${encodeURIComponent(n.order_id)}/status`, { headers: { Authorization: authHeader(serverKey), Accept: 'application/json' } });
  const t = await r.json();
  if (!r.ok || String(t.order_id) !== String(n.order_id)) return new Response('status tidak bisa dibaca', { status: 502 });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: order } = await admin.from('pesanan').select('*').eq('id', n.order_id).single();
  if (!order) return new Response('pesanan tidak dikenal', { status: 404 });

  const status = statusOf(t);
  if (status === 'lunas' && !sameAmount(t.gross_amount, order.harga)) return new Response('jumlah tidak cocok', { status: 400 });

  if (status === 'lunas' && order.status !== 'lunas') {
    await admin.from('pesanan').update({ status, gateway_ref: t.transaction_id, dibayar: new Date().toISOString() }).eq('id', order.id);
    await admin.from('akses').insert({ user_id: order.user_id, kelas: order.kelas, pesanan_id: order.id });
  } else if (status === 'dikembalikan') {
    await admin.from('pesanan').update({ status }).eq('id', order.id);
    await admin.from('akses').update({ dicabut: true, catatan: 'dana dikembalikan' }).eq('pesanan_id', order.id);
  } else if (status !== 'menunggu' && order.status === 'menunggu') {
    await admin.from('pesanan').update({ status }).eq('id', order.id);
  }
  return new Response('ok');
});
