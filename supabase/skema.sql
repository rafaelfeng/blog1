-- Database of the site: members, book membership, official contests.
--
-- How to use: open the Supabase project, SQL Editor, paste this whole file, Run. Running it
-- again is safe: it only adds what is missing and replaces the functions. See docs/server.md.
--
-- Every table is in the schema `situs`, which the Data API does not expose. The browser can
-- only call the functions in `public` below, and each of them checks who is calling. So the
-- answer key of a running contest cannot be asked for, and time is always the server's clock.

create schema if not exists situs;
revoke all on schema situs from public, anon, authenticated;

-- ------------------------------------------------------------------ tables
create table if not exists situs.pengaturan (kunci text primary key, nilai jsonb not null);

-- the books that are for sale, sent by the deploy (price per class)
create table if not exists situs.buku (slug text primary key, judul text not null, harga jsonb not null default '{}'::jsonb);

-- keys of the encrypted content: k1 book solutions, k2 book, k3 solutions of the problem bank.
-- `induk` makes the keys of every book after the first one and is never given to a member.
create table if not exists situs.kunci_isi (nama text primary key, nilai text not null);
insert into situs.kunci_isi (nama, nilai)
select n, encode(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 'base64')
from unnest(array['k1', 'k2', 'k3', 'induk']) n
on conflict do nothing;

create table if not exists situs.anggota (
  id uuid primary key references auth.users (id) on delete cascade,
  nama text not null, peran text not null default '', sekolah text not null default '',
  provinsi text not null default '', wa text not null default '',
  dibuat timestamptz not null default now()
);
create table if not exists situs.pengelola (id uuid primary key references situs.anggota (id) on delete cascade);

-- book membership, one row per member and book. sampai null = lifetime
create table if not exists situs.keanggotaan (
  id uuid not null references situs.anggota (id) on delete cascade,
  buku text not null default 'osn-sma',
  kelas smallint not null check (kelas in (1, 2)),
  sejak timestamptz not null default now(), sampai timestamptz, oleh uuid,
  constraint keanggotaan_pkey primary key (id, buku)
);
create table if not exists situs.pesanan (
  no bigint generated always as identity (start with 1001) primary key,
  id uuid not null references situs.anggota (id) on delete cascade,
  buku text not null default 'osn-sma',
  kelas smallint not null check (kelas in (1, 2)), harga integer not null default 0,
  status text not null default 'menunggu' check (status in ('menunggu', 'aktif', 'batal')),
  dibuat timestamptz not null default now(), diproses timestamptz
);
-- a database from before there were several books: its memberships and orders are for the first one
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'situs' and table_name = 'keanggotaan' and column_name = 'buku') then
    alter table situs.keanggotaan add column buku text not null default 'osn-sma';
    alter table situs.keanggotaan drop constraint keanggotaan_pkey;
    alter table situs.keanggotaan add constraint keanggotaan_pkey primary key (id, buku);
    alter table situs.pesanan add column buku text not null default 'osn-sma';
    drop index if exists situs.pesanan_terbuka;
  end if;
end $$;
create unique index if not exists pesanan_terbuka on situs.pesanan (id, buku) where status = 'menunggu';

create table if not exists situs.kontes (
  slug text primary key, nama text not null,
  mulai timestamptz not null, selesai timestamptz not null, hasil timestamptz not null,
  durasi integer not null default 0, medali jsonb,
  check (selesai > mulai and hasil >= selesai and durasi >= 0)
);
-- Contests made on the site (kelola-kontes.html): asal 'kelola', with the form as it was typed in
-- `naskah`. Those of the repository are 'repo'. A draft has terbit false. rilis false: the manager
-- has not announced the results yet (essays are still being marked). unggah: minutes after the end
-- of someone's working time in which photos of essays may still be sent.
alter table situs.kontes add column if not exists asal text not null default 'repo';
alter table situs.kontes add column if not exists terbit boolean not null default true;
alter table situs.kontes add column if not exists rilis boolean not null default true;
alter table situs.kontes add column if not exists unggah integer not null default 10;
alter table situs.kontes add column if not exists deskripsi text not null default '';
alter table situs.kontes add column if not exists aturan jsonb not null default '[]'::jsonb;
alter table situs.kontes add column if not exists naskah jsonb;
create table if not exists situs.soal (
  slug text not null references situs.kontes (slug) on delete cascade, no integer not null,
  jenis text not null check (jenis in ('isian', 'uraian')),
  benar numeric not null, salah numeric not null, kosong numeric not null,
  isi text not null, sumber text not null default '',
  primary key (slug, no)
);
-- apart from `soal`, so that no function returns it by accident
create table if not exists situs.kunci (
  slug text not null, no integer not null, kanon text not null default '',
  jawaban text not null default '', bahas text not null default '',
  primary key (slug, no), foreign key (slug, no) references situs.soal (slug, no) on delete cascade
);
create table if not exists situs.ikut (
  slug text not null references situs.kontes (slug) on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  mulai timestamptz not null default now(), batas timestamptz not null, kumpul timestamptz,
  primary key (slug, id)
);
create table if not exists situs.jawaban (
  slug text not null, id uuid not null, no integer not null,
  isi text not null, kanon text not null default '', waktu timestamptz not null default now(),
  primary key (slug, id, no), foreign key (slug, id) references situs.ikut (slug, id) on delete cascade
);

