-- Test of the access rules of the courses (docs/kursus.md). Never run it on the real project: it
-- makes its own members. It needs an empty local Postgres 15 or newer:
--   createdb uji && psql -d uji -v ON_ERROR_STOP=1 -f supabase/uji-kursus.sql
-- It loads skema.sql and kursus.sql twice and ends with "SEMUA LULUS", or stops at the first thing that is wrong.
\set QUIET on
set client_min_messages = warning;
do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
end $$;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, encrypted_password text, raw_user_meta_data jsonb, updated_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('uji.siapa', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
\ir skema.sql
\ir kursus.sql
\ir skema.sql
\ir kursus.sql

create schema uji;
grant usage on schema uji to anon, authenticated;
create function uji.id(e text) returns uuid language sql security definer as $$ select id from auth.users where email = e || '@uji' $$;
create function uji.jadi(e text) returns void language sql security definer as $$ select set_config('uji.siapa', coalesce(uji.id(e)::text, ''), false) $$;
-- runs a statement as a member ('' = a visitor) and expects this error ('' = it must work, '*' = any error)
create function uji.coba(e text, harap text, perintah text) returns void language plpgsql as $$
declare g text := '';
begin
  perform uji.jadi(e);
  begin
    execute case when e = '' then 'set local role anon' else 'set local role authenticated' end;
    execute perintah;
  exception when others then g := sqlerrm;
  end;
  reset role;
  if g <> harap and not (harap = '*' and g <> '') then raise exception E'GAGAL sebagai "%": %\n  harus: "%"\n  ternyata: "%"', e, perintah, harap, g; end if;
end $$;
create function uji.nilai(e text, perintah text) returns text language plpgsql as $$
declare t text;
begin
  perform uji.jadi(e); execute case when e = '' then 'set local role anon' else 'set local role authenticated' end; execute perintah into t; reset role; return t;
end $$;
create function uji.sama(a text, b text, ket text) returns void language plpgsql as $$ begin if a is distinct from b then raise exception 'GAGAL %: "%" harus "%"', ket, a, b; end if; end $$;
-- the text of an answer must not hold a word
create function uji.tanpa(a text, kata text, ket text) returns void language plpgsql as $$ begin if a is null or position(kata in a) > 0 then raise exception 'GAGAL %: "%" ada di %', ket, kata, a; end if; end $$;
grant execute on all functions in schema uji to anon, authenticated;

insert into auth.users (email, raw_user_meta_data) select e || '@uji', jsonb_build_object('nama', initcap(e) || ' Uji', 'wa', '08129999' || length(e), 'sekolah', 'SMA ' || e)
  from unnest(array['brian', 'guru', 'guru2', 'cadangan', 'ani', 'budi', 'orang']) e;
insert into situs.pengelola values (uji.id('brian'));

-- no table is open, and every function needs a login except the list
select uji.coba('ani', '*', 'select * from situs.kursus');
select uji.coba('', '*', $$select public.kursus_saya()$$);
select uji.coba('', '*', $$select public.kelola_kursus()$$);
select uji.coba('ani', 'bukan pengelola', $$select public.kelola_kursus()$$);
select uji.coba('ani', 'bukan pengelola', $$select public.kelola_kursus_simpan('a-kelas', '{"baru":true,"nama":"x"}')$$);
select uji.coba('ani', '*', $$select situs.kontak_json(uji.id('budi'))$$);
select uji.sama(uji.nilai('', 'select public.kursus_daftar()'), '[]', 'daftar kosong');

-- a tutor applies, and can do nothing before the approval
select uji.coba(e, 'lamaran', $$select public.kursus_lamar('{"jenjang":["SMA"],"bidang":"Aljabar"}')$$) from unnest(array['guru']) e;
select uji.coba(e, '', $$select public.kursus_lamar('{"jenjang":["SMA"],"bidang":"Aljabar","pengalaman":"Mengajar olimpiade sejak lama sekali"}')$$) from unnest(array['guru', 'guru2', 'cadangan']) e;
select uji.coba('guru', 'bukan pengajar', $$select public.kursus_profil('{}')$$);
select uji.coba('guru', '*', $$select public.kelola_kursus_pengajar(uji.id('guru'), '{"status":"aktif"}')$$);
select uji.coba('brian', '', format($$select public.kelola_kursus_pengajar(%L, '{"status":"aktif"}')$$, uji.id(e))) from unnest(array['guru', 'guru2', 'cadangan']) e;
select uji.coba('guru', '', $$select public.kursus_profil('{"bio":"Halo","waktu":[108,109,999],"ganti":true}')$$);
select uji.sama((select waktu::text from situs.pengajar where id = uji.id('guru')), '{108,109}', 'waktu yang salah dibuang');

-- classes and enrollment
select uji.coba('brian', '', format($$select public.kelola_kursus_simpan('aljabar', '{"baru":true,"nama":"Aljabar","jenis":"kelompok","jenjang":"SMA","harga":300000,"satuan":"bulan","kuota":1,"status":"buka","honor":100000,"mulai":"","selesai":"","tempat":"https://ruang.rahasia/1","pengajar":["%s"]}')$$, uji.id('guru')));
select uji.coba('brian', 'alamat dipakai', $$select public.kelola_kursus_simpan('aljabar', '{"baru":true,"nama":"B","jenis":"kelompok","satuan":"bulan","status":"draf"}')$$);
select uji.coba('brian', '', format($$select public.kelola_kursus_simpan('geometri', '{"baru":true,"nama":"Geometri","jenis":"privat","satuan":"sesi","status":"buka","pengajar":["%s"]}')$$, uji.id('guru2')));
select uji.sama(uji.nilai('', 'select jsonb_array_length(public.kursus_daftar())'), '1', 'kelas privat tidak ada di daftar');
select uji.tanpa(uji.nilai('', 'select public.kursus_daftar()'), 'rahasia', 'tautan kelas di daftar umum');
select uji.tanpa(uji.nilai('', 'select public.kursus_daftar()'), 'honor', 'honor di daftar umum');
select uji.coba('ani', 'tutup', $$select public.kursus_ikut('geometri')$$);
select uji.coba('guru', 'pengajar sendiri', $$select public.kursus_ikut('aljabar')$$);
select uji.coba(e, '', $$select public.kursus_ikut('aljabar', '{"pesan":"mau ikut"}')$$) from unnest(array['ani', 'budi']) e;
select uji.coba('ani', 'bukan anggota kelas', $$select public.kursus_ruang('aljabar')$$);
select uji.tanpa(uji.nilai('ani', 'select public.kursus_saya()'), 'rahasia', 'tautan kelas sebelum disetujui');
select uji.coba('brian', '', format($$select public.kelola_kursus_murid('aljabar', '{"id":"%s","status":"aktif"}')$$, uji.id('ani')));
select uji.coba('brian', 'penuh kelas', format($$select public.kelola_kursus_murid('aljabar', '{"id":"%s","status":"aktif"}')$$, uji.id('budi')));
select uji.coba('ani', '', $$select public.kursus_ruang('aljabar')$$);
select uji.coba('ani', 'sudah ikut', $$select public.kursus_ikut('aljabar')$$);
select uji.coba('budi', 'bukan anggota kelas', $$select public.kursus_ruang('aljabar')$$);
select uji.coba('guru2', 'bukan anggota kelas', $$select public.kursus_ruang('aljabar')$$);

-- contact data and names
select uji.tanpa(uji.nilai('guru', $$select public.kursus_ruang('aljabar')$$), '08129999', 'nomor murid untuk pengajar');
select uji.tanpa(uji.nilai('guru', $$select public.kursus_ruang('aljabar')$$), '@uji', 'email murid untuk pengajar');
select uji.sama((uji.nilai('ani', $$select public.kursus_ruang('aljabar')$$)::jsonb ->> 'murid'), null, 'daftar murid untuk murid');

-- sessions: own class only
select uji.coba('ani', 'bukan pengajar', $$select public.kursus_sesi_simpan('aljabar', '{"menit":90,"mulai":[1]}')$$);
select uji.coba('guru2', 'bukan pengajar', $$select public.kursus_sesi_simpan('aljabar', '{"menit":90,"mulai":[1]}')$$);
select uji.coba('guru', '', format($$select public.kursus_sesi_simpan('aljabar', '{"judul":"Persamaan","menit":90,"mulai":[%s,%s]}')$$, (extract(epoch from now() - interval '3 hours') * 1000)::bigint, (extract(epoch from now() + interval '1 day') * 1000)::bigint));
select uji.coba('guru', 'belum mulai', $$select public.kursus_jurnal(2, '{"ringkas":"x"}')$$);
select uji.coba('guru2', 'bukan pengajar', $$select public.kursus_jurnal(1, '{"ringkas":"x"}')$$);
select uji.coba('guru', 'tautan', $$select public.kursus_jurnal(1, '{"ringkas":"x","rekaman":"javascript:alert(1)"}')$$);
select uji.sama(uji.nilai('guru', 'select public.kursus_peran()')::jsonb ->> 'mengajar', '1', 'jurnal yang menunggu');
select uji.coba('guru', '', format($$select public.kursus_jurnal(1, '{"ringkas":"Vieta","pr":"No 1","hadir":[{"id":"%s","s":"hadir","c":"Bagus"},{"id":"%s","s":"hadir"}]}')$$, uji.id('ani'), uji.id('budi')));
select uji.sama((select count(*)::text from situs.kursus_hadir), '1', 'hadir hanya untuk murid kelas');
select uji.sama((select honor || ' ' || (pengajar = uji.id('guru')) from situs.kursus_sesi where no = 1), '100000 true', 'honor sesi');
select uji.coba('guru', 'sudah diisi', $$select public.kursus_sesi_hapus(1)$$);
select uji.sama(uji.nilai('ani', $$select public.kursus_ruang('aljabar') -> 'sesi' -> 0 -> 'hadir' ->> 'c'$$), 'Bagus', 'catatan untuk murid itu');
select uji.coba('ani', 'bukan pengajar', $$select public.kursus_rekap('2027-01')$$);
select uji.tanpa(uji.nilai('guru', $$select public.kursus_ruang('aljabar')$$), '"honor"', 'honor di ruang kelas');

-- a substitute: this session and nothing else
select uji.coba('cadangan', 'bukan anggota kelas', $$select public.kursus_ruang('aljabar')$$);
select uji.coba('guru', 'bukan pengelola', $$select public.kelola_kursus_ganti(2, uji.id('cadangan'))$$);
select uji.coba('brian', '', $$select public.kelola_kursus_ganti(2, uji.id('cadangan'))$$);
select uji.sama(uji.nilai('cadangan', $$select public.kursus_ruang('aljabar') ->> 'peran'$$), 'ganti', 'peran pengganti');
select uji.coba('cadangan', 'bukan pengajar', $$select public.kursus_jurnal(1, '{"ringkas":"x"}')$$);
select uji.coba('cadangan', 'bukan pengajar', $$select public.kursus_papan('aljabar', '{}')$$);
select uji.coba('cadangan', 'bukan pengajar', $$select public.kursus_sesi_hapus(2)$$);
select uji.coba('cadangan', '', $$select public.kursus_sesi_batal(2, 'Banjir')$$);
select uji.coba('cadangan', '', $$select public.kursus_sesi_batal(2, '', false)$$);
update situs.kursus_sesi set mulai = now() - interval '2 hours' where no = 2;
select uji.coba('cadangan', '', $$select public.kursus_jurnal(2, '{"ringkas":"Diganti"}')$$);
select uji.sama((select count(*)::text from situs.kursus_sesi where pengajar = uji.id('cadangan') and honor = 100000), '1', 'honor untuk pengganti');

-- materials and files
select uji.coba('guru', 'tautan', $$select public.kursus_materi_simpan('aljabar', '{"judul":"A","tautan":"javascript:alert(1)"}')$$);
select uji.coba('guru', 'soal bank', $$select public.kursus_materi_simpan('aljabar', '{"judul":"A","tautan":"soal:<b>"}')$$);
select uji.coba('guru', '', $$select public.kursus_materi_simpan('aljabar', '{"judul":"A","tautan":"soal:osn-2009-1,osn-2009-2"}')$$);
select uji.coba('guru', 'berkas', format($$select public.kursus_materi_simpan('aljabar', '{"judul":"A","data":"%s"}')$$, encode(convert_to('<html>' || repeat('x', 200), 'UTF8'), 'hex')));
select uji.coba('guru', '', format($$select public.kursus_materi_simpan('aljabar', '{"judul":"PDF","nama":"a.pdf","data":"%s"}')$$, translate(encode(convert_to('%PDF-1.4' || repeat('x', 200), 'UTF8'), 'base64'), E'\n', '')));
select uji.coba('ani', '', format('select public.kursus_berkas(%L)', (select id from situs.kursus_berkas limit 1)));
select uji.coba('budi', 'tidak ada', format('select public.kursus_berkas(%L)', (select id from situs.kursus_berkas limit 1)));
select uji.coba('ani', 'bukan pengajar', 'select public.kursus_materi_hapus(1)');

-- quizzes
create function uji.butir() returns jsonb language sql as $$ select '[{"jenis":"pilihan","isi":"1+1","opsi":["1","2"],"kunci":"B","poin":2,"salah":-1,"bahas":"PEMBAHASAN"},{"jenis":"ganda","isi":"genap","opsi":["1","2","4"],"kunci":"BC","poin":2},
  {"jenis":"bs","isi":"benar?","kunci":"B"},{"jenis":"singkat","isi":"3x4","kunci":"KUNCI12","kanon":"12","poin":3},{"jenis":"uraian","isi":"Buktikan","poin":7}]'::jsonb $$;
