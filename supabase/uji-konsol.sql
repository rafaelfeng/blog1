-- Test of the access rules of the console (docs/konsol.md). Never run it on the real project. It needs
-- an empty local Postgres 15 or newer:
--   createdb uji && psql -d uji -v ON_ERROR_STOP=1 -f supabase/uji-konsol.sql
-- It loads the files twice and ends with "SEMUA LULUS", or stops at the first thing that is wrong.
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
\ir konsol.sql
\ir diskusi.sql
\ir skema.sql
\ir kursus.sql
\ir konsol.sql

create schema uji;
grant usage on schema uji to anon, authenticated;
create function uji.id(e text) returns uuid language sql security definer as $$ select id from auth.users where email = e || '@uji' $$;
create function uji.sesi(j text) returns bigint language sql security definer as $$ select no from situs.kursus_sesi where judul = j $$;
-- runs a statement as a member ('' = a visitor) and expects this error ('' = it must work, '*' = any error)
create function uji.coba(e text, harap text, perintah text) returns void language plpgsql as $$
declare g text := '';
begin
  perform set_config('uji.siapa', coalesce(uji.id(e)::text, ''), false);
  begin
    execute case when e = '' then 'set local role anon' else 'set local role authenticated' end;
    execute perintah;
  exception when others then g := sqlerrm;
  end;
  reset role;
  if g <> harap and not (harap = '*' and g <> '') then raise exception E'GAGAL sebagai "%": %\n  harus: "%"\n  ternyata: "%"', e, perintah, harap, g; end if;
end $$;
create function uji.sama(a text, b text, n text) returns void language plpgsql as $$ begin if a is distinct from b then raise exception 'GAGAL %: harus "%", ternyata "%"', n, b, a; end if; end $$;
create function uji.nilai(e text, perintah text) returns text language plpgsql as $$ declare t text; begin perform set_config('uji.siapa', uji.id(e)::text, false); execute perintah into t; return t; end $$;

insert into auth.users (email, raw_user_meta_data) select e || '@uji', jsonb_build_object('nama', initcap(e) || ' Uji') from unnest(array['brian', 'guru', 'ganti', 'lain', 'ani']) e;
insert into situs.pengelola values (uji.id('brian'));
insert into situs.pengajar (id, status) select uji.id(e), 'aktif' from unnest(array['guru', 'ganti', 'lain']) e;
insert into situs.kursus (slug, nama, status, honor) values ('aljabar', 'Aljabar', 'jalan', 100000);
insert into situs.kursus_pengajar values ('aljabar', uji.id('guru'));
insert into situs.kursus_murid (kursus, id, status) values ('aljabar', uji.id('ani'), 'aktif');
insert into situs.kursus_sesi (kursus, judul, mulai, menit) values ('aljabar', 'kini', now() - interval '10 minutes', 90), ('aljabar', 'nanti', now() + interval '3 hours', 90), ('aljabar', 'lewat', now() - interval '2 days', 90);
insert into situs.kursus_sesi (kursus, judul, mulai, menit, pengajar, ganti) values ('aljabar', 'digantikan', now(), 90, uji.id('ganti'), true);

-- only managers open the console, whatever is called
do $$ declare q text; e text; begin
  foreach q in array array['kelola_konsol()', 'kelola_konsol_tepat(current_date - 7, current_date)', 'kelola_konsol_jurnal(current_date - 7, current_date)', 'kelola_konsol_materi(current_date - 7, current_date)', 'kelola_konsol_statistik(6)',
    'kelola_konsol_jejak()', $q$kelola_konsol_cari('ani')$q$, $q$kelola_konsol_tinjau(1, '{"status":"disetujui"}')$q$, $q$kelola_konsol_setujui('[1]')$q$, $q$kelola_konsol_ingatkan(1, '["jurnal"]')$q$, 'kelola_konsol_masuk(1, null)', $q$kelola_konsol_aturan('{}')$q$] loop
    foreach e in array array['guru', 'ani'] loop perform uji.coba(e, 'bukan pengelola', 'select public.' || q); end loop;
    perform uji.coba('', '*', 'select public.' || q);
  end loop;
end $$;
select uji.coba('ani', '*', 'select * from situs.konsol_jejak');
select uji.coba('guru', '*', 'select * from situs.konsol_tinjau');

