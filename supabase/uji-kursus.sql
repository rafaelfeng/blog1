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

-- no table is open, and every function needs a login, except the list of classes and the page of one
select uji.coba('ani', '*', 'select * from situs.kursus');
select uji.coba('', '*', $$select public.kursus_saya()$$);
select uji.coba('', '*', $$select public.kelola_kursus()$$);
select uji.coba('ani', 'bukan pengelola', $$select public.kelola_kursus()$$);
select uji.coba('ani', 'bukan pengelola', $$select public.kelola_kursus_simpan('a-kelas', '{"baru":true,"nama":"x"}')$$);
select uji.coba('ani', '*', $$select situs.kontak_json(uji.id('budi'))$$);
select uji.sama(uji.nilai('orang', 'select public.kursus_daftar()'), '[]', 'daftar kosong');
select uji.sama(uji.nilai('', 'select public.kursus_daftar()'), '[]', 'daftar kosong untuk pengunjung');
select uji.coba('', 'tidak ada', $$select public.kursus_info('aljabar')$$);
select uji.coba('', 'permission denied for function kursus_ikut', $$select public.kursus_ikut('aljabar')$$);
do $$ declare n text; begin
  select string_agg(p.proname, ', ' order by p.proname) into n from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname ~ 'kursus' and has_function_privilege('anon', p.oid, 'execute');
  if n is distinct from 'kursus_daftar, kursus_info' then raise exception 'GAGAL terbuka untuk pengunjung: %', n; end if;
end $$;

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
select uji.sama(uji.nilai('orang', 'select jsonb_array_length(public.kursus_daftar())'), '1', 'kelas privat tidak ada di daftar');
select uji.tanpa(uji.nilai('orang', 'select public.kursus_daftar()'), 'rahasia', 'tautan kelas di daftar umum');
select uji.tanpa(uji.nilai('orang', 'select public.kursus_daftar()'), 'honor', 'honor di daftar umum');
-- a visitor sees the same class with its price, and nothing that belongs to its pupils or tutors
select uji.sama(uji.nilai('', 'select jsonb_build_array(d -> ''slug'', d -> ''harga'', d -> ''saya'') from (select public.kursus_daftar() -> 0 d) x'), '["aljabar", 300000, null]', 'daftar untuk pengunjung');
select uji.sama(uji.nilai('', 'select jsonb_array_length(public.kursus_daftar())'), '1', 'kelas privat tidak ada untuk pengunjung');
select uji.coba('', 'tidak ada', $$select public.kursus_info('geometri')$$);
select uji.tanpa(uji.nilai('', x), k, 'untuk pengunjung') from unnest(array['select public.kursus_daftar()', $$select public.kursus_info('aljabar')$$]) x, unnest(array['rahasia', 'honor', '@uji', '08129999', 'tempat']) k;
-- the pop-up and the place at the top: on for a new class, saved, over after its last day, kept when an older page saves
select uji.sama(uji.nilai('orang', 'select public.kursus_daftar() -> 0 -> ''promo'''), 'true', 'kelas baru boleh dipromosikan');
select uji.coba('brian', '', $$select public.kelola_kursus_simpan('aljabar', '{"nama":"Aljabar","jenis":"kelompok","jenjang":"SMA","harga":300000,"satuan":"bulan","kuota":1,"status":"buka","honor":100000,"tempat":"https://ruang.rahasia/1","sampul":3,"unggulan":true,"promo_teks":"Belajar ketaksamaan","promo_sampai":"2020-01-01"}')$$);
select uji.sama(uji.nilai('orang', 'select jsonb_build_array(d -> ''promo'', d -> ''unggulan'', d -> ''sampul'', d -> ''promo_teks'') from (select public.kursus_daftar() -> 0 as d) x'), '[false, true, 3, "Belajar ketaksamaan"]', 'promosi yang sudah lewat');
select uji.coba('brian', '', $$select public.kelola_kursus_simpan('aljabar', '{"nama":"Aljabar","jenis":"kelompok","jenjang":"SMA","harga":300000,"satuan":"bulan","kuota":1,"status":"buka","honor":100000,"tempat":"https://ruang.rahasia/1"}')$$);
select uji.sama(uji.nilai('orang', 'select public.kursus_daftar() -> 0 -> ''sampul'''), '3', 'halaman lama tidak menghapus sampul');
select uji.coba('brian', '', $$select public.kelola_kursus_simpan('aljabar', '{"nama":"Aljabar","jenis":"kelompok","jenjang":"SMA","harga":300000,"satuan":"bulan","kuota":1,"status":"buka","honor":100000,"tempat":"https://ruang.rahasia/1","unggulan":false,"promo_sampai":""}')$$);
select uji.sama(uji.nilai('orang', 'select public.kursus_daftar() -> 0 -> ''promo'''), 'true', 'tanpa hari terakhir promosi jalan terus');
select uji.coba('ani', 'tutup', $$select public.kursus_ikut('geometri')$$);
select uji.coba('guru', 'pengajar sendiri', $$select public.kursus_ikut('aljabar')$$);
-- a WhatsApp number is needed: from the form, or the one of the account
update situs.anggota set wa = '' where id = uji.id('ani');
select uji.coba('ani', 'wa', $$select public.kursus_ikut('aljabar')$$);
select uji.coba('ani', 'wa', format($$select public.kursus_ikut('aljabar', '{"wa":"%s"}')$$, x)) from unnest(array['0812', 'nomor saya 081299990000', '12345678901234567']) x;
select uji.sama((select count(*)::text from situs.kursus_murid), '0', 'tanpa nomor tidak terdaftar');
select uji.coba('ani', '', $$select public.kursus_ikut('aljabar', '{"wa":"+62 812-9999-0000"}')$$);
select uji.sama((select wa from situs.anggota where id = uji.id('ani')), '+62 812-9999-0000', 'nomor tersimpan di akun');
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
do $$ begin -- who stands in helps with questions, but private ones are for the tutors of the class
  perform uji.coba('ani', '', $q$select public.kursus_tanya_buat('aljabar', '{"judul":"HANYAGURU","isi":"x","pribadi":true}')$q$);
  perform uji.tanpa(uji.nilai('cadangan', $q$select public.kursus_tanya('aljabar')$q$), 'HANYAGURU', 'pertanyaan pribadi untuk pengganti');
  perform uji.coba('cadangan', 'tidak ada', format('select public.kursus_tanya_jawab(%s, %L)', (select no from situs.kursus_tanya where pribadi), '{"isi":"x"}'));
  perform uji.sama((position('HANYAGURU' in uji.nilai('guru', $q$select public.kursus_tanya('aljabar')$q$)) > 0)::text, 'true', 'pertanyaan pribadi untuk pengajar');
  delete from situs.kursus_tanya; delete from situs.kursus_kabar where jenis = 'tanya';
