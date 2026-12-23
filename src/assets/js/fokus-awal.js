// What the reader chose for this site: the school level to focus on, and the look. Written into
// every page (scripts/lib/kerangka.js) and run before anything is drawn, so no page starts white
// and turns dark, and no list starts with the wrong level. The panel for it: tampilan.js.
//
// Focus: SD, SMP or SMA, or '' for all levels. It follows the grade in the account and moves up by
// itself every July. A choice by hand (pb.fokus) goes first, until the level of the account changes.
// The grade is part of `peran` in the account: "Siswa SMP kelas 8, 2026/27" (grade in that school year).
(function () {
  'use strict';
  var h = document.documentElement, RUPA = { tema: ['polos', 'krem', 'malam', 'papan'], teks: ['besar', 'ekstra'], huruf: ['buku'], baris: ['ringkas'] };
  function baca(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function simpan(k, x) { try { if (x) localStorage.setItem(k, JSON.stringify(x)); else localStorage.removeItem(k); } catch (e) {} }

  // the school year begins in July
  function tahunAjaran(d) { return d.getMonth() >= 6 ? d.getFullYear() : d.getFullYear() - 1; }
  function jenjangKelas(k) { return k <= 6 ? 'SD' : k <= 9 ? 'SMP' : 'SMA'; }
  // -> { siswa, kelas, jenjang }; accounts from before the grade was asked have only a level
  function dariPeran(peran, kini) {
    var m = /^Siswa (SD|SMP|SMA)(?: kelas (\d+), (\d{4})\/\d\d)?$/.exec(peran || '');
    if (!m) return { siswa: false, kelas: 0, jenjang: '' };
    if (!m[2]) return { siswa: true, kelas: 0, jenjang: m[1] };
    var k = Math.min(12, Math.max(1, Number(m[2]) + Math.max(0, tahunAjaran(kini || new Date()) - Number(m[3]))));
    return { siswa: true, kelas: k, jenjang: jenjangKelas(k) };
  }
  // the option of the form ("Siswa SMP kelas 8") with the school year, and back
  function kePeran(pilihan, kini) {
    var t = tahunAjaran(kini || new Date());
    return /^Siswa .* kelas \d+$/.test(pilihan) ? pilihan + ', ' + t + '/' + String(t + 1).slice(2) : pilihan;
  }
  function namaPeran(peran, kini) {
    var d = dariPeran(peran, kini);
    return d.kelas ? 'Siswa ' + d.jenjang + ' kelas ' + d.kelas : peran === 'guru' ? 'Guru' : peran || '';
  }

  function get() {
    var a = baca('pb.akun'), p = baca('pb.fokus');
    if (!a || a.v !== 2) a = null;
    var d = dariPeran(a && a.peran), u = a ? a.id || a.u || '' : '';
    var sendiri = !!p && p.u === u && p.dari === d.jenjang && /^(SD|SMP|SMA|)$/.test(p.j);
    return { j: sendiri ? p.j : d.jenjang, sendiri: sendiri, otomatis: d.jenjang, kelas: d.kelas, siswa: d.siswa, u: u };
  }
  function kabar() { document.dispatchEvent(new CustomEvent('pb-fokus')); }
  // j: 'SD', 'SMP', 'SMA', '' for all, or null to follow the grade again
  function set(j) {
    var f = get();
    simpan('pb.fokus', j === null || j === f.otomatis ? null : { u: f.u, dari: f.otomatis, j: j });
    kabar();
  }

  var WARNA = { polos: '#FFFFFF', krem: '#FBF5E6', malam: '#0E1330', papan: '#12241C' };
  function rupa() {
    var p = baca('pb.rupa') || {}, x = {};
    Object.keys(RUPA).forEach(function (k) {
      x[k] = RUPA[k].indexOf(p[k]) >= 0 ? p[k] : '';
      if (x[k]) h.setAttribute('data-' + k, x[k]); else h.removeAttribute('data-' + k);
    });
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = WARNA[x.tema] || '#F7F9FF';
    return x;
  }
  window.PBFokus = { get: get, set: set, dariPeran: dariPeran, kePeran: kePeran, namaPeran: namaPeran };
  window.PBRupa = { get: rupa, set: function (k, v) { var x = rupa(); x[k] = v; simpan('pb.rupa', x); return rupa(); } };
  rupa();
  // the browser brings an old page back with the look it had then
  window.addEventListener('pageshow', rupa);
  window.addEventListener('storage', function (ev) { if (ev.key === 'pb.rupa') rupa(); if (ev.key === 'pb.fokus') kabar(); });
})();
