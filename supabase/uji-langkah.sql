-- Test of who gets the key of Langkah demi Langkah (docs/langkah.md). Never run it on the real project.
-- It needs an empty local Postgres 15 or newer:
--   createdb uji && psql -d uji -v ON_ERROR_STOP=1 -f supabase/uji-langkah.sql
-- It ends with "SEMUA LULUS", or stops at the first thing that is wrong.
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
\ir langkah.sql
\ir skema.sql
\ir kursus.sql
\ir langkah.sql

create schema uji;
create function uji.id(e text) returns uuid language sql as $$ select id from auth.users where email = e || '@uji' $$;
-- the way in of a member, 'tidak' without one; also checks that the key comes only with it
create function uji.lewat(e text) returns text language plpgsql as $$
declare j jsonb;
begin
  perform set_config('uji.siapa', uji.id(e)::text, false);
  set local role authenticated;
  j := public.langkah_akses();
  reset role;
  if (j ->> 'boleh')::boolean <> (j ? 'kunci') then raise exception 'GAGAL %: kunci dan izin tidak cocok: %', e, j; end if;
  if j ? 'kunci' and j ->> 'kunci' <> (select encode(sha256(convert_to(nilai || ':langkah', 'UTF8')), 'base64') from situs.kunci_isi where nama = 'induk') then raise exception 'GAGAL %: kunci lain', e; end if;
  return coalesce(j ->> 'lewat', 'tidak');
end $$;
create function uji.sama(e text, harap text) returns void language plpgsql as $$
declare t text := uji.lewat(e);
begin if t <> harap then raise exception 'GAGAL %: harus "%", ternyata "%"', e, harap, t; end if; end $$;

insert into auth.users (email, raw_user_meta_data) select e || '@uji', jsonb_build_object('nama', initcap(e) || ' Uji')
from unnest(array['kelola', 'guru', 'henti', 'gratis', 'murid', 'tunggu', 'lewat', 'usai', 'tamat', 'draf', 'buku', 'habis', 'dua']) e;
insert into situs.pengelola values (uji.id('kelola'));
insert into situs.pengajar (id, status) values (uji.id('guru'), 'aktif'), (uji.id('henti'), 'henti');
insert into situs.kursus (slug, nama, status, selesai) values ('jalan', 'Jalan', 'jalan', null), ('usai', 'Usai', 'selesai', null), ('tamat', 'Tamat', 'jalan', situs.hari_ini() - 1), ('draf', 'Draf', 'draf', null);
insert into situs.kursus_murid (kursus, id, status, sampai) values
  ('jalan', uji.id('murid'), 'aktif', situs.hari_ini()), ('jalan', uji.id('tunggu'), 'menunggu', null), ('jalan', uji.id('lewat'), 'aktif', situs.hari_ini() - 1),
  ('usai', uji.id('usai'), 'aktif', null), ('tamat', uji.id('tamat'), 'aktif', null), ('draf', uji.id('draf'), 'aktif', null), ('jalan', uji.id('dua'), 'aktif', null);
insert into situs.keanggotaan (id, kelas, sampai) values (uji.id('buku'), 2, null), (uji.id('habis'), 2, now() - interval '1 day'), (uji.id('dua'), 1, null);

do $$ begin
  perform uji.sama('kelola', 'pengelola'); perform uji.sama('guru', 'pengajar'); perform uji.sama('henti', 'tidak');
  perform uji.sama('gratis', 'tidak'); perform uji.sama('murid', 'kelas'); perform uji.sama('tunggu', 'tidak');
  perform uji.sama('lewat', 'tidak'); perform uji.sama('usai', 'tidak'); perform uji.sama('tamat', 'tidak'); perform uji.sama('draf', 'tidak');
  perform uji.sama('buku', 'buku'); perform uji.sama('habis', 'tidak'); perform uji.sama('dua', 'kelas');
  -- the setting of site.yml
  insert into situs.pengaturan values ('langkah', '{"untuk": ["kelas"]}');
  perform uji.sama('buku', 'tidak'); perform uji.sama('murid', 'kelas');
  update situs.pengaturan set nilai = '{"untuk": ["buku"]}' where kunci = 'langkah';
  perform uji.sama('murid', 'tidak'); perform uji.sama('dua', 'buku');
  update situs.pengaturan set nilai = '{"untuk": []}' where kunci = 'langkah';
  perform uji.sama('dua', 'tidak'); perform uji.sama('guru', 'pengajar');
end $$;
-- a visitor gets nothing, and nobody can ask about somebody else
do $$ begin
  if has_function_privilege('anon', 'public.langkah_akses()', 'execute') then raise exception 'GAGAL: tamu boleh memanggil langkah_akses'; end if;
  if has_function_privilege('authenticated', 'situs.jalur_langkah(uuid)', 'execute') then raise exception 'GAGAL: anggota boleh memanggil jalur_langkah'; end if;
end $$;
select 'SEMUA LULUS' hasil;
