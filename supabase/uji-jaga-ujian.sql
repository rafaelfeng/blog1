-- Test of supabase/jaga-ujian.sql. Only on an empty local Postgres, after uji-kursus.sql in the same way:
--   createdb uji && psql -d uji -v ON_ERROR_STOP=1 -f supabase/uji-kursus.sql -f supabase/uji-jaga-ujian.sql
\ir jaga-ujian.sql
\ir skema.sql
\ir kursus.sql
\ir jaga-ujian.sql
\set ON_ERROR_STOP 1

insert into auth.users (email, raw_user_meta_data) select e || '@uji', jsonb_build_object('nama', initcap(e) || ' Uji') from unnest(array['pengajar', 'gita', 'hadi', 'indra', 'tamu']) e;
insert into situs.pengajar (id, status) values (uji.id('pengajar'), 'aktif');
insert into situs.kursus (slug, nama, status) values ('jaga', 'Kelas Jaga', 'buka');
insert into situs.kursus_pengajar (kursus, id) values ('jaga', uji.id('pengajar'));
insert into situs.kursus_murid (kursus, id, status) select 'jaga', uji.id(e), 'aktif' from unnest(array['gita', 'hadi']) e;
-- the login (session) of the caller
create function uji.sesi(s text) returns void language sql as $$ select set_config('request.jwt.claims', jsonb_build_object('session_id', s)::text, false) $$;
grant execute on all functions in schema uji to anon, authenticated;

-- settings
select uji.sama(situs.jaga_rapi('{"pindah":true,"batas":3,"salin":false,"penuh":"ya","asing":true}')::text, '{"batas": 3, "pindah": true}', 'pengaturan rapi');
select uji.sama(situs.jaga_rapi('{"salin":true,"batas":3}')::text, '{"salin": true}', 'batas tanpa pindah');
select uji.sama(situs.jaga_rapi('{"pindah":true,"batas":999}')::text, '{"batas": 20, "pindah": true}', 'batas paling tinggi');
select uji.sama(situs.jaga_rapi('{"pindah":true,"batas":"3"}')::text, '{"pindah": true}', 'batas berupa teks');
select uji.sama(situs.jaga_rapi(null)::text, '{}', 'kosong');

-- a contest: the settings come from the form
insert into situs.kontes (slug, nama, mulai, selesai, hasil, durasi, asal, terbit, naskah)
  values ('jaga-1', 'Kontes Jaga', now() - interval '1 hour', now() + interval '1 hour', now() + interval '1 hour', 30, 'kelola', true, '{"jaga":{"pindah":true,"batas":3,"perangkat":true,"acakSoal":true}}');
insert into situs.soal (slug, no, jenis, benar, salah, kosong, isi) select 'jaga-1', n, 'isian', 1, 0, 0, 'soal ' || n from generate_series(1, 5) n;
insert into situs.kunci (slug, no, kanon) select 'jaga-1', n, '1' from generate_series(1, 5) n;
select uji.sesi('s1');
select uji.sama(uji.nilai('', $$select public.ujian_info('kontes', 'jaga-1') ->> 'jaga'$$), '{"batas": 3, "pindah": true, "acakSoal": true, "perangkat": true}', 'info bagi pengunjung');
select uji.coba('', '*', $$select public.ujian_masuk('kontes', 'jaga-1')$$);
select uji.coba('gita', 'tidak ada', $$select public.ujian_info('kontes', 'entah')$$);
select uji.coba('gita', 'tidak ada', $$select public.ujian_info('entah', 'jaga-1')$$);
select uji.coba('gita', 'tutup', $$select public.ujian_masuk('kontes', 'jaga-1')$$); -- not started
select uji.coba(e, '', $$select public.kontes_mulai('jaga-1')$$) from unnest(array['gita', 'hadi', 'indra']) e;
select uji.coba('gita', '*', 'select * from situs.ujian_catatan');

-- one login at a time, also without the page: the answers of another one are refused
select uji.sama(uji.nilai('gita', $$select public.ujian_masuk('kontes', 'jaga-1') ->> 'lain'$$), 'false', 'perangkat pertama');
select uji.coba('gita', '', $$select public.kontes_simpan('jaga-1', '{"1":{"isi":"7","kanon":"7"}}')$$);
select uji.sesi('s2');
select uji.sama(uji.nilai('gita', $$select public.ujian_masuk('kontes', 'jaga-1') ->> 'lain'$$), 'true', 'perangkat kedua');
select uji.coba('gita', 'perangkat lain', $$select public.kontes_simpan('jaga-1', '{"1":{"isi":"8","kanon":"8"}}')$$);
select uji.sama((select isi from situs.jawaban where slug = 'jaga-1' and id = uji.id('gita') and no = 1), '7', 'jawaban tidak tertimpa');
select uji.sama(uji.nilai('gita', $$select public.ujian_masuk('kontes', 'jaga-1', true) ->> 'lain'$$), 'false', 'diambil alih');
select uji.coba('gita', '', $$select public.kontes_simpan('jaga-1', '{"2":{"isi":"8","kanon":"8"},"3":{"isi":"9","kanon":"9"}}')$$);
select uji.sesi('s1');
select uji.coba('gita', 'perangkat lain', $$select public.kontes_simpan('jaga-1', '{"1":{"isi":"5","kanon":"5"}}')$$);
select uji.sesi('s2');