grant execute on function uji.butir() to authenticated;
select uji.coba('ani', 'bukan pengajar', $$select public.kursus_tugas_simpan('aljabar', '{}')$$);
select uji.coba('guru', 'soal belum lengkap', $$select public.kursus_tugas_simpan('aljabar', '{"judul":"T","butir":[{"jenis":"pilihan","isi":"a","opsi":["1","2"],"kunci":"D"}]}')$$);
select uji.coba('guru', '', $$select public.kursus_tugas_simpan('aljabar', jsonb_build_object('judul', 'Kuis 1', 'menit', 60, 'tutup', situs_ms, 'butir', uji.butir())) from (select ((extract(epoch from now()) + 7200) * 1000)::bigint situs_ms) x$$);
select uji.coba('ani', 'tidak ada', $$select public.kursus_tugas_buka(2)$$); -- hidden (number 1 went with the refused one or the first try)
select uji.sama(uji.nilai('ani', $$select jsonb_array_length(public.kursus_ruang('aljabar') -> 'tugas')$$), '0', 'tugas tersembunyi');
select uji.coba('guru', '', format('select public.kursus_tugas_atur(%s, %L)', no, '{"tampil":true}')) from situs.kursus_tugas;
create view uji.t as select max(no) no from situs.kursus_tugas; grant select on uji.t to authenticated; grant usage on schema situs to authenticated;
create function uji.t() returns bigint language sql security definer as 'select max(no) from situs.kursus_tugas where kursus = ''aljabar'''; grant execute on function uji.t() to authenticated;
select uji.coba('budi', 'tidak ada', $$select public.kursus_tugas_buka(uji.t())$$);
select uji.coba('guru2', 'bukan pengajar', $$select public.kursus_tugas_guru(uji.t())$$);
select uji.coba('ani', 'bukan pengajar', $$select public.kursus_tugas_guru(uji.t())$$);
select uji.tanpa(uji.nilai('ani', $$select public.kursus_tugas_buka(uji.t())$$), 'Buktikan', 'soal sebelum mulai');
select uji.coba('ani', 'tutup', $$select public.kursus_jawab(uji.t(), '{}')$$);
select uji.coba('ani', '', $$select public.kursus_tugas_mulai(uji.t())$$);
select uji.tanpa(uji.nilai('ani', $$select public.kursus_tugas_buka(uji.t())$$), k, 'kunci saat mengerjakan') from unnest(array['KUNCI12', 'PEMBAHASAN', 'kanon', '"benar"']) k;
select uji.coba('guru', 'sudah dikerjakan', $$select public.kursus_tugas_simpan('aljabar', jsonb_build_object('no', uji.t(), 'judul', 'Kuis 1', 'menit', 60, 'butir', uji.butir() - 0))$$);
select uji.coba('ani', '', $$select public.kursus_jawab(uji.t(), '{"1":{"isi":"A"},"2":{"isi":"BC"},"3":{"isi":"B"},"4":{"isi":"12","kanon":"12"},"5":{"isi":"Bukti saya"},"99":{"isi":"x"}}')$$);
select uji.coba('guru', 'belum selesai', $$select public.kursus_nilai(uji.t(), uji.id('ani'), '{}')$$);
select uji.coba('ani', 'berkas', $$select public.kursus_foto_tambah(uji.t(), 5, 'QUJD')$$);
select uji.coba('ani', '', format($$select public.kursus_foto_tambah(uji.t(), 5, %L)$$, translate(encode('\xffd8ff'::bytea || convert_to(repeat('x', 200), 'UTF8'), 'base64'), E'\n', '')));
select uji.coba('ani', '', $$select public.kursus_jawab(uji.t(), '{}', true)$$);
select uji.coba('ani', 'tutup', $$select public.kursus_jawab(uji.t(), '{"1":{"isi":"B"}}')$$);
select uji.coba('guru', '', format('select public.kursus_berkas(%L)', (select id from situs.kursus_berkas where tugas is not null)));
select uji.coba('cadangan', 'tidak ada', format('select public.kursus_berkas(%L)', (select id from situs.kursus_berkas where tugas is not null)));
select uji.sama(uji.nilai('ani', $$select public.kursus_tugas_buka(uji.t()) ->> 'status'$$), 'dikoreksi', 'menunggu nilai');
select uji.coba('guru', 'uraian belum dinilai', $$select public.kursus_nilai(uji.t(), uji.id('ani'), '{"selesai":true}')$$);
select uji.coba('guru', 'nilai', $$select public.kursus_nilai(uji.t(), uji.id('ani'), '{"butir":[{"no":5,"nilai":8}]}')$$);
select uji.coba('guru', '', $$select public.kursus_nilai(uji.t(), uji.id('ani'), '{"butir":[{"no":5,"nilai":6,"catatan":"Rapi"}],"komentar":"Baik","selesai":true}')$$);
-- -1 + 2 + 1 + 3 + 6 of 15
select uji.sama(uji.nilai('ani', $$select public.kursus_tugas_buka(uji.t()) -> 'hasil'$$), '{"maks": 15, "nilai": 11}', 'nilai otomatis dan manual');
select uji.tanpa(uji.nilai('ani', $$select public.kursus_tugas_buka(uji.t())$$), 'KUNCI12', 'kunci sebelum tugas ditutup');
update situs.kursus_tugas set buka = now() - interval '2 days', tutup = now() - interval '1 minute' where no = uji.t();
select uji.sama(uji.nilai('ani', $$select public.kursus_tugas_buka(uji.t()) -> 'butir' -> 3 ->> 'kunci'$$), 'KUNCI12', 'kunci setelah ditutup');
select uji.coba('guru', '', $$select public.kursus_tugas_atur(uji.t(), '{"nilaiTampil":false}')$$);
select uji.sama(uji.nilai('ani', $$select public.kursus_tugas_buka(uji.t()) ->> 'hasil'$$), null, 'nilai disembunyikan');
select uji.tanpa(uji.nilai('ani', $$select public.kursus_tugas_buka(uji.t())$$), 'KUNCI12', 'kunci saat nilai disembunyikan');
select uji.coba('guru', 'bukan pengajar', $$select public.kursus_tugas_salin(uji.t(), 'geometri')$$);
select uji.coba('brian', '', $$select public.kursus_tugas_salin(uji.t(), 'geometri')$$);
select uji.sama((select count(*)::text from situs.kursus_butir b join situs.kursus_tugas t on t.no = b.tugas where t.kursus = 'geometri' and not t.tampil), '5', 'salinan tersembunyi');

