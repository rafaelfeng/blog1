-- Test of the guard of the problem bank (docs/bot.md). Never run it on the real project.
-- It needs an empty local Postgres 15 or newer:
--   createdb uji && psql -d uji -v ON_ERROR_STOP=1 -f supabase/uji-penjaga.sql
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
\ir penjaga.sql
\ir penjaga.sql

create schema uji;
create function uji.id(e text) returns uuid language sql as $$ select id from auth.users where email = e || '@uji' $$;
create function uji.kepala(ua text, ip text) returns void language sql as $$
  select set_config('request.headers', json_build_object('user-agent', ua, 'x-forwarded-for', ip || ', 10.0.0.1')::text, false) $$;
-- opens problems <awal>-1 .. <awal>-n as this person; '' = visitor. Gives how many keys came
create function uji.buka(e text, awal text, n integer, dari integer default 1) returns integer language plpgsql as $$
declare j jsonb; t integer := 0; i integer := dari;
begin
  perform set_config('uji.siapa', coalesce(uji.id(e)::text, ''), false);
  while i < dari + n loop
    if e = '' then set local role anon; else set local role authenticated; end if;
    j := public.soal_buka((select array_agg(awal || '-' || x) from generate_series(i, least(i + 99, dari + n - 1)) x));
    reset role;
    t := t + (select count(*) from jsonb_object_keys(j -> 'k'));
    if (j ->> 'anggota')::boolean <> (e <> '') then raise exception 'GAGAL: anggota %', j; end if;
    if exists (select 1 from jsonb_each(j -> 'k') x where (x.value ->> 1 is null) <> (e = '')) then raise exception 'GAGAL: kunci solusi untuk "%"', e; end if;
    i := i + 100;
  end loop;
  return t;
end $$;
create function uji.sama(apa text, ada anyelement, harap anyelement) returns void language plpgsql as $$
begin if ada is distinct from harap then raise exception 'GAGAL %: harus %, ternyata %', apa, harap, ada; end if; end $$;
create function uji.tolak(apa text, perintah text, kode text) returns void language plpgsql as $$
begin
  begin execute perintah; exception when others then
    if sqlerrm not like '%' || kode || '%' then raise exception 'GAGAL %: %', apa, sqlerrm; end if; return; end;
  raise exception 'GAGAL %: tidak ditolak', apa;
end $$;

insert into auth.users (email) values ('kelola@uji'), ('guru@uji'), ('ani@uji'), ('budi@uji');
insert into situs.pengelola values (uji.id('kelola'));
insert into situs.pengajar (id, status) values (uji.id('guru'), 'aktif');
select uji.kepala('Mozilla/5.0 (Linux; Android 14) Chrome/140', '1.1.1.1');

-- limits, and a problem counts once a day
select uji.sama('pengunjung', uji.buka('', 'a', 30), 20);
select uji.sama('pengunjung, soal yang sama', uji.buka('', 'a', 20), 20);
select uji.sama('pengunjung, soal lain', uji.buka('', 'b', 5), 0);
select uji.kepala('Mozilla/5.0 (Linux; Android 14) Chrome/140', '2.2.2.2');
select uji.sama('pengunjung lain', uji.buka('', 'b', 5), 5);
select uji.kepala('Mozilla/5.0 X', '2001:db8:1:2::1'); select uji.sama('IPv6', uji.buka('', 'c', 20), 20);
select uji.kepala('Mozilla/5.0 X', '2001:db8:1:2:9::7'); select uji.sama('IPv6, jaringan yang sama', uji.buka('', 'd', 5), 0);
select uji.sama('anggota', uji.buka('ani', 'a', 350), 300);
select uji.sama('anggota lain', uji.buka('budi', 'a', 10), 10);
select uji.sama('pengajar', uji.buka('guru', 'a', 700), 700);
select uji.sama('pengelola', uji.buka('kelola', 'a', 2500), 2500);
-- 30 days
insert into situs.soal_jatah (siapa, hari, jumlah) select uji.id('budi')::text, (now() at time zone 'Asia/Jakarta')::date - x, 300 from generate_series(1, 9) x;
insert into situs.soal_jatah (siapa, hari, jumlah) values (uji.id('budi')::text, (now() at time zone 'Asia/Jakarta')::date - 10, 280);
select uji.sama('batas bulan', uji.buka('budi', 'b', 50), 10);
-- all visitors together, and the setting of site.yml
insert into situs.pengaturan (kunci, nilai) values ('jatah', '{"tamu": 7, "tamu_semua": 50}');
select uji.kepala('Mozilla/5.0 X', '3.3.3.3'); select uji.sama('batas semua pengunjung', uji.buka('', 'a', 20), 5);
select uji.kepala('Mozilla/5.0 X', '4.4.4.4'); select uji.sama('batas semua pengunjung penuh', uji.buka('', 'a', 20), 0);
-- no address is stored
select uji.sama('alamat tidak disimpan', (select count(*) from situs.soal_jatah where siapa ~ '\d\.\d\.\d|2001'), 0::bigint);

