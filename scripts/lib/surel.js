// The texts of the reminder emails and the call to Brevo (docs/diskusi.md).
'use strict';

const { escapeHtml: e } = require('./tex');

const waktu = (ms) => `${new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(ms)} pukul ${new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }).format(ms)} WIB`;
const satuBaris = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// x: a row of surel_antrian (supabase/diskusi.sql); dasar: address of the site, ending in "/"
function isiSurel(x, { dasar, situs, sekarang = Date.now() }) {
  const depan = satuBaris(x.nama).split(' ')[0];
  const berhenti = `${dasar}berhenti.html?j=${x.jenis}&t=${encodeURIComponent(x.token)}`;
  let judul, baris, tombol, tautan, lagi = null;
  if (x.jenis === 'harian') {
    const alamat = (id) => `${dasar}bank/${encodeURIComponent(id)}/index.html`;
    judul = `Soal harian: ${satuBaris(x.isi.judul)}`;
    baris = [`Soal hari ini dari ${satuBaris(x.isi.judul)}, tingkat ${x.isi.tingkat} dari 10.`, 'Coba dulu tanpa membuka petunjuk. Kalau buntu, tanyakan di diskusi di bawah soal.'];
    tombol = 'Buka soal hari ini'; tautan = alamat(x.isi.id);
    if (x.isi.pekan) lagi = { teks: `Soal pekan ini, lebih menantang: ${satuBaris(x.isi.pekan.judul)} (tingkat ${x.isi.pekan.tingkat} dari 10)`, tautan: alamat(x.isi.pekan.id) };
  } else {
    const k = x.isi, nama = satuBaris(k.nama), menit = Math.round((k.mulai - sekarang) / 60000);
    const segera = /:segera$/.test(x.kunci);
    judul = segera ? `Segera dimulai: ${nama}` : `Pengingat kontes: ${nama}`;
    baris = [`${nama} dimulai ${waktu(k.mulai)}${segera && menit > 0 ? `, sekitar ${menit >= 90 ? '2 jam' : menit >= 45 ? '1 jam' : `${menit} menit`} lagi` : ''}.`,
      k.durasi ? `Waktu pengerjaan ${k.durasi} menit. Kontes ditutup ${waktu(k.selesai)}.` : `Kontes ditutup ${waktu(k.selesai)}.`];
    tombol = 'Buka halaman kontes';
    tautan = k.asal === 'kelola' ? `${dasar}kontes/ikut/index.html?k=${encodeURIComponent(k.slug)}` : `${dasar}kontes/${encodeURIComponent(k.slug)}/index.html`;
  }
  const kaki = `Kamu menerima email ini karena memilih pengingat ${x.jenis === 'harian' ? 'soal harian' : 'kontes'} di ${situs}.`;
  const p = (t) => `<p style="margin:0 0 14px">${t}</p>`;
  const html = `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${e(judul)}</title></head>
<body style="margin:0;padding:24px 12px;background:#F6F5F2;font:16px/1.6 Arial,sans-serif;color:#1B1B1B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #DEDBD4;border-radius:12px"><tr><td style="padding:28px">
<p style="margin:0 0 18px;font-weight:bold">${e(situs)}</p>
${p(`Halo ${e(depan)},`)}${baris.map((t) => p(e(t))).join('')}
<p style="margin:22px 0"><a href="${e(tautan)}" style="display:inline-block;padding:12px 22px;background:#1B1B1B;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold">${e(tombol)}</a></p>
${lagi ? p(`<a href="${e(lagi.tautan)}" style="color:#1B1B1B">${e(lagi.teks)}</a>`) : ''}
<p style="margin:26px 0 0;padding-top:16px;border-top:1px solid #DEDBD4;font-size:13px;color:#6B6B67">${e(kaki)} <a href="${e(berhenti)}" style="color:#6B6B67">Berhenti menerima</a></p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [`Halo ${depan},`, ...baris, `${tombol}: ${tautan}`, lagi && `${lagi.teks}: ${lagi.tautan}`, `${kaki} Berhenti menerima: ${berhenti}`].filter(Boolean).join('\n\n');
  return { judul, html, text, berhenti };
}

// 'terkirim'; 'gagal': this one address, tried again later; 'lepas': Brevo takes nothing now (wrong
// key, quota used up, their server is down), so the run stops and the rest stays for the next one.
// alamat: only the test puts something else there
async function kirimBrevo(x, surat, { kunci, pengirim, situs, alamat = 'https://api.brevo.com' }) {
  let r;
  try {
    r = await fetch(`${alamat}/v3/smtp/email`, {
      method: 'POST', signal: AbortSignal.timeout(20000), headers: { 'api-key': kunci, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { name: situs, email: pengirim }, to: [{ email: x.email }], subject: surat.judul, htmlContent: surat.html, textContent: surat.text, headers: { 'List-Unsubscribe': `<${surat.berhenti}>` }, tags: [`pengingat-${x.jenis}`] }),
    });
  } catch (err) {
    // no answer in time: it may have been sent, so it is not tried again at once
    return { hasil: err.name === 'TimeoutError' ? 'gagal' : 'lepas', sebab: err.message };
  }
  if (r.ok) return { hasil: 'terkirim' };
  const teks = (await r.text()).slice(0, 300);
  // Brevo also answers 400 for a sender that is not verified: that concerns every email
  const semua = [401, 402, 403, 429].includes(r.status) || r.status >= 500 || /sender/i.test(teks);
  return { hasil: semua ? 'lepas' : 'gagal', sebab: `${r.status} ${teks}` };
}

module.exports = { isiSurel, kirimBrevo };
