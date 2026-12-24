-- Test of supabase/alat-kursus.sql. Only on an empty local Postgres, after uji-kursus.sql in the same way:
--   createdb uji && psql -d uji -v ON_ERROR_STOP=1 -f supabase/uji-kursus.sql -f supabase/uji-alat-kursus.sql
\ir alat-kursus.sql
\ir kursus.sql
\ir alat-kursus.sql
\set ON_ERROR_STOP 1

insert into auth.users (email, raw_user_meta_data) select e || '@uji', jsonb_build_object('nama', initcap(e) || ' Uji') from unnest(array['tutor', 'wakil', 'dina', 'eka', 'farah', 'luar']) e;
insert into situs.pengajar (id, status) values (uji.id('tutor'), 'aktif'), (uji.id('wakil'), 'aktif');
insert into situs.kursus (slug, nama, status) values ('alat', 'Kelas Alat', 'buka');
insert into situs.kursus_pengajar (kursus, id) values ('alat', uji.id('tutor'));
insert into situs.kursus_murid (kursus, id, status) select 'alat', uji.id(e), 'aktif' from unnest(array['dina', 'eka', 'farah']) e;
insert into situs.kursus_sesi (kursus, judul, mulai, menit, pengajar, ganti, status, diisi, honor)
  values ('alat', 'Satu', now() - interval '3 days', 90, uji.id('tutor'), false, 'selesai', now() - interval '2 days 23 hours', 100), ('alat', 'Dua', now() - interval '1 day', 60, uji.id('wakil'), true, 'jadwal', null, 0);
create function uji.s(j text) returns bigint language sql security definer as $$ select no from situs.kursus_sesi where kursus = 'alat' and judul = j $$;
create function uji.u(j text) returns bigint language sql security definer as $$ select x.no from situs.kursus_tinjau x left join situs.kursus_tugas t on t.no = x.tugas where coalesce(nullif(x.judul, ''), t.judul) = j $$;
create function uji.q() returns bigint language sql security definer as $$ select no from situs.kursus_tugas where kursus = 'alat' and judul = 'Simulasi 1' $$;
grant execute on all functions in schema uji to anon, authenticated;

-- closed to visitors, outsiders and pupils
select uji.coba('', '*', $$select public.kursus_alat('alat')$$);
select uji.coba('', '*', $$select public.simulasi_saya()$$);
select uji.coba('dina', '*', 'select * from situs.kursus_tinjau');
select uji.coba('luar', 'bukan anggota kelas', $$select public.kursus_alat('alat')$$);
select uji.coba('dina', 'bukan pengajar', $$select public.kursus_drive_simpan('alat', '{"folder":""}')$$);
select uji.coba('dina', 'bukan pengajar', $$select public.kursus_materi_usul('alat', '{"judul":"x","tautan":"https://x.co"}')$$);
select uji.coba('dina', 'bukan pengajar', $$select public.kursus_jurnal_pesan(uji.s('Satu'))$$);
select uji.coba('dina', 'bukan pengajar', $$select public.kursus_kinerja()$$);
select uji.coba('tutor', 'bukan pengelola', $$select public.kursus_tinjau_daftar()$$);

-- the folder
select uji.coba('tutor', 'drive', $$select public.kursus_drive_simpan('alat', '{"folder":"https://contoh.co/x"}')$$);
select uji.coba('tutor', 'drive', $$select public.kursus_drive_simpan('alat', '{"folder":"https://drive.google.com.jahat.co/x"}')$$);
select uji.coba('tutor', '', $$select public.kursus_drive_simpan('alat', '{"folder":"https://drive.google.com/drive/folders/abc","catatan":"Rekaman","tinjau":false}')$$);
select uji.sama(uji.nilai('dina', $$select public.kursus_alat('alat')$$), '{"folder": "https://drive.google.com/drive/folders/abc", "catatan": "Rekaman"}', 'folder bagi murid');
select uji.sama(uji.nilai('tutor', $$select public.kursus_alat('alat') ->> 'tinjau'$$), 'true', 'pengajar tidak bisa mematikan persetujuan');

