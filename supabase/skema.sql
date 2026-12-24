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
alter table situs.kontes add column if not exists penyelenggara text not null default '';
alter table situs.kontes add column if not exists sertifikat boolean not null default false;
alter table situs.kontes add column if not exists arsip boolean not null default false;
alter table situs.kontes add column if not exists diumumkan timestamptz;
-- '' : for every level
alter table situs.kontes add column if not exists jenjang text not null default '';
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

-- gugur: disqualified, with the reason. kode: number on the certificate. aktif: last sign of life.
alter table situs.ikut add column if not exists gugur boolean not null default false;
alter table situs.ikut add column if not exists alasan text not null default '';
alter table situs.ikut add column if not exists aktif timestamptz;
alter table situs.ikut add column if not exists kode text not null default upper(substr(encode(sha256(uuid_send(gen_random_uuid())), 'hex'), 1, 12));
create unique index if not exists ikut_kode on situs.ikut (kode);
create table if not exists situs.terdaftar (
  slug text not null references situs.kontes (slug) on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  waktu timestamptz not null default now(), primary key (slug, id)
);
create table if not exists situs.pengumuman (
  no bigint generated always as identity primary key,
  slug text not null references situs.kontes (slug) on delete cascade, isi text not null, waktu timestamptz not null default now()
);
create index if not exists pengumuman_kontes on situs.pengumuman (slug);
create table if not exists situs.tanya (
  no bigint generated always as identity primary key,
  slug text not null, id uuid not null, soal integer, isi text not null, waktu timestamptz not null default now(),
  jawaban text, dijawab timestamptz,
  foreign key (slug, id) references situs.ikut (slug, id) on delete cascade
);
create index if not exists tanya_kontes on situs.tanya (slug, id);
-- other answers that a manager accepts as right, next to the key
create table if not exists situs.kunci_lain (
  slug text not null, no integer not null, kanon text not null,
  primary key (slug, no, kanon), foreign key (slug, no) references situs.soal (slug, no) on delete cascade
);
create table if not exists situs.umpan (
  slug text not null, id uuid not null, nilai smallint not null check (nilai between 1 and 5), isi text not null default '',
  waktu timestamptz not null default now(),
  primary key (slug, id), foreign key (slug, id) references situs.ikut (slug, id) on delete cascade
);
-- Correctors: members who may mark the essays of one contest (soal null: all of them, else only
-- these problems), and the sheet that someone has open now.
create table if not exists situs.pemeriksa (
  slug text not null references situs.kontes (slug) on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade, primary key (slug, id)
);
alter table situs.pemeriksa add column if not exists soal integer[];
create table if not exists situs.dipegang (
  slug text not null, id uuid not null, no integer not null, oleh uuid not null, waktu timestamptz not null default now(),
  primary key (slug, id, no), foreign key (slug, id) references situs.ikut (slug, id) on delete cascade
);

-- Organizers who rent the site (penyelenggara.html, docs/rental.md). Each has a space of its own:
-- contests with kontes.lembaga = its slug, a team, a look and limits. lembaga null: a contest of the
-- site itself. sejak..sampai is the period that is paid for, terpakai the contests made in it.
create table if not exists situs.lembaga (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  nama text not null, tentang text not null default '', wa text not null default '', keperluan text not null default '',
  warna text not null default '#1B1B1B' check (warna ~ '^#[0-9A-Fa-f]{6}$'),
  logo text not null default '' check (logo = '' or (length(logo) <= 200000 and logo ~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$')),
  status text not null default 'menunggu' check (status in ('menunggu', 'aktif', 'henti', 'ditolak')),
  paket text not null default '', maks_kontes integer not null default 0, maks_peserta integer not null default 0, maks_foto integer not null default 0,
  tampil boolean not null default false, terpakai integer not null default 0,
  sejak timestamptz, sampai timestamptz, catatan text not null default '',
  dibuat timestamptz not null default now(), oleh uuid
);
create table if not exists situs.lembaga_tim (
  lembaga text not null references situs.lembaga (slug) on update cascade on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  peran text not null default 'pengurus' check (peran in ('pemilik', 'pengurus')),
  primary key (lembaga, id)
);
create index if not exists lembaga_tim_id on situs.lembaga_tim (id);
alter table situs.kontes add column if not exists lembaga text references situs.lembaga (slug) on update cascade;
create index if not exists kontes_lembaga on situs.kontes (lembaga) where lembaga is not null;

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

-- ---- One account for one mailbox. The login server already refuses the same address twice, whatever
-- the capitals. This also sees through the other ways to write one mailbox: dots and +words at Gmail,
-- +words at a few other providers. Accounts from before this rule keep working; kelola.html lists them.
create or replace function situs.kunci_surel(t text) returns text language sql immutable set search_path = '' as $$
  select case when d in ('gmail.com', 'googlemail.com') then replace(split_part(n, '+', 1), '.', '') || '@gmail.com'
    when d in ('outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'proton.me', 'protonmail.com') then split_part(n, '+', 1) || '@' || d
    else n || '@' || d end
  from (select regexp_replace(x, '@[^@]*$', '') n, substring(x from '[^@]*$') d from (select lower(btrim(t)) x) a) b
$$;
-- PT409: the login server passes a code of this form on to the page (src/assets/js/server.js)
create or replace function situs.jaga_surel(u uuid, surel text) returns void language plpgsql set search_path = '' as $$
declare k text := situs.kunci_surel(surel);
begin
  if coalesce(k, '') = '' then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('surel:' || k, 0)); -- two sign-ups at the same moment
  if exists (select 1 from auth.users x where x.id <> u and situs.kunci_surel(x.email) = k) then raise sqlstate 'PT409' using message = 'surel dipakai'; end if;
end $$;
create or replace function situs.anggota_surel() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if situs.kunci_surel(new.email) is distinct from situs.kunci_surel(old.email) then perform situs.jaga_surel(new.id, new.email); end if;
  return new;
end $$;

-- a member row for every new account, from the data of the signup form
create or replace function situs.anggota_baru() returns trigger language plpgsql security definer set search_path = '' as $$
declare d jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  perform situs.jaga_surel(new.id, new.email);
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
  if not exists (select 1 from pg_trigger where tgname = 'situs_anggota_surel' and tgrelid = 'auth.users'::regclass) then
    create trigger situs_anggota_surel after update of email on auth.users for each row execute function situs.anggota_surel();
  end if;
end $$;

create or replace function situs.jawaban_benar(s text, n integer, k text) returns boolean language sql stable set search_path = '' as $$
  select coalesce(k, '') <> '' and (exists (select 1 from situs.kunci x where x.slug = s and x.no = n and x.kanon = k)
    or exists (select 1 from situs.kunci_lain x where x.slug = s and x.no = n and x.kanon = k))
$$;

-- ---- Who may do what with a contest. Every function below asks one of these and nothing else, so
-- other rules (an organizer with contests of their own) only have to change them.
-- boleh_kelola: runs this contest. boleh_buat_kontes: may make new ones.
-- A site manager runs every contest; the team of an organizer only those of its own space, while
-- the site manager has not stopped it.
create or replace function situs.pengelola_situs() returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from situs.pengelola p where p.id = auth.uid())
$$;
create or replace function situs.boleh_lembaga(l text) returns boolean language sql stable set search_path = '' as $$
  select situs.pengelola_situs() or exists (select 1 from situs.lembaga x join situs.lembaga_tim t on t.lembaga = x.slug
    where x.slug = l and x.status = 'aktif' and t.id = auth.uid())
$$;
create or replace function situs.boleh_kelola(s text) returns boolean language sql stable set search_path = '' as $$
  select situs.pengelola_situs() or exists (select 1 from situs.kontes k where k.slug = s and k.lembaga is not null and situs.boleh_lembaga(k.lembaga))
$$;
create or replace function situs.boleh_buat_kontes() returns boolean language sql stable set search_path = '' as $$
  select situs.pengelola_situs() or exists (select 1 from situs.lembaga x join situs.lembaga_tim t on t.lembaga = x.slug where x.status = 'aktif' and t.id = auth.uid())
$$;
-- email and phone number of a participant: for site managers only, never for an organizer
create or replace function situs.kontak(t text) returns text language sql stable set search_path = '' as $$
  select case when situs.pengelola_situs() then t else '' end
$$;
create or replace function situs.wajib_kelola(s text) returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if s is null or not situs.boleh_kelola(s) then raise exception 'bukan pengelola'; end if;
  return u;
end $$;
create or replace function situs.wajib_buat_kontes() returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if not situs.boleh_buat_kontes() then raise exception 'bukan pengelola'; end if;
  return u;
end $$;

-- A corrector may see essays only once the contest has ended for everyone (someone who runs the
-- contest, at any time), only the problems given to them (n null: any), and never their own.
create or replace function situs.boleh_periksa(s text, n integer default null) returns boolean language sql stable set search_path = '' as $$
  select situs.boleh_kelola(s) or exists (select 1 from situs.pemeriksa p join situs.kontes k on k.slug = p.slug
    where p.slug = s and p.id = auth.uid() and now() >= k.selesai and (n is null or p.soal is null or n = any (p.soal)))
$$;
create or replace function situs.wajib_periksa(s text, n integer default null) returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if not situs.boleh_periksa(s, n) then
    if exists (select 1 from situs.pemeriksa p join situs.kontes k on k.slug = p.slug where p.slug = s and p.id = u and now() < k.selesai) then raise exception 'belum selesai'; end if;
    raise exception 'bukan pemeriksa';
  end if;
  return u;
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
    select coalesce(sum(case when x.kosong then x.nkosong when x.benar then x.nbenar else x.nsalah end), 0) isian,
      coalesce(sum(x.nbenar), 0) maks,
      count(*) filter (where not x.kosong and x.benar) benar,
      count(*) filter (where not x.kosong and not x.benar) salah,
      count(*) filter (where x.kosong) kosong
    from (select q.benar nbenar, q.salah nsalah, q.kosong nkosong, coalesce(j.isi, '') = '' kosong, situs.jawaban_benar(q.slug, q.no, j.kanon) benar
      from situs.soal q left join situs.jawaban j on j.slug = i.slug and j.id = i.id and j.no = q.no
      where q.slug = i.slug and q.jenis = 'isian') x) a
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

