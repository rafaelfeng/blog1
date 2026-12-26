-- The two packages of the camp, as drafts (docs/kursus.md, "Packages and friends"). Run it once, after kursus.sql.
-- Running it again changes nothing: a class that is there keeps what the manager made of it.
-- Schedule, tutor and level are filled in on kelola-kursus.html; "Buka pendaftaran" then shows them to members.
insert into situs.kursus (slug, nama, seri, jenis, harga, satuan, grup, ket, termasuk, promo_teks, sampul, unggulan) values
  ('camp-osn-k-13-sesi', 'Camp OSN-K 19,5 jam', 'Camp OSN-K', 'intensif', 400000, 'paket', '[{"orang": 2, "total": 750000}, {"orang": 3, "total": 900000}]',
    'Persiapan OSN-K dalam 13 sesi, dengan simulasi dan pembahasannya di dalam kelas.', E'13 sesi, total 19,5 jam\n2 simulasi OSN-K\n2 sesi pembahasan dalam kelas',
    'Latihan terarah menuju OSN-K, lengkap dengan simulasi dan pembahasannya di dalam kelas.', 4, true),
  ('camp-osn-k-6-sesi', 'Camp OSN-K 9 jam', 'Camp OSN-K', 'intensif', 225000, 'paket', '[]',
    'Persiapan OSN-K yang ringkas dalam 6 sesi, dengan simulasi dan pembahasannya di dalam kelas.', E'6 sesi, total 9 jam\n2 simulasi OSN-K\n2 sesi pembahasan dalam kelas',
    'Enam sesi yang ringkas menuju OSN-K, lengkap dengan simulasi dan pembahasannya.', 4, true)
on conflict (slug) do nothing;