-- photos of essay answers (JPEG, made small in the browser) and their marks
create table if not exists situs.foto (
  id uuid primary key default gen_random_uuid(),
  slug text not null, pemilik uuid not null, no integer not null, isi bytea not null,
  waktu timestamptz not null default clock_timestamp(),
  foreign key (slug, pemilik) references situs.ikut (slug, id) on delete cascade
);
alter table situs.foto alter column isi set storage external;
create index if not exists foto_milik on situs.foto (slug, pemilik, no);
create table if not exists situs.nilai_uraian (
  slug text not null, id uuid not null, no integer not null,
  nilai numeric not null check (nilai >= 0), catatan text not null default '',
  oleh uuid, waktu timestamptz not null default now(),
  primary key (slug, id, no), foreign key (slug, id) references situs.ikut (slug, id) on delete cascade
);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'situs' loop
    execute format('alter table situs.%I enable row level security', t);
    execute format('revoke all on situs.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ helpers
create or replace function situs.rapi(t text, n integer) returns text language sql immutable set search_path = '' as
$$ select left(btrim(regexp_replace(coalesce(t, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), n) $$;

create or replace function situs.ms(t timestamptz) returns bigint language sql immutable set search_path = '' as
$$ select floor(extract(epoch from t) * 1000)::bigint $$;

-- who is calling; an error for a visitor
create or replace function situs.saya() returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := auth.uid();
begin
  if u is null or not exists (select 1 from situs.anggota where id = u) then raise exception 'masuk'; end if;
  return u;
end $$;

create or replace function situs.wajib_pengelola() returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if not exists (select 1 from situs.pengelola where id = u) then raise exception 'bukan pengelola'; end if;
  return u;
end $$;

-- The class a member has in a book now: paid membership, else what every member gets. A manager
-- of the site can open every book.
drop function if exists situs.kelas(uuid);
create or replace function situs.kelas(u uuid, b text) returns integer language sql stable set search_path = '' as $$
  select least(
    (select 1 from situs.pengelola p where p.id = u),
    (select k.kelas::integer from situs.keanggotaan k where k.id = u and k.buku = b and (k.sampai is null or k.sampai > now())),
    (select nullif((p.nilai #>> '{}')::integer, 0) from situs.pengaturan p where p.kunci = 'kelas_anggota_baru'))
$$;

-- key k1 or k2 of a book; the same derivation is in scripts/lib/kelas.js (kunciBuku)
create or replace function situs.kunci_buku(b text, n text) returns text language sql stable set search_path = '' as $$
  select case when b = 'osn-sma' then (select nilai from situs.kunci_isi where nama = n)
    else encode(sha256(convert_to((select nilai from situs.kunci_isi where nama = 'induk') || ':' || n || ':' || b, 'UTF8')), 'base64') end
$$;

-- a member row for every new account, from the data of the signup form
create or replace function situs.anggota_baru() returns trigger language plpgsql security definer set search_path = '' as $$
declare d jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into situs.anggota (id, nama, peran, sekolah, provinsi, wa) values (
    new.id, coalesce(nullif(situs.rapi(d ->> 'nama', 80), ''), split_part(coalesce(new.email, 'anggota'), '@', 1)),
    situs.rapi(d ->> 'peran', 30), situs.rapi(d ->> 'sekolah', 100), situs.rapi(d ->> 'provinsi', 60), situs.rapi(d ->> 'wa', 20)
  ) on conflict do nothing;
  return new;
end $$;
-- (auth.users belongs to Supabase: the trigger can be made here, but not dropped and made again)
do $$ begin
  if not exists (select 1 from pg_trigger where tgname = 'situs_anggota_baru' and tgrelid = 'auth.users'::regclass) then
    create trigger situs_anggota_baru after insert on auth.users for each row execute function situs.anggota_baru();
  end if;
end $$;

-- Score of every participant: short answers by the key, essays by their marks (0 until marked).
-- An attempt that was not handed in counts once its time is over.
drop function if exists situs.nilai(text);
create or replace function situs.nilai(s text)
returns table (id uuid, nilai numeric, maks numeric, benar bigint, salah bigint, kosong bigint, isian numeric, maks_isian numeric, uraian jsonb)
language sql stable set search_path = '' as $$
  select i.id, a.isian + b.jumlah, a.maks + b.maks, a.benar, a.salah, a.kosong, a.isian, a.maks, b.rinci
  from situs.ikut i
  cross join lateral (
    select coalesce(sum(case when coalesce(j.isi, '') = '' then q.kosong when j.kanon <> '' and j.kanon = k.kanon then q.benar else q.salah end), 0) isian,
      coalesce(sum(q.benar), 0) maks,
      count(*) filter (where j.isi <> '' and j.kanon <> '' and j.kanon = k.kanon) benar,
      count(*) filter (where j.isi <> '' and (j.kanon = '' or j.kanon <> k.kanon)) salah,
      count(*) filter (where coalesce(j.isi, '') = '') kosong
    from situs.soal q left join situs.kunci k on k.slug = q.slug and k.no = q.no
    left join situs.jawaban j on j.slug = i.slug and j.id = i.id and j.no = q.no
    where q.slug = i.slug and q.jenis = 'isian') a
  cross join lateral (
    select coalesce(sum(u.nilai), 0) jumlah, coalesce(sum(q.benar), 0) maks, coalesce(jsonb_object_agg(q.no, u.nilai), '{}'::jsonb) rinci
    from situs.soal q left join situs.nilai_uraian u on u.slug = q.slug and u.no = q.no and u.id = i.id
    where q.slug = i.slug and q.jenis = 'uraian') b
  where i.slug = s
$$;

-- until when someone may send photos: some minutes after handing in or after their time is over
create or replace function situs.batas_foto(i situs.ikut) returns timestamptz language sql stable set search_path = '' as $$
  select least(coalesce(i.kumpul, i.batas), i.batas) + make_interval(mins => (select k.unggah from situs.kontes k where k.slug = i.slug))
$$;

-- results are out: their time has come and the manager has announced them
create or replace function situs.hasil_keluar(s text) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from situs.kontes k where k.slug = s and k.terbit and k.rilis and now() >= k.hasil)
$$;

-- ------------------------------------------------------------------ members
create or replace function public.akun_saya() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); a situs.anggota; k integer := situs.kelas(situs.saya(), 'osn-sma'); surel text;
begin
  select * into a from situs.anggota where id = u;
  select email into surel from auth.users where id = u;
  return jsonb_strip_nulls(jsonb_build_object(
    'nama', a.nama, 'peran', a.peran, 'sekolah', a.sekolah, 'provinsi', a.provinsi, 'wa', a.wa, 'email', surel, 'u', surel,
    'id', upper(left(encode(sha256(convert_to(u::text, 'UTF8')), 'hex'), 8)),
    -- every book this member can open, with its keys
    'buku', (select coalesce(jsonb_object_agg(x.slug, jsonb_build_object('kelas', x.kelas,
        'sampai', (select situs.ms(m.sampai) from situs.keanggotaan m where m.id = u and m.buku = x.slug and x.kelas = m.kelas),
        'k2', situs.kunci_buku(x.slug, 'k2'), 'k1', case when x.kelas = 1 then situs.kunci_buku(x.slug, 'k1') end)), '{}'::jsonb)
      from (select s.slug, situs.kelas(u, s.slug) kelas from (select slug from situs.buku union select 'osn-sma') s) x where x.kelas is not null),
    'daftar_pesanan', (select coalesce(jsonb_agg(jsonb_build_object('no', p.no, 'buku', p.buku, 'kelas', p.kelas, 'harga', p.harga) order by p.no), '[]'::jsonb)
      from situs.pesanan p where p.id = u and p.status = 'menunggu'),
    -- the first book once more in the form that pages from before several books read
    'kelas', k,
    'sampai', (select situs.ms(m.sampai) from situs.keanggotaan m where m.id = u and m.buku = 'osn-sma'),
    'pengelola', exists (select 1 from situs.pengelola p where p.id = u),
    'pesanan', (select jsonb_build_object('no', p.no, 'kelas', p.kelas, 'harga', p.harga) from situs.pesanan p where p.id = u and p.buku = 'osn-sma' and p.status = 'menunggu'),
    'k3', (select nilai from situs.kunci_isi where nama = 'k3'),
    'k2', case when k is not null then (select nilai from situs.kunci_isi where nama = 'k2') end,
    'k1', case when k = 1 then (select nilai from situs.kunci_isi where nama = 'k1') end));
end $$;

create or replace function public.simpan_profil(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if length(situs.rapi(p ->> 'nama', 80)) < 3 then raise exception 'nama'; end if;
  update situs.anggota set nama = situs.rapi(p ->> 'nama', 80), peran = situs.rapi(p ->> 'peran', 30),
    sekolah = situs.rapi(p ->> 'sekolah', 100), provinsi = situs.rapi(p ->> 'provinsi', 60), wa = situs.rapi(p ->> 'wa', 20)
  where id = u;
end $$;

-- An order for a book. The price comes from the settings, never from the browser.
drop function if exists public.pesan_kelas(integer);
create or replace function public.pesan_kelas(kelas integer, slug_buku text default 'osn-sma') returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); h integer; n bigint;
begin
  if pesan_kelas.kelas is null or pesan_kelas.kelas not in (1, 2) then raise exception 'kelas'; end if;
  if situs.kelas(u, slug_buku) <= pesan_kelas.kelas then raise exception 'sudah punya'; end if;
  select (b.harga ->> pesan_kelas.kelas::text)::integer into h from situs.buku b where b.slug = slug_buku;
  if h is null and slug_buku = 'osn-sma' then select (nilai ->> pesan_kelas.kelas::text)::integer into h from situs.pengaturan where kunci = 'harga'; end if;
  if h is null then raise exception 'buku'; end if;
  insert into situs.pesanan as p (id, buku, kelas, harga) values (u, slug_buku, pesan_kelas.kelas, h)
  on conflict (id, buku) where status = 'menunggu' do update set kelas = excluded.kelas, harga = excluded.harga, dibuat = now()
  returning p.no into n;
  return jsonb_build_object('no', n, 'buku', slug_buku, 'kelas', pesan_kelas.kelas, 'harga', h);
end $$;

-- ------------------------------------------------------------------ official contests
create or replace function situs.lembar(s text, u uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('mulai', situs.ms(i.mulai), 'batas', situs.ms(i.batas),
    'kumpul', situs.ms(case when i.kumpul is not null then i.kumpul when now() >= i.batas then i.batas end),
    'batasFoto', situs.ms(situs.batas_foto(i)),
    'foto', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'no', f.no) order by f.waktu) from situs.foto f where f.slug = s and f.pemilik = u), '[]'::jsonb),
    'jawab', coalesce((select jsonb_object_agg(j.no, j.isi) from situs.jawaban j where j.slug = s and j.id = u), '{}'::jsonb))
  from situs.ikut i where i.slug = s and i.id = u
$$;

-- schedule, the server's clock and the caller's attempt (null for visitors and before starting)
create or replace function public.kontes_saya(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k situs.kontes;
begin
  select * into k from situs.kontes where kontes.slug = kontes_saya.slug
    and (kontes.terbit or exists (select 1 from situs.pengelola p where p.id = auth.uid()));
  if not found then raise exception 'tidak ada'; end if;
  return jsonb_build_object('sekarang', situs.ms(now()), 'mulai', situs.ms(k.mulai), 'selesai', situs.ms(k.selesai),
    'hasil', situs.ms(k.hasil), 'durasi', k.durasi, 'medali', k.medali, 'ikut', situs.lembar(k.slug, auth.uid()),
    'nama', k.nama, 'deskripsi', k.deskripsi, 'aturan', k.aturan, 'terbit', k.terbit, 'rilis', k.rilis, 'unggah', k.unggah,
    'isian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'isian'),
    'uraian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'uraian'));
end $$;

-- the published contests that were made on the site, for the list of contests
create or replace function public.kontes_daftar() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', k.slug, 'nama', k.nama, 'deskripsi', k.deskripsi, 'mulai', situs.ms(k.mulai),
      'selesai', situs.ms(k.selesai), 'durasi', k.durasi,
      'isian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'isian'),
      'uraian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'uraian')) order by k.mulai desc), '[]'::jsonb)
  from situs.kontes k where k.terbit and k.asal = 'kelola'
$$;

create or replace function public.kontes_mulai(slug text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); k situs.kontes;
begin
  select * into k from situs.kontes where kontes.slug = kontes_mulai.slug;
  if not found or not k.terbit or now() < k.mulai or now() >= k.selesai then raise exception 'tutup'; end if;
  insert into situs.ikut (slug, id, batas)
  values (k.slug, u, case when k.durasi > 0 then least(now() + make_interval(mins => k.durasi), k.selesai) else k.selesai end)
  on conflict do nothing;
  return situs.lembar(k.slug, u);
end $$;

-- Problems: only for someone whose own time has started, or for every member after the results.
create or replace function public.kontes_soal(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if not exists (select 1 from situs.ikut i where i.slug = kontes_soal.slug and i.id = u)
    and not situs.hasil_keluar(kontes_soal.slug)
    and not exists (select 1 from situs.pengelola p where p.id = u) then raise exception 'belum mulai'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('no', q.no, 'jenis', q.jenis, 'benar', q.benar, 'salah', q.salah, 'kosong', q.kosong,
    'isi', q.isi, 'sumber', q.sumber) order by q.no), '[]'::jsonb) from situs.soal q where q.slug = kontes_soal.slug);
end $$;

-- jawab: { "1": { "isi": "3/4", "kanon": "..." } }. kanon is the exact form that the browser
-- computes (scripts/lib/answers.js); a wrong one can only cost the sender their own points.
-- Five seconds are allowed for an answer that was already on its way at the deadline.
create or replace function public.kontes_simpan(slug text, jawab jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); i situs.ikut;
begin
  select * into i from situs.ikut where ikut.slug = kontes_simpan.slug and ikut.id = u for update;
  if not found or i.kumpul is not null or clock_timestamp() > i.batas + interval '5 seconds' then raise exception 'tutup'; end if;
  insert into situs.jawaban as j (slug, id, no, isi, kanon)
  select i.slug, u, q.no, situs.rapi(x.value ->> 'isi', 80), left(coalesce(x.value ->> 'kanon', ''), 200)
  from jsonb_each(kontes_simpan.jawab) x join situs.soal q on q.slug = i.slug and q.no::text = x.key
  on conflict on constraint jawaban_pkey do update set isi = excluded.isi, kanon = excluded.kanon, waktu = now();
  return jsonb_build_object('sekarang', situs.ms(clock_timestamp()));
end $$;

create or replace function public.kontes_kumpul(slug text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  update situs.ikut i set kumpul = least(now(), i.batas) where i.slug = kontes_kumpul.slug and i.id = u and i.kumpul is null;
  return situs.lembar(kontes_kumpul.slug, u);
end $$;

-- One photo of an essay answer, as base64. At most 6 for a problem and 700 KB each; together at
-- most 350 MB, because the free database holds 500 MB (kelola_foto_hapus makes room).
create or replace function public.kontes_foto_tambah(slug text, no integer, data text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); i situs.ikut; b bytea; f uuid;
begin
  select * into i from situs.ikut where ikut.slug = kontes_foto_tambah.slug and ikut.id = u for update;
  if not found or clock_timestamp() > situs.batas_foto(i) + interval '5 seconds' then raise exception 'tutup'; end if;
  if not exists (select 1 from situs.soal q where q.slug = i.slug and q.no = kontes_foto_tambah.no and q.jenis = 'uraian') then raise exception 'soal'; end if;
  if data is null or length(data) > 960000 then raise exception 'terlalu besar'; end if;
  begin b := decode(data, 'base64'); exception when others then raise exception 'bukan foto'; end;
  if length(b) < 100 or substr(b, 1, 3) <> '\xffd8ff'::bytea then raise exception 'bukan foto'; end if;
  if (select count(*) from situs.foto x where x.slug = i.slug and x.pemilik = u and x.no = kontes_foto_tambah.no) >= 6 then raise exception 'maksimal'; end if;
  if (select coalesce(sum(length(x.isi)), 0) from situs.foto x) > 350 * 1024 * 1024 then raise exception 'penuh'; end if;
  insert into situs.foto (slug, pemilik, no, isi) values (i.slug, u, kontes_foto_tambah.no, b) returning id into f;
  return jsonb_build_object('id', f, 'no', kontes_foto_tambah.no);
end $$;

create or replace function public.kontes_foto_hapus(foto uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); i situs.ikut;
begin
  select x.* into i from situs.foto f join situs.ikut x on x.slug = f.slug and x.id = f.pemilik where f.id = kontes_foto_hapus.foto and f.pemilik = u;
  if not found then return; end if;
  if clock_timestamp() > situs.batas_foto(i) + interval '5 seconds' then raise exception 'tutup'; end if;
  delete from situs.foto f where f.id = kontes_foto_hapus.foto;
end $$;

-- a photo for its owner or a manager
create or replace function public.kontes_foto(foto uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); t text;
begin
  select translate(encode(f.isi, 'base64'), E'\n', '') into t from situs.foto f
  where f.id = kontes_foto.foto and (f.pemilik = u or exists (select 1 from situs.pengelola p where p.id = u));
  if t is null then raise exception 'tidak ada'; end if;
  return t;
end $$;

-- After the results time: key, solutions, own score and the scoreboard.
create or replace function public.kontes_hasil(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); s text := kontes_hasil.slug;
begin
  if not situs.hasil_keluar(s) then raise exception 'belum'; end if;
  return jsonb_build_object(
    'soal', (select coalesce(jsonb_agg(jsonb_build_object('no', q.no, 'jenis', q.jenis, 'isi', q.isi, 'sumber', q.sumber,
        'jawaban', k.jawaban, 'bahas', k.bahas, 'jawabmu', j.isi, 'maks', q.benar, 'nilai', m.nilai, 'catatan', m.catatan,
        'foto', (select jsonb_agg(f.id order by f.waktu) from situs.foto f where f.slug = q.slug and f.no = q.no and f.pemilik = u),
        'benar', case when q.jenis = 'isian' and coalesce(j.isi, '') <> '' then j.kanon <> '' and j.kanon = k.kanon end) order by q.no), '[]'::jsonb)
      from situs.soal q left join situs.kunci k using (slug, no)
      left join situs.jawaban j on j.slug = q.slug and j.no = q.no and j.id = u
      left join situs.nilai_uraian m on m.slug = q.slug and m.no = q.no and m.id = u where q.slug = s),
    'nilai', (select to_jsonb(n) - 'id' from situs.nilai(s) n where n.id = u),
    'papan', (select coalesce(jsonb_agg(jsonb_build_object('nama', a.nama, 'sekolah', a.sekolah, 'provinsi', a.provinsi,
        'nilai', n.nilai, 'isian', n.isian, 'uraian', n.uraian, 'saya', n.id = u) order by n.nilai desc, a.nama), '[]'::jsonb)
      from situs.nilai(s) n join situs.anggota a on a.id = n.id));
end $$;

-- contests the caller took part in, for the account page; the score once the results are out
create or replace function public.kontes_riwayat() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('slug', k.slug, 'nama', k.nama, 'mulai', situs.ms(i.mulai), 'hasil', situs.ms(k.hasil),
      'asal', k.asal, 'nilai', n.nilai, 'maks', n.maks) order by i.mulai desc), '[]'::jsonb)
    from situs.ikut i join situs.kontes k on k.slug = i.slug
    left join lateral (select x.nilai, x.maks from situs.nilai(k.slug) x where situs.hasil_keluar(k.slug) and x.id = u) n on true
    where i.id = u);