-- essay answers that can be marked (time for photos over), of some problems (n null: all)
create or replace function situs.lembar_uraian(s text, n integer[]) returns table (id uuid, no integer, dinilai boolean, oleh uuid) language sql stable set search_path = '' as $$
  select i.id, f.no, m.id is not null, m.oleh from situs.ikut i
  join (select distinct x.pemilik, x.no from situs.foto x where x.slug = s) f on f.pemilik = i.id
  left join situs.nilai_uraian m on m.slug = s and m.id = i.id and m.no = f.no
  where i.slug = s and now() > situs.batas_foto(i) and (n is null or f.no = any (n))
$$;

-- results are out: their time has come and the manager has announced them
create or replace function situs.hasil_keluar(s text) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from situs.kontes k where k.slug = s and k.terbit and k.rilis and now() >= k.hasil)
$$;

-- The results never come out while someone is still working or sending photos: their time moves back
-- to the last deadline, in the form of the editor (naskah) too.
create or replace function situs.tunda_hasil(s text) returns void language sql set search_path = '' as $$
  update situs.kontes k set hasil = x.t, naskah = k.naskah || jsonb_build_object('hasil', to_char(x.t at time zone 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI'))
  from (select date_trunc('minute', max(i.batas) + make_interval(mins => max(case when exists (select 1 from situs.soal q where q.slug = s and q.jenis = 'uraian') then c.unggah else 0 end)) + interval '59 seconds') t
    from situs.ikut i join situs.kontes c on c.slug = i.slug where i.slug = s and i.kumpul is null and i.batas > now()) x
  where k.slug = s and x.t > k.hasil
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
    'batasFoto', situs.ms(situs.batas_foto(i)), 'gugur', i.gugur, 'alasan', i.alasan,
    'umpan', (select jsonb_build_object('nilai', f.nilai, 'isi', f.isi) from situs.umpan f where f.slug = s and f.id = u),
    'tanya', coalesce((select jsonb_agg(jsonb_build_object('no', t.no, 'soal', t.soal, 'isi', t.isi, 'waktu', situs.ms(t.waktu), 'jawaban', t.jawaban) order by t.no) from situs.tanya t where t.slug = s and t.id = u), '[]'::jsonb),
    'foto', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'no', f.no) order by f.waktu) from situs.foto f where f.slug = s and f.pemilik = u), '[]'::jsonb),
    'jawab', coalesce((select jsonb_object_agg(j.no, j.isi) from situs.jawaban j where j.slug = s and j.id = u), '{}'::jsonb))
  from situs.ikut i where i.slug = s and i.id = u
$$;

-- Announcements. Those made during the contest can say something about the problems, so until the
-- end only participants and managers get them.
create or replace function situs.pesan_kontes(s text, u uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('no', p.no, 'isi', p.isi, 'waktu', situs.ms(p.waktu)) order by p.no desc), '[]'::jsonb)
  from situs.pengumuman p join situs.kontes k on k.slug = p.slug
  where p.slug = s and (p.waktu < k.mulai or now() >= k.selesai or exists (select 1 from situs.ikut i where i.slug = s and i.id = u) or situs.boleh_kelola(s))
$$;