end $$;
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

-- ---- the course area of December 2026
-- syllabus and the public page
select uji.coba('ani', 'bukan pengajar', $$select public.kursus_silabus('aljabar', '{"bab":[]}')$$);
select uji.coba('guru', 'judul', $$select public.kursus_silabus('aljabar', '{"bab":[{"judul":" "}]}')$$);
select uji.coba('guru', '', $$select public.kursus_silabus('aljabar', '{"bab":[{"judul":"Vieta"},{"judul":"Polinomial","ket":"Akar"}]}')$$);
select uji.coba('guru2', 'bukan pengajar', format('select public.kursus_bab_beres(%s, true)', (select min(no) from situs.kursus_bab)));
select uji.coba('guru', '', format('select public.kursus_bab_beres(%s, true)', (select min(no) from situs.kursus_bab)));
select uji.coba('guru', '', format($$select public.kursus_silabus('aljabar', '{"bab":[{"judul":"Baru"},{"no":%s,"judul":"Vieta lanjut"}]}')$$, (select min(no) from situs.kursus_bab)));
select uji.sama((select string_agg(judul || (selesai is not null), ',' order by urutan) from situs.kursus_bab), 'Barufalse,Vieta lanjuttrue', 'silabus diganti');
select uji.sama(uji.nilai('orang', $$select jsonb_array_length(public.kursus_info('aljabar') -> 'bab')$$), '2', 'silabus di halaman umum');
select uji.tanpa(uji.nilai('orang', $$select public.kursus_info('aljabar')$$), k, 'halaman umum kelas') from unnest(array['rahasia', 'honor', 'Ani', 'catatan']) k;
select uji.coba('orang', 'tidak ada', $$select public.kursus_info('geometri')$$);

