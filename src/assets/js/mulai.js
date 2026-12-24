// mulai.html: the first page of a new member (scripts/lib/anggota-templates.js). Who has a class or
// work here already goes on to that page, so this address is also "my page" for every account.
(function () {
  'use strict';
  var T = window.PBTujuan, Akun = window.PBAkun, k = document.querySelector('[data-mulai]');
  if (!T || !k) return;
  function lukis() {
    var a = Akun.get();
    if (!a) return; // gerbang.js is on the way to the login
    var siapa = a.peran === 'Orang tua' ? 'ortu' : /^(Mahasiswa|Guru)/i.test(a.peran || '') ? 'guru' : 'siswa';
    k.querySelector('[data-mulai-nama]').textContent = String(a.nama || '').trim().split(/\s+/)[0];
    Array.prototype.forEach.call(k.querySelectorAll('[data-untuk]'), function (x) { x.hidden = (' ' + x.getAttribute('data-untuk') + ' ').indexOf(' ' + siapa + ' ') < 0; });
    // not in the page itself: pupils get no text about teaching here (scripts/test/gerbang.test.js)
    if (siapa === 'guru' && window.PB_RUMAH.kursus) {
      var li = document.createElement('li'), l = document.createElement('a'), s = document.createElement('strong');
      s.textContent = 'Mengajar di sini'; l.href = 'jadi-pengajar.html'; l.append(s, 'Kirim lamaran sebagai pengajar'); li.append(l);
      k.querySelector('.ak-jalan').append(li);
    }
    k.querySelector('[data-mulai-muat]').hidden = true;
    k.querySelector('[data-mulai-isi]').hidden = false;
  }
  T.rumah().then(function (r) { if (r.pasti) location.replace(r.ke); else lukis(); }, lukis);
})();