end $$;

-- ------------------------------------------------------------------ site manager (kelola.html)
create or replace function public.kelola_anggota(cari text default '', mulai integer default 0) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c text := lower(situs.rapi(cari, 80));
begin
  perform situs.wajib_pengelola();
  return jsonb_build_object(
    'jumlah', (select count(*) from situs.anggota),
    'buku', (select coalesce(jsonb_agg(jsonb_build_object('slug', b.slug, 'judul', b.judul) order by b.judul), '[]'::jsonb) from situs.buku b),
    'pesanan', (select coalesce(jsonb_agg(jsonb_build_object('no', p.no, 'id', p.id, 'buku', p.buku, 'kelas', p.kelas, 'harga', p.harga, 'dibuat', situs.ms(p.dibuat),
        'nama', a.nama, 'sekolah', a.sekolah, 'wa', a.wa, 'email', us.email) order by p.no), '[]'::jsonb)
      from situs.pesanan p join situs.anggota a on a.id = p.id join auth.users us on us.id = p.id where p.status = 'menunggu'),
    'anggota', (select coalesce(jsonb_agg(to_jsonb(x) order by x.dibuat desc), '[]'::jsonb) from (
      select a.id, a.nama, a.peran, a.sekolah, a.provinsi, a.wa, us.email, situs.ms(a.dibuat) dibuat, m.kelas, situs.ms(m.sampai) sampai,
        (select coalesce(jsonb_object_agg(z.buku, jsonb_build_object('kelas', z.kelas, 'sampai', situs.ms(z.sampai))), '{}'::jsonb) from situs.keanggotaan z where z.id = a.id) punya
      from situs.anggota a join auth.users us on us.id = a.id left join situs.keanggotaan m on m.id = a.id and m.buku = 'osn-sma'
      where c = '' or strpos(lower(concat_ws(' ', a.nama, a.sekolah, a.provinsi, a.wa, us.email)), c) > 0
      order by a.dibuat desc limit 50 offset greatest(kelola_anggota.mulai, 0)) x));