-- absence, homework, feedback
select uji.coba('guru', '', format($$select public.kursus_sesi_simpan('aljabar', '{"judul":"Nanti","menit":90,"mulai":[%s]}')$$, (extract(epoch from now() + interval '2 days') * 1000)::bigint));
create function uji.s() returns bigint language sql security definer as 'select max(no) from situs.kursus_sesi where kursus = ''aljabar'''; grant execute on function uji.s() to authenticated;
select uji.coba('budi', 'tidak ada', $$select public.kursus_izin(uji.s(), '{"alasan":"Sakit"}')$$);
select uji.coba('ani', 'sudah mulai', $$select public.kursus_izin(1, '{"alasan":"Sakit"}')$$);
select uji.coba('ani', '', $$select public.kursus_izin(uji.s(), '{"alasan":"Lomba sekolah"}')$$);
select uji.sama((select count(*)::text from situs.kursus_kabar where id = uji.id('guru') and jenis = 'izin'), '1', 'pengajar tahu ada izin');
select uji.coba('ani', '', 'select public.kursus_pr_beres(1, true)');
select uji.coba('ani', 'tidak ada', 'select public.kursus_pr_beres(uji.s(), true)');
select uji.coba('ani', 'umpan', $$select public.kursus_umpan(1, '{"nilai":9}')$$);
select uji.coba('ani', '', $$select public.kursus_umpan(1, '{"nilai":4,"isi":"UMPANKU"}')$$);
select uji.tanpa(uji.nilai('guru', $$select public.kursus_ruang('aljabar')$$), 'UMPANKU', 'umpan balik di halaman pengajar');
select uji.coba('guru', '', $$select public.kursus_catatan('aljabar', uji.id('ani'), '{"isi":"CATATANGURU"}')$$);
select uji.tanpa(uji.nilai('ani', $$select public.kursus_ruang('aljabar')::text || public.kursus_saya()::text$$), 'CATATANGURU', 'catatan pengajar di halaman murid');
select uji.coba('ani', 'bukan pengajar', $$select public.kursus_buku_nilai('aljabar')$$);
select uji.sama(uji.nilai('guru', $$select jsonb_array_length(public.kursus_buku_nilai('aljabar') -> 'murid')$$), '1', 'buku nilai');
select uji.coba('ani', 'bukan pengajar', 'select public.kursus_ingatkan(uji.t())');
update situs.kursus_tugas set tutup = null where no = uji.t();
select uji.sama(uji.nilai('guru', 'select public.kursus_ingatkan(uji.t())'), '0', 'yang sudah mengumpulkan tidak diingatkan');

-- questions
update situs.kursus set kuota = 5 where slug = 'aljabar';
select uji.coba('brian', '', format($$select public.kelola_kursus_murid('aljabar', '{"id":"%s","status":"aktif","bayar":300000,"judul":"Januari"}')$$, uji.id('budi')));
select uji.coba('orang', 'bukan anggota kelas', $$select public.kursus_tanya('aljabar')$$);
select uji.coba('ani', '', format($$select public.kursus_tanya_buat('aljabar', '{"judul":"RAHASIAKU","isi":"x","pribadi":true,"foto":"%s"}')$$, translate(encode('\xffd8ff'::bytea || convert_to(repeat('y', 200), 'UTF8'), 'base64'), E'\n', '')));
select uji.coba('ani', '', $$select public.kursus_tanya_buat('aljabar', '{"judul":"Kenapa n ganjil?"}')$$);
select uji.tanpa(uji.nilai('budi', $$select public.kursus_tanya('aljabar')$$), k, 'pertanyaan orang lain') from unnest(array['RAHASIAKU', 'Ani Uji']) k;
select uji.sama(uji.nilai('budi', $$select public.kursus_tanya('aljabar') -> 0 ->> 'nama'$$), 'Ani U.', 'nama pendek teman sekelas');
select uji.coba('budi', 'tidak ada', format('select public.kursus_tanya_jawab(%s, %L)', (select no from situs.kursus_tanya where pribadi), '{"isi":"x"}'));
select uji.coba('budi', 'tidak ada', format('select public.kursus_berkas(%L)', (select berkas from situs.kursus_tanya where pribadi)));
select uji.coba('guru', '', format('select public.kursus_berkas(%L)', (select berkas from situs.kursus_tanya where pribadi)));
select uji.coba('budi', '', format('select public.kursus_tanya_jawab(%s, %L)', (select no from situs.kursus_tanya where not pribadi), '{"isi":"Karena paritas"}'));
select uji.sama(jsonb_array_length(uji.nilai('guru', 'select public.kursus_saya()')::jsonb -> 'tanya')::text, '2', 'pertanyaan yang belum dijawab pengajar');
select uji.coba('guru', '', format('select public.kursus_tanya_jawab(%s, %L)', no, '{"isi":"Lihat bab 1"}')) from situs.kursus_tanya;
select uji.sama(jsonb_array_length(uji.nilai('guru', 'select public.kursus_saya()')::jsonb -> 'tanya')::text, '0', 'semua sudah dijawab');
select uji.coba('budi', 'tidak ada', format('select public.kursus_tanya_atur(%s, %L)', (select no from situs.kursus_tanya where not pribadi), '{"hapus":true}'));
select uji.coba('ani', '', format('select public.kursus_tanya_atur(%s, %L)', (select no from situs.kursus_tanya where pribadi), '{"hapus":true}'));
select uji.sama((select count(*)::text from situs.kursus_berkas where jenis = 'tanya'), '0', 'foto pertanyaan ikut terhapus');

