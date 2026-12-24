-- Test of the walls between organizers (docs/rental.md). Never run it on the real project: it
-- makes its own members. It needs an empty local Postgres 15 or newer:
--   createdb uji && psql -d uji -v ON_ERROR_STOP=1 -f supabase/uji-sewa.sql
-- It loads skema.sql twice, plays two organizers, a participant and a stranger, and ends with
-- "SEMUA LULUS" or stops at the first thing that is wrong.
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
\ir skema.sql

create schema uji;
grant usage on schema uji to anon, authenticated;
create function uji.jadi(surel text) returns void language sql security definer as $$ select set_config('uji.siapa', coalesce((select id::text from auth.users where email = surel), ''), false) $$;
-- runs a statement as a logged-in member and expects this error ('' = it must work)
create function uji.coba(surel text, harap text, perintah text) returns void language plpgsql as $$
declare g text := '';
begin
  perform uji.jadi(surel);
  begin
    execute case when surel = '' then 'set local role anon' else 'set local role authenticated' end;
    execute perintah;
  exception when others then g := sqlerrm;
  end;
  reset role;
  if g <> harap and not (harap = '*' and g <> '') then raise exception E'GAGAL sebagai "%": %\n  harus: "%"\n  ternyata: "%"', surel, perintah, harap, g; end if;
end $$;
create function uji.nilai(surel text, perintah text) returns text language plpgsql as $$
declare t text;
begin
  perform uji.jadi(surel); set local role authenticated; execute perintah into t; reset role; return t;
end $$;
create function uji.sama(a text, b text, ket text) returns void language plpgsql as $$ begin if a is distinct from b then raise exception 'GAGAL %: "%" harus "%"', ket, a, b; end if; end $$;
create function uji.kontes(nama text, dari interval, sampai interval, slug text default null) returns jsonb language sql stable as $$
  select jsonb_build_object('slug', slug, 'terbit', true, 'nama', nama, 'penyelenggara', 'Kementerian Palsu', 'mulai', situs.ms(now() + dari), 'selesai', situs.ms(now() + sampai), 'hasil', situs.ms(now() + sampai + interval '1 hour'),
    'durasi', 60, 'aturan', '[]'::jsonb, 'naskah', '{}'::jsonb, 'soal', jsonb_build_array(
      jsonb_build_object('no', 1, 'jenis', 'isian', 'benar', 1, 'salah', 0, 'kosong', 0, 'isi', 'RAHASIA', 'kanon', '1'),
      jsonb_build_object('no', 2, 'jenis', 'uraian', 'benar', 7, 'salah', 0, 'kosong', 0, 'isi', 'Buktikan')))
$$;
grant execute on all functions in schema uji to anon, authenticated;
grant usage on schema situs to authenticated; grant execute on function situs.ms(timestamptz) to authenticated; -- only for uji.kontes

insert into auth.users (email, raw_user_meta_data) select e || '@uji', jsonb_build_object('nama', initcap(e) || ' Uji', 'wa', '0812000' || length(e), 'sekolah', 'SMA') from unnest(array['brian', 'ani', 'budi', 'staf', 'siswa', 'siswi', 'orang']) e;
insert into situs.pengelola select id from auth.users where email = 'brian@uji';
insert into situs.pengaturan values ('sewa', '[{"kode":"kecil","kontes":2,"peserta":1,"hari":30,"foto":1},{"kode":"besar","kontes":10,"peserta":100,"hari":90,"foto":50}]');