-- schedule, the server's clock and the caller's attempt (null for visitors and before starting)
create or replace function public.kontes_saya(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k situs.kontes;
begin
  select * into k from situs.kontes where kontes.slug = kontes_saya.slug
    and (kontes.terbit or situs.boleh_kelola(kontes.slug));
  if not found then raise exception 'tidak ada'; end if;
  return jsonb_build_object('sekarang', situs.ms(now()), 'mulai', situs.ms(k.mulai), 'selesai', situs.ms(k.selesai),
    'hasil', situs.ms(k.hasil), 'durasi', k.durasi, 'medali', k.medali, 'ikut', situs.lembar(k.slug, auth.uid()),
    'nama', k.nama, 'deskripsi', k.deskripsi, 'aturan', k.aturan, 'terbit', k.terbit, 'rilis', k.rilis, 'unggah', k.unggah,
    'penyelenggara', k.penyelenggara, 'jenjang', k.jenjang, 'sertifikat', k.sertifikat, 'pengumuman', situs.pesan_kontes(k.slug, auth.uid()),
    'terdaftar', exists (select 1 from situs.terdaftar d where d.slug = k.slug and d.id = auth.uid()),
    'pendaftar', (select count(*) from (select d.id from situs.terdaftar d where d.slug = k.slug union select i.id from situs.ikut i where i.slug = k.slug) x),
    'isian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'isian'),
    'uraian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'uraian'));
end $$;

-- the published contests that were made on the site, for the list of contests; the same for everyone
create or replace function public.kontes_daftar() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', k.slug, 'nama', k.nama, 'deskripsi', k.deskripsi, 'penyelenggara', k.penyelenggara, 'jenjang', k.jenjang, 'mulai', situs.ms(k.mulai),
      'selesai', situs.ms(k.selesai), 'hasil', situs.ms(k.hasil), 'keluar', situs.hasil_keluar(k.slug), 'durasi', k.durasi, 'sekarang', situs.ms(now()),
      'pendaftar', (select count(*) from (select d.id from situs.terdaftar d where d.slug = k.slug union select i.id from situs.ikut i where i.slug = k.slug) x),
      'isian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'isian'),
      'uraian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'uraian')) order by k.mulai desc), '[]'::jsonb)
  from situs.kontes k where k.terbit and k.asal = 'kelola' and not k.arsip
    and (k.lembaga is null or exists (select 1 from situs.lembaga l where l.slug = k.lembaga and l.tampil and l.status = 'aktif'))
$$;

-- the caller's place in the contests that are not over long ago: { slug: terdaftar | kerja | kumpul }.
-- Apart from the list, so that the list needs no login and can be shown at once.
create or replace function public.kontes_statusku() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return (select coalesce(jsonb_object_agg(x.slug, x.s), '{}'::jsonb) from (
    select i.slug, case when i.kumpul is not null or now() >= i.batas then 'kumpul' else 'kerja' end s from situs.ikut i where i.id = u
    union all select d.slug, 'terdaftar' from situs.terdaftar d where d.id = u and not exists (select 1 from situs.ikut i where i.slug = d.slug and i.id = u)) x);
end $$;

create or replace function public.kontes_mulai(slug text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); k situs.kontes;
begin
  select * into k from situs.kontes where kontes.slug = kontes_mulai.slug;
  if not found or not k.terbit or now() < k.mulai or now() >= k.selesai then raise exception 'tutup'; end if;
  if exists (select 1 from situs.pemeriksa p where p.slug = k.slug and p.id = u) then raise exception 'pemeriksa'; end if;
  insert into situs.ikut (slug, id, batas)
  values (k.slug, u, case when k.durasi > 0 then least(now() + make_interval(mins => k.durasi), k.selesai) else k.selesai end)
  on conflict do nothing;
  return situs.lembar(k.slug, u);
end $$;

-- signing up before the start (ya false: taking it back); it is not needed for taking part
create or replace function public.kontes_ikuti(slug text, ya boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if not exists (select 1 from situs.kontes k where k.slug = kontes_ikuti.slug and k.terbit and now() < k.selesai) then raise exception 'tutup'; end if;
  if ya then insert into situs.terdaftar (slug, id) values (kontes_ikuti.slug, u) on conflict do nothing;
  else delete from situs.terdaftar d where d.slug = kontes_ikuti.slug and d.id = u; end if;
end $$;

-- The contest room asks this every half minute: own deadline (a manager can change it), announcements
-- and answers to own questions.
create or replace function public.kontes_denyut(slug text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  update situs.ikut i set aktif = now() where i.slug = kontes_denyut.slug and i.id = u;
  return jsonb_build_object('sekarang', situs.ms(now()), 'ikut', situs.lembar(kontes_denyut.slug, u), 'pengumuman', situs.pesan_kontes(kontes_denyut.slug, u));
end $$;

-- a question to the organizers while working; soal null: not about one problem
create or replace function public.kontes_tanya(slug text, soal integer, isi text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); i situs.ikut; t text := left(btrim(coalesce(isi, '')), 600);
begin
  select * into i from situs.ikut x where x.slug = kontes_tanya.slug and x.id = u for update;
  if not found or i.kumpul is not null or now() > i.batas then raise exception 'tutup'; end if;
  if length(t) < 3 then raise exception 'pertanyaan'; end if;
  if (select count(*) from situs.tanya x where x.slug = i.slug and x.id = u) >= 10 then raise exception 'maksimal'; end if;
  insert into situs.tanya (slug, id, soal, isi) values (i.slug, u, (select q.no from situs.soal q where q.slug = i.slug and q.no = kontes_tanya.soal), t);
end $$;

create or replace function public.kontes_umpan(slug text, nilai integer, isi text default '') returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if not exists (select 1 from situs.ikut i where i.slug = kontes_umpan.slug and i.id = u and (i.kumpul is not null or now() >= i.batas)) then raise exception 'tutup'; end if;
  if kontes_umpan.nilai is null or kontes_umpan.nilai not between 1 and 5 then raise exception 'nilai'; end if;
  insert into situs.umpan as f (slug, id, nilai, isi) values (kontes_umpan.slug, u, kontes_umpan.nilai, left(btrim(coalesce(kontes_umpan.isi, '')), 1000))
  on conflict on constraint umpan_pkey do update set nilai = excluded.nilai, isi = excluded.isi, waktu = now();
end $$;

-- What a certificate says, for anyone who has its number (that is how it can be checked).
create or replace function public.kontes_sertifikat(kode text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('nama', a.nama, 'sekolah', a.sekolah, 'kontes', k.nama, 'penyelenggara', k.penyelenggara, 'mulai', situs.ms(k.mulai), 'kode', i.kode, 'terbit', situs.ms(greatest(k.hasil, k.diumumkan)),
    'nilai', n.nilai, 'maks', n.maks, 'medali', k.medali, 'peserta', (select count(*) from situs.ikut x where x.slug = k.slug and not x.gugur),
    'peringkat', (select 1 + count(*) from situs.nilai(k.slug) y join situs.ikut z on z.slug = k.slug and z.id = y.id where not z.gugur and y.nilai > n.nilai))
  from situs.ikut i join situs.kontes k on k.slug = i.slug join situs.anggota a on a.id = i.id
  join lateral (select * from situs.nilai(k.slug) x where x.id = i.id) n on true
  where i.kode = upper(btrim(kontes_sertifikat.kode)) and k.sertifikat and not i.gugur and situs.hasil_keluar(k.slug)
$$;

-- Problems: only for someone whose own time has started, or for every member after the results.
create or replace function public.kontes_soal(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if not exists (select 1 from situs.ikut i where i.slug = kontes_soal.slug and i.id = u)
    and not situs.hasil_keluar(kontes_soal.slug)
    and not situs.boleh_kelola(kontes_soal.slug) then raise exception 'belum mulai'; end if;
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
  if not found or i.kumpul is not null or clock_timestamp() > i.batas + interval '5 seconds'
    or (situs.hasil_keluar(i.slug) and exists (select 1 from situs.kontes k where k.slug = i.slug and clock_timestamp() > k.hasil + interval '5 seconds')) then raise exception 'tutup'; end if;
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

-- a photo for its owner or someone who may mark it
create or replace function public.kontes_foto(foto uuid) returns text language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); t text;
begin
  select translate(encode(f.isi, 'base64'), E'\n', '') into t from situs.foto f
  where f.id = kontes_foto.foto and (f.pemilik = u or situs.boleh_periksa(f.slug, f.no));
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
        'jawaban', k.jawaban, 'bahas', k.bahas, 'jawabmu', j.isi, 'salah', q.salah, 'kosong', q.kosong,
        -- every accepted answer, so that the contest can be repeated as practice in the browser
        'kanon', case when q.jenis = 'isian' then (select jsonb_agg(z.kanon) from (select k.kanon where k.kanon <> '' union select l.kanon from situs.kunci_lain l where l.slug = q.slug and l.no = q.no) z) end, 'maks', q.benar, 'nilai', m.nilai, 'catatan', m.catatan,
        'foto', (select jsonb_agg(f.id order by f.waktu) from situs.foto f where f.slug = q.slug and f.no = q.no and f.pemilik = u),
        'benar', case when q.jenis = 'isian' and coalesce(j.isi, '') <> '' then situs.jawaban_benar(q.slug, q.no, j.kanon) end,
        'rata', case when q.jenis = 'isian'
          then (select round(100.0 * count(*) filter (where situs.jawaban_benar(q.slug, q.no, y.kanon)) / nullif((select count(*) from situs.ikut z where z.slug = s and not z.gugur), 0)) from situs.jawaban y join situs.ikut z on z.slug = y.slug and z.id = y.id and not z.gugur where y.slug = s and y.no = q.no)
          else (select round(100.0 * coalesce(sum(y.nilai), 0) / nullif(q.benar * (select count(*) from situs.ikut z where z.slug = s and not z.gugur), 0)) from situs.nilai_uraian y join situs.ikut z on z.slug = y.slug and z.id = y.id and not z.gugur where y.slug = s and y.no = q.no) end) order by q.no), '[]'::jsonb)
      from situs.soal q left join situs.kunci k using (slug, no)
      left join situs.jawaban j on j.slug = q.slug and j.no = q.no and j.id = u
      left join situs.nilai_uraian m on m.slug = q.slug and m.no = q.no and m.id = u where q.slug = s),
    'nilai', (select to_jsonb(n) - 'id' from situs.nilai(s) n where n.id = u),
    'papan', (select coalesce(jsonb_agg(jsonb_build_object('nama', a.nama, 'sekolah', a.sekolah, 'provinsi', a.provinsi,
        'nilai', n.nilai, 'isian', n.isian, 'uraian', n.uraian, 'saya', n.id = u) order by n.nilai desc, a.nama), '[]'::jsonb)
      from situs.nilai(s) n join situs.anggota a on a.id = n.id join situs.ikut i on i.slug = s and i.id = n.id where not i.gugur),
    'kode', (select i.kode from situs.ikut i join situs.kontes k on k.slug = i.slug where i.slug = s and i.id = u and k.sertifikat and not i.gugur));
end $$;

-- contests the caller took part in, for the account page and kontes/saya.html; score, rank and
-- number of participants once the results are out
create or replace function public.kontes_riwayat() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('slug', k.slug, 'nama', k.nama, 'mulai', situs.ms(i.mulai), 'hasil', situs.ms(k.hasil),
      'asal', k.asal, 'jenjang', k.jenjang, 'penyelenggara', k.penyelenggara, 'medali', k.medali, 'gugur', i.gugur, 'rilis', k.rilis,
      'batas', situs.ms(i.batas), 'kumpul', situs.ms(case when i.kumpul is not null then i.kumpul when now() >= i.batas then i.batas end),
      'nilai', n.nilai, 'maks', n.maks, 'peringkat', n.peringkat, 'peserta', n.peserta,
      'kode', case when k.sertifikat and not i.gugur and n.nilai is not null then i.kode end) order by i.mulai desc), '[]'::jsonb)
    from situs.ikut i join situs.kontes k on k.slug = i.slug
    left join lateral (select y.* from (select x.id, x.nilai, x.maks, case when not z.gugur then rank() over (partition by z.gugur order by x.nilai desc) end peringkat, count(*) filter (where not z.gugur) over () peserta
      from situs.nilai(k.slug) x join situs.ikut z on z.slug = k.slug and z.id = x.id where situs.hasil_keluar(k.slug)) y where y.id = u) n on true
    where i.id = u);
end $$;

-- Season table (kontes/peringkat.html) of one calendar year in WIB; without a year the newest one.
-- Each contest of the site itself gives 0 to 100 points: the score as a percentage of the highest
-- possible one. Contests of organizers, hidden ones, and those without results do not count.
-- The first 100 and the caller's own row; the same people and data as on the scoreboards.
create or replace function public.kontes_musim(tahun integer default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); th integer[]; t integer;
begin
  select array_agg(distinct extract(year from k.mulai at time zone 'Asia/Jakarta')::integer) into th
    from situs.kontes k where k.lembaga is null and not k.arsip and situs.hasil_keluar(k.slug) and exists (select 1 from situs.ikut i where i.slug = k.slug and not i.gugur);
  t := case when kontes_musim.tahun = any (th) then kontes_musim.tahun else (select max(x) from unnest(th) x) end;
  return (with k as (select k.* from situs.kontes k where k.lembaga is null and not k.arsip and situs.hasil_keluar(k.slug) and extract(year from k.mulai at time zone 'Asia/Jakarta') = t),
    n as (select k.slug, x.id, round(100 * greatest(x.nilai, 0) / x.maks, 1) poin,
        case when x.nilai >= (k.medali ->> 'emas')::numeric then 1 when x.nilai >= (k.medali ->> 'perak')::numeric then 2 when x.nilai >= (k.medali ->> 'perunggu')::numeric then 3 end m
      from k cross join lateral situs.nilai(k.slug) x join situs.ikut i on i.slug = k.slug and i.id = x.id and not i.gugur where x.maks > 0),
    p as (select n.id, sum(n.poin) poin, count(*) ikut, count(*) filter (where n.m = 1) emas, count(*) filter (where n.m = 2) perak, count(*) filter (where n.m = 3) perunggu,
        rank() over (order by sum(n.poin) desc) peringkat from n group by n.id)
    select jsonb_build_object('tahun', t, 'pilihan', coalesce((select jsonb_agg(x order by x desc) from unnest(th) x), '[]'::jsonb),
      'kontes', (select count(*) from k where exists (select 1 from n where n.slug = k.slug)), 'peserta', (select count(*) from p),
      'papan', (select coalesce(jsonb_agg(jsonb_build_object('peringkat', q.peringkat, 'nama', a.nama, 'sekolah', a.sekolah, 'provinsi', a.provinsi, 'poin', q.poin, 'ikut', q.ikut,
          'emas', q.emas, 'perak', q.perak, 'perunggu', q.perunggu, 'saya', q.id = u) order by q.peringkat, a.nama), '[]'::jsonb)
        from (select p.*, row_number() over (order by p.peringkat, b.nama, p.id) urut from p join situs.anggota b on b.id = p.id) q join situs.anggota a on a.id = q.id where q.urut <= 100 or q.id = u)));