end $$;

-- kelas 1 or 2 gives the membership (until `sampai`, or for life), null takes it away
drop function if exists public.kelola_kelas(uuid, integer, timestamptz);
create or replace function public.kelola_kelas(anggota uuid, kelas integer, sampai timestamptz default null, slug_buku text default 'osn-sma') returns void language plpgsql security definer set search_path = '' as $$
declare p uuid := situs.wajib_pengelola();
begin
  if kelola_kelas.kelas is null then
    delete from situs.keanggotaan m where m.id = kelola_kelas.anggota and m.buku = slug_buku;
  else
    insert into situs.keanggotaan (id, buku, kelas, sampai, oleh) values (kelola_kelas.anggota, slug_buku, kelola_kelas.kelas, kelola_kelas.sampai, p)
    on conflict on constraint keanggotaan_pkey do update set kelas = excluded.kelas, sampai = excluded.sampai, oleh = excluded.oleh, sejak = now();
    update situs.pesanan o set status = 'aktif', diproses = now() where o.id = kelola_kelas.anggota and o.buku = slug_buku and o.status = 'menunggu';
  end if;
end $$;

create or replace function public.kelola_batal(pesanan bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  update situs.pesanan p set status = 'batal', diproses = now() where p.no = kelola_batal.pesanan and p.status = 'menunggu';
end $$;

-- a new password for a member who forgot theirs, shown once to the manager; logs out every device
create or replace function public.kelola_sandi(anggota uuid) returns text language plpgsql security definer set search_path = '' as $$
declare baru text := substr(translate(encode(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 'base64'), '+/=0O1lI', ''), 1, 12);
begin
  perform situs.wajib_pengelola();
  if exists (select 1 from situs.pengelola p where p.id = kelola_sandi.anggota) then raise exception 'akun pengelola'; end if;
  update auth.users set encrypted_password = extensions.crypt(baru, extensions.gen_salt('bf', 10)), updated_at = now() where id = kelola_sandi.anggota;
  if not found then raise exception 'tidak ada'; end if;
  delete from auth.sessions where user_id = kelola_sandi.anggota;
  return baru;
end $$;

create or replace function public.kelola_kontes(slug text default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  if kelola_kontes.slug is null then
    return (select coalesce(jsonb_agg(jsonb_build_object('slug', k.slug, 'nama', k.nama, 'mulai', situs.ms(k.mulai), 'selesai', situs.ms(k.selesai), 'hasil', situs.ms(k.hasil),
      'peserta', (select count(*) from situs.ikut i where i.slug = k.slug), 'asal', k.asal, 'terbit', k.terbit, 'rilis', k.rilis,
      'isian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'isian'),
      'uraian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'uraian'),
      'belum', (select count(*) from (select distinct f.pemilik, f.no from situs.foto f where f.slug = k.slug
        and not exists (select 1 from situs.nilai_uraian m where m.slug = f.slug and m.id = f.pemilik and m.no = f.no)) x),
      'foto', (select coalesce(sum(length(f.isi)), 0) from situs.foto f where f.slug = k.slug)) order by k.mulai desc), '[]'::jsonb) from situs.kontes k);
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('nama', a.nama, 'sekolah', a.sekolah, 'provinsi', a.provinsi, 'email', us.email, 'wa', a.wa,
      'mulai', situs.ms(i.mulai), 'kumpul', situs.ms(coalesce(i.kumpul, case when now() >= i.batas then i.batas end)),
      'nilai', n.nilai, 'benar', n.benar, 'salah', n.salah, 'kosong', n.kosong, 'isian', n.isian, 'uraian', n.uraian) order by n.nilai desc, a.nama), '[]'::jsonb)
    from situs.ikut i join situs.nilai(kelola_kontes.slug) n on n.id = i.id join situs.anggota a on a.id = i.id join auth.users us on us.id = i.id
    where i.slug = kelola_kontes.slug);