-- invoices
select uji.sama((select status || jumlah from situs.kursus_tagihan where id = uji.id('budi')), 'lunas300000', 'pembayaran saat diterima');
select uji.coba('guru', 'bukan pengelola', $$select public.kelola_kursus_tagih('aljabar', '{}')$$);
update situs.kursus_murid set sampai = situs.hari_ini() + 3 where id = uji.id('ani');
select uji.coba('brian', '', format($$select public.kelola_kursus_tagih('aljabar', '{"judul":"Februari","jumlah":300000,"tenggat":"2099-01-05","hingga":"2099-02-01","murid":["%s"]}')$$, uji.id('ani')));
create function uji.g() returns bigint language sql security definer as 'select max(no) from situs.kursus_tagihan where id = uji.id(''ani'')'; grant execute on function uji.g() to authenticated;
select uji.coba('budi', 'tidak ada', format('select public.kursus_bukti(uji.g(), %L)', 'x'));
select uji.coba('ani', '', format('select public.kursus_bukti(uji.g(), %L)', translate(encode('\xffd8ff'::bytea || convert_to(repeat('z', 200), 'UTF8'), 'base64'), E'\n', '')));
select uji.coba(e, 'tidak ada', format('select public.kursus_berkas(%L)', (select bukti from situs.kursus_tagihan where bukti is not null))) from unnest(array['budi', 'guru']) e;
select uji.coba(e, '', format('select public.kursus_berkas(%L)', (select bukti from situs.kursus_tagihan where bukti is not null))) from unnest(array['ani', 'brian']) e;
select uji.coba('ani', '*', $$select public.kelola_kursus_tagihan(uji.g(), '{"status":"lunas"}')$$);
select uji.coba('brian', '', $$select public.kelola_kursus_tagihan(uji.g(), '{"status":"lunas"}')$$);
select uji.sama((select sampai::text from situs.kursus_murid where id = uji.id('ani')), '2099-02-01', 'masa kelas diperpanjang');
select uji.coba('ani', 'sudah lunas', format('select public.kursus_bukti(uji.g(), %L)', 'x'));

-- parents: only with the code of the child, and only to read
select uji.sama(uji.nilai('orang', $$select jsonb_array_length(public.kursus_keluarga() -> 'anak')$$), '0', 'belum ada anak');
select uji.coba('orang', 'kode wali', $$select public.kursus_wali_pasang('AAAAAAAA')$$);
select uji.nilai('ani', 'select public.kursus_wali_kode()') is not null as kode \gset
select uji.coba('ani', 'kode wali', format('select public.kursus_wali_pasang(%L)', (select sandi from situs.kursus_wali_kode)));
select uji.sama((select (sandi ~ '^[A-HJ-NP-Z2-9]{8}$')::text from situs.kursus_wali_kode), 'true', 'bentuk kode');
select uji.coba('orang', '', format('select public.kursus_wali_pasang(%L)', (select lower(left(sandi, 4)) || '-' || right(sandi, 4) from situs.kursus_wali_kode)));
select uji.sama(uji.nilai('orang', $$select public.kursus_keluarga() -> 'anak' -> 0 ->> 'nama'$$), 'Ani Uji', 'orang tua melihat anaknya');
select uji.tanpa(uji.nilai('orang', 'select public.kursus_keluarga()'), k, 'halaman orang tua') from unnest(array['ruang.rahasia', 'Budi', 'CATATANGURU', 'UMPANKU', 'honor']) k;
select uji.coba('orang', '', 'select public.kursus_rapor(uji.r())');
select uji.coba('orang', '', format('select public.kursus_berkas(%L)', (select bukti from situs.kursus_tagihan where bukti is not null)));
select uji.coba('orang', 'bukan anggota kelas', $$select public.kursus_ruang('aljabar')$$);
select uji.coba('orang', '', $$select public.kursus_izin(uji.s(), jsonb_build_object('id', uji.id('ani'), 'alasan', 'Acara keluarga'))$$);
select uji.coba('orang', 'tidak ada', $$select public.kursus_izin(uji.s(), jsonb_build_object('id', uji.id('budi'), 'alasan', 'x'))$$);
select uji.coba('budi', 'tidak ada', $$select public.kursus_wali_lepas(uji.id('ani'))$$);

