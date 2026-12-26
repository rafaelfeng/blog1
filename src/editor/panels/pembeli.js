// Panel: Pembeli (book buyers, content/akun/pembeli.yml).
//
// After checking a transfer, add the buyer here. The editor makes a password and derives
// the login key in this browser (PBKDF2-SHA256, 310 000 rounds, like the site); only the
// salt and that key are saved, never the password. The next build publishes the account
// (scripts/lib/akun.js). The password is shown once, with a WhatsApp message to send.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;
  var FILE = 'content/akun/pembeli.yml';
  var ITER = 310000;
  var KELAS = { 1: 'Kelas 1 (guru, dengan solusi)', 2: 'Kelas 2 (siswa)' };

  function b64(u) { var s = ''; u = new Uint8Array(u); for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s); }
  function newPassword() {
    var abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    var r = crypto.getRandomValues(new Uint32Array(12)), out = '';
    for (var i = 0; i < 12; i++) { out += abc[r[i] % abc.length]; if (i === 3 || i === 7) out += '-'; }
    return out;
  }
  function deriveKek(password) {
    var salt = crypto.getRandomValues(new Uint8Array(16));
    return crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
      .then(function (base) { return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: ITER, hash: 'SHA-256' }, base, 256); })
      .then(function (bits) { return { salt: b64(salt), iter: ITER, kek: b64(bits) }; });
  }
  function slugUser(nama, taken) {
    var base = String(nama || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').split('.').slice(0, 2).join('.') || 'pembeli';
    var u = base, n = 2;
    while (taken[u]) u = base + n++;
    return u;
  }
  function waNumber(s) { var d = String(s || '').replace(/\D/g, ''); return d.charAt(0) === '0' ? '62' + d.slice(1) : d; }
  function today() { return new Date().toISOString().slice(0, 10); }
  function siteUrl(rel) { return new URL((E.config().site || '../') + rel, location.href).href; }

  function load() {
    return E.Store.read(FILE).then(function (f) {
      var data = jsyaml.load(f.text) || {};
      return { list: data.pembeli || [], sha: f.sha };
    }, function (e) {
      if (e.status === 404) return { list: [], sha: null };
      throw e;
    });
  }
  function dump(list) {
    return '# Pembeli buku (dibuat di editor, tab Pembeli). Berisi data pribadi: repositori harus privat.\n' +
      '# kek = kunci dari kata sandi (PBKDF2), bukan kata sandinya. aktif: false = akun dinonaktifkan.\n' +
      jsyaml.dump({ pembeli: list }, { lineWidth: -1 });
  }

  E.registerPanel({
    id: 'pembeli', label: 'Pembeli', scope: 'book', order: 60, buku: true,
    render: function (el) {
      var state = { list: [], sha: null };
      var warn = h('div');
      var q = h('input', { type: 'search', placeholder: 'Cari nama, sekolah, email…' });
      var listEl = h('ol.item-list');
      var formEl = h('div.item-form');
      el.appendChild(h('div.panel-head', null, h('h2', null, 'Pembeli'),
        h('div.actions', null, h('button.btn', { onclick: function () { openForm(null); } }, '+ Pembeli baru'))));
      el.appendChild(h('p.muted', null, 'Tambahkan pembeli setelah transfernya diperiksa. Akun aktif setelah situs selesai dibangun ulang (beberapa menit).'));
      el.appendChild(warn);
      el.appendChild(h('div.bank-tools', null, q));
      el.appendChild(h('div.split', null, listEl, formEl));

      // personal data must not sit in a public repository
      E.Store.api('').then(function (repo) {
        if (repo && repo.private === false) warn.appendChild(h('p.preview-error', null, 'Repositori ini masih publik. Data pembeli dan kunci masuk akan terlihat oleh siapa saja. Jadikan repositori privat dulu (GitHub → Settings → Change visibility) sebelum menambah pembeli.'));
      }, function () {});

      function drawList(active) {
        listEl.innerHTML = '';
        var s = q.value.trim().toLowerCase();
        var rows = state.list.filter(function (b) { return !s || [b.u, b.nama, b.sekolah, b.email, b.wa].join(' ').toLowerCase().indexOf(s) >= 0; });
        if (!rows.length) listEl.appendChild(h('li.muted', null, state.list.length ? 'Tidak ada yang cocok.' : 'Belum ada pembeli.'));
        rows.slice().reverse().forEach(function (b) {
          listEl.appendChild(h('li' + (b.u === active ? '.active' : ''), { onclick: function () { openForm(b); } },
            h('span.n', null, 'K' + b.kelas),
            h('span.st', null, b.aktif === false ? 'nonaktif' : (b.dibuat || '')),
            h('span.tx', null, (b.nama || b.u) + (b.sekolah ? ' · ' + b.sekolah : ''))));
        });
      }
      q.addEventListener('input', function () { drawList(); });

      function save(message) {
        return E.Store.write(FILE, dump(state.list), state.sha, message).then(function (r) { state.sha = r.sha; });
      }

      function credentials(b, password) {
        var msg = 'Halo ' + (b.nama || '') + ', terima kasih. Pembayaran Anda sudah kami terima.\n\n' +
          'Akun ' + (b.kelas === 1 ? 'Kelas 1' : 'Kelas 2') + ' Anda:\n' +
          'Nama pengguna: ' + b.u + '\nKata sandi: ' + password + '\n\n' +
          'Masuk di ' + siteUrl('login.html') + ' (akun aktif dalam beberapa menit). ' +
          'PDF buku dapat diunduh di halaman Akun; setiap halaman diberi nama Anda, mohon tidak disebarkan.';
        var ta = h('textarea', { rows: 9, readonly: true }, msg);
        var wa = waNumber(b.wa);
        return h('div.pembeli-kirim', null,
          h('h3', null, 'Kirim ke pembeli'),
          h('p', null, 'Kata sandi hanya ditampilkan sekarang. Jika hilang, buat kata sandi baru.'),
          ta,
          h('p.actions', null,
            wa ? h('a.btn', { href: 'https://wa.me/' + wa + '?text=' + encodeURIComponent(msg), target: '_blank', rel: 'noopener' }, 'Kirim lewat WhatsApp') : null,
            h('button.btn.btn-ghost', { type: 'button', onclick: function () { ta.select(); navigator.clipboard && navigator.clipboard.writeText(msg); E.toast('Disalin'); } }, 'Salin pesan')));
      }

      function openForm(entry) {
        drawList(entry && entry.u);
        formEl.innerHTML = '';
        var isNew = !entry;
        var b = entry ? JSON.parse(JSON.stringify(entry)) : { kelas: 2, aktif: true, dibuat: today() };
        var taken = {}; state.list.forEach(function (x) { taken[x.u] = true; });
        function field(key, label, opts) {
          opts = opts || {};
          var i = h(opts.tag || 'input', { type: opts.type || 'text', value: b[key] == null ? '' : String(b[key]), placeholder: opts.placeholder || '' });
          i.addEventListener('input', function () { b[key] = i.value.trim(); if (opts.on) opts.on(); });
          return h('label.field', null, h('span.field-label', null, label + (opts.req ? ' *' : '')), i);
        }
        var uField = field('u', 'Nama pengguna (untuk masuk)', { req: true });
        var uInput = uField.querySelector('input');
        if (!isNew) uInput.disabled = true;
        var autoU = isNew;
        uInput.addEventListener('input', function () { autoU = false; b.u = uInput.value.trim().toLowerCase(); });
        var kelasSel = h('select', null, [2, 1].map(function (k) { return h('option', { value: String(k) }, KELAS[k]); }));
        kelasSel.value = String(b.kelas);
        kelasSel.addEventListener('change', function () { b.kelas = Number(kelasSel.value); });
        var aktif = h('input', { type: 'checkbox', checked: b.aktif !== false });
        aktif.addEventListener('change', function () { b.aktif = aktif.checked; });
        var out = h('div');
        var saveBtn = h('button.btn', { type: 'button' }, isNew ? 'Simpan dan buat kata sandi' : 'Simpan');
        var resetBtn = isNew ? null : h('button.btn.btn-ghost', { type: 'button' }, 'Buat kata sandi baru');

        formEl.appendChild(h('div.form-head', null, h('h3', null, isNew ? 'Pembeli baru' : (b.nama || b.u))));
        formEl.appendChild(h('div', null,
          field('nama', 'Nama lengkap', { req: true, on: function () { if (autoU) { b.u = slugUser(b.nama, taken); uInput.value = b.u; } } }),
          uField,
          h('label.field', null, h('span.field-label', null, 'Kelas'), kelasSel),
          field('sekolah', 'Sekolah / lembaga'),
          field('email', 'Email', { type: 'email' }),
          field('wa', 'No. WhatsApp', { placeholder: '08…' }),
          field('kota', 'Kota / provinsi'),
          field('bayar', 'Pembayaran (misalnya: BCA 17-12-2026 Rp125.000)'),
          field('catatan', 'Catatan'),
          h('label.field.inline', null, aktif, ' Akun aktif'),
          h('p.actions', null, saveBtn, resetBtn),
          out));

        function check() {
          if (!b.nama) return 'Nama wajib diisi.';
          if (!/^[a-z0-9][a-z0-9._-]{2,40}$/.test(b.u || '')) return 'Nama pengguna: 3 sampai 40 huruf kecil, angka, titik, - atau _.';
          if (isNew && taken[b.u]) return 'Nama pengguna sudah dipakai.';
          return '';
        }
        function withPassword(target) {
          var pw = newPassword();
          return deriveKek(pw).then(function (k) { target.salt = k.salt; target.iter = k.iter; target.kek = k.kek; return pw; });
        }
        saveBtn.addEventListener('click', function () {
          var err = check();
          if (err) { E.toast(err, 'error'); return; }
          saveBtn.disabled = true;
          var pwP = isNew ? withPassword(b) : Promise.resolve(null);
          pwP.then(function (pw) {
            return load().then(function (cur) {
              // start from the newest file, so two editors do not overwrite each other
              state.list = cur.list; state.sha = cur.sha;
              var i = state.list.findIndex(function (x) { return x.u === b.u; });
              if (isNew && i >= 0) throw new Error('Nama pengguna sudah dipakai.');
              if (i >= 0) { b.salt = b.salt || state.list[i].salt; state.list[i] = b; } else state.list.push(b);
              return save((isNew ? 'Pembeli: tambah ' : 'Pembeli: ubah ') + b.u).then(function () { return pw; });
            });
          }).then(function (pw) {
            E.toast('Tersimpan');
            drawList(b.u);
            out.innerHTML = '';
            if (pw) out.appendChild(credentials(b, pw));
            isNew = false; uInput.disabled = true;
          }, function (e) { E.toast('Gagal menyimpan: ' + e.message, 'error'); })
            .then(function () { saveBtn.disabled = false; saveBtn.textContent = 'Simpan'; });
        });
        if (resetBtn) resetBtn.addEventListener('click', function () {
          if (!confirm('Buat kata sandi baru untuk ' + b.u + '? Kata sandi lama tidak berlaku lagi setelah situs dibangun ulang.')) return;
          resetBtn.disabled = true;
          withPassword(b).then(function (pw) {
            return load().then(function (cur) {
              state.list = cur.list; state.sha = cur.sha;
              var i = state.list.findIndex(function (x) { return x.u === b.u; });
              if (i < 0) throw new Error('Pembeli tidak ditemukan.');
              state.list[i] = b;
              return save('Pembeli: kata sandi baru ' + b.u).then(function () { return pw; });
            });
          }).then(function (pw) { out.innerHTML = ''; out.appendChild(credentials(b, pw)); }, function (e) { E.toast('Gagal: ' + e.message, 'error'); })
            .then(function () { resetBtn.disabled = false; });
        });
      }

      return load().then(function (s) { state = s; drawList(); formEl.appendChild(h('p.muted', null, 'Pilih pembeli di kiri, atau klik "+ Pembeli baru".')); });
    },
  });
})();
