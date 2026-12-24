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

const CARA = [
  ['Pilih kelas', 'Baca silabus, jadwal, dan pengajarnya, lalu kirim pendaftaran.'],
  ['Bayar', 'Transfer biayanya dan kirim buktinya. Kelas gratis langsung ke langkah berikutnya.'],
  ['Masuk kelas', 'Setelah diperiksa, jadwal dan tautan kelas muncul di ruang belajarmu.'],
  ['Belajar dan ukur', 'Setiap pertemuan punya catatan, materi, dan tugas. Rapor merangkum kemajuanmu.'],
];

function kursusPage({ site }) {
  const rel = '../', { kelas } = site.kursus, sv = !!site.server, B = require('./kursus-bingkai');
  const wa = String((site.jual && site.jual.whatsapp) || '').replace(/\D/g, '').replace(/^0/, '62');
  const kabari = (j) => (wa ? `https://wa.me/${wa}?text=${encodeURIComponent(`Halo, saya ingin dikabari kalau kelas olimpiade matematika${j ? ` ${j}` : ''} di ${site.title} dibuka.`)}` : '');
  const ada = kelas.map((x) => `<li>${derajat(x.jenjang)}<div><h3>${e(x.judul)}</h3>${x.ket ? `<p>${e(x.ket)}</p>` : ''}${x.jenjang || x.jadwal ? `<p class="rk-fakta">${[x.jenjang, x.jadwal].filter(Boolean).map(e).join(', ')}</p>` : ''}</div><div class="rk-harga">${x.harga ? `<strong>Rp${Number(x.harga).toLocaleString('id-ID')}</strong>` : ''}${x.tautan ? `<a class="btn" href="${/^https:/.test(x.tautan) ? '' : rel}${e(x.tautan)}">Lihat kelas</a>` : ''}</div></li>`).join('');
  const nanti = Bank.JENJANG.map((j) => `<li>${derajat(j)}<div><h3>Kelas ${j}</h3><p>Segera hadir</p></div><div class="rk-harga">${kabari(j) ? `<a class="btn btn-ghost" href="${e(kabari(j))}" rel="noopener" target="_blank">Kabari saya</a>` : ''}</div></li>`).join('');
  return layout({
    site, rel, title: 'Kursus', skrip: sv ? [...require('./kursus-ruang-templates').ALAT, 'kursus.js'] : [], nav: 'kursus', bodyClass: 'tool-page kursus-page rk rk-buka', bingkai: B.umum({ site, rel }),
    body: `<header class="rk-pembuka">
      <h1>Kelas olimpiade matematika online</h1>
      <p class="lead">Belajar bersama pengajar, dengan soal dari bank soal yang sama. Jadwal, catatan, tugas, dan rapor ada di satu tempat.</p>
      <p class="akun-actions">${sv || kelas.length ? '<a class="btn" href="#kelas">Lihat kelas</a>' : kabari('') ? `<a class="btn" href="${e(kabari(''))}" rel="noopener" target="_blank">Kabari saya</a>` : ''}${sv ? '<a class="btn btn-ghost u-masuk" href="saya.html" data-ruangku>Buka ruang belajar</a>' : ''}</p>
    </header>
    <section class="rk-cara" id="cara" aria-label="Cara ikut"><ol>${CARA.map(([t, d]) => `<li><h3>${t}</h3><p>${d}</p></li>`).join('')}</ol></section>
    <section id="kelas" aria-labelledby="j-kelas"><h2 id="j-kelas">Kelas</h2>
      ${sv ? '<p class="ka-muat" role="status" data-kursus-muat>Memuat kelas…</p><div data-kursus-ada hidden><div class="rk-saring" data-kursus-saring role="group" aria-label="Jenjang"></div><ul class="rk-daftar" data-kursus-daftar></ul></div>' : ''}
      <div${sv ? ' data-kursus-kosong hidden' : ''}>${kelas.length ? '' : '<p class="lead">Segera hadir. Jadwal, pengajar, dan biayanya diumumkan di halaman ini.</p>'}<ul class="rk-daftar">${ada || nanti}</ul></div>
    </section>
    ${sv ? `<div class="rk-untuk" id="peran"><section><h2>Untuk orang tua</h2><p>Ikuti jadwal, kehadiran, nilai, rapor, dan tagihan anakmu dari akunmu sendiri. Minta kode dari anakmu, lalu masukkan di sini.</p><a class="btn" href="keluarga.html">Buka ruang orang tua</a></section>
    <section><h2>Untuk pengajar</h2><p>Kirim lamaran singkat. Setelah diterima, kamu mendapat ruang untuk jadwal, jurnal, tugas, dan rekap honor.</p><a class="btn" href="mengajar.html"><span class="u-bukan-pengajar">Jadi pengajar</span><span class="u-pengajar">Buka ruang pengajar</span></a></section></div>` : ''}`,
  });
}
// kursus/kelas.html?k=<class>: everything about one class, for everyone. Filled by src/assets/js/kursus.js.
function kelasPage({ site }) {
  const rel = '../', B = require('./kursus-bingkai');
  return layout({
    site, rel, title: 'Kelas', skrip: [...require('./kursus-ruang-templates').ALAT, 'kursus.js'], nav: 'kursus', bodyClass: 'tool-page kursus-page rk rk-buka', bingkai: B.umum({ site, rel }),
    body: '<div data-kursus-info><p class="ka-muat" role="status">Memuat…</p></div>',
  });
}

module.exports = { config, kursusPage, kelasPage, derajat };