-- notices, copy of a class, calendar
delete from situs.kursus_kabar where jenis = 'batal';
select uji.coba('guru', '', format($$select public.kursus_sesi_batal(%s, 'Banjir')$$, uji.s()));
select uji.sama((select count(*)::text from situs.kursus_kabar where jenis = 'batal' and id in (uji.id('ani'), uji.id('budi'), uji.id('orang'), uji.id('guru'))), '3', 'kabar sesi batal, tidak untuk yang membatalkan');
do $$ declare s bigint; j text; begin -- planned again, moved, given to another tutor and back, removed: everyone concerned is told
  delete from situs.kursus_kabar where jenis = 'jadwal';
  insert into situs.kursus_sesi (kursus, judul, mulai, menit) values ('aljabar', 'Kabar', now() + interval '5 days', 90) returning no into s;
  perform uji.coba('brian', '', format('select public.kelola_kursus_ganti(%s, uji.id(%L))', s, 'cadangan'));
  perform uji.coba('guru', '', format('select public.kursus_sesi_batal(%s, %L)', s, 'Banjir'));
  foreach j in array array['jadi diadakan', 'pindah ke', 'dihapus dari jadwal'] loop
    perform uji.coba('guru', '', case j when 'jadi diadakan' then format('select public.kursus_sesi_batal(%s, %L, false)', s, '')
      when 'pindah ke' then format('select public.kursus_sesi_simpan(%L, %L)', 'aljabar', jsonb_build_object('no', s, 'judul', 'Kabar', 'menit', 90, 'mulai', jsonb_build_array(situs.ms(now() + interval '6 days'))))
      else format('select public.kursus_sesi_hapus(%s)', s) end);
    perform uji.sama((select string_agg(split_part(u.email, '@', 1), ',' order by u.email) from situs.kursus_kabar k join auth.users u on u.id = k.id where k.judul like '%' || j || '%'), 'ani,budi,cadangan,orang', 'kabar sesi ' || j);
  end loop;
  insert into situs.kursus_sesi (kursus, judul, mulai, menit, pengajar, ganti) values ('aljabar', 'Kabar', now() + interval '5 days', 90, uji.id('cadangan'), true) returning no into s;
  perform uji.coba('brian', '', format('select public.kelola_kursus_ganti(%s, null)', s));
  perform uji.sama(uji.nilai('cadangan', $q$select left(public.kursus_kabar() -> 0 ->> 'judul', 21)$q$), 'Kamu tidak jadi mengg', 'pengganti tahu batal');
  delete from situs.kursus_sesi where no = s;
