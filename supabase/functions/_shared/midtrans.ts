// Midtrans helpers shared by the Edge Functions. No Supabase code here, so it can be
// tested on its own (node --experimental-strip-types scripts/test-midtrans.mjs).
//
// Docs: https://docs.midtrans.com/docs/snap-snap-integration-guide
//       https://docs.midtrans.com/reference/handle-notifications

export type Status = 'menunggu' | 'lunas' | 'gagal' | 'kedaluwarsa' | 'dikembalikan';

export function hosts(production: boolean) {
  return production
    ? { snap: 'https://app.midtrans.com/snap/v1/transactions', api: 'https://api.midtrans.com/v2' }
    : { snap: 'https://app.sandbox.midtrans.com/snap/v1/transactions', api: 'https://api.sandbox.midtrans.com/v2' };
}

export function authHeader(serverKey: string): string {
  return 'Basic ' + btoa(serverKey + ':');
}

async function sha512Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-512', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// signature_key = SHA512(order_id + status_code + gross_amount + ServerKey)
export async function validSignature(n: Record<string, string>, serverKey: string): Promise<boolean> {
  if (!n || !n.signature_key) return false;
  const expected = await sha512Hex(String(n.order_id) + String(n.status_code) + String(n.gross_amount) + serverKey);
  return expected === String(n.signature_key).toLowerCase();
}

// Midtrans transaction status -> our order status
export function statusOf(t: { transaction_status?: string; fraud_status?: string; status_code?: string }): Status {
  const s = t.transaction_status;
  if (s === 'settlement') return 'lunas';
  if (s === 'capture') return t.fraud_status === 'accept' || !t.fraud_status ? 'lunas' : 'menunggu';
  if (s === 'expire') return 'kedaluwarsa';
  if (s === 'cancel' || s === 'deny' || s === 'failure') return 'gagal';
  if (s === 'refund' || s === 'partial_refund' || s === 'chargeback' || s === 'partial_chargeback') return 'dikembalikan';
  return 'menunggu';
}

// "150000.00" and 150000 are the same amount
export function sameAmount(a: string | number, b: string | number): boolean {
  return Math.round(Number(a) * 100) === Math.round(Number(b) * 100);
}

// price of an upgrade: the new class minus the class the buyer already has
export function upgradePrice(target: number, owned: number | null): number {
  return Math.max(0, target - (owned || 0));
}