end $$;

-- a contest as it was typed, to change it
create or replace function public.kelola_kontes_isi(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  return (select jsonb_build_object('slug', k.slug, 'terbit', k.terbit, 'naskah', k.naskah, 'peserta', (select count(*) from situs.ikut i where i.slug = k.slug))
    from situs.kontes k where k.slug = kelola_kontes_isi.slug and k.asal = 'kelola');
end $$;

-- Saves a contest from kelola-kontes.html and returns its address. p: slug (null for a new one),
-- terbit, nama, deskripsi, mulai, selesai, hasil (ms), durasi, unggah, medali, aturan, naskah and
-- soal [{no, jenis, benar, salah, kosong, isi, kanon, jawaban, bahas}] with the rendered text.
-- Once someone has started, problems can be corrected but not added, removed or changed in kind.
create or replace function public.kelola_kontes_simpan(p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare s text := p ->> 'slug'; dasar text; ada situs.kontes; mulai_ada boolean := false; t boolean := coalesce((p ->> 'terbit')::boolean, false); n integer := 1;
begin
  perform situs.wajib_pengelola();
  if length(situs.rapi(p ->> 'nama', 100)) < 3 then raise exception 'nama kontes'; end if;
  if jsonb_typeof(p -> 'soal') is distinct from 'array' or jsonb_array_length(p -> 'soal') > 100 or length(p::text) > 3000000 then raise exception 'soal'; end if;
  if t and (jsonb_array_length(p -> 'soal') = 0 or exists (select 1 from jsonb_array_elements(p -> 'soal') x
    where coalesce(x ->> 'isi', '') = '' or (x ->> 'jenis' = 'isian' and coalesce(x ->> 'kanon', '') = ''))) then raise exception 'soal belum lengkap'; end if;
  if s is null then
    dasar := coalesce(nullif(btrim(left(regexp_replace(lower(p ->> 'nama'), '[^a-z0-9]+', '-', 'g'), 50), '-'), ''), 'kontes');
    s := dasar;
    while s = 'ikut' or exists (select 1 from situs.kontes k where k.slug = s) loop n := n + 1; s := dasar || '-' || n; end loop;
  else
    select * into ada from situs.kontes k where k.slug = s and k.asal = 'kelola' for update;
    if not found then raise exception 'tidak ada'; end if;
    mulai_ada := exists (select 1 from situs.ikut i where i.slug = s);
    if mulai_ada and (not t or exists (select 1 from (select q.no, q.jenis from situs.soal q where q.slug = s) lama
      full join jsonb_to_recordset(p -> 'soal') baru (no integer, jenis text) on baru.no = lama.no
      where baru.jenis is distinct from lama.jenis)) then raise exception 'sudah ada peserta'; end if;
  end if;
  insert into situs.kontes (slug, asal, terbit, rilis, nama, deskripsi, mulai, selesai, hasil, durasi, unggah, medali, aturan, naskah)
  values (s, 'kelola', t, not exists (select 1 from jsonb_array_elements(p -> 'soal') x where x ->> 'jenis' = 'uraian'),
    situs.rapi(p ->> 'nama', 100), situs.rapi(p ->> 'deskripsi', 400),
    to_timestamp((p ->> 'mulai')::numeric / 1000), to_timestamp((p ->> 'selesai')::numeric / 1000), to_timestamp((p ->> 'hasil')::numeric / 1000),
    (p ->> 'durasi')::integer, least(greatest(coalesce((p ->> 'unggah')::integer, 10), 0), 180), nullif(p -> 'medali', 'null'::jsonb),
    coalesce(p -> 'aturan', '[]'::jsonb), p -> 'naskah')
  on conflict (slug) do update set terbit = excluded.terbit, rilis = case when mulai_ada then kontes.rilis else excluded.rilis end,
    nama = excluded.nama, deskripsi = excluded.deskripsi, mulai = excluded.mulai, selesai = excluded.selesai, hasil = excluded.hasil,
    durasi = excluded.durasi, unggah = excluded.unggah, medali = excluded.medali, aturan = excluded.aturan, naskah = excluded.naskah;
  if not mulai_ada then delete from situs.soal q where q.slug = s; end if;
  insert into situs.soal (slug, no, jenis, benar, salah, kosong, isi)
  select s, x.no, x.jenis, x.benar, x.salah, x.kosong, coalesce(x.isi, '')
  from jsonb_to_recordset(p -> 'soal') x (no integer, jenis text, benar numeric, salah numeric, kosong numeric, isi text)
  on conflict on constraint soal_pkey do update set benar = excluded.benar, salah = excluded.salah, kosong = excluded.kosong, isi = excluded.isi;
  insert into situs.kunci (slug, no, kanon, jawaban, bahas)
  select s, x.no, coalesce(x.kanon, ''), coalesce(x.jawaban, ''), coalesce(x.bahas, '')
  from jsonb_to_recordset(p -> 'soal') x (no integer, kanon text, jawaban text, bahas text)
  on conflict on constraint kunci_pkey do update set kanon = excluded.kanon, jawaban = excluded.jawaban, bahas = excluded.bahas;
  return s;
end $$;

-- only a contest that nobody has started
create or replace function public.kelola_kontes_hapus(slug text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  if exists (select 1 from situs.ikut i where i.slug = kelola_kontes_hapus.slug) then raise exception 'sudah ada peserta'; end if;
  delete from situs.kontes k where k.slug = kelola_kontes_hapus.slug and k.asal = 'kelola';
end $$;

-- announces the results (they appear at the results time, or at once when that has passed)
create or replace function public.kelola_kontes_umumkan(slug text, ya boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  update situs.kontes k set rilis = coalesce(ya, false) where k.slug = kelola_kontes_umumkan.slug;
end $$;

-- Essay answers of everyone whose time for photos is over. The manager sees a number, not a name.
create or replace function public.kelola_uraian(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := kelola_uraian.slug;
begin
  perform situs.wajib_pengelola();
  return jsonb_build_object(
    'nama', (select k.nama from situs.kontes k where k.slug = s),
    'menunggu', (select count(*) from situs.ikut i where i.slug = s and now() <= situs.batas_foto(i)),
    'soal', (select coalesce(jsonb_agg(jsonb_build_object('no', q.no, 'isi', q.isi, 'benar', q.benar, 'bahas', k.bahas) order by q.no), '[]'::jsonb)
      from situs.soal q left join situs.kunci k using (slug, no) where q.slug = s and q.jenis = 'uraian'),
    'lembar', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'peserta', x.nomor, 'no', x.no, 'foto', x.foto, 'nilai', m.nilai, 'catatan', m.catatan) order by x.no, x.nomor), '[]'::jsonb)
      from (select i.id, i.nomor, f.no, jsonb_agg(f.id order by f.waktu) foto
        from (select y.*, row_number() over (order by y.mulai, y.id) nomor, situs.batas_foto(y) habis from situs.ikut y where y.slug = s) i
        join situs.foto f on f.slug = s and f.pemilik = i.id where now() > i.habis group by i.id, i.nomor, f.no) x
      left join situs.nilai_uraian m on m.slug = s and m.id = x.id and m.no = x.no));
end $$;

create or replace function public.kelola_nilai(slug text, peserta uuid, no integer, nilai numeric, catatan text default '') returns void language plpgsql security definer set search_path = '' as $$
declare p uuid := situs.wajib_pengelola(); m numeric;
begin
  select q.benar into m from situs.soal q where q.slug = kelola_nilai.slug and q.no = kelola_nilai.no and q.jenis = 'uraian';
  if m is null or kelola_nilai.nilai is null or kelola_nilai.nilai < 0 or kelola_nilai.nilai > m then raise exception 'nilai'; end if;
  insert into situs.nilai_uraian as u (slug, id, no, nilai, catatan, oleh)
  values (kelola_nilai.slug, kelola_nilai.peserta, kelola_nilai.no, kelola_nilai.nilai, left(btrim(coalesce(kelola_nilai.catatan, '')), 1000), p)
  on conflict on constraint nilai_uraian_pkey do update set nilai = excluded.nilai, catatan = excluded.catatan, oleh = excluded.oleh, waktu = now();
end $$;

-- deletes the photos of a contest whose results are out, to make room; marks and scores stay
create or replace function public.kelola_foto_hapus(slug text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  if not situs.hasil_keluar(kelola_foto_hapus.slug) then raise exception 'belum'; end if;
  delete from situs.foto f where f.slug = kelola_foto_hapus.slug;
end $$;

-- ------------------------------------------------------------------ learning record of a member
-- Everything for belajar.html, simpanan.html and rencana/: what a member has solved, how it went,
-- bookmarks, private notes, the days with practice and the chosen training plan. This part stands
-- on its own (tables, functions and rights); only the member sees these rows.
create table if not exists situs.belajar_soal (
  id uuid not null references situs.anggota (id) on delete cascade,
  soal text not null,
  selesai boolean not null default false,
  waktu timestamptz,                                  -- when it was solved; null: marked before this existed
  rasa smallint check (rasa in (1, 2, 3)),            -- 1 could not do it, 2 with help, 3 alone
  simpan timestamptz,                                 -- bookmarked since
  catatan text not null default '',
  diubah timestamptz not null default now(),
  primary key (id, soal)
);
-- one row per day of practice (the member's own calendar day), with the problems of that day, so
-- that sending the same change twice never counts twice
create table if not exists situs.belajar_hari (
  id uuid not null references situs.anggota (id) on delete cascade,
  hari date not null, soal text[] not null default '{}',
  primary key (id, hari)
);
create table if not exists situs.belajar_atur (
  id uuid primary key references situs.anggota (id) on delete cascade,
  rencana text not null default '', mulai date, target smallint not null default 3 check (target between 1 and 20)
);
do $$ declare t text; begin
  foreach t in array array['belajar_soal', 'belajar_hari', 'belajar_atur'] loop
    execute format('alter table situs.%I enable row level security', t);
    execute format('revoke all on situs.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- soal: { id: { d: solved, w: when (ms), r: how it went, b: bookmarked (ms), c: note,
-- z: last change of one that could not be done } }, empty fields left out
create or replace function public.belajar_saya() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return jsonb_build_object(
    'soal', (select coalesce(jsonb_object_agg(s.soal, jsonb_strip_nulls(jsonb_build_object('d', case when s.selesai then 1 end,
        'w', situs.ms(s.waktu), 'r', s.rasa, 'b', situs.ms(s.simpan), 'c', nullif(s.catatan, ''),
        'z', case when s.rasa = 1 then situs.ms(s.diubah) end))), '{}'::jsonb)
      from situs.belajar_soal s where s.id = u),
    'hari', (select coalesce(jsonb_object_agg(h.hari, cardinality(h.soal)), '{}'::jsonb) from situs.belajar_hari h where h.id = u),
    'atur', (select jsonb_build_object('rencana', a.rencana, 'mulai', a.mulai, 'target', a.target) from situs.belajar_atur a where a.id = u));
end $$;

-- Changes of at most 200 problems: { id: { d, w, r, b, c, h } }. Only the fields that are present
-- change; null empties one. h: the day this counts for (or, when a mark is taken back, no longer
-- counts for). Returns the new counts of those days.
create or replace function public.belajar_simpan(perubahan jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); k text; v jsonb; h date; kini timestamptz := now(); harian date[] := '{}';
begin
  if jsonb_typeof(perubahan) is distinct from 'object' or (select count(*) from jsonb_object_keys(perubahan)) > 200 then raise exception 'terlalu banyak'; end if;
  -- one change of a member at a time, so that the limits below hold
  perform 1 from situs.anggota a where a.id = u for update;
  if (select count(*) from situs.belajar_soal s where s.id = u) > 12000 then raise exception 'penuh'; end if;
  for k, v in select * from jsonb_each(perubahan) loop
    if k !~ '^[a-z0-9][a-z0-9:._-]{0,119}$' or jsonb_typeof(v) <> 'object' then continue; end if;
    insert into situs.belajar_soal (id, soal) values (u, k) on conflict do nothing;
    update situs.belajar_soal s set
      selesai = case when v ? 'd' then coalesce(v ->> 'd', '0') = '1' else s.selesai end,
      -- the first time counts; a clock that runs ahead is set to now
      waktu = case when not v ? 'd' then s.waktu when coalesce(v ->> 'd', '0') <> '1' then null
        when coalesce((v ->> 'w')::numeric, 0) = 0 then s.waktu
        else coalesce(s.waktu, least(to_timestamp((v ->> 'w')::numeric / 1000), kini)) end,
      rasa = case when v ? 'r' then (v ->> 'r')::smallint else s.rasa end,
      simpan = case when not v ? 'b' then s.simpan when v ->> 'b' is null then null
        else coalesce(s.simpan, least(to_timestamp((v ->> 'b')::numeric / 1000), kini)) end,
      catatan = case when v ? 'c' then left(btrim(coalesce(v ->> 'c', '')), 4000) else s.catatan end,
      diubah = kini
    where s.id = u and s.soal = k;
    delete from situs.belajar_soal s where s.id = u and s.soal = k and not s.selesai and s.rasa is null and s.simpan is null and s.catatan = '';
    if v ->> 'h' is not null then
      h := (v ->> 'h')::date;
      -- a day of the last month up to tomorrow (time zones), at most 300 problems a day
      if v ->> 'd' = '0' and v ->> 'r' is null then -- a mark that was taken back
        update situs.belajar_hari b set soal = array_remove(b.soal, k) where b.id = u and b.hari = h;
        harian := harian || h;
      elsif h between kini::date - 31 and kini::date + 1 then
        insert into situs.belajar_hari as b (id, hari, soal) values (u, h, array[k])
        on conflict (id, hari) do update set soal = b.soal || excluded.soal where not b.soal @> excluded.soal and cardinality(b.soal) < 300;
        harian := harian || h;
      end if;
    end if;
  end loop;
  return jsonb_build_object('hari', (select coalesce(jsonb_object_agg(b.hari, cardinality(b.soal)), '{}'::jsonb)
    from situs.belajar_hari b where b.id = u and b.hari = any (harian)));
end $$;

create or replace function public.belajar_atur(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if coalesce(p ->> 'rencana', '') !~ '^[a-z0-9-]{0,40}$' then raise exception 'rencana'; end if;
  insert into situs.belajar_atur as a (id, rencana, mulai, target)
  values (u, coalesce(p ->> 'rencana', ''), (p ->> 'mulai')::date, least(greatest(coalesce((p ->> 'target')::integer, 3), 1), 20))
  on conflict (id) do update set rencana = excluded.rencana, mulai = excluded.mulai, target = excluded.target;
end $$;

do $$ declare f regprocedure; begin
  foreach f in array array['public.belajar_saya()', 'public.belajar_simpan(jsonb)', 'public.belajar_atur(jsonb)']::regprocedure[] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- ------------------------------------------------------------------ the deploy (secret key only)
create or replace function public.situs_kunci() returns jsonb language sql stable security definer set search_path = '' as
$$ select jsonb_object_agg(nama, nilai) from situs.kunci_isi $$;

-- Settings and official contests from the repository. Contests that are no longer sent stay as
-- they are, so a deleted file never deletes anyone's answers.
create or replace function public.situs_sinkron(data jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare k jsonb; n integer := 0;
begin
  insert into situs.pengaturan (kunci, nilai) select key, value from jsonb_each(data -> 'pengaturan')
  on conflict (kunci) do update set nilai = excluded.nilai;
  insert into situs.buku (slug, judul, harga)
  select x.slug, x.judul, x.harga from jsonb_to_recordset(coalesce(data -> 'buku', '[]'::jsonb)) x (slug text, judul text, harga jsonb)
  on conflict (slug) do update set judul = excluded.judul, harga = excluded.harga;
  for k in select * from jsonb_array_elements(data -> 'kontes') loop
    if exists (select 1 from situs.kontes x where x.slug = k ->> 'slug' and x.asal = 'kelola') then
      raise exception 'content/kontes/%.yml has the name of a contest made on the site: rename the file', k ->> 'slug';
    end if;
    insert into situs.kontes (slug, nama, mulai, selesai, hasil, durasi, medali)
    values (k ->> 'slug', k ->> 'nama', to_timestamp((k ->> 'mulai')::numeric / 1000), to_timestamp((k ->> 'selesai')::numeric / 1000),
      to_timestamp((k ->> 'hasil')::numeric / 1000), (k ->> 'durasi')::integer, nullif(k -> 'medali', 'null'::jsonb))
    on conflict (slug) do update set nama = excluded.nama, mulai = excluded.mulai, selesai = excluded.selesai, hasil = excluded.hasil, durasi = excluded.durasi, medali = excluded.medali;
    insert into situs.soal (slug, no, jenis, benar, salah, kosong, isi, sumber)
    select k ->> 'slug', x.no, x.jenis, x.benar, x.salah, x.kosong, x.isi, x.sumber
    from jsonb_to_recordset(k -> 'soal') x (no integer, jenis text, benar numeric, salah numeric, kosong numeric, isi text, sumber text)
    on conflict (slug, no) do update set jenis = excluded.jenis, benar = excluded.benar, salah = excluded.salah, kosong = excluded.kosong, isi = excluded.isi, sumber = excluded.sumber;
    insert into situs.kunci (slug, no, kanon, jawaban, bahas)
    select k ->> 'slug', x.no, x.kanon, x.jawaban, x.bahas
    from jsonb_to_recordset(k -> 'soal') x (no integer, kanon text, jawaban text, bahas text)
    on conflict (slug, no) do update set kanon = excluded.kanon, jawaban = excluded.jawaban, bahas = excluded.bahas;
    delete from situs.soal q where q.slug = k ->> 'slug' and q.no > jsonb_array_length(k -> 'soal');
    n := n + 1;
  end loop;
  return n;
end $$;

-- Makes a member a site manager. Only from the SQL Editor:
--   select situs.jadikan_pengelola('email@contoh.com');
create or replace function situs.jadikan_pengelola(surel text) returns text language plpgsql set search_path = '' as $$
declare u uuid;
begin
  select id into u from auth.users where lower(email) = lower(btrim(surel));
  if u is null then raise exception 'Belum ada akun dengan email %. Daftar dulu di situs.', surel; end if;
  insert into situs.pengelola (id) values (u) on conflict do nothing;
  return 'Selesai: ' || surel || ' sekarang pengelola situs.';
end $$;

-- ------------------------------------------------------------------ who may call what
-- Supabase lets everyone run new functions by default, so everything is closed first.
do $$ declare f record; begin
  for f in select p.oid::regprocedure as fn, n.nspname as s, p.proname as nama from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'situs' or (n.nspname = 'public' and (p.proname in ('akun_saya', 'simpan_profil', 'pesan_kelas', 'situs_kunci', 'situs_sinkron')
      or p.proname like 'kontes\_%' or p.proname like 'kelola\_%'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.fn);
    if f.s = 'public' then
      execute format('grant execute on function %s to %s', f.fn,
        case when f.nama like 'situs\_%' then 'service_role' when f.nama in ('kontes_saya', 'kontes_daftar') then 'anon, authenticated' else 'authenticated' end);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