end $$;
select uji.sama(uji.nilai('orang', $$select public.kursus_kabar() -> 0 ->> 'jenis'$$), 'batal', 'kabar terbaru');
select uji.coba('orang', '', 'select public.kursus_kabar_baca(999999)');
select uji.sama(uji.nilai('orang', $$select public.kursus_peran() ->> 'kabar'$$), '0', 'kabar terbaca');
select uji.sama((select (count(*) > 0)::text from situs.kursus_kabar where dibaca is null and id = uji.id('ani')), 'true', 'kabar orang lain tetap baru');
select uji.coba('guru', 'bukan pengelola', $$select public.kelola_kursus_kabari('{"kepada":"murid","judul":"x"}')$$);
select uji.sama(uji.nilai('brian', $$select public.kelola_kursus_kabari('{"kepada":"murid","judul":"Libur","isi":"Pekan depan"}')$$), '2', 'pengumuman untuk semua murid');
select uji.coba('guru', 'bukan pengelola', $$select public.kelola_kursus_salin('aljabar', '{"kode":"aljabar-2","nama":"Aljabar 2"}')$$);
select uji.coba('brian', '', $$select public.kelola_kursus_salin('aljabar', '{"kode":"aljabar-2","nama":"Aljabar 2"}')$$);
select uji.sama((select c.status || (select count(*) from situs.kursus_bab where kursus = 'aljabar-2') || (select count(*) from situs.kursus_murid where kursus = 'aljabar-2') || (select bool_or(tampil) from situs.kursus_tugas where kursus = 'aljabar-2') from situs.kursus c where slug = 'aljabar-2'), 'draf20false', 'salinan kelas');
select uji.coba('ani', 'bukan pengelola', $$select public.kelola_kursus_jadwal('2027-01')$$);
select uji.coba('brian', '', $$select public.kelola_kursus_jadwal('2027-01')$$);
select uji.coba('ani', '', $$select public.kursus_wali_lepas(uji.id('orang'))$$);
select uji.coba('orang', 'tidak ada', 'select public.kursus_rapor(uji.r())');

