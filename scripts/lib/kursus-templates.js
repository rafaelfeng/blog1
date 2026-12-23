// kursus/index.html: the courses. site.yml `kursus` holds the list; while it is empty the page says
// openly that the courses are being prepared, and what can be used until then.
// With the server, classes made on kelola-kursus.html take the place of this list in the browser
// (src/assets/js/kursus.js). The pages behind a login are in kursus-ruang-templates.js; docs/kursus.md.
//   kursus: { aktif: true, kelas: [{ judul, jenjang, ket, jadwal, harga, tautan }] }
'use strict';
const { escapeHtml } = require('./tex');
const e = (x) => escapeHtml(x === undefined || x === null ? '' : String(x));
const { layout } = require('./templates');
const Bank = require('./bank');

const SUDUT = { SD: 30, SMP: 60, SMA: 90 };
// the angle of a school level, in the way of the logo
function derajat(jenjang) {
  const t = (SUDUT[jenjang] || 45) * Math.PI / 180, x = (r) => (14 + r * Math.cos(t)).toFixed(1), y = (r) => (92 - r * Math.sin(t)).toFixed(1);
  return `<svg class="ld-derajat" viewBox="0 0 124 104" width="124" height="104" aria-hidden="true"><path class="j" d="M14 92L74 92A60 60 0 0 0 ${x(60)} ${y(60)}Z"/><path pathLength="1" d="M${x(82)} ${y(82)}L14 92H110"/></svg>`;
}

function config(site) {
  const k = site.kursus;
  if (!k || k.aktif === false) return null;
  const kelas = k.kelas || [];
  for (const x of kelas) {
    if (!x || !x.judul) throw new Error('site.yml kursus.kelas: every course needs a judul');
    if (x.jenjang && !Bank.JENJANG.includes(x.jenjang)) throw new Error(`site.yml kursus.kelas "${x.judul}": jenjang must be SD, SMP or SMA`);
    if (x.tautan && !/^(https:\/\/|[a-z0-9-]+(\/|\.html))/.test(x.tautan)) throw new Error(`site.yml kursus.kelas "${x.judul}": tautan must start with https:// or be a page of this site`);
  }
  return { kelas };
}

function kursusPage({ site }) {
  const rel = '../', { kelas } = site.kursus;
  const wa = String((site.jual && site.jual.whatsapp) || '').replace(/\D/g, '').replace(/^0/, '62');
  const kabari = (j) => (wa ? `https://wa.me/${wa}?text=${encodeURIComponent(`Halo, saya ingin dikabari kalau kelas olimpiade matematika${j ? ` ${j}` : ''} di ${site.title} dibuka.`)}` : '');
  const ada = kelas.map((x) => `<li>${derajat(x.jenjang)}<h2>${e(x.judul)}</h2>${x.jenjang ? `<p class="ku-status">${e(x.jenjang)}</p>` : ''}${x.ket ? `<p>${e(x.ket)}</p>` : ''}${x.jadwal ? `<p>${e(x.jadwal)}</p>` : ''}${x.harga ? `<p><strong>Rp${Number(x.harga).toLocaleString('id-ID')}</strong></p>` : ''}${x.tautan ? `<a class="btn" href="${/^https:/.test(x.tautan) ? '' : rel}${e(x.tautan)}">Lihat kelas</a>` : ''}</li>`).join('');
  const nanti = Bank.JENJANG.map((j) => `<li>${derajat(j)}<h2>Kelas ${j}</h2><p class="ku-status">Segera hadir</p>${kabari(j) ? `<a class="btn btn-ghost" href="${e(kabari(j))}" rel="noopener" target="_blank">Kabari saya</a>` : ''}</li>`).join('');
  const sekarang = [
    site.rencana && ['Rencana latihan', 'Jadwal 12 minggu untuk SD, SMP, dan SMA, dengan soal pilihan dari bank soal.', 'rencana/index.html', 'Pilih rencana'],
    site.kontes && ['Kontes online', 'Ukur kemampuanmu dengan waktu terbatas, lalu pelajari pembahasannya.', 'kontes/index.html', 'Lihat kontes'],
    site.bukuSlug && ['Buku', 'Materi per bab dengan contoh soal dan latihan berpetunjuk.', 'buku.html', 'Lihat buku'],
  ].filter(Boolean).map(([t, d, href, cta]) => `<section><h3>${t}</h3><p>${d}</p><a href="${rel}${href}">${cta}</a></section>`).join('');
  const sv = !!site.server, K = sv ? require('./kursus-ruang-templates') : null;
  return layout({
    site, rel, title: 'Kursus', skrip: sv ? [...K.ALAT, 'kursus.js'] : [], nav: 'kursus', bodyClass: 'tool-page kursus-page',
    body: `<link rel="stylesheet" href="${rel}assets/css/depan.css">
    <nav class="crumbs"><a href="${rel}index.html">Beranda</a> › Kursus</nav>
    <header class="ku-kepala"${sv ? ' data-kursus-kosong' : ''}>
      ${kelas.length ? '' : '<span class="ld-segera">Segera hadir</span>'}
      <h1>Kelas olimpiade matematika online</h1>
      <p class="ld-lead">${kelas.length ? 'Belajar bersama pengajar, dengan soal dari bank soal yang sama.' : 'Kelasnya sedang kami siapkan. Jadwal, pengajar, dan biayanya diumumkan di halaman ini.'}</p>
      ${!kelas.length && kabari('') ? `<p class="ld-cta"><a class="btn" href="${e(kabari(''))}" rel="noopener" target="_blank">Kabari saya lewat WhatsApp</a></p>` : ''}
    </header>
    ${sv ? `${K.kepala(rel, site)}<header class="ku-kepala" data-kursus-ada hidden><h1>Kelas olimpiade matematika online</h1><p class="ld-lead">Belajar bersama pengajar, dengan soal dari bank soal yang sama. Setiap pertemuan punya catatan, materi, dan tugasnya sendiri.</p></header>` : ''}
    <ul class="ku-daftar"${sv ? ' data-kursus-daftar' : ''}>${ada || nanti}</ul>
    ${sv ? `<p class="ks-kaki"><a class="u-masuk" href="saya.html">Buka kelasku</a><a href="bantuan.html#privat">Minta kelas privat</a><a class="u-bukan-pengajar" href="mengajar.html">Jadi pengajar</a></p>` : ''}
    ${sekarang ? `<section class="ku-sekarang" aria-labelledby="ku-sekarang"><header class="ld-head"><h2 id="ku-sekarang">Yang sudah bisa kamu pakai</h2></header><div class="ld-kegiatan">${sekarang}</div></section>` : ''}`,
  });
}

module.exports = { config, kursusPage, derajat };