-- the key: the same as scripts/test/soal-kunci.test.js expects
update situs.kunci_isi set nilai = 'induk-uji' where nama = 'induk';
select set_config('uji.siapa', uji.id('kelola')::text, false);
select uji.sama('kunci', public.soal_buka(array['imso-2010-1']) -> 'k' -> 'imso-2010-1', '["kUNcFiAi6EiGZ4m+zoGV9u3ABE3MIFDjeMTp0FqkgKQ=", "+M2Wb7xx3vGTlpjaG0foa8kB0PAHB4QaBj0NPY/q0iM="]'::jsonb);

-- programs
create function uji.mesin(ua text) returns boolean language plpgsql as $$ begin perform uji.kepala(ua, '1.1.1.1'); return situs.mesin(); end $$;
select uji.sama(ua, uji.mesin(ua), true) from unnest(array['curl/8.5.0', 'Wget/1.21', 'python-requests/2.32', 'Python-urllib/3.12', '', 'node', 'Go-http-client/2.0', 'okhttp/4.9',
  'Mozilla/5.0 (compatible; GPTBot/1.2; +https://openai.com/gptbot)', 'Mozilla/5.0 (compatible; ClaudeBot/1.0)', 'Mozilla/5.0 (X11) HeadlessChrome/140', 'Mozilla/5.0 (compatible; Bytespider)', 'Scrapy/2.11']) ua;
select uji.sama(ua, uji.mesin(ua), false) from unnest(array['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140',
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  'Mozilla/5.0 (Linux; Android 13; CUBOT NOTE 40) AppleWebKit/537.36 Chrome/139 Mobile Safari/537.36', 'Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 Version/4.0 Chrome/139 Mobile Safari/537.36 Instagram 300.0',
  'Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0']) ua;
select uji.kepala('curl/8', '1.1.1.1');
select uji.tolak('curl, kunci', 'select public.soal_buka(array[''a''])', 'mesin');
select uji.tolak('curl, semua fungsi', 'select public.penjaga()', 'mesin');
select set_config('request.jwt.claims', '{"role":"service_role"}', false); select public.penjaga(); select set_config('request.jwt.claims', '', false);
select uji.kepala('Mozilla/5.0 X', '1.1.1.1'); select public.penjaga();
select uji.tolak('id aneh', 'select public.soal_buka(array[''A b''])', 'soal');
select uji.tolak('terlalu banyak', 'select public.soal_buka((select array_agg(''a'' || x) from generate_series(1, 101) x))', 'soal');
select uji.tolak('kosong', 'select public.soal_buka(''{}'')', 'soal');
-- nobody reads the table or the inner functions
set role authenticated;
do $$ begin perform 1 from situs.soal_jatah; raise exception 'GAGAL: tabel terbuka'; exception when insufficient_privilege then null; end $$;
reset role;
select 'SEMUA LULUS' as hasil;