-- counting; the server hands in at the limit
select uji.coba('gita', 'apa', $$select public.ujian_catat('kontes', 'jaga-1', 'entah')$$);
select uji.sama(uji.nilai('gita', $$select public.ujian_catat('kontes', 'jaga-1', 'keluar')$$), '{"keluar": 1, "kumpul": false}', 'keluar pertama');
select uji.sama(uji.nilai('gita', $$select public.ujian_catat('kontes', 'jaga-1', 'selesai', 12)$$), '{"keluar": 1, "kumpul": false}', 'lamanya');
select uji.sama(uji.nilai('gita', $$select public.ujian_catat('kontes', 'jaga-1', 'salin')$$), '{"keluar": 1, "kumpul": false}', 'menyalin tidak dihitung');
select uji.sama(uji.nilai('gita', $$select public.ujian_catat('kontes', 'jaga-1', 'foto', 90)$$), '{"keluar": 1, "kumpul": false}', 'foto tidak dihitung');
select uji.sama(uji.nilai('gita', $$select public.ujian_catat('kontes', 'jaga-1', 'tutup', 30)$$), '{"keluar": 2, "kumpul": false}', 'menutup dihitung');
select uji.sama(uji.nilai('gita', $$select public.ujian_catat('kontes', 'jaga-1', 'layar')$$), '{"keluar": 3, "kumpul": true}', 'batas tercapai');
select uji.coba('gita', 'tutup', $$select public.kontes_simpan('jaga-1', '{"4":{"isi":"1","kanon":"1"}}')$$);
select uji.coba('gita', 'tutup', $$select public.ujian_catat('kontes', 'jaga-1', 'keluar')$$);
select uji.sama(uji.nilai('gita', $$select public.ujian_info('kontes', 'jaga-1') ->> 'dihentikan'$$), 'true', 'peserta tahu dihentikan');

-- the report: organizers only
select uji.coba('gita', 'bukan pengelola', $$select public.ujian_awasi('kontes', 'jaga-1')$$);
select uji.coba('gita', 'bukan pengelola', $$select public.ujian_maafkan('kontes', 'jaga-1', uji.id('gita'))$$);
select uji.coba('brian', 'tidak ada', $$select public.ujian_awasi('entah', 'jaga-1')$$);
select uji.sama(uji.nilai('brian', $$select concat_ws(' ', o ->> 'nama', o ->> 'keluar', o ->> 'lama', o ->> 'salin', o ->> 'perangkat', o ->> 'dihentikan' is not null) from jsonb_array_elements(public.ujian_awasi('kontes', 'jaga-1') -> 'orang') o$$), 'Gita Uji 3 42 1 1 t', 'laporan');
select uji.sama(uji.nilai('brian', $$select public.ujian_awasi('kontes', 'jaga-1') ->> 'mirip'$$), '[]', 'belum ada yang mirip');
select uji.sesi('s1');
select uji.coba('hadi', '', $$select public.kontes_simpan('jaga-1', '{"1":{"isi":"7","kanon":"7"},"2":{"isi":"8","kanon":"8"},"3":{"isi":"9","kanon":"9"},"4":{"isi":"1","kanon":"1"}}')$$);
select uji.coba('indra', '', $$select public.kontes_simpan('jaga-1', '{"1":{"isi":"7","kanon":"7"},"2":{"isi":"1","kanon":"1"},"4":{"isi":"1","kanon":"1"}}')$$);
select uji.sama(uji.nilai('brian', $$select jsonb_array_length(m) || ' ' || (m -> 0 ->> 'soal') from (select public.ujian_awasi('kontes', 'jaga-1') -> 'mirip' m) x$$), '1 [1, 2, 3]', 'jawaban salah yang sama');

-- forgiven: the counting starts again and the attempt goes on
select uji.coba('brian', '', $$select public.ujian_maafkan('kontes', 'jaga-1', uji.id('gita'))$$);
select uji.sesi('s2');
select uji.coba('gita', '', $$select public.kontes_simpan('jaga-1', '{"4":{"isi":"1","kanon":"1"}}')$$);
select uji.sama(uji.nilai('gita', $$select public.ujian_catat('kontes', 'jaga-1', 'keluar')$$), '{"keluar": 1, "kumpul": false}', 'hitungan mulai lagi');
-- handing in by hand is not undone by forgiving
select uji.coba('gita', '', $$select public.kontes_kumpul('jaga-1')$$);
select uji.coba('brian', '', $$select public.ujian_maafkan('kontes', 'jaga-1', uji.id('gita'))$$);
select uji.coba('gita', 'tutup', $$select public.kontes_simpan('jaga-1', '{"4":{"isi":"2","kanon":"2"}}')$$);