-- requests: nothing works before the approval
select uji.coba('', '*', $$select public.sewa_ajukan('{}')$$);
select uji.coba('ani@uji', 'paket', $$select public.sewa_ajukan('{"slug":"klub-a","nama":"Klub A","wa":"08120000000","paket":"gratis"}')$$);
select uji.coba('ani@uji', 'alamat', $$select public.sewa_ajukan('{"slug":"../x","nama":"Klub A","wa":"08120000000","paket":"kecil"}')$$);
select uji.coba('ani@uji', '', $$select public.sewa_ajukan('{"slug":"klub-a","nama":"Klub A","wa":"08120000000","paket":"kecil"}')$$);
select uji.coba('budi@uji', 'alamat dipakai', $$select public.sewa_ajukan('{"slug":"klub-a","nama":"Klub B","wa":"08120000000","paket":"kecil"}')$$);
select uji.coba('budi@uji', '', $$select public.sewa_ajukan('{"slug":"klub-b","nama":"Klub B","wa":"08120000000","paket":"besar"}')$$);
select uji.coba('ani@uji', 'bukan pengelola', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Lomba A', '-1 hour', '1 day'))$$);
select uji.coba('ani@uji', 'bukan pengelola', $$select public.kelola_sewa_atur('klub-a', '{"status":"aktif"}')$$);
select uji.coba('ani@uji', 'bukan pengelola', $$select public.kelola_sewa()$$);
select uji.coba('', 'tidak ada', $$select public.sewa_halaman('klub-a')$$);
select uji.coba('brian@uji', '', $$select public.kelola_sewa_atur('klub-a', '{"status":"aktif"}')$$);
select uji.coba('brian@uji', '', $$select public.kelola_sewa_atur('klub-b', '{"status":"aktif"}')$$);
select uji.sama((select maks_kontes || '/' || maks_peserta || '/' || maks_foto || '/' || round(extract(epoch from sampai - now()) / 86400) from situs.lembaga where slug = 'klub-a'), '2/1/1/30', 'limits of the plan');

-- contests stay in their own space
select uji.coba('ani@uji', '', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Lomba A', '-1 hour', '1 day'))$$);
select uji.coba('budi@uji', '', $$select public.sewa_kontes_simpan('klub-b', uji.kontes('Lomba B', '-1 hour', '1 day'))$$);
select uji.coba('brian@uji', '', $$select public.kelola_kontes_simpan(uji.kontes('Kontes Situs', '-1 hour', '1 day'))$$);
select uji.sama((select string_agg(slug || ':' || coalesce(lembaga, '-') || ':' || penyelenggara, ',' order by slug) from situs.kontes), 'kontes-situs:-:Kementerian Palsu,lomba-a:klub-a:Klub A,lomba-b:klub-b:Klub B', 'space and real name of the organizer');
select uji.coba('ani@uji', 'bukan pengelola', $$select public.kelola_kontes_simpan(uji.kontes('Menyusup', '-1 hour', '1 day'))$$);
select uji.coba('ani@uji', 'bukan pengelola', $$select public.sewa_kontes_simpan('klub-b', uji.kontes('Menyusup', '-1 hour', '1 day'))$$);
select uji.coba('ani@uji', 'bukan pengelola', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Menyusup', '-1 hour', '1 day', 'lomba-b'))$$);
select uji.sama(uji.nilai('ani@uji', $$select string_agg(x ->> 'slug', ',') from jsonb_array_elements(public.kelola_kontes()) x$$), 'lomba-a', 'own contests only');
select uji.sama(uji.nilai('ani@uji', $$select public.kontes_daftar()::text like '%lomba-a%'$$), 'false', 'not in the list of the site');

-- a participant of B; every manager function that names a contest, tried by A on B and on the site
select uji.coba('siswa@uji', '', $$select public.kontes_mulai('lomba-b')$$);
select uji.coba('siswa@uji', '', $$select public.kontes_simpan('lomba-b', '{"1":{"isi":"1","kanon":"1"}}')$$);
select uji.coba('siswa@uji', '', $$select public.kontes_tanya('lomba-b', 1, 'Apa maksud soal ini?')$$);
do $$ declare f record; k text; begin
  for f in select p.proname, pg_get_function_identity_arguments(p.oid) a, p.proargnames[1] arg, p.pronargs n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
    where s.nspname = 'public' and p.proname like 'kelola\_%' and p.proname not in ('kelola_kontes_simpan', 'kelola_sewa_atur', 'kelola_sewa_hapus') and p.proargnames[1] in ('slug', 'nomor')
  loop
    foreach k in array array['lomba-b', 'kontes-situs', 'tidak-ada'] loop
      perform uji.coba('ani@uji', '*', format('select public.%I(%s => %L%s)', f.proname, f.arg, case when f.arg = 'slug' then k else '1' end,
        case f.proname when 'kelola_kontes_umumkan' then ', ya => true' when 'kelola_kontes_arsip' then ', ya => true' when 'kelola_pengumuman' then ', isi => ''halo semua''' when 'kelola_jawab_tanya' then ', jawaban => ''ya'''
          when 'kelola_waktu' then ', peserta => null, menit => 5' when 'kelola_gugur' then ', peserta => null, ya => true' when 'kelola_ulang' then ', peserta => null'
          when 'kelola_terima' then ', no => 1, kanon => ''9'', ya => true' when 'kelola_nilai' then ', peserta => null, no => 2, nilai => 7' when 'kelola_pegang' then ', peserta => null, no => 2' else '' end));
    end loop;
  end loop;
end $$;
select uji.sama((select count(*)::text from situs.pengumuman), '0', 'nothing written by A');
-- the errors above are refusals and not mistakes of this test: B can do the same
select uji.coba('budi@uji', '', $$select public.kelola_pantau('lomba-b'), public.kelola_kontes('lomba-b'), public.kelola_kontes_isi('lomba-b'), public.kelola_uraian('lomba-b'), public.kelola_jawaban('lomba-b'), public.kelola_pemeriksa('lomba-b'), public.kelola_pengumuman('lomba-b', 'halo semua'), public.kelola_waktu('lomba-b', null, 5), public.kelola_jawab_tanya(1, 'ya')$$);
select uji.coba('ani@uji', 'belum mulai', $$select public.kontes_soal('lomba-b')$$);
select uji.coba('ani@uji', 'bukan pengelola', $$select public.sewa_ruang('klub-b')$$);
select uji.coba('ani@uji', 'bukan pengelola', $$select public.sewa_kontes('klub-b')$$);
select uji.coba('ani@uji', 'bukan pengelola', $$select public.sewa_tampilan('klub-b', '{"warna":"#FF0000"}')$$);
select uji.coba('ani@uji', 'bukan pengelola', $$select public.sewa_tim('klub-b', 'ani@uji')$$);
select uji.coba('ani@uji', 'bukan pengelola', $$select public.kelola_anggota()$$);

-- participants: contact data only for the site manager
select uji.sama(uji.nilai('budi@uji', $$select concat_ws('|', x ->> 'nama', x ->> 'email', x ->> 'wa') from jsonb_array_elements(public.kelola_pantau('lomba-b') -> 'peserta') x$$), 'Siswa Uji||', 'no contact data for an organizer');
select uji.sama(uji.nilai('brian@uji', $$select x ->> 'email' from jsonb_array_elements(public.kelola_pantau('lomba-b') -> 'peserta') x$$), 'siswa@uji', 'contact data for the site manager');

-- correctors: only the contest they were given
select uji.coba('budi@uji', '', $$select public.kelola_pemeriksa('lomba-b', 'orang@uji')$$);
select uji.coba('orang@uji', 'belum selesai', $$select public.kelola_uraian('lomba-b')$$);
select uji.coba('orang@uji', 'bukan pemeriksa', $$select public.kelola_uraian('lomba-a')$$);
select uji.coba('orang@uji', 'bukan pengelola', $$select public.sewa_ruang('klub-b')$$);

-- limits: contests, participants, photos, end of the period
select uji.coba('siswa@uji', '', $$select public.kontes_mulai('lomba-a')$$);
select uji.coba('siswa@uji', '', $$select public.kontes_mulai('lomba-a')$$);
select uji.coba('siswi@uji', 'peserta penuh', $$select public.kontes_mulai('lomba-a')$$);
select uji.coba('siswi@uji', 'peserta penuh', $$select public.kontes_ikuti('lomba-a')$$);
insert into situs.foto (slug, pemilik, no, isi) select 'lomba-a', id, 2, decode(repeat('ff', 900000), 'hex') from auth.users where email = 'siswa@uji';
select uji.coba('siswa@uji', 'penuh', format('select public.kontes_foto_tambah(%L, 2, %L)', 'lomba-a', translate(encode(decode('ffd8ff' || repeat('00', 200000), 'hex'), 'base64'), E'\n', '')));
select uji.coba('ani@uji', 'melewati masa sewa', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Terlalu jauh', '1 day', '40 days'))$$);
select uji.coba('ani@uji', '', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Lomba A2', '1 day', '2 days'))$$);
select uji.coba('ani@uji', '', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Lomba A2 baru', '1 day', '2 days', 'lomba-a2'))$$);
select uji.coba('ani@uji', 'batas kontes', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Lomba A3', '1 day', '2 days'))$$);
select uji.coba('ani@uji', '', $$select public.kelola_kontes_hapus('lomba-a2')$$);
select uji.coba('ani@uji', '', $$select public.kelola_kontes_hapus('lomba-a', 'Lomba A')$$);
select uji.sama((select terpakai::text from situs.lembaga where slug = 'klub-a'), '1', 'a contest with participants still counts after it is deleted');
select uji.coba('ani@uji', '', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Lomba A4', '1 day', '2 days'))$$);
update situs.lembaga set sampai = now() - interval '1 minute' where slug = 'klub-a';
select uji.coba('ani@uji', 'masa sewa habis', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Lomba A5', '1 day', '2 days'))$$);
select uji.coba('ani@uji', 'masa sewa habis', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Lomba A4', '-1 hour', '1 day', 'lomba-a4'))$$);
select uji.coba('ani@uji', '', $$select public.kelola_kontes_umumkan('lomba-a4', true)$$);
select uji.coba('brian@uji', '', $$select public.kelola_sewa_atur('klub-a', '{"perpanjang":true,"paket":"besar"}')$$);
select uji.sama((select terpakai || '/' || maks_kontes || '/' || (sampai > now() + interval '89 days') from situs.lembaga where slug = 'klub-a'), '0/10/true', 'a new period');

-- look and team
select uji.coba('ani@uji', '', $$select public.sewa_tampilan('klub-a', '{"warna":"#1f5a8e","tentang":"Klub"}')$$);
select uji.coba('ani@uji', 'logo', $$select public.sewa_tampilan('klub-a', '{"warna":"red;}"}')$$);
select uji.coba('ani@uji', 'logo', $$select public.sewa_tampilan('klub-a', '{"logo":"data:image/svg+xml;base64,PHN2Zz4="}')$$);
select uji.coba('ani@uji', 'logo', $$select public.sewa_tampilan('klub-a', '{"logo":"https://jahat.example/x.png"}')$$);
select uji.coba('ani@uji', '', $$select public.sewa_tim('klub-a', 'staf@uji')$$);
select uji.coba('staf@uji', '', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Buatan staf', '1 day', '2 days'))$$);
select uji.coba('staf@uji', 'bukan pemilik', $$select public.sewa_tim('klub-a', 'orang@uji')$$);
select uji.coba('ani@uji', 'pemilik', $$select public.sewa_tim('klub-a', 'ani@uji', false)$$);
select uji.coba('ani@uji', '', $$select public.sewa_tim('klub-a', 'staf@uji', false)$$);
select uji.coba('staf@uji', 'bukan pengelola', $$select public.sewa_ruang('klub-a')$$);

-- times: extra time moves the results back, corrected times reach those who work, nothing after the results
select uji.coba('siswi@uji', '', $$select public.kontes_mulai('kontes-situs')$$);
select uji.coba('brian@uji', '', $$select public.kelola_kontes_simpan(uji.kontes('Kontes Situs', '-1 hour', '1 day', 'kontes-situs') || '{"durasi":90}')$$);
select uji.sama((select extract(epoch from batas - mulai)::integer::text from situs.ikut where slug = 'kontes-situs'), '5400', 'a corrected duration reaches who is working');
select uji.coba('brian@uji', '', format('select public.kelola_waktu(%L, %L, 600)', 'kontes-situs', id)) from auth.users, generate_series(1, 3) where email = 'siswi@uji';
select uji.sama((select (k.hasil >= i.batas + interval '10 minutes')::text || (k.naskah ? 'hasil')::text from situs.kontes k join situs.ikut i using (slug) where k.slug = 'kontes-situs'), 'truetrue', 'results wait for the last participant and the photos');
select uji.coba('brian@uji', '', $$select public.kelola_kontes_simpan(uji.kontes('Kontes Situs', '-1 hour', '1 day', 'kontes-situs') || '{"durasi":60}')$$);
select uji.sama((select (batas > mulai + interval '20 hours')::text from situs.ikut where slug = 'kontes-situs'), 'true', 'extra time of one person stays');
update situs.kontes set selesai = now() - interval '2 minutes', hasil = now() - interval '1 minute', rilis = true where slug = 'kontes-situs';
select uji.coba('brian@uji', 'sudah diumumkan', format('select public.kelola_waktu(%L, %L, 10)', 'kontes-situs', id)) from auth.users where email = 'siswi@uji';
select uji.coba('siswi@uji', 'tutup', $$select public.kontes_simpan('kontes-situs', '{"1":{"isi":"1","kanon":"1"}}')$$);
delete from situs.ikut where slug = 'kontes-situs'; update situs.kontes set selesai = now() + interval '1 day', hasil = now() + interval '2 days', rilis = false where slug = 'kontes-situs';

-- stopped by the site manager
select uji.coba('brian@uji', '', $$select public.kelola_sewa_atur('klub-b', '{"status":"henti"}')$$);
select uji.coba('budi@uji', 'bukan pengelola', $$select public.kelola_pantau('lomba-b')$$);
select uji.coba('budi@uji', 'bukan pengelola', $$select public.kelola_kontes()$$);
select uji.coba('siswi@uji', 'tutup', $$select public.kontes_mulai('lomba-b')$$);
select uji.coba('siswa@uji', '', $$select public.kontes_simpan('lomba-b', '{"1":{"isi":"2","kanon":"2"}}')$$);
select uji.coba('', 'tidak ada', $$select public.sewa_halaman('klub-b')$$);
select uji.coba('brian@uji', 'masih ada kontes', $$select public.kelola_sewa_hapus('klub-b')$$);
select uji.coba('brian@uji', '', $$select public.kelola_sewa()$$);
select uji.coba('', '*', $$select * from situs.lembaga$$);
select uji.coba('ani@uji', '*', $$select * from situs.lembaga$$);
-- the season table counts the site's own contests, never those of an organizer
select uji.coba('brian@uji', '', $$select public.kelola_kontes_simpan(uji.kontes('Musim Situs', '-3 days', '-2 days'))$$);
select uji.coba('ani@uji', '', $$select public.sewa_kontes_simpan('klub-a', uji.kontes('Musim Sewa', '-3 days', '-2 days'))$$);
update situs.kontes set rilis = true where slug like 'musim-%';
insert into situs.ikut (slug, id, mulai, batas, kumpul) select k.slug, u.id, k.mulai, k.mulai + interval '1 hour', k.mulai + interval '1 hour' from situs.kontes k, auth.users u where k.slug like 'musim-%' and u.email in ('siswa@uji', 'siswi@uji');
insert into situs.jawaban (slug, id, no, isi, kanon) select i.slug, i.id, 1, '1', '1' from situs.ikut i join auth.users u on u.id = i.id where i.slug like 'musim-%' and (u.email = 'siswa@uji' or i.slug = 'musim-sewa');
select uji.sama(uji.nilai('siswa@uji', $$select (x ->> 'kontes') || '/' || (x -> 'papan' -> 0 ->> 'poin') || '/' || (x -> 'papan' -> 0 ->> 'saya') || '/' || (x -> 'papan' -> 1 ->> 'poin') from public.kontes_musim() x$$), '1/12.5/true/0.0', 'season points');
update situs.ikut set gugur = true where slug = 'musim-situs' and id = (select id from auth.users where email = 'siswi@uji');
select uji.sama(uji.nilai('siswa@uji', $$select public.kontes_musim() ->> 'peserta'$$), '1', 'a disqualified participant is not in the season');
select uji.coba('', '*', $$select public.kontes_musim()$$);
\echo SEMUA LULUS