-- material: a tutor proposes, a manager decides
select uji.coba('tutor', 'perlu persetujuan', $$select public.kursus_materi_simpan('alat', '{"judul":"Langsung","tautan":"https://x.co"}')$$);
select uji.coba('tutor', '', $$select public.kursus_materi_simpan('alat', '{"judul":"Latihan","tautan":"soal:a-1"}')$$);
select uji.sama(uji.nilai('tutor', $$select public.kursus_materi_usul('alat', '{"judul":"Catatan","tautan":"https://drive.google.com/file/d/1/view"}')$$), 'menunggu', 'usul');
select uji.tanpa(uji.nilai('dina', $$select public.kursus_ruang('alat')::text || public.kursus_alat('alat')$$), 'Catatan', 'usulan tidak terlihat murid');
select uji.coba('wakil', 'bukan pengajar', $$select public.kursus_materi_usul('alat', '{"judul":"x","tautan":"https://x.co"}')$$);
select uji.sama(uji.nilai('wakil', $$select public.kursus_materi_usul('alat', jsonb_build_object('judul', 'Dari wakil', 'tautan', 'https://x.co', 'sesi', uji.s('Dua')))$$), 'menunggu', 'usul pengganti');
select uji.tanpa(uji.nilai('wakil', $$select public.kursus_alat('alat')::text$$), 'Catatan', 'pengganti hanya melihat usulannya');
select uji.coba('wakil', 'tidak ada', $$select public.kursus_tinjau_batal(uji.u('Catatan'))$$);
select uji.coba('tutor', 'bukan pengelola', $$select public.kursus_tinjau_putus(uji.u('Catatan'), true)$$);
select uji.coba('brian', 'alasan', $$select public.kursus_tinjau_putus(uji.u('Catatan'), false)$$);
select uji.coba('brian', '', $$select public.kursus_tinjau_putus(uji.u('Catatan'), false, 'Tambah halaman 3')$$);
select uji.coba('tutor', '', $$select public.kursus_materi_usul('alat', jsonb_build_object('no', uji.u('Catatan'), 'judul', 'Catatan', 'tautan', 'https://drive.google.com/file/d/2/view'))$$);
select uji.coba('brian', '', $$select public.kursus_tinjau_putus(uji.u('Catatan'), true)$$);
select uji.coba('brian', 'sudah disetujui', $$select public.kursus_tinjau_putus(uji.u('Catatan'), true)$$);
select uji.sama(uji.nilai('dina', $$select count(*) from jsonb_array_elements(public.kursus_ruang('alat') -> 'materi') m where m ->> 'judul' = 'Catatan'$$), '1', 'materi terbit sekali');
select uji.sama(uji.nilai('brian', $$select public.kursus_materi_usul('alat', '{"judul":"Pengelola","tautan":"https://x.co"}')$$), 'terbit', 'pengelola langsung');

-- a simulation: a quiz with a time limit
select uji.coba('tutor', 'perlu persetujuan', $$select public.kursus_tugas_simpan('alat', '{"judul":"Simulasi 0","menit":60,"tampil":true,"butir":[{"jenis":"bs","isi":"x","kunci":"B","poin":1}]}')$$);
select uji.coba('tutor', '', $$select public.kursus_tugas_simpan('alat', '{"judul":"PR","tampil":true,"butir":[{"jenis":"bs","isi":"x","kunci":"B","poin":1}]}')$$);
select uji.coba('tutor', '', $$select public.kursus_tugas_simpan('alat', '{"judul":"Simulasi 1","menit":60,"butir":[{"jenis":"bs","isi":"x","kunci":"B","poin":1}]}')$$);
select uji.coba('tutor', 'perlu persetujuan', $$select public.kursus_tugas_atur(uji.q(), '{"tampil":true}')$$);
select uji.coba('dina', 'bukan pengajar', $$select public.kursus_simulasi_usul(uji.q())$$);
select uji.sama(uji.nilai('tutor', $$select public.kursus_simulasi_usul(uji.q())$$), 'menunggu', 'usul simulasi');
select uji.coba('brian', '', $$select public.kursus_tinjau_putus(uji.u('Simulasi 1'), true)$$);
select uji.sama(uji.nilai('tutor', $$select public.kursus_simulasi_usul(uji.q())$$), 'setuju', 'tetap disetujui');
select uji.coba('tutor', '', $$select public.kursus_tugas_atur(uji.q(), '{"tampil":true}')$$);
select uji.coba('brian', '', $$select public.kursus_drive_simpan('alat', '{"tinjau":false}')$$);
select uji.sama(uji.nilai('dina', $$select public.kursus_alat('alat') ->> 'folder'$$), 'https://drive.google.com/drive/folders/abc', 'folder tetap');
select uji.coba('tutor', '', $$select public.kursus_materi_simpan('alat', '{"judul":"Langsung","tautan":"https://x.co"}')$$);

