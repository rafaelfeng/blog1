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

-- keys of the encrypted content: k1 book solutions, k2 book, k3 solutions of the problem bank
create table if not exists situs.kunci_isi (nama text primary key, nilai text not null);
insert into situs.kunci_isi (nama, nilai)
select n, encode(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 'base64')
from unnest(array['k1', 'k2', 'k3']) n
on conflict do nothing;

create table if not exists situs.anggota (
  id uuid primary key references auth.users (id) on delete cascade,
  nama text not null, peran text not null default '', sekolah text not null default '',
  provinsi text not null default '', wa text not null default '',
  dibuat timestamptz not null default now()
);
create table if not exists situs.pengelola (id uuid primary key references situs.anggota (id) on delete cascade);

-- book membership. sampai null = lifetime
create table if not exists situs.keanggotaan (
  id uuid primary key references situs.anggota (id) on delete cascade,
  kelas smallint not null check (kelas in (1, 2)),
  sejak timestamptz not null default now(), sampai timestamptz, oleh uuid
);
create table if not exists situs.pesanan (
  no bigint generated always as identity (start with 1001) primary key,
  id uuid not null references situs.anggota (id) on delete cascade,
  kelas smallint not null check (kelas in (1, 2)), harga integer not null default 0,
  status text not null default 'menunggu' check (status in ('menunggu', 'aktif', 'batal')),
  dibuat timestamptz not null default now(), diproses timestamptz
);
create unique index if not exists pesanan_terbuka on situs.pesanan (id) where status = 'menunggu';

create table if not exists situs.kontes (
  slug text primary key, nama text not null,
  mulai timestamptz not null, selesai timestamptz not null, hasil timestamptz not null,
  durasi integer not null default 0, medali jsonb,
  check (selesai > mulai and hasil >= selesai and durasi >= 0)
);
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