-- after somebody started the limit can change, the order cannot
update situs.kontes set naskah = '{"jaga":{"pindah":true,"batas":5,"acakOpsi":true}}' where slug = 'jaga-1';
select uji.sama((select jaga::text from situs.kontes where slug = 'jaga-1'), '{"batas": 5, "pindah": true, "acakSoal": true}', 'urutan tetap');
-- a deleted attempt takes its notes along
delete from situs.ikut where slug = 'jaga-1' and id = uji.id('gita');
select uji.sama((select count(*)::text from situs.ujian_catatan where id = uji.id('gita')), '0', 'catatan ikut terhapus');
-- the flood stops
select uji.coba('hadi', '', $$select public.ujian_catat('kontes', 'jaga-1', 'salin') from generate_series(1, 350)$$);
select uji.sama((select count(*)::text from situs.ujian_catatan where id = uji.id('hadi')), '300', 'paling banyak 300 catatan');

-- a quiz of a class
select uji.coba('pengajar', '', $$select public.kursus_tugas_simpan('jaga', jsonb_build_object('judul', 'Kuis Jaga', 'menit', 60, 'butir', uji.butir()))$$);
create function uji.j() returns bigint language sql security definer as $$ select max(no) from situs.kursus_tugas where kursus = 'jaga' $$; grant execute on function uji.j() to authenticated;
select uji.coba('gita', 'bukan pengajar', $$select public.ujian_atur(uji.j(), '{"pindah":true}')$$);
select uji.sama(uji.nilai('pengajar', $$select public.ujian_atur(uji.j(), '{"pindah":true,"batas":1,"perangkat":true}')$$), '{"batas": 1, "pindah": true, "perangkat": true}', 'atur kuis');
select uji.coba('gita', 'tidak ada', $$select public.ujian_info('kuis', uji.j()::text)$$); -- still hidden
select uji.coba('pengajar', '', $$select public.kursus_tugas_atur(uji.j(), '{"tampil":true}')$$);
update situs.kursus_tugas set tampil = true where no = uji.j();
select uji.coba('tamu', 'tidak ada', $$select public.ujian_info('kuis', uji.j()::text)$$);
select uji.coba('', 'tidak ada', $$select public.ujian_info('kuis', uji.j()::text)$$);
select uji.coba('gita', '', $$select public.ujian_info('kuis', uji.j()::text)$$);
select uji.sesi('s1');
select uji.coba(e, '', $$select public.kursus_tugas_mulai(uji.j())$$) from unnest(array['gita', 'hadi']) e;
select uji.coba('gita', '', $$select public.kursus_jawab(uji.j(), '{"1":{"isi":"B"}}')$$);
select uji.sesi('s2');
select uji.coba('gita', 'perangkat lain', $$select public.kursus_jawab(uji.j(), '{"1":{"isi":"A"}}')$$);
select uji.coba('gita', 'perangkat lain', $$select public.kursus_jawab(uji.j(), '{"1":{"isi":"A"}}', true)$$);
select uji.sesi('s1');
select uji.sama(uji.nilai('gita', $$select public.ujian_catat('kuis', uji.j()::text, 'keluar')$$), '{"keluar": 1, "kumpul": true}', 'kuis dikumpulkan');
select uji.coba('gita', 'tutup', $$select public.kursus_jawab(uji.j(), '{"1":{"isi":"A"}}')$$);
select uji.coba('gita', 'bukan pengajar', $$select public.ujian_awasi('kuis', uji.j()::text)$$);
select uji.coba('pengajar', 'tidak ada', $$select public.ujian_awasi('kuis', '1 or 1=1')$$);
select uji.coba('pengajar', '', $$select public.ujian_awasi('kuis', uji.j()::text)$$);
-- the tutor marks an answer although the login is another one
select uji.sesi('s9');
update situs.kursus_jawab set nilai = 1 where tugas = uji.j() and id = uji.id('gita');
select uji.coba('pengajar', '', $$select public.ujian_maafkan('kuis', uji.j()::text, uji.id('gita'))$$);
select uji.sesi('s1');
select uji.coba('gita', '', $$select public.kursus_jawab(uji.j(), '{"1":{"isi":"A"}}')$$);
-- without settings nothing is held up
select uji.coba('pengajar', '', $$select public.ujian_atur(uji.j(), '{}')$$);
select uji.sesi('s7');
select uji.coba('hadi', '', $$select public.kursus_jawab(uji.j(), '{"1":{"isi":"A"}}')$$);
\echo jaga-ujian: beres