-- messages about a logbook
select uji.coba('brian', '', $$select public.kursus_jurnal_balas(uji.s('Satu'), 'Lengkapi catatan Dina')$$);
select uji.coba('tutor', '', $$select public.kursus_jurnal_balas(uji.s('Satu'), 'Sudah')$$);
select uji.coba('tutor', 'isi', $$select public.kursus_jurnal_balas(uji.s('Satu'), ' ')$$);
select uji.coba('wakil', 'bukan pengajar', $$select public.kursus_jurnal_pesan(uji.s('Satu'))$$);
select uji.coba('wakil', '', $$select public.kursus_jurnal_pesan(uji.s('Dua'))$$);
select uji.sama(uji.nilai('tutor', $$select jsonb_array_length(public.kursus_jurnal_pesan(uji.s('Satu')))$$), '2', 'pesan');
select uji.sama(uji.nilai('tutor', $$select count(*) from jsonb_array_elements(public.kursus_kabar()) k where k ->> 'jenis' = 'jurnal'$$), '1', 'kabar pesan');

-- figures: the rating stays hidden until it says nothing about one pupil
select uji.coba('dina', '', $$select public.kursus_umpan(uji.s('Satu'), '{"nilai":2}')$$);
select uji.sama(uji.nilai('tutor', $$select public.kursus_kinerja() ->> 'umpan'$$), null, 'penilaian belum cukup');
insert into situs.kursus_sesi (kursus, judul, mulai, pengajar, status, diisi) values ('alat', 'Tiga', now() - interval '9 days', uji.id('tutor'), 'selesai', now());
insert into situs.kursus_umpan (sesi, id, nilai) select uji.s('Satu'), uji.id(e), 4 from unnest(array['eka', 'farah']) e union all select uji.s('Tiga'), uji.id(e), 5 from unnest(array['dina', 'eka']) e;
select uji.sama(uji.nilai('tutor', $$select public.kursus_kinerja() -> 'umpan'$$), '{"dari": 5, "rata": 4.0}', 'penilaian');
select uji.sama(uji.nilai('tutor', $$select public.kursus_kinerja() -> 'jurnal'$$), '{"dari": 2, "tepat": 1}', 'jurnal tepat waktu');
select uji.sama(uji.nilai('tutor', $$select jsonb_array_length(public.kursus_kinerja() -> 'bulan')$$), '6', 'enam bulan');

-- saved simulations are private
select uji.coba('dina', '', $$select public.simulasi_simpan('{"id":"00000000-0000-4000-8000-000000000001","waktu":1,"judul":"A"}')$$);
select uji.coba('dina', '', $$select public.simulasi_simpan('{"id":"00000000-0000-4000-8000-000000000001","waktu":1,"judul":"B"}')$$);
select uji.coba('dina', 'terlalu besar', $$select public.simulasi_simpan(jsonb_build_object('id', gen_random_uuid(), 'x', repeat('ab c', 20000)))$$);
select uji.coba('eka', '', $$select public.simulasi_hapus('00000000-0000-4000-8000-000000000001')$$);
select uji.sama(uji.nilai('eka', $$select public.simulasi_saya()$$), '[]', 'milik orang lain');
select uji.sama(uji.nilai('dina', $$select public.simulasi_saya() -> 0 ->> 'judul'$$), 'B', 'tersimpan');
delete from auth.users where id = uji.id('tutor');
\echo ALAT LULUS