-- the book class a member has now: paid membership, else what every member gets
create or replace function situs.kelas(u uuid) returns integer language sql stable set search_path = '' as $$
  select least(
    (select k.kelas::integer from situs.keanggotaan k where k.id = u and (k.sampai is null or k.sampai > now())),
    (select nullif((p.nilai #>> '{}')::integer, 0) from situs.pengaturan p where p.kunci = 'kelas_anggota_baru'))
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

-- Score of every participant. An attempt that was not handed in counts once its time is over.
create or replace function situs.nilai(s text)
returns table (id uuid, nilai numeric, maks numeric, benar bigint, salah bigint, kosong bigint)
language sql stable set search_path = '' as $$
  select i.id,
    coalesce(sum(case when coalesce(j.isi, '') = '' then q.kosong when j.kanon <> '' and j.kanon = k.kanon then q.benar else q.salah end), 0),
    coalesce(sum(q.benar), 0),
    count(*) filter (where j.isi <> '' and j.kanon <> '' and j.kanon = k.kanon),
    count(*) filter (where j.isi <> '' and (j.kanon = '' or j.kanon <> k.kanon)),
    count(*) filter (where q.no is not null and coalesce(j.isi, '') = '')
  from situs.ikut i
  left join situs.soal q on q.slug = i.slug and q.jenis = 'isian'
  left join situs.kunci k on k.slug = q.slug and k.no = q.no
  left join situs.jawaban j on j.slug = i.slug and j.id = i.id and j.no = q.no
  where i.slug = s
  group by i.id
$$;

-- ------------------------------------------------------------------ members
create or replace function public.akun_saya() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); a situs.anggota; k integer := situs.kelas(situs.saya()); surel text;
begin
  select * into a from situs.anggota where id = u;
  select email into surel from auth.users where id = u;
  return jsonb_strip_nulls(jsonb_build_object(
    'nama', a.nama, 'peran', a.peran, 'sekolah', a.sekolah, 'provinsi', a.provinsi, 'wa', a.wa, 'email', surel, 'u', surel,
    'id', upper(left(encode(sha256(convert_to(u::text, 'UTF8')), 'hex'), 8)),
    'kelas', k,
    'sampai', (select situs.ms(m.sampai) from situs.keanggotaan m where m.id = u),
    'pengelola', exists (select 1 from situs.pengelola p where p.id = u),
    'pesanan', (select jsonb_build_object('no', p.no, 'kelas', p.kelas, 'harga', p.harga) from situs.pesanan p where p.id = u and p.status = 'menunggu'),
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

-- An order for the book. The price comes from the settings, never from the browser.
create or replace function public.pesan_kelas(kelas integer) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); h integer; n bigint;
begin
  if pesan_kelas.kelas is null or pesan_kelas.kelas not in (1, 2) then raise exception 'kelas'; end if;
  if situs.kelas(u) <= pesan_kelas.kelas then raise exception 'sudah punya'; end if;
  select (nilai ->> pesan_kelas.kelas::text)::integer into h from situs.pengaturan where kunci = 'harga';
  insert into situs.pesanan as p (id, kelas, harga) values (u, pesan_kelas.kelas, coalesce(h, 0))
  on conflict (id) where status = 'menunggu' do update set kelas = excluded.kelas, harga = excluded.harga, dibuat = now()
  returning p.no into n;
  return jsonb_build_object('no', n, 'kelas', pesan_kelas.kelas, 'harga', coalesce(h, 0));
end $$;

-- ------------------------------------------------------------------ official contests
create or replace function situs.lembar(s text, u uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('mulai', situs.ms(i.mulai), 'batas', situs.ms(i.batas),
    'kumpul', situs.ms(case when i.kumpul is not null then i.kumpul when now() >= i.batas then i.batas end),
    'jawab', coalesce((select jsonb_object_agg(j.no, j.isi) from situs.jawaban j where j.slug = s and j.id = u), '{}'::jsonb))
  from situs.ikut i where i.slug = s and i.id = u
$$;

-- schedule, the server's clock and the caller's attempt (null for visitors and before starting)
create or replace function public.kontes_saya(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare k situs.kontes;
begin
  select * into k from situs.kontes where kontes.slug = kontes_saya.slug;
  if not found then raise exception 'tidak ada'; end if;
  return jsonb_build_object('sekarang', situs.ms(now()), 'mulai', situs.ms(k.mulai), 'selesai', situs.ms(k.selesai),
    'hasil', situs.ms(k.hasil), 'durasi', k.durasi, 'medali', k.medali, 'ikut', situs.lembar(k.slug, auth.uid()));
end $$;

create or replace function public.kontes_mulai(slug text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); k situs.kontes;
begin
  select * into k from situs.kontes where kontes.slug = kontes_mulai.slug;
  if not found or now() < k.mulai or now() >= k.selesai then raise exception 'tutup'; end if;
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
    and not exists (select 1 from situs.kontes k where k.slug = kontes_soal.slug and now() >= k.hasil) then raise exception 'belum mulai'; end if;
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

-- After the results time: key, solutions, own score and the scoreboard.
create or replace function public.kontes_hasil(slug text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); s text := kontes_hasil.slug;
begin
  if not exists (select 1 from situs.kontes k where k.slug = s and now() >= k.hasil) then raise exception 'belum'; end if;
  return jsonb_build_object(
    'soal', (select coalesce(jsonb_agg(jsonb_build_object('no', q.no, 'jenis', q.jenis, 'isi', q.isi, 'sumber', q.sumber,
        'jawaban', k.jawaban, 'bahas', k.bahas, 'jawabmu', j.isi,
        'benar', case when q.jenis = 'isian' and coalesce(j.isi, '') <> '' then j.kanon <> '' and j.kanon = k.kanon end) order by q.no), '[]'::jsonb)
      from situs.soal q left join situs.kunci k using (slug, no)
      left join situs.jawaban j on j.slug = q.slug and j.no = q.no and j.id = u where q.slug = s),
    'nilai', (select to_jsonb(n) - 'id' from situs.nilai(s) n where n.id = u),
    'papan', (select coalesce(jsonb_agg(jsonb_build_object('nama', a.nama, 'sekolah', a.sekolah, 'nilai', n.nilai, 'saya', n.id = u) order by n.nilai desc, a.nama), '[]'::jsonb)
      from situs.nilai(s) n join situs.anggota a on a.id = n.id));
end $$;

-- ------------------------------------------------------------------ site manager (kelola.html)
create or replace function public.kelola_anggota(cari text default '', mulai integer default 0) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c text := lower(situs.rapi(cari, 80));
begin
  perform situs.wajib_pengelola();
  return jsonb_build_object(
    'jumlah', (select count(*) from situs.anggota),
    'pesanan', (select coalesce(jsonb_agg(jsonb_build_object('no', p.no, 'id', p.id, 'kelas', p.kelas, 'harga', p.harga, 'dibuat', situs.ms(p.dibuat),
        'nama', a.nama, 'sekolah', a.sekolah, 'wa', a.wa, 'email', us.email) order by p.no), '[]'::jsonb)
      from situs.pesanan p join situs.anggota a on a.id = p.id join auth.users us on us.id = p.id where p.status = 'menunggu'),
    'anggota', (select coalesce(jsonb_agg(to_jsonb(x) order by x.dibuat desc), '[]'::jsonb) from (
      select a.id, a.nama, a.peran, a.sekolah, a.provinsi, a.wa, us.email, situs.ms(a.dibuat) dibuat, m.kelas, situs.ms(m.sampai) sampai
      from situs.anggota a join auth.users us on us.id = a.id left join situs.keanggotaan m on m.id = a.id
      where c = '' or strpos(lower(concat_ws(' ', a.nama, a.sekolah, a.provinsi, a.wa, us.email)), c) > 0
      order by a.dibuat desc limit 50 offset greatest(kelola_anggota.mulai, 0)) x));
end $$;

-- kelas 1 or 2 gives the membership (until `sampai`, or for life), null takes it away
create or replace function public.kelola_kelas(anggota uuid, kelas integer, sampai timestamptz default null) returns void language plpgsql security definer set search_path = '' as $$
declare p uuid := situs.wajib_pengelola();
begin
  if kelola_kelas.kelas is null then
    delete from situs.keanggotaan m where m.id = kelola_kelas.anggota;
  else
    insert into situs.keanggotaan (id, kelas, sampai, oleh) values (kelola_kelas.anggota, kelola_kelas.kelas, kelola_kelas.sampai, p)
    on conflict on constraint keanggotaan_pkey do update set kelas = excluded.kelas, sampai = excluded.sampai, oleh = excluded.oleh, sejak = now();
    update situs.pesanan o set status = 'aktif', diproses = now() where o.id = kelola_kelas.anggota and o.status = 'menunggu';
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
      'peserta', (select count(*) from situs.ikut i where i.slug = k.slug)) order by k.mulai desc), '[]'::jsonb) from situs.kontes k);
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('nama', a.nama, 'sekolah', a.sekolah, 'provinsi', a.provinsi, 'email', us.email, 'wa', a.wa,
      'mulai', situs.ms(i.mulai), 'kumpul', situs.ms(coalesce(i.kumpul, case when now() >= i.batas then i.batas end)),
      'nilai', n.nilai, 'benar', n.benar, 'salah', n.salah, 'kosong', n.kosong) order by n.nilai desc, a.nama), '[]'::jsonb)
    from situs.ikut i join situs.nilai(kelola_kontes.slug) n on n.id = i.id join situs.anggota a on a.id = i.id join auth.users us on us.id = i.id
    where i.slug = kelola_kontes.slug);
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
  for k in select * from jsonb_array_elements(data -> 'kontes') loop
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
        case when f.nama like 'situs\_%' then 'service_role' when f.nama = 'kontes_saya' then 'anon, authenticated' else 'authenticated' end);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