-- reports
select uji.coba('guru', 'penilaian', $$select public.kursus_rapor_simpan('aljabar', jsonb_build_object('id', uji.id('ani'), 'periode', 'Sem 1', 'dari', '2020-01-01', 'hingga', '2099-01-01', 'terbit', true))$$);
select uji.coba('guru', '', $$select public.kursus_rapor_simpan('aljabar', jsonb_build_object('id', uji.id('ani'), 'periode', 'Sem 1', 'dari', '2020-01-01', 'hingga', '2099-01-01', 'isi', '{"paham":"3"}'::jsonb))$$);
create function uji.r() returns bigint language sql security definer as 'select max(no) from situs.kursus_rapor'; grant execute on function uji.r() to authenticated;
select uji.coba('ani', 'tidak ada', $$select public.kursus_rapor(uji.r())$$);
select uji.coba('guru2', 'bukan pengajar', $$select public.kursus_rapor_simpan('aljabar', jsonb_build_object('no', uji.r(), 'periode', 'x', 'dari', '2020-01-01', 'hingga', '2020-01-02'))$$);
select uji.coba('guru2', 'tidak ada', $$select public.kursus_rapor_simpan('geometri', jsonb_build_object('no', uji.r(), 'periode', 'x', 'dari', '2020-01-01', 'hingga', '2020-01-02'))$$);
select uji.coba('guru', '', $$select public.kursus_rapor_simpan('aljabar', jsonb_build_object('no', uji.r(), 'periode', 'Sem 1', 'dari', '2020-01-01', 'hingga', '2099-01-01', 'terbit', true, 'isi', '{"paham":"3","mandiri":"4","aktif":"2","tekun":"4"}'::jsonb))$$);
select uji.sama(uji.nilai('ani', $$select public.kursus_rapor(uji.r()) -> 'angka' -> 'hadir' ->> 'hadir'$$), '1', 'kehadiran di rapor');
select uji.coba('budi', 'tidak ada', $$select public.kursus_rapor(uji.r())$$);