-- the start of a session
select uji.coba('ani', 'bukan pengajar', $$select public.kursus_masuk(uji.sesi('kini'))$$);
select uji.coba('lain', 'bukan pengajar', $$select public.kursus_masuk(uji.sesi('kini'))$$);
select uji.coba('brian', 'bukan pengajar', $$select public.kursus_masuk(uji.sesi('kini'))$$);
select uji.coba('guru', 'belum mulai', $$select public.kursus_masuk(uji.sesi('nanti'))$$);
select uji.coba('guru', 'tutup', $$select public.kursus_masuk(uji.sesi('lewat'))$$);
select uji.coba('guru', 'bukan pengajar', $$select public.kursus_masuk(uji.sesi('digantikan'))$$);
select uji.coba('ganti', '', $$select public.kursus_masuk(uji.sesi('digantikan'))$$);
select uji.coba('guru', '', $$select public.kursus_masuk(uji.sesi('kini'))$$);
update situs.kursus_masuk set waktu = waktu - interval '1 minute';
select uji.coba('guru', '', $$select public.kursus_masuk(uji.sesi('kini'))$$);
select uji.sama((select (waktu < now() - interval '50 seconds')::text from situs.kursus_masuk where sesi = uji.sesi('kini')), 'true', 'yang pertama dihitung');
select uji.coba('ani', 'bukan pengajar', 'select public.kursus_pantau()');
select uji.sama(uji.nilai('guru', $$select jsonb_array_length(public.kursus_pantau() -> 'sesi')$$), '3', 'sesi sendiri saja');
select uji.coba('brian', 'waktu', $$select public.kelola_konsol_masuk(uji.sesi('lewat'), (extract(epoch from now()) * 1000)::bigint)$$);

-- materials know who shared them; the logbook, its review and the change after it
select uji.coba('guru', '', $$select public.kursus_materi_simpan('aljabar', jsonb_build_object('sesi', uji.sesi('lewat'), 'judul', 'Catatan', 'tautan', 'https://drive.google.com/file/d/abc/view'))$$);
select uji.sama((select oleh::text from situs.kursus_materi), uji.id('guru')::text, 'pengunggah');
select uji.coba('brian', 'tidak ada', $$select public.kelola_konsol_tinjau(uji.sesi('lewat'), '{"status":"disetujui"}')$$);
select uji.coba('brian', '', $$select public.kelola_konsol_ingatkan(uji.sesi('lewat'), '["jurnal", "rekaman"]')$$);
select uji.coba('brian', 'baru saja diingatkan', $$select public.kelola_konsol_ingatkan(uji.sesi('lewat'), '["jurnal"]')$$);
select uji.sama((select judul from situs.kursus_kabar where id = uji.id('guru') order by no desc limit 1), 'Mohon lengkapi jurnal, rekaman: lewat', 'pengingat');
select uji.coba('guru', '', $$select public.kursus_jurnal(uji.sesi('lewat'), jsonb_build_object('ringkas', 'Faktorisasi', 'hadir', jsonb_build_array(jsonb_build_object('id', uji.id('ani'), 's', 'hadir'))))$$);
select uji.sama((select direkam::text from situs.kursus_sesi where judul = 'lewat'), null, 'tanpa rekaman');
select uji.coba('brian', 'isi', $$select public.kelola_konsol_tinjau(uji.sesi('lewat'), '{"status":"perbaiki"}')$$);
select uji.coba('brian', '', $$select public.kelola_konsol_tinjau(uji.sesi('lewat'), '{"status":"perbaiki","catatan":"Tulis pekerjaan rumahnya"}')$$);
select uji.sama(uji.nilai('brian', $$select public.kelola_konsol_setujui(jsonb_build_array(uji.sesi('lewat')))$$), '0', 'yang dikembalikan tidak ikut disetujui');
select uji.coba('guru', '', $$select public.kursus_jurnal(uji.sesi('lewat'), '{"ringkas":"Faktorisasi","pr":"Nomor 1","rekaman":"https://drive.google.com/file/d/r/view"}')$$);
select uji.sama((select t.status || (s.direkam is not null) from situs.konsol_tinjau t join situs.kursus_sesi s on s.no = t.sesi), 'diperbaruitrue', 'jurnal berubah');
select uji.sama(uji.nilai('brian', $$select public.kelola_konsol_setujui(jsonb_build_array(uji.sesi('lewat'), uji.sesi('kini')))$$), '1', 'hanya jurnal yang terisi');
select uji.sama(uji.nilai('brian', $$select x -> 'materi' ->> 'drive' || (x ->> 'hadir') || (x -> 'tinjau' ->> 'status') from jsonb_array_elements(public.kelola_konsol_tepat((now() at time zone 'Asia/Jakarta')::date - 3, (now() at time zone 'Asia/Jakarta')::date)) x where x ->> 'judul' = 'lewat'$$), '11disetujui', 'pantauan');
select uji.sama(uji.nilai('brian', $$select x ->> 'materi' from jsonb_array_elements(public.kelola_konsol_tepat((now() at time zone 'Asia/Jakarta')::date - 1, (now() at time zone 'Asia/Jakarta')::date)) x where x ->> 'judul' = 'kini'$$), '{"drive": 0, "jumlah": 0, "tunggu": 0, "pertama": null}', 'tanpa materi');
-- with supabase/alat-kursus.sql: material that waits for a yes was handed in too
do $$ begin
  if to_regclass('situs.kursus_tinjau') is null then
    create table situs.kursus_tinjau (sesi bigint, jenis text, status text, dibuat timestamptz);
    insert into situs.kursus_tinjau values (uji.sesi('kini'), 'materi', 'menunggu', now()), (uji.sesi('kini'), 'materi', 'revisi', now() - interval '1 day');
    perform uji.sama(uji.nilai('brian', $q$select (x -> 'materi' ->> 'tunggu') || ((x -> 'materi' ->> 'pertama')::bigint > extract(epoch from now() - interval '1 hour') * 1000) from jsonb_array_elements(public.kelola_konsol_tepat((now() at time zone 'Asia/Jakarta')::date - 1, (now() at time zone 'Asia/Jakarta')::date)) x where x ->> 'judul' = 'kini'$q$), '1true', 'materi menunggu persetujuan');
    drop table situs.kursus_tinjau;
  end if;