-- the end of the period, and a tutor who is stopped
update situs.kursus_murid set sampai = situs.hari_ini() - 1 where id = uji.id('ani');
select uji.coba('ani', 'bukan anggota kelas', $$select public.kursus_ruang('aljabar')$$);
select uji.coba('ani', 'tidak ada', $$select public.kursus_tugas_buka(uji.t())$$);
select uji.coba('ani', '', $$select public.kursus_rapor(uji.r())$$);
select uji.coba('brian', '', $$select public.kelola_kursus_pengajar(uji.id('guru'), '{"status":"henti"}')$$);
select uji.coba('guru', 'bukan anggota kelas', $$select public.kursus_ruang('aljabar')$$);
select uji.coba('guru', '', $$select public.kursus_rekap('2027-01')$$);
-- the application of a tutor: grouped answers, who reads them, and the way to a decision
create function uji.lamar(l text) returns text language sql as $f$ select format($$select public.kursus_lamar('{"jenjang":["SMP"],"bidang":"Geometri","pengalaman":"Membimbing klub matematika di sekolah","lamaran":%s}')$$, l) $f$;
create function uji.isi(x jsonb default '{}') returns text language sql as $f$ select ('{"alasan":"RAHASIA ingin membimbing murid daerah","bawaan":"Modul geometri dua belas pertemuan","status":"Mahasiswa","lama":"Belum pernah","jam":"4 sampai 6 jam","wa":"0812 0000 111","kelas":"aljabar","alat":["Modul sendiri","palsu"],"admin":true}'::jsonb || x)::text $f$;
grant execute on all functions in schema uji to anon, authenticated;
select uji.coba('', '*', uji.lamar(uji.isi()));
select uji.coba('budi', 'lamaran', uji.lamar(uji.isi(x))) from unnest(array['{"alasan":"pendek"}', '{"bawaan":""}', '{"status":"Raja"}', '{"lama":""}', '{"jam":null}', '{"wa":"12"}']::jsonb[]) x;
select uji.coba('budi', 'tautan', uji.lamar(uji.isi('{"tautan":"javascript:alert(1)"}')));
select uji.coba('budi', '', uji.lamar(uji.isi()));
select uji.sama(uji.nilai('budi', $$select public.kursus_peran() ->> 'pelamar'$$), 'true', 'pelamar');
select uji.sama(uji.nilai('budi', $$select public.kursus_saya() #> '{pengajar,lamaran,alat}'$$), '["Modul sendiri"]', 'pilihan di luar daftar dibuang');
select uji.tanpa(uji.nilai('budi', $$select public.kursus_saya() #> '{pengajar,lamaran}'$$), 'admin', 'kunci asing');
select uji.tanpa(uji.nilai(e, $$select public.kursus_daftar()::text || public.kursus_saya()::text$$), 'RAHASIA', 'lamaran dibaca ' || e) from unnest(array['orang', 'guru', 'ani']) e;
select uji.coba('orang', 'bukan pengelola', $$select public.kelola_kursus_lamaran_baca(uji.id('budi'))$$);
select uji.coba('brian', '', $$select public.kelola_kursus_lamaran_baca(uji.id('budi'))$$);
select uji.sama(uji.nilai('budi', $$select (public.kursus_saya() #>> '{pengajar,dibaca}') is not null$$), 'true', 'terlihat sudah dibuka');
select uji.coba('budi', '', $$select public.kursus_lamar('{"jenjang":["SMP"],"bidang":"Geometri","pengalaman":"Membimbing klub matematika di sekolah"}')$$); -- a page from before the new questions
select uji.sama(uji.nilai('budi', $$select public.kursus_saya() #>> '{pengajar,lamaran,jam}'$$), '4 sampai 6 jam', 'halaman lama tidak menghapus jawaban');
select uji.sama(uji.nilai('budi', $$select public.kursus_saya() #>> '{pengajar,dibaca}'$$), null, 'perubahan perlu dibaca lagi');
select uji.coba('budi', 'bukan pengajar', $$select public.kursus_profil('{}')$$);
select uji.coba('brian', '', $$select public.kelola_kursus_pengajar(uji.id('budi'), '{"status":"ditolak","catatan":"Lengkapi contoh materi"}')$$);
select uji.sama(uji.nilai('budi', $$select public.kursus_peran() ->> 'pelamar'$$), 'false', 'bukan pelamar lagi');
select uji.sama(uji.nilai('budi', $$select public.kursus_kabar() -> 0 ->> 'judul'$$), 'Lamaran pengajarmu belum diterima', 'kabar penolakan');
select uji.coba('budi', '', uji.lamar(uji.isi()));
select uji.coba('brian', '', $$select public.kelola_kursus_pengajar(uji.id('budi'), '{"status":"aktif"}')$$);
select uji.sama(uji.nilai('budi', $$select public.kursus_kabar() -> 0 ->> 'judul'$$), 'Kamu diterima sebagai pengajar', 'kabar diterima');
select uji.coba('brian', '', $$select public.kelola_kursus_pengajar(uji.id('budi'), '{"status":"henti"}')$$);

-- one account for one mailbox
create function uji.baru(e text, harap text) returns void language plpgsql as $$
declare g text := '';
begin
  begin insert into auth.users (email) values (e); exception when others then g := sqlerrm; end;
  if g <> harap then raise exception 'GAGAL email %: "%" harus "%"', e, g, harap; end if;
end $$;
select uji.baru('Rina.Putri@gmail.com', '');
select uji.baru(e, 'surel dipakai') from unnest(array['rina.putri@gmail.com', 'RINAPUTRI@gmail.com', 'rinaputri+2@googlemail.com', ' r.i.n.aputri@GMAIL.com']) e;
select uji.baru(e, '') from unnest(array['rina.putri@sekolah.sch.id', 'rinaputri@sekolah.sch.id', 'rinaputri+a@sekolah.sch.id', 'rinaputri2@gmail.com']) e;
insert into auth.users (email) values (null), (null); -- accounts without an address
do $$ begin
  begin update auth.users set email = 'rina.putri+x@gmail.com' where email = 'rinaputri2@gmail.com'; raise exception 'GAGAL ganti email ke milik orang lain'; exception when sqlstate 'PT409' then null; end;
  update auth.users set email = 'Rina.Putri2@gmail.com' where email = 'rinaputri2@gmail.com';
end $$;
-- accounts from before the rule stay as they are and are shown to the manager
alter table auth.users disable trigger user;
insert into auth.users (id, email) values ('00000000-0000-4000-8000-0000000000aa', 'rinaputri+lama@gmail.com');
alter table auth.users enable trigger user;
insert into situs.anggota (id, nama) values ('00000000-0000-4000-8000-0000000000aa', 'Rina lama');
update auth.users set updated_at = now(), email = email where email = 'rinaputri+lama@gmail.com';
select uji.sama(uji.nilai('brian', $$select jsonb_array_length(public.kelola_anggota() -> 'kembar') || ' ' || jsonb_array_length(public.kelola_anggota() #> '{kembar,0}')$$), '1 2', 'akun kembar');

select uji.coba('guru', 'sudah pengajar', $$select public.kursus_lamar('{"jenjang":["SMA"],"bidang":"Aljabar","pengalaman":"Mengajar olimpiade sejak lama sekali"}')$$);
select uji.coba('brian', 'kelas terpakai', $$select public.kelola_kursus_hapus('aljabar')$$);
select uji.coba('brian', '', $$select public.kelola_kursus()$$);
select uji.coba('brian', '', $$select public.kelola_kursus_honor('2026-12')$$);
delete from auth.users where id = uji.id('ani'); -- an account can always be deleted
\echo SEMUA LULUS