-- tickets: the tutor never sees one about the class
select uji.coba('ani', '', $$select public.kursus_tiket_buat('{"jenis":"kelas","kursus":"aljabar","judul":"Keluhan","isi":"LAPORAN"}')$$);
select uji.coba('budi', 'tidak ada', $$select public.kursus_tiket_buat('{"jenis":"kelas","kursus":"aljabar","judul":"Keluhan","isi":"x"}')$$);
select uji.coba('ani', 'bukan pengajar', $$select public.kursus_tiket_buat('{"jenis":"pengganti","sesi":2,"judul":"x","isi":"x"}')$$);
select uji.tanpa(uji.nilai('guru', 'select public.kursus_tiket_saya()'), 'LAPORAN', 'keluhan murid di halaman pengajar');
select uji.coba('guru', 'tidak ada', $$select public.kursus_tiket_balas(101, '{"isi":"x"}')$$);
select uji.coba('brian', '', $$select public.kursus_tiket_balas(101, '{"isi":"Kami periksa"}')$$);
select uji.sama(uji.nilai('ani', $$select public.kursus_tiket_saya() -> 'tiket' -> 0 ->> 'status'$$), 'proses', 'status tiket');

-- fee
select uji.coba('guru', 'bukan pengelola', $$select public.kelola_kursus_bayar(uji.id('guru'), '[1]', true)$$);
select uji.coba('brian', '', $$select public.kelola_kursus_bayar(uji.id('guru'), '[1,2]', true)$$);
select uji.sama((select string_agg((dibayar is not null)::text, ',' order by no) from situs.kursus_sesi), 'true,false', 'hanya sesi pengajar itu yang ditandai');