end $$;

-- ------------------------------------------------------------------ site manager (kelola.html)
create or replace function public.kelola_anggota(cari text default '', mulai integer default 0) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c text := lower(situs.rapi(cari, 80));
begin
  perform situs.wajib_pengelola();
  return jsonb_build_object(
    'jumlah', (select count(*) from situs.anggota),
    -- accounts of one mailbox, from before jaga_surel, with what each of them holds
    'kembar', (select coalesce(jsonb_agg(y.isi order by y.awal), '[]'::jsonb) from (
      select min(a.dibuat) awal, jsonb_agg(jsonb_build_object('id', a.id, 'nama', a.nama, 'email', us.email, 'wa', a.wa, 'dibuat', situs.ms(a.dibuat),
        'buku', (select count(*) from situs.keanggotaan z where z.id = a.id), 'kontes', (select count(*) from situs.ikut i where i.id = a.id)) order by a.dibuat) isi
      from auth.users us join situs.anggota a on a.id = us.id where coalesce(us.email, '') <> '' group by situs.kunci_surel(us.email) having count(*) > 1) y),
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
  if kelola_kontes.slug is null then
    perform situs.wajib_buat_kontes();
    return (select coalesce(jsonb_agg(jsonb_build_object('slug', k.slug, 'nama', k.nama, 'mulai', situs.ms(k.mulai), 'selesai', situs.ms(k.selesai), 'hasil', situs.ms(k.hasil),
      'peserta', (select count(*) from situs.ikut i where i.slug = k.slug), 'asal', k.asal, 'terbit', k.terbit, 'rilis', k.rilis,
      'isian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'isian'),
      'uraian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'uraian'),
      'belum', (select count(*) from (select distinct f.pemilik, f.no from situs.foto f where f.slug = k.slug
        and not exists (select 1 from situs.nilai_uraian m where m.slug = f.slug and m.id = f.pemilik and m.no = f.no)) x),
      'foto', (select coalesce(sum(length(f.isi)), 0) from situs.foto f where f.slug = k.slug), 'arsip', k.arsip,
      'pendaftar', (select count(*) from (select d.id from situs.terdaftar d where d.slug = k.slug union select i.id from situs.ikut i where i.slug = k.slug) x),
      'tanya', (select count(*) from situs.tanya t where t.slug = k.slug and t.jawaban is null)) order by k.mulai desc), '[]'::jsonb) from situs.kontes k where situs.boleh_kelola(k.slug));
  end if;
  perform situs.wajib_kelola(kelola_kontes.slug);
  return (select coalesce(jsonb_agg(jsonb_build_object('nama', a.nama, 'sekolah', a.sekolah, 'provinsi', a.provinsi, 'email', situs.kontak(us.email), 'wa', situs.kontak(a.wa),
      'mulai', situs.ms(i.mulai), 'kumpul', situs.ms(coalesce(i.kumpul, case when now() >= i.batas then i.batas end)),
      'nilai', n.nilai, 'benar', n.benar, 'salah', n.salah, 'kosong', n.kosong, 'isian', n.isian, 'uraian', n.uraian, 'gugur', i.gugur) order by n.nilai desc, a.nama), '[]'::jsonb)
    from situs.ikut i join situs.nilai(kelola_kontes.slug) n on n.id = i.id join situs.anggota a on a.id = i.id join auth.users us on us.id = i.id
    where i.slug = kelola_kontes.slug);
end $$;

-- a contest as it was typed, to change it
create or replace function public.kelola_kontes_isi(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola(kelola_kontes_isi.slug);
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
  if s is null then perform situs.wajib_buat_kontes(); else perform situs.wajib_kelola(s); end if;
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
  -- corrected times also count for those who are working, except for whoever got extra time
  if mulai_ada then
    update situs.ikut i set batas = case when (p ->> 'durasi')::integer > 0 then least(i.mulai + make_interval(mins => (p ->> 'durasi')::integer), to_timestamp((p ->> 'selesai')::numeric / 1000)) else to_timestamp((p ->> 'selesai')::numeric / 1000) end
    where i.slug = s and i.kumpul is null and i.batas > now()
      and abs(extract(epoch from i.batas - case when ada.durasi > 0 then least(i.mulai + make_interval(mins => ada.durasi), ada.selesai) else ada.selesai end)) < 60;
  end if;
  insert into situs.kontes (slug, asal, terbit, rilis, nama, deskripsi, mulai, selesai, hasil, durasi, unggah, medali, aturan, naskah, penyelenggara, sertifikat, jenjang)
  values (s, 'kelola', t, not exists (select 1 from jsonb_array_elements(p -> 'soal') x where x ->> 'jenis' = 'uraian'),
    situs.rapi(p ->> 'nama', 100), situs.rapi(p ->> 'deskripsi', 400),
    to_timestamp((p ->> 'mulai')::numeric / 1000), to_timestamp((p ->> 'selesai')::numeric / 1000), to_timestamp((p ->> 'hasil')::numeric / 1000),
    (p ->> 'durasi')::integer, least(greatest(coalesce((p ->> 'unggah')::integer, 10), 0), 180), nullif(p -> 'medali', 'null'::jsonb),
    coalesce(p -> 'aturan', '[]'::jsonb), p -> 'naskah', situs.rapi(p ->> 'penyelenggara', 100), coalesce((p ->> 'sertifikat')::boolean, false),
    case when p ->> 'jenjang' in ('SD', 'SMP', 'SMA') then p ->> 'jenjang' else '' end)
  on conflict (slug) do update set terbit = excluded.terbit, rilis = case when mulai_ada then kontes.rilis else excluded.rilis end,
    nama = excluded.nama, deskripsi = excluded.deskripsi, mulai = excluded.mulai, selesai = excluded.selesai, hasil = excluded.hasil,
    durasi = excluded.durasi, unggah = excluded.unggah, medali = excluded.medali, aturan = excluded.aturan, naskah = excluded.naskah,
    penyelenggara = excluded.penyelenggara, sertifikat = excluded.sertifikat, jenjang = excluded.jenjang;
  if not mulai_ada then delete from situs.soal q where q.slug = s; end if;
  insert into situs.soal (slug, no, jenis, benar, salah, kosong, isi)
  select s, x.no, x.jenis, x.benar, x.salah, x.kosong, coalesce(x.isi, '')
  from jsonb_to_recordset(p -> 'soal') x (no integer, jenis text, benar numeric, salah numeric, kosong numeric, isi text)
  on conflict on constraint soal_pkey do update set benar = excluded.benar, salah = excluded.salah, kosong = excluded.kosong, isi = excluded.isi;
  insert into situs.kunci (slug, no, kanon, jawaban, bahas)
  select s, x.no, coalesce(x.kanon, ''), coalesce(x.jawaban, ''), coalesce(x.bahas, '')
  from jsonb_to_recordset(p -> 'soal') x (no integer, kanon text, jawaban text, bahas text)
  on conflict on constraint kunci_pkey do update set kanon = excluded.kanon, jawaban = excluded.jawaban, bahas = excluded.bahas;
  if mulai_ada then perform situs.tunda_hasil(s); end if;
  return s;
end $$;

-- A contest that someone has started goes only together with its exact name: the answers, photos
-- and marks of every participant go with it.
drop function if exists public.kelola_kontes_hapus(text);
create or replace function public.kelola_kontes_hapus(slug text, nama text default null) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola(kelola_kontes_hapus.slug);
  if exists (select 1 from situs.ikut i where i.slug = kelola_kontes_hapus.slug)
    and not exists (select 1 from situs.kontes k where k.slug = kelola_kontes_hapus.slug and k.nama = btrim(kelola_kontes_hapus.nama)) then raise exception 'sudah ada peserta'; end if;
  delete from situs.kontes k where k.slug = kelola_kontes_hapus.slug and k.asal = 'kelola';
end $$;

-- out of the public list; its page stays open for whoever has the address
create or replace function public.kelola_kontes_arsip(slug text, ya boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola(kelola_kontes_arsip.slug);
  update situs.kontes k set arsip = coalesce(ya, false) where k.slug = kelola_kontes_arsip.slug;
end $$;

-- announces the results (they appear at the results time, or at once when that has passed)
create or replace function public.kelola_kontes_umumkan(slug text, ya boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola(kelola_kontes_umumkan.slug);
  update situs.kontes k set rilis = coalesce(ya, false), diumumkan = case when ya then now() end where k.slug = kelola_kontes_umumkan.slug;
end $$;

-- the limits for medals, which are often chosen only when every score is known; null: none
create or replace function public.kelola_medali(slug text, medali jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare m jsonb := nullif(kelola_medali.medali, 'null'::jsonb);
begin
  perform situs.wajib_kelola(kelola_medali.slug);
  if m is not null and (jsonb_typeof(m) <> 'object' or exists (select 1 from jsonb_each(m) x where x.key not in ('emas', 'perak', 'perunggu') or jsonb_typeof(x.value) <> 'number')) then raise exception 'medali'; end if;
  update situs.kontes k set medali = m, naskah = k.naskah || jsonb_build_object('medali', '{"emas": "", "perak": "", "perunggu": ""}'::jsonb || coalesce(m, '{}'::jsonb))
  where k.slug = kelola_medali.slug and k.asal = 'kelola';
end $$;

-- Essay answers of everyone whose time for photos is over, for the correctors of this contest and
-- whoever runs it. Participants are numbers, not names. dipegang: someone else has this sheet open.
create or replace function public.kelola_uraian(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := kelola_uraian.slug; p uuid := situs.wajib_periksa(kelola_uraian.slug); saja integer[]; semua boolean := situs.boleh_kelola(kelola_uraian.slug);
begin
  if not semua then select x.soal into saja from situs.pemeriksa x where x.slug = s and x.id = p; end if;
  return jsonb_build_object(
    'nama', (select k.nama from situs.kontes k where k.slug = s), 'terkunci', not semua and situs.hasil_keluar(s),
    'menunggu', (select count(*) from situs.ikut i where i.slug = s and now() <= situs.batas_foto(i)),
    'soal', (select coalesce(jsonb_agg(jsonb_build_object('no', q.no, 'isi', q.isi, 'benar', q.benar, 'bahas', k.bahas) order by q.no), '[]'::jsonb)
      from situs.soal q left join situs.kunci k using (slug, no) where q.slug = s and q.jenis = 'uraian' and (saja is null or q.no = any (saja))),
    'lembar', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'peserta', x.nomor, 'no', x.no, 'foto', x.foto, 'nilai', m.nilai, 'catatan', m.catatan,
        'oleh', (select a.nama from situs.anggota a where a.id = m.oleh), 'saya', m.oleh = p, 'waktu', situs.ms(m.waktu),
        'dipegang', exists (select 1 from situs.dipegang d where d.slug = s and d.id = x.id and d.no = x.no and d.oleh <> p and d.waktu > now() - interval '10 minutes')) order by x.no, x.nomor), '[]'::jsonb)
      from (select i.id, i.nomor, f.no, jsonb_agg(f.id order by f.waktu) foto
        from (select y.*, row_number() over (order by y.mulai, y.id) nomor, situs.batas_foto(y) habis from situs.ikut y where y.slug = s) i
        join situs.foto f on f.slug = s and f.pemilik = i.id
        where now() > i.habis and (saja is null or f.no = any (saja)) and (semua or i.id <> p) group by i.id, i.nomor, f.no) x
      left join situs.nilai_uraian m on m.slug = s and m.id = x.id and m.no = x.no));
end $$;

-- takes a sheet for ten minutes, so two correctors do not mark the same one; false: someone else has it
create or replace function public.kelola_pegang(slug text, peserta uuid, no integer) returns boolean language plpgsql security definer set search_path = '' as $$
declare p uuid := situs.wajib_periksa(kelola_pegang.slug, kelola_pegang.no);
begin
  delete from situs.dipegang d where d.slug = kelola_pegang.slug and d.oleh = p and (d.id <> peserta or d.no <> kelola_pegang.no);
  insert into situs.dipegang as d (slug, id, no, oleh) values (kelola_pegang.slug, peserta, kelola_pegang.no, p)
  on conflict on constraint dipegang_pkey do update set oleh = excluded.oleh, waktu = now() where d.oleh = p or d.waktu <= now() - interval '10 minutes';
  return found;
end $$;

-- After the results are out only someone who runs the contest can still change a mark.
create or replace function public.kelola_nilai(slug text, peserta uuid, no integer, nilai numeric, catatan text default '') returns void language plpgsql security definer set search_path = '' as $$
declare p uuid := situs.wajib_periksa(kelola_nilai.slug, kelola_nilai.no); m numeric;
begin
  if not situs.boleh_kelola(kelola_nilai.slug) then
    if peserta = p then raise exception 'milik sendiri'; end if;
    if situs.hasil_keluar(kelola_nilai.slug) then raise exception 'sudah diumumkan'; end if;
  end if;
  select q.benar into m from situs.soal q where q.slug = kelola_nilai.slug and q.no = kelola_nilai.no and q.jenis = 'uraian';
  if m is null or kelola_nilai.nilai is null or kelola_nilai.nilai < 0 or kelola_nilai.nilai > m then raise exception 'nilai'; end if;
  insert into situs.nilai_uraian as u (slug, id, no, nilai, catatan, oleh)
  values (kelola_nilai.slug, kelola_nilai.peserta, kelola_nilai.no, kelola_nilai.nilai, left(btrim(coalesce(kelola_nilai.catatan, '')), 1000), p)
  on conflict on constraint nilai_uraian_pkey do update set nilai = excluded.nilai, catatan = excluded.catatan, oleh = excluded.oleh, waktu = now();
  delete from situs.dipegang d where d.slug = kelola_nilai.slug and d.id = kelola_nilai.peserta and d.no = kelola_nilai.no;
end $$;

-- How far the marking of some problems is: menunggu (contest still running, or nothing sent in yet
-- while photos may come), belum, berjalan, selesai.
create or replace function situs.kemajuan(s text, n integer[]) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('jumlah', x.jumlah, 'dinilai', x.dinilai, 'status', case
      when now() < k.selesai or (x.jumlah = 0 and x.menunggu > 0) then 'menunggu' when x.jumlah = x.dinilai and x.menunggu = 0 then 'selesai' when x.dinilai = 0 then 'belum' else 'berjalan' end)
  from situs.kontes k cross join lateral (select count(*) jumlah, count(*) filter (where l.dinilai) dinilai,
    (select count(*) from situs.ikut i where i.slug = s and now() <= situs.batas_foto(i)) menunggu from situs.lembar_uraian(s, n) l) x
  where k.slug = s
$$;

-- the contests that the caller corrects, with their progress
create or replace function public.kontes_periksa() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return (select coalesce(jsonb_agg(situs.kemajuan(k.slug, p.soal) || jsonb_build_object('slug', k.slug, 'nama', k.nama, 'selesai', situs.ms(k.selesai), 'hasil', situs.ms(k.hasil), 'soal', p.soal,
      'saya', (select count(*) from situs.nilai_uraian m where m.slug = k.slug and m.oleh = u), 'diumumkan', situs.hasil_keluar(k.slug)) order by k.mulai desc), '[]'::jsonb)
    from situs.pemeriksa p join situs.kontes k on k.slug = p.slug where p.id = u);
end $$;

-- Adds, changes or removes a corrector by email (null: only the list). soal: numbers of the essay
-- problems they mark, null for all.
drop function if exists public.kelola_pemeriksa(text, text, boolean);
create or replace function public.kelola_pemeriksa(slug text, surel text default null, ya boolean default true, soal integer[] default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid; n integer[];
begin
  perform situs.wajib_kelola(kelola_pemeriksa.slug);
  if surel is not null then
    select a.id into v from auth.users us join situs.anggota a on a.id = us.id where lower(us.email) = lower(btrim(surel));
    if v is null then raise exception 'email tidak ada'; end if;
    if ya then
      if exists (select 1 from situs.ikut i where i.slug = kelola_pemeriksa.slug and i.id = v) then raise exception 'peserta'; end if;
      select array_agg(q.no order by q.no) into n from situs.soal q where q.slug = kelola_pemeriksa.slug and q.jenis = 'uraian' and q.no = any (kelola_pemeriksa.soal);
      insert into situs.pemeriksa as p (slug, id, soal) values (kelola_pemeriksa.slug, v, n) on conflict on constraint pemeriksa_pkey do update set soal = excluded.soal;
    else delete from situs.pemeriksa p where p.slug = kelola_pemeriksa.slug and p.id = v; end if;
  end if;
  return (select coalesce(jsonb_agg(situs.kemajuan(p.slug, p.soal) || jsonb_build_object('nama', a.nama, 'email', us.email, 'soal', p.soal,
      'saya', (select count(*) from situs.nilai_uraian m where m.slug = p.slug and m.oleh = p.id),
      'terakhir', (select situs.ms(max(m.waktu)) from situs.nilai_uraian m where m.slug = p.slug and m.oleh = p.id)) order by a.nama), '[]'::jsonb)
    from situs.pemeriksa p join situs.anggota a on a.id = p.id join auth.users us on us.id = p.id where p.slug = kelola_pemeriksa.slug);
end $$;

-- ---- running a contest: who is working, questions, announcements
create or replace function public.kelola_pantau(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := kelola_pantau.slug;
begin
  perform situs.wajib_kelola(kelola_pantau.slug);
  return jsonb_build_object('sekarang', situs.ms(now()),
    'kontes', (select jsonb_build_object('slug', k.slug, 'nama', k.nama, 'mulai', situs.ms(k.mulai), 'selesai', situs.ms(k.selesai), 'hasil', situs.ms(k.hasil), 'durasi', k.durasi, 'unggah', k.unggah,
        'terbit', k.terbit, 'rilis', k.rilis, 'asal', k.asal, 'arsip', k.arsip, 'medali', k.medali, 'sertifikat', k.sertifikat,
        'isian', (select count(*) from situs.soal q where q.slug = s and q.jenis = 'isian'), 'uraian', (select count(*) from situs.soal q where q.slug = s and q.jenis = 'uraian'))
      from situs.kontes k where k.slug = s),
    'terdaftar', (select coalesce(jsonb_agg(jsonb_build_object('nama', a.nama, 'sekolah', a.sekolah, 'provinsi', a.provinsi, 'email', situs.kontak(us.email), 'wa', situs.kontak(a.wa), 'waktu', situs.ms(d.waktu)) order by d.waktu), '[]'::jsonb)
      from situs.terdaftar d join situs.anggota a on a.id = d.id join auth.users us on us.id = d.id
      where d.slug = s and not exists (select 1 from situs.ikut i where i.slug = s and i.id = d.id)),
    'peserta', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'nama', a.nama, 'sekolah', a.sekolah, 'provinsi', a.provinsi, 'email', situs.kontak(us.email), 'wa', situs.kontak(a.wa),
        'mulai', situs.ms(i.mulai), 'batas', situs.ms(i.batas), 'kumpul', situs.ms(coalesce(i.kumpul, case when now() >= i.batas then i.batas end)), 'aktif', situs.ms(greatest(i.aktif, j.terakhir)),
        'gugur', i.gugur, 'alasan', i.alasan, 'terjawab', coalesce(j.n, 0), 'foto', coalesce(f.n, 0), 'nilai', n.nilai, 'maks', n.maks, 'isian', n.isian, 'uraian', n.uraian) order by a.nama), '[]'::jsonb)
      from situs.ikut i join situs.anggota a on a.id = i.id join auth.users us on us.id = i.id join situs.nilai(s) n on n.id = i.id
      left join (select x.id, count(*) filter (where x.isi <> '') n, max(x.waktu) terakhir from situs.jawaban x where x.slug = s group by x.id) j on j.id = i.id
      left join (select x.pemilik, count(distinct x.no) n from situs.foto x where x.slug = s group by x.pemilik) f on f.pemilik = i.id
      where i.slug = s),
    'tanya', (select coalesce(jsonb_agg(jsonb_build_object('no', t.no, 'nama', a.nama, 'soal', t.soal, 'isi', t.isi, 'waktu', situs.ms(t.waktu), 'jawaban', t.jawaban) order by (t.jawaban is not null), t.no), '[]'::jsonb)
      from situs.tanya t join situs.anggota a on a.id = t.id where t.slug = s),
    'pengumuman', situs.pesan_kontes(s, auth.uid()),
    'belum', (select count(*) from (select distinct f.pemilik, f.no from situs.foto f where f.slug = s
      and not exists (select 1 from situs.nilai_uraian m where m.slug = s and m.id = f.pemilik and m.no = f.no)) x));