end $$;
select uji.coba('brian', 'waktu', $$select public.kelola_konsol_tepat('2026-01-01', '2028-01-01')$$);

-- the record: managers only, with the old and the new value, and never in the way of the change
select uji.coba('brian', '', $$select public.kelola_kursus_pengajar(uji.id('lain'), '{"status":"henti"}')$$);
select uji.sama((select orang || ubah::text from situs.konsol_jejak where tabel = 'pengajar'), 'Lain Uji{"status": ["aktif", "henti"]}', 'jejak');
select uji.sama((select count(*)::text from situs.konsol_jejak where oleh is distinct from uji.id('brian')), '0', 'hanya pengelola');
select uji.sama((select count(*)::text from situs.konsol_jejak where tabel = 'konsol_tinjau' and aksi = 'buat'), '1', 'jejak tinjauan');
select uji.coba('brian', 'aturan', $$select public.kelola_konsol_aturan('{"masuk":999,"materi":0,"jurnal":24,"rekaman":48}')$$);
select uji.coba('brian', '', $$select public.kelola_konsol_aturan('{"masuk":10,"materi":2,"jurnal":12,"rekaman":24,"wajib_rekaman":false}')$$);
select uji.sama((select nilai ->> 'masuk' || (nilai ->> 'wajib_rekaman') || (nilai ? 'sejak') from situs.pengaturan where kunci = 'konsol'), '10falsetrue', 'aturan');

-- figures and search
select uji.coba('brian', '', 'select public.kelola_konsol()');
select uji.sama(uji.nilai('brian', $$select jsonb_array_length(public.kelola_konsol_statistik(12) -> 'bulan')$$), '12', 'dua belas bulan');
select uji.sama(uji.nilai('brian', $$select (public.kelola_konsol_statistik(3) -> 'pengajar' -> 0) ->> 'sesi'$$), '1', 'sesi per pengajar');
select uji.sama(uji.nilai('brian', $$select public.kelola_konsol_cari('ani') -> 'orang' -> 0 ->> 'nama'$$), 'Ani Uji', 'cari');
select uji.sama(uji.nilai('brian', $$select public.kelola_konsol_materi((now() at time zone 'Asia/Jakarta')::date - 1, (now() at time zone 'Asia/Jakarta')::date) -> 'materi' -> 0 ->> 'oleh'$$), 'Guru Uji', 'materi');
delete from auth.users where id in (uji.id('guru'), uji.id('brian')); -- an account can always be deleted
\echo SEMUA LULUS