-- the end of the period, and a tutor who is stopped
update situs.kursus_murid set sampai = situs.hari_ini() - 1 where id = uji.id('ani');
select uji.coba('ani', 'bukan anggota kelas', $$select public.kursus_ruang('aljabar')$$);
select uji.coba('ani', 'tidak ada', $$select public.kursus_tugas_buka(uji.t())$$);
select uji.coba('ani', '', $$select public.kursus_rapor(uji.r())$$);
select uji.coba('brian', '', $$select public.kelola_kursus_pengajar(uji.id('guru'), '{"status":"henti"}')$$);
select uji.coba('guru', 'bukan anggota kelas', $$select public.kursus_ruang('aljabar')$$);
select uji.coba('guru', '', $$select public.kursus_rekap('2027-01')$$);
select uji.coba('guru', 'sudah pengajar', $$select public.kursus_lamar('{"jenjang":["SMA"],"bidang":"Aljabar","pengalaman":"Mengajar olimpiade sejak lama sekali"}')$$);
select uji.coba('brian', 'kelas terpakai', $$select public.kelola_kursus_hapus('aljabar')$$);
select uji.coba('brian', '', $$select public.kelola_kursus()$$);
select uji.coba('brian', '', $$select public.kelola_kursus_honor('2026-12')$$);
delete from auth.users where id = uji.id('ani'); -- an account can always be deleted
\echo SEMUA LULUS