end $$;

create or replace function public.kelola_pengumuman(slug text, isi text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola(kelola_pengumuman.slug);
  if length(btrim(coalesce(kelola_pengumuman.isi, ''))) < 3 then raise exception 'isi'; end if;
  insert into situs.pengumuman (slug, isi) values (kelola_pengumuman.slug, left(btrim(kelola_pengumuman.isi), 1000));
end $$;
create or replace function public.kelola_pengumuman_hapus(nomor bigint) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola((select p.slug from situs.pengumuman p where p.no = nomor));
  delete from situs.pengumuman p where p.no = nomor;
end $$;
-- umum: every participant gets the question and the answer as an announcement, without the name
create or replace function public.kelola_jawab_tanya(nomor bigint, jawaban text, umum boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare t situs.tanya; b text := left(btrim(coalesce(jawaban, '')), 1000);
begin
  perform situs.wajib_kelola((select x.slug from situs.tanya x where x.no = nomor));
  if b = '' then raise exception 'isi'; end if;
  update situs.tanya x set jawaban = b, dijawab = now() where x.no = nomor returning * into t;
  if found and umum then
    insert into situs.pengumuman (slug, isi) values (t.slug, case when t.soal is null then '' else 'Soal ' || t.soal || '. ' end || 'Pertanyaan: ' || t.isi || E'\nJawaban: ' || b);
  end if;
end $$;

-- More time, for one participant or (peserta null) for everyone who is still working and for the
-- contest itself. One who has already handed in can go on.
create or replace function public.kelola_waktu(slug text, peserta uuid, menit integer) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola(kelola_waktu.slug);
  if menit is null or menit not between 1 and 600 then raise exception 'menit'; end if;
  perform 1 from situs.kontes k where k.slug = kelola_waktu.slug for update;
  -- once the results are out the answers can be read, so nobody may work on
  if situs.hasil_keluar(kelola_waktu.slug) then raise exception 'sudah diumumkan'; end if;
  if peserta is not null then
    update situs.ikut i set batas = greatest(case when i.kumpul is not null then now() else i.batas end, now()) + make_interval(mins => menit), kumpul = null
    where i.slug = kelola_waktu.slug and i.id = peserta;
  else
    update situs.ikut i set batas = i.batas + make_interval(mins => menit) where i.slug = kelola_waktu.slug and i.kumpul is null and i.batas > now();
    update situs.kontes k set selesai = k.selesai + make_interval(mins => menit), hasil = greatest(k.hasil, k.selesai + make_interval(mins => menit + k.unggah)),
      naskah = k.naskah || jsonb_build_object('selesai', to_char((k.selesai + make_interval(mins => menit)) at time zone 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI'),
        'hasil', to_char(greatest(k.hasil, k.selesai + make_interval(mins => menit + k.unggah)) at time zone 'Asia/Jakarta', 'YYYY-MM-DD"T"HH24:MI'))
    where k.slug = kelola_waktu.slug;
  end if;
  perform situs.tunda_hasil(kelola_waktu.slug);
end $$;
create or replace function public.kelola_gugur(slug text, peserta uuid, ya boolean, alasan text default '') returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola(kelola_gugur.slug);
  update situs.ikut i set gugur = coalesce(ya, false), alasan = case when ya then situs.rapi(kelola_gugur.alasan, 300) else '' end where i.slug = kelola_gugur.slug and i.id = peserta;
end $$;
-- deletes an attempt with its answers, photos and marks, so the member can start again
create or replace function public.kelola_ulang(slug text, peserta uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola(kelola_ulang.slug);
  delete from situs.ikut i where i.slug = kelola_ulang.slug and i.id = peserta;
end $$;

-- What was answered to every short problem, most frequent first, to find a wrong key or another
-- right form; and the feedback of the participants.
create or replace function public.kelola_jawaban(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s text := kelola_jawaban.slug;
begin
  perform situs.wajib_kelola(kelola_jawaban.slug);
  return jsonb_build_object(
    'peserta', (select count(*) from situs.ikut i where i.slug = s and not i.gugur),
    'soal', (select coalesce(jsonb_agg(jsonb_build_object('no', q.no, 'jenis', q.jenis, 'isi', q.isi, 'jawaban', k.jawaban, 'maks', q.benar,
        'rata', (select round(avg(m.nilai), 2) from situs.nilai_uraian m where m.slug = s and m.no = q.no),
        'dinilai', (select count(*) from situs.nilai_uraian m where m.slug = s and m.no = q.no),
        'jawab', (select coalesce(jsonb_agg(to_jsonb(y) order by y.n desc, y.isi), '[]'::jsonb) from (
          select min(j.isi) isi, j.kanon, count(*) n, situs.jawaban_benar(s, q.no, j.kanon) benar,
            exists (select 1 from situs.kunci_lain l where l.slug = s and l.no = q.no and l.kanon = j.kanon) lain
          from situs.jawaban j join situs.ikut i on i.slug = s and i.id = j.id and not i.gugur
          where j.slug = s and j.no = q.no and j.isi <> '' group by j.kanon, case when j.kanon = '' then j.isi end order by count(*) desc limit 30) y)) order by q.no), '[]'::jsonb)
      from situs.soal q left join situs.kunci k using (slug, no) where q.slug = s),
    'umpan', (select coalesce(jsonb_agg(jsonb_build_object('nilai', f.nilai, 'isi', f.isi, 'waktu', situs.ms(f.waktu)) order by f.waktu desc), '[]'::jsonb) from situs.umpan f where f.slug = s));
end $$;
create or replace function public.kelola_terima(slug text, no integer, kanon text, ya boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola(kelola_terima.slug);
  if coalesce(kelola_terima.kanon, '') = '' then raise exception 'isi'; end if;
  if ya then insert into situs.kunci_lain (slug, no, kanon) values (kelola_terima.slug, kelola_terima.no, kelola_terima.kanon) on conflict do nothing;
  else delete from situs.kunci_lain l where l.slug = kelola_terima.slug and l.no = kelola_terima.no and l.kanon = kelola_terima.kanon; end if;
end $$;

-- deletes the photos of a contest whose results are out, to make room; marks and scores stay
create or replace function public.kelola_foto_hapus(slug text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_kelola(kelola_foto_hapus.slug);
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

-- ------------------------------------------------------------------ organizers who rent the site
-- Isolation: every kelola_* function above asks situs.boleh_kelola(contest), which is true for an
-- organizer only when the contest belongs to a space they are on the team of. The rules below hold
-- for every way a row can be written, so they are triggers and not checks in one function.
--
-- A new contest gets its space from the setting situs.lembaga, which only sewa_kontes_simpan sets.
create or replace function situs.jaga_kontes() returns trigger language plpgsql set search_path = '' as $$
declare l situs.lembaga; tuan boolean := situs.pengelola_situs();
begin
  if tg_op = 'INSERT' then
    -- an existing contest that is saved again passes here first (insert ... on conflict)
    if exists (select 1 from situs.kontes k where k.slug = new.slug) then return new; end if;
    if new.asal = 'kelola' then new.lembaga := nullif(current_setting('situs.lembaga', true), ''); end if;
    if new.lembaga is null then
      if new.asal = 'kelola' and auth.uid() is not null and not tuan then raise exception 'bukan pengelola'; end if;
      return new;
    end if;
  else
    new.lembaga := old.lembaga;
    if new.lembaga is null then return new; end if;
  end if;
  select * into l from situs.lembaga x where x.slug = new.lembaga for update;
  new.penyelenggara := l.nama;
  if not tuan and auth.uid() is not null then
    if l.status <> 'aktif' then raise exception 'ruang tidak aktif'; end if;
    if (tg_op = 'INSERT' or (new.terbit and not old.terbit) or new.mulai <> old.mulai) and l.sampai <= now() then raise exception 'masa sewa habis'; end if;
    if (tg_op = 'INSERT' or new.selesai > old.selesai) and new.selesai > l.sampai then raise exception 'melewati masa sewa'; end if;
    if tg_op = 'INSERT' and l.terpakai >= l.maks_kontes then raise exception 'batas kontes'; end if;
  end if;
  if tg_op = 'INSERT' then update situs.lembaga x set terpakai = x.terpakai + 1 where x.slug = l.slug; end if;
  return new;
end $$;
drop trigger if exists jaga_kontes on situs.kontes;
create trigger jaga_kontes before insert or update on situs.kontes for each row execute function situs.jaga_kontes();

-- a contest that nobody has started gives its place back
create or replace function situs.lepas_kontes() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.lembaga is not null and not exists (select 1 from situs.ikut i where i.slug = old.slug) then
    update situs.lembaga l set terpakai = greatest(l.terpakai - 1, 0) where l.slug = old.lembaga and old.dibuat >= l.sejak;
  end if;
  return old;
end $$;
alter table situs.kontes add column if not exists dibuat timestamptz not null default now();
drop trigger if exists lepas_kontes on situs.kontes;
create trigger lepas_kontes before delete on situs.kontes for each row execute function situs.lepas_kontes();

-- how many different members may sign up for or start one contest of an organizer
create or replace function situs.jaga_peserta() returns trigger language plpgsql set search_path = '' as $$
declare l situs.lembaga;
begin
  select x.* into l from situs.kontes k join situs.lembaga x on x.slug = k.lembaga where k.slug = new.slug;
  if not found then return new; end if;
  if exists (select 1 from situs.ikut i where i.slug = new.slug and i.id = new.id) then return new; end if;
  if l.status <> 'aktif' then raise exception 'tutup'; end if;
  if exists (select 1 from situs.terdaftar d where d.slug = new.slug and d.id = new.id) then return new; end if;
  perform pg_advisory_xact_lock(hashtext('peserta:' || new.slug));
  if (select count(*) from (select i.id from situs.ikut i where i.slug = new.slug union select d.id from situs.terdaftar d where d.slug = new.slug) x) >= l.maks_peserta then
    raise exception 'peserta penuh';
  end if;
  return new;
end $$;
drop trigger if exists jaga_peserta on situs.ikut;
create trigger jaga_peserta before insert on situs.ikut for each row execute function situs.jaga_peserta();
drop trigger if exists jaga_peserta on situs.terdaftar;
create trigger jaga_peserta before insert on situs.terdaftar for each row execute function situs.jaga_peserta();

-- photos of one organizer never use up the room of the others (maks_foto in MB)
create or replace function situs.foto_lembaga(l text) returns bigint language sql stable set search_path = '' as $$
  select coalesce(sum(length(f.isi)), 0)::bigint from situs.foto f join situs.kontes k on k.slug = f.slug where k.lembaga = l
$$;
create or replace function situs.jaga_foto() returns trigger language plpgsql set search_path = '' as $$
declare l situs.lembaga;
begin
  select x.* into l from situs.kontes k join situs.lembaga x on x.slug = k.lembaga where k.slug = new.slug;
  if found and situs.foto_lembaga(l.slug) + length(new.isi) > l.maks_foto * 1048576::bigint then raise exception 'penuh'; end if;
  return new;
end $$;
drop trigger if exists jaga_foto on situs.foto;
create trigger jaga_foto before insert on situs.foto for each row execute function situs.jaga_foto();

create or replace function situs.wajib_lembaga(l text) returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if l is null or not situs.boleh_lembaga(l) then raise exception 'bukan pengelola'; end if;
  return u;
end $$;
-- the team changes only through an owner (or a site manager)
create or replace function situs.wajib_pemilik(l text) returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := situs.wajib_lembaga(l);
begin
  if not situs.pengelola_situs() and not exists (select 1 from situs.lembaga_tim t where t.lembaga = l and t.id = u and t.peran = 'pemilik') then raise exception 'bukan pemilik'; end if;
  return u;
end $$;
create or replace function situs.pakai_lembaga(l text) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('terpakai', x.terpakai, 'foto', situs.foto_lembaga(l),
    'kontes', (select count(*) from situs.kontes k where k.lembaga = l),
    'terbit', (select count(*) from situs.kontes k where k.lembaga = l and k.terbit),
    'berjalan', (select count(*) from situs.kontes k where k.lembaga = l and k.terbit and now() >= k.mulai and now() < k.selesai),
    'pengerjaan', (select count(*) from situs.ikut i join situs.kontes k on k.slug = i.slug where k.lembaga = l),
    'orang', (select count(distinct i.id) from situs.ikut i join situs.kontes k on k.slug = i.slug where k.lembaga = l),
    'terbanyak', (select coalesce(max(n), 0) from (select count(*) n from situs.ikut i join situs.kontes k on k.slug = i.slug where k.lembaga = l group by k.slug) z),
    'terakhir', (select situs.ms(max(k.mulai)) from situs.kontes k where k.lembaga = l and k.terbit))
  from situs.lembaga x where x.slug = l
$$;
create or replace function situs.lembaga_json(x situs.lembaga) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('slug', x.slug, 'nama', x.nama, 'tentang', x.tentang, 'wa', x.wa, 'keperluan', x.keperluan, 'warna', x.warna, 'logo', x.logo, 'status', x.status,
    'paket', x.paket, 'maks_kontes', x.maks_kontes, 'maks_peserta', x.maks_peserta, 'maks_foto', x.maks_foto, 'tampil', x.tampil,
    'sejak', situs.ms(x.sejak), 'sampai', situs.ms(x.sampai), 'catatan', x.catatan, 'dibuat', situs.ms(x.dibuat), 'pakai', situs.pakai_lembaga(x.slug))
$$;

-- A request for a space. It opens once a site manager approves it (kelola_sewa_atur).
create or replace function public.sewa_ajukan(p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); s text := lower(btrim(coalesce(p ->> 'slug', ''))); ada situs.lembaga;
begin
  if length(situs.rapi(p ->> 'nama', 80)) < 3 then raise exception 'nama'; end if;
  if s !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' then raise exception 'alamat'; end if;
  if length(regexp_replace(coalesce(p ->> 'wa', ''), '\D', '', 'g')) < 8 then raise exception 'wa'; end if;
  if not exists (select 1 from situs.pengaturan g, jsonb_array_elements(g.nilai) x where g.kunci = 'sewa' and x ->> 'kode' = p ->> 'paket') then raise exception 'paket'; end if;
  select * into ada from situs.lembaga x where x.slug = s for update;
  -- after a refusal the same person can send the request again
  if found and not (ada.status in ('menunggu', 'ditolak') and exists (select 1 from situs.lembaga_tim t where t.lembaga = s and t.id = u and t.peran = 'pemilik')) then raise exception 'alamat dipakai'; end if;
  if ada.slug is null and (select count(*) from situs.lembaga_tim t join situs.lembaga x on x.slug = t.lembaga where t.id = u and t.peran = 'pemilik' and x.status <> 'aktif') >= 3 then raise exception 'maksimal'; end if;
  insert into situs.lembaga (slug, nama, tentang, wa, keperluan, paket)
  values (s, situs.rapi(p ->> 'nama', 80), situs.rapi(p ->> 'tentang', 400), situs.rapi(p ->> 'wa', 20), left(btrim(coalesce(p ->> 'keperluan', '')), 1000), p ->> 'paket')
  on conflict (slug) do update set nama = excluded.nama, tentang = excluded.tentang, wa = excluded.wa, keperluan = excluded.keperluan, paket = excluded.paket, status = 'menunggu', sejak = null, dibuat = now();
  insert into situs.lembaga_tim (lembaga, id, peran) values (s, u, 'pemilik') on conflict do nothing;
  return s;
end $$;

-- the spaces that the caller is on the team of, with limits and use
create or replace function public.sewa_saya() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return (select coalesce(jsonb_agg(situs.lembaga_json(x) || jsonb_build_object('peran', t.peran) order by x.nama), '[]'::jsonb)
    from situs.lembaga_tim t join situs.lembaga x on x.slug = t.lembaga where t.id = u);
end $$;
-- one space with its team; a site manager can open every one
create or replace function public.sewa_ruang(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.wajib_lembaga(sewa_ruang.slug);
begin
  return (select situs.lembaga_json(x) || jsonb_build_object(
      'peran', case when situs.pengelola_situs() then 'pemilik' else (select t.peran from situs.lembaga_tim t where t.lembaga = x.slug and t.id = u) end,
      'tim', (select coalesce(jsonb_agg(jsonb_build_object('nama', a.nama, 'email', us.email, 'peran', t.peran, 'saya', t.id = u) order by t.peran, a.nama), '[]'::jsonb)
        from situs.lembaga_tim t join situs.anggota a on a.id = t.id join auth.users us on us.id = t.id where t.lembaga = x.slug))
    from situs.lembaga x where x.slug = sewa_ruang.slug);
end $$;
-- The look. Name and address are on certificates and in links, so only a site manager changes them.
create or replace function public.sewa_tampilan(slug text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_lembaga(sewa_tampilan.slug);
  begin
    update situs.lembaga x set tentang = situs.rapi(p ->> 'tentang', 400), wa = situs.rapi(p ->> 'wa', 20),
      warna = upper(coalesce(p ->> 'warna', x.warna)), logo = coalesce(p ->> 'logo', x.logo) where x.slug = sewa_tampilan.slug;
  exception when check_violation then raise exception 'logo';
  end;
end $$;
-- adds a member to the team by email, or (ya false) takes them off; the last owner stays
create or replace function public.sewa_tim(slug text, surel text, ya boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  perform situs.wajib_pemilik(sewa_tim.slug);
  select a.id into v from auth.users us join situs.anggota a on a.id = us.id where lower(us.email) = lower(btrim(surel));
  if v is null then raise exception 'email tidak ada'; end if;
  if ya then
    if (select count(*) from situs.lembaga_tim t where t.lembaga = sewa_tim.slug) >= 20 then raise exception 'maksimal'; end if;
    insert into situs.lembaga_tim (lembaga, id) values (sewa_tim.slug, v) on conflict do nothing;
  else
    if exists (select 1 from situs.lembaga_tim t where t.lembaga = sewa_tim.slug and t.id = v and t.peran = 'pemilik') then raise exception 'pemilik'; end if;
    delete from situs.lembaga_tim t where t.lembaga = sewa_tim.slug and t.id = v;
  end if;
end $$;

-- kelola_kontes() and kelola_kontes_simpan() for one space
create or replace function public.sewa_kontes(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_lembaga(sewa_kontes.slug);
  return (select coalesce(jsonb_agg(x.v order by x.n), '[]'::jsonb) from jsonb_array_elements(public.kelola_kontes()) with ordinality x (v, n)
    join situs.kontes k on k.slug = x.v ->> 'slug' where k.lembaga = sewa_kontes.slug);
end $$;
create or replace function public.sewa_kontes_simpan(slug text, p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare s text := p ->> 'slug';
begin
  perform situs.wajib_lembaga(sewa_kontes_simpan.slug);
  if s is not null and not exists (select 1 from situs.kontes k where k.slug = s and k.lembaga = sewa_kontes_simpan.slug) then raise exception 'bukan pengelola'; end if;
  perform set_config('situs.lembaga', sewa_kontes_simpan.slug, true);
  s := public.kelola_kontes_simpan(p);
  perform set_config('situs.lembaga', '', true);
  return s;
end $$;

-- the public page of an organizer (kontes/oleh/?o=slug)
create or replace function public.sewa_halaman(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare l situs.lembaga;
begin
  select * into l from situs.lembaga x where x.slug = sewa_halaman.slug and x.status = 'aktif';
  if not found then raise exception 'tidak ada'; end if;
  return jsonb_build_object('slug', l.slug, 'nama', l.nama, 'tentang', l.tentang, 'warna', l.warna, 'logo', l.logo, 'sekarang', situs.ms(now()),
    'kontes', (select coalesce(jsonb_agg(jsonb_build_object('slug', k.slug, 'nama', k.nama, 'deskripsi', k.deskripsi, 'mulai', situs.ms(k.mulai), 'selesai', situs.ms(k.selesai), 'durasi', k.durasi,
        'isian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'isian'),
        'uraian', (select count(*) from situs.soal q where q.slug = k.slug and q.jenis = 'uraian')) order by k.mulai desc), '[]'::jsonb)
      from situs.kontes k where k.lembaga = l.slug and k.terbit and not k.arsip));
end $$;
-- the look for the pages of one contest; null for a contest of the site itself
create or replace function public.sewa_merek(kontes text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug', l.slug, 'nama', l.nama, 'warna', l.warna, 'logo', l.logo, 'halaman', l.status = 'aktif')
  from situs.kontes k join situs.lembaga l on l.slug = k.lembaga where k.slug = sewa_merek.kontes and (k.terbit or situs.boleh_kelola(k.slug))
$$;

-- ---- for the site manager (kelola-sewa.html)
create or replace function public.kelola_sewa() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  return jsonb_build_object('foto', (select coalesce(sum(length(f.isi)), 0) from situs.foto f),
    'lembaga', (select coalesce(jsonb_agg(situs.lembaga_json(x) - 'logo' || jsonb_build_object('pemilik', (select jsonb_agg(jsonb_build_object('nama', a.nama, 'email', us.email))
        from situs.lembaga_tim t join situs.anggota a on a.id = t.id join auth.users us on us.id = t.id where t.lembaga = x.slug and t.peran = 'pemilik'),
        'tim', (select count(*) from situs.lembaga_tim t where t.lembaga = x.slug)) order by x.dibuat desc), '[]'::jsonb) from situs.lembaga x));
end $$;
-- Only what is in p changes. status 'aktif' on a request takes the limits of its plan (settings,
-- `sewa` in site.yml); perpanjang starts a new period of that plan with a fresh count of contests.
create or replace function public.kelola_sewa_atur(slug text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_pengelola(); l situs.lembaga; k jsonb; baru boolean;
begin
  select * into l from situs.lembaga x where x.slug = kelola_sewa_atur.slug for update;
  if not found then raise exception 'tidak ada'; end if;
  baru := coalesce((p ->> 'perpanjang')::boolean, false) or (p ->> 'status' = 'aktif' and l.sejak is null);
  if p ? 'paket' or baru then
    select x into k from situs.pengaturan g, jsonb_array_elements(g.nilai) x where g.kunci = 'sewa' and x ->> 'kode' = coalesce(p ->> 'paket', l.paket);
    if k is null then raise exception 'paket'; end if;
    l.paket := k ->> 'kode'; l.maks_kontes := (k ->> 'kontes')::integer; l.maks_peserta := (k ->> 'peserta')::integer; l.maks_foto := (k ->> 'foto')::integer;
  end if;
  if baru then
    l.sampai := greatest(now(), coalesce(l.sampai, now())) + make_interval(days => (k ->> 'hari')::integer);
    l.sejak := now(); l.terpakai := 0; l.status := 'aktif';
  end if;
  update situs.lembaga x set paket = l.paket, terpakai = l.terpakai, sejak = l.sejak, oleh = u,
    status = coalesce(p ->> 'status', l.status), nama = coalesce(nullif(situs.rapi(p ->> 'nama', 80), ''), l.nama),
    maks_kontes = coalesce((p ->> 'maks_kontes')::integer, l.maks_kontes), maks_peserta = coalesce((p ->> 'maks_peserta')::integer, l.maks_peserta),
    maks_foto = coalesce((p ->> 'maks_foto')::integer, l.maks_foto), sampai = coalesce(to_timestamp((p ->> 'sampai')::numeric / 1000), l.sampai),
    tampil = coalesce((p ->> 'tampil')::boolean, l.tampil), catatan = coalesce(situs.rapi(p ->> 'catatan', 400), l.catatan)
  where x.slug = l.slug;
  update situs.kontes x set penyelenggara = x.penyelenggara where x.lembaga = l.slug; -- the trigger writes the name
end $$;
-- only a space without contests: contests hold answers of participants
create or replace function public.kelola_sewa_hapus(slug text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  if exists (select 1 from situs.kontes k where k.lembaga = kelola_sewa_hapus.slug) then raise exception 'masih ada kontes'; end if;
  delete from situs.lembaga l where l.slug = kelola_sewa_hapus.slug;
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
    insert into situs.kontes (slug, nama, mulai, selesai, hasil, durasi, medali, jenjang)
    values (k ->> 'slug', k ->> 'nama', to_timestamp((k ->> 'mulai')::numeric / 1000), to_timestamp((k ->> 'selesai')::numeric / 1000),
      to_timestamp((k ->> 'hasil')::numeric / 1000), (k ->> 'durasi')::integer, nullif(k -> 'medali', 'null'::jsonb), coalesce(k ->> 'jenjang', ''))
    on conflict (slug) do update set jenjang = excluded.jenjang, nama = excluded.nama, mulai = excluded.mulai, selesai = excluded.selesai, hasil = excluded.hasil, durasi = excluded.durasi, medali = excluded.medali;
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
      or p.proname like 'sewa\_%' or p.proname like 'kontes\_%' or p.proname like 'kelola\_%'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.fn);
    if f.s = 'public' then
      execute format('grant execute on function %s to %s', f.fn,
        case when f.nama like 'situs\_%' then 'service_role' when f.nama in ('kontes_saya', 'kontes_daftar', 'kontes_sertifikat', 'sewa_halaman', 'sewa_merek') then 'anon, authenticated' else 'authenticated' end);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
