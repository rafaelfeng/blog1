-- Discussion under the problems of the bank, error reports, and email reminders.
--
-- How to use: run supabase/skema.sql first, then this whole file in the SQL Editor. Running it
-- again is safe: it only adds what is missing and replaces the functions. See docs/diskusi.md.
--
-- Built like skema.sql: tables in the closed schema `situs`, and functions in `public` that each
-- check who is calling. Nothing in skema.sql is changed.

do $$ begin
  if to_regprocedure('situs.wajib_pengelola()') is null then raise exception 'Jalankan supabase/skema.sql dulu, lalu berkas ini.'; end if;
end $$;

-- ------------------------------------------------------------------ tables
-- soal: the id of a problem in content/bank/. induk: the comment it answers (one level deep).
create table if not exists situs.komentar (
  no bigint generated always as identity primary key,
  soal text not null, penulis uuid references situs.anggota (id) on delete set null,
  induk bigint references situs.komentar (no) on delete cascade,
  isi text not null, solusi boolean not null default false,
  status text not null default 'tampil' check (status in ('tampil', 'sembunyi', 'hapus')),
  aman boolean not null default false, -- a manager looked at it: member reports no longer hide it
  dibuat timestamptz not null default now(), diubah timestamptz
);
create index if not exists komentar_soal on situs.komentar (soal, no);
create index if not exists komentar_penulis on situs.komentar (penulis, dibuat);
create index if not exists komentar_induk on situs.komentar (induk);
create table if not exists situs.komentar_suka (
  komentar bigint not null references situs.komentar (no) on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  primary key (komentar, id)
);
create table if not exists situs.komentar_lapor (
  komentar bigint not null references situs.komentar (no) on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  alasan text not null default '', dibuat timestamptz not null default now(),
  primary key (komentar, id)
);
create table if not exists situs.laporan_soal (
  no bigint generated always as identity primary key,
  soal text not null, pelapor uuid references situs.anggota (id) on delete set null,
  jenis text not null check (jenis in ('soal', 'jawaban', 'solusi', 'gambar', 'terjemahan', 'sumber', 'lain')),
  isi text not null, status text not null default 'baru' check (status in ('baru', 'selesai', 'tolak')),
  tanggapan text not null default '', dibuat timestamptz not null default now(), ditangani timestamptz, oleh uuid
);
create index if not exists laporan_soal_status on situs.laporan_soal (status, no);
create index if not exists laporan_soal_pelapor on situs.laporan_soal (pelapor, soal);
-- who may not write in the discussion. sampai null = until a manager lifts it
create table if not exists situs.blokir (
  id uuid primary key references situs.anggota (id) on delete cascade,
  alasan text not null default '', sejak timestamptz not null default now(), sampai timestamptz, oleh uuid
);

-- email reminders. No row = never asked for any. The token opens only the unsubscribe page.
create table if not exists situs.langganan (
  id uuid primary key references situs.anggota (id) on delete cascade,
  harian boolean not null default false, kontes boolean not null default false,
  token text not null unique default encode(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 'hex'),
  diubah timestamptz not null default now()
);
-- one row per email, so that nobody gets the same one twice
create table if not exists situs.surel_kirim (
  id uuid not null references situs.anggota (id) on delete cascade,
  jenis text not null check (jenis in ('harian', 'kontes')), kunci text not null,
  status text not null default 'ambil' check (status in ('ambil', 'terkirim', 'gagal')),
  coba integer not null default 1, waktu timestamptz not null default now(),
  primary key (id, jenis, kunci)
);
create index if not exists surel_kirim_waktu on situs.surel_kirim (waktu);

do $$ declare t text; begin
  foreach t in array array['komentar', 'komentar_suka', 'komentar_lapor', 'laporan_soal', 'blokir', 'langganan', 'surel_kirim'] loop
    execute format('alter table situs.%I enable row level security', t);
    execute format('revoke all on situs.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ helpers
-- text of several lines: no control characters, no long runs of empty lines
create or replace function situs.rapi_teks(t text, n integer) returns text language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(regexp_replace(replace(coalesce(t, ''), E'\r', ''), '[\x01-\x08\x0b-\x1f\x7f]', '', 'g'), '\n{3,}', E'\n\n', 'g'), E' \n\t'), n)
$$;

-- "Budi Santoso Wijaya" -> "Budi W.": many members are children, so the discussion never shows full names
create or replace function situs.nama_pendek(t text) returns text language sql immutable set search_path = '' as $$
  select case when t is null or btrim(t) = '' then 'Anggota' when array_length(k, 1) > 1 then left(k[1], 20) || ' ' || upper(left(k[array_length(k, 1)], 1)) || '.' else left(k[1], 20) end
  from (select regexp_split_to_array(btrim(coalesce(t, '')), '\s+') k) x
$$;

create or replace function situs.pengelola(u uuid) returns boolean language sql stable set search_path = '' as
$$ select exists (select 1 from situs.pengelola p where p.id = u) $$;

create or replace function situs.cek_soal(s text) returns text language plpgsql immutable set search_path = '' as $$
begin
  if s is null or s !~ '^[a-z0-9][a-z0-9_-]{0,119}$' then raise exception 'soal'; end if;
  return s;
end $$;

-- The caller, if they may write in the discussion. One write at a time per member, so that the
-- limits below cannot be passed by sending many at once.
create or replace function situs.boleh_menulis() returns uuid language plpgsql set search_path = '' as $$
declare u uuid := situs.saya();
begin
  perform pg_advisory_xact_lock(hashtextextended('diskusi:' || u::text, 0));
  if exists (select 1 from situs.blokir b where b.id = u and (b.sampai is null or b.sampai > now())) then raise exception 'diblokir'; end if;
  return u;
end $$;

-- a deleted account takes the text of its comments along; the replies of others stay
create or replace function situs.komentar_pergi() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update situs.komentar k set status = 'hapus', isi = '' where k.penulis = old.id;
  return old;
end $$;
drop trigger if exists komentar_pergi on situs.anggota;
create trigger komentar_pergi before delete on situs.anggota for each row execute function situs.komentar_pergi();

-- ------------------------------------------------------------------ discussion, members
create or replace function public.diskusi_baca(kode text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); s text := situs.cek_soal(kode); atur boolean := situs.pengelola(situs.saya());
begin
  return jsonb_build_object(
    'nama', (select situs.nama_pendek(a.nama) from situs.anggota a where a.id = u),
    'pengelola', atur,
    'blokir', (select jsonb_build_object('sampai', situs.ms(b.sampai), 'alasan', b.alasan) from situs.blokir b where b.id = u and (b.sampai is null or b.sampai > now())),
    'laporanku', (select coalesce(jsonb_agg(jsonb_build_object('no', l.no, 'jenis', l.jenis, 'isi', l.isi, 'status', l.status, 'tanggapan', l.tanggapan, 'dibuat', situs.ms(l.dibuat)) order by l.no desc), '[]'::jsonb)
      from situs.laporan_soal l where l.soal = s and l.pelapor = u),
    'komentar', (select coalesce(jsonb_agg(case when x.terbuka then jsonb_build_object('no', x.no, 'induk', x.induk, 'isi', x.isi, 'solusi', x.solusi, 'status', x.status,
          'dibuat', situs.ms(x.dibuat), 'diubah', situs.ms(x.diubah), 'nama', situs.nama_pendek(a.nama), 'pengelola', situs.pengelola(x.penulis), 'milik', x.penulis = u,
          'suka', (select count(*) from situs.komentar_suka z where z.komentar = x.no),
          'disuka', exists (select 1 from situs.komentar_suka z where z.komentar = x.no and z.id = u),
          'dilapor', exists (select 1 from situs.komentar_lapor z where z.komentar = x.no and z.id = u))
        else jsonb_build_object('no', x.no, 'induk', x.induk, 'status', x.status, 'dibuat', situs.ms(x.dibuat)) end order by x.no), '[]'::jsonb)
      from (select k.*, k.status = 'tampil' or (k.status = 'sembunyi' and (atur or k.penulis = u)) terbuka
        from situs.komentar k where k.soal = s order by k.no desc limit 500) x
      left join situs.anggota a on a.id = x.penulis
      -- a closed comment leaves a mark only while there are replies under it
      where x.terbuka or (x.induk is null and exists (select 1 from situs.komentar b where b.induk = x.no and b.status = 'tampil'))));
end $$;

-- At most 8 comments in 10 minutes and 60 a day. A reply to a reply goes under the same first comment.
create or replace function public.diskusi_tulis(kode text, teks text, balas bigint default null, solusi boolean default false) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.boleh_menulis(); s text := situs.cek_soal(kode); t text := situs.rapi_teks(teks, 3000); i bigint; n bigint;
begin
  if length(t) < 2 then raise exception 'isi'; end if;
  if (select count(*) from situs.komentar k where k.penulis = u and k.dibuat > now() - interval '10 minutes') >= 8
    or (select count(*) from situs.komentar k where k.penulis = u and k.dibuat > now() - interval '1 day') >= 60 then raise exception 'terlalu sering'; end if;
  if exists (select 1 from situs.komentar k where k.penulis = u and k.soal = s and k.isi = t and k.status <> 'hapus' and k.dibuat > now() - interval '1 day') then raise exception 'sama'; end if;
  if balas is not null then
    select coalesce(k.induk, k.no) into i from situs.komentar k where k.no = balas and k.soal = s and k.status = 'tampil';
    if i is null then raise exception 'tidak ada'; end if;
  end if;
  insert into situs.komentar (soal, penulis, induk, isi, solusi) values (s, u, i, t, coalesce(diskusi_tulis.solusi, false)) returning no into n;
  return n;
end $$;

create or replace function public.diskusi_ubah(nomor bigint, teks text, solusi boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.boleh_menulis(); t text := situs.rapi_teks(teks, 3000);
begin
  if length(t) < 2 then raise exception 'isi'; end if;
  update situs.komentar k set isi = t, solusi = coalesce(diskusi_ubah.solusi, false), diubah = now(), aman = false where k.no = nomor and k.penulis = u and k.status = 'tampil';
  if not found then raise exception 'tidak ada'; end if;
end $$;

-- its writer removes a comment for good
create or replace function public.diskusi_hapus(nomor bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  update situs.komentar k set status = 'hapus', isi = '' where k.no = nomor and k.penulis = u;
end $$;

create or replace function public.diskusi_suka(nomor bigint, ya boolean) returns integer language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.boleh_menulis();
begin
  if not exists (select 1 from situs.komentar k where k.no = nomor and k.status = 'tampil' and k.penulis is distinct from u) then raise exception 'tidak ada'; end if;
  if ya then insert into situs.komentar_suka (komentar, id) values (nomor, u) on conflict do nothing;
  else delete from situs.komentar_suka z where z.komentar = nomor and z.id = u; end if;
  return (select count(*) from situs.komentar_suka z where z.komentar = nomor);
end $$;

-- A comment that three members reported is hidden until a manager has looked at it.
create or replace function public.diskusi_lapor(nomor bigint, alasan text default '') returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.boleh_menulis();
begin
  if (select count(*) from situs.komentar_lapor l where l.id = u and l.dibuat > now() - interval '1 day') >= 20 then raise exception 'terlalu sering'; end if;
  if not exists (select 1 from situs.komentar k where k.no = nomor and k.status = 'tampil' and k.penulis is distinct from u) then raise exception 'tidak ada'; end if;
  insert into situs.komentar_lapor (komentar, id, alasan) values (nomor, u, situs.rapi(diskusi_lapor.alasan, 300)) on conflict do nothing;
  update situs.komentar k set status = 'sembunyi' where k.no = nomor and k.status = 'tampil' and not k.aman
    and not situs.pengelola(k.penulis) and (select count(*) from situs.komentar_lapor l where l.komentar = k.no) >= 3;
end $$;

-- "Laporkan kesalahan" on a problem: also for someone who is blocked from the discussion
create or replace function public.diskusi_lapor_soal(kode text, jenis text, teks text) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); s text := situs.cek_soal(kode); t text := situs.rapi_teks(teks, 2000); n bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('lapor:' || u::text, 0));
  if length(t) < 5 then raise exception 'isi'; end if;
  if (select count(*) from situs.laporan_soal l where l.pelapor = u and l.dibuat > now() - interval '1 day') >= 20 then raise exception 'terlalu sering'; end if;
  if exists (select 1 from situs.laporan_soal l where l.pelapor = u and l.soal = s and l.isi = t and l.status = 'baru') then raise exception 'sama'; end if;
  insert into situs.laporan_soal (soal, pelapor, jenis, isi) values (s, u, diskusi_lapor_soal.jenis, t) returning no into n;
  return n;
end $$;

-- ------------------------------------------------------------------ discussion, managers (kelola-diskusi.html)
-- bagian: 'soal' (error reports), 'dilapor' (comments that wait for a manager), 'komentar' (all, newest
-- first), 'blokir'. 30 rows at a time.
create or replace function public.kelola_diskusi(bagian text default 'soal', mulai integer default 0, lama boolean default false) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare m integer := greatest(coalesce(mulai, 0), 0);
begin
  perform situs.wajib_pengelola();
  return jsonb_build_object(
    'jumlah', jsonb_build_object(
      'soal', (select count(*) from situs.laporan_soal l where l.status = 'baru'),
      'dilapor', (select count(*) from situs.komentar k where k.status <> 'hapus' and not k.aman and exists (select 1 from situs.komentar_lapor l where l.komentar = k.no)),
      'komentar', (select count(*) from situs.komentar k where k.status <> 'hapus'),
      'blokir', (select count(*) from situs.blokir b where b.sampai is null or b.sampai > now())),
    'isi', case bagian
      when 'soal' then (select coalesce(jsonb_agg(to_jsonb(x) order by x.no * case when lama then -1 else 1 end), '[]'::jsonb) from (
        select l.no, l.soal, l.jenis, l.isi, l.status, l.tanggapan, situs.ms(l.dibuat) dibuat, a.nama, us.email
        from situs.laporan_soal l left join situs.anggota a on a.id = l.pelapor left join auth.users us on us.id = l.pelapor
        where (l.status <> 'baru') = lama order by l.no * case when lama then -1 else 1 end limit 30 offset m) x)
      when 'blokir' then (select coalesce(jsonb_agg(to_jsonb(x) order by x.sejak desc), '[]'::jsonb) from (
        select b.id, b.alasan, situs.ms(b.sejak) sejak, situs.ms(b.sampai) sampai, a.nama, a.sekolah, us.email
        from situs.blokir b join situs.anggota a on a.id = b.id join auth.users us on us.id = b.id
        where b.sampai is null or b.sampai > now() order by b.sejak desc limit 30 offset m) x)
      else (select coalesce(jsonb_agg(to_jsonb(x) order by x.no desc), '[]'::jsonb) from (
        select k.no, k.soal, k.isi, k.solusi, k.status, k.induk is not null balasan, situs.ms(k.dibuat) dibuat, k.penulis, a.nama, a.sekolah, us.email,
          situs.pengelola(k.penulis) pengelola,
          exists (select 1 from situs.blokir b where b.id = k.penulis and (b.sampai is null or b.sampai > now())) diblokir,
          (select coalesce(jsonb_agg(l.alasan order by l.dibuat), '[]'::jsonb) from situs.komentar_lapor l where l.komentar = k.no) laporan
        from situs.komentar k left join situs.anggota a on a.id = k.penulis left join auth.users us on us.id = k.penulis
        where k.status <> 'hapus' and (bagian <> 'dilapor' or (not k.aman and exists (select 1 from situs.komentar_lapor l where l.komentar = k.no)))
        order by k.no desc limit 30 offset m) x) end);
end $$;

-- answers an error report. The reporter sees status and tanggapan on the problem page.
create or replace function public.kelola_diskusi_laporan(nomor bigint, status text, tanggapan text default '') returns void language plpgsql security definer set search_path = '' as $$
declare p uuid := situs.wajib_pengelola();
begin
  update situs.laporan_soal l set status = kelola_diskusi_laporan.status, tanggapan = situs.rapi(kelola_diskusi_laporan.tanggapan, 500), oleh = p,
    ditangani = case when kelola_diskusi_laporan.status = 'baru' then null else now() end
  where l.no = nomor;
end $$;

-- tindakan: 'tampil' (fine, or show again), 'sembunyi' (can be undone), 'hapus' (the text is gone)
create or replace function public.kelola_diskusi_komentar(nomor bigint, tindakan text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  update situs.komentar k set status = tindakan, aman = true, isi = case when tindakan = 'hapus' then '' else k.isi end where k.no = nomor and k.status <> 'hapus';
end $$;

-- hari null: until a manager lifts it. sembunyikan: also hide everything this member wrote
create or replace function public.kelola_diskusi_blokir(anggota uuid, hari integer default null, alasan text default '', sembunyikan boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare p uuid := situs.wajib_pengelola();
begin
  if situs.pengelola(kelola_diskusi_blokir.anggota) then raise exception 'pengelola'; end if;
  if hari is not null and hari not between 1 and 3650 then raise exception 'hari'; end if;
  insert into situs.blokir as b (id, alasan, sampai, oleh) values (kelola_diskusi_blokir.anggota, situs.rapi(kelola_diskusi_blokir.alasan, 300), now() + make_interval(days => hari), p)
  on conflict (id) do update set alasan = excluded.alasan, sampai = excluded.sampai, oleh = excluded.oleh, sejak = now();
  if sembunyikan then update situs.komentar k set status = 'sembunyi', aman = true where k.penulis = kelola_diskusi_blokir.anggota and k.status = 'tampil'; end if;
end $$;

create or replace function public.kelola_diskusi_buka(anggota uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  delete from situs.blokir b where b.id = kelola_diskusi_buka.anggota;
end $$;

-- ------------------------------------------------------------------ email reminders, members
create or replace function public.surel_saya() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return jsonb_build_object('email', (select us.email from auth.users us where us.id = u),
    'harian', coalesce((select l.harian from situs.langganan l where l.id = u), false), 'kontes', coalesce((select l.kontes from situs.langganan l where l.id = u), false));
end $$;

create or replace function public.surel_atur(harian boolean, kontes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  insert into situs.langganan as l (id, harian, kontes) values (u, coalesce(surel_atur.harian, false), coalesce(surel_atur.kontes, false))
  on conflict (id) do update set harian = excluded.harian, kontes = excluded.kontes, diubah = now();
end $$;

-- the link in every email, works without login. pilih: 'lihat' changes nothing
create or replace function public.surel_berhenti(kode text, pilih text default 'lihat') returns jsonb language plpgsql security definer set search_path = '' as $$
declare l situs.langganan;
begin
  select * into l from situs.langganan x where x.token = kode;
  if not found then raise exception 'tautan'; end if;
  if pilih in ('harian', 'kontes', 'semua') then
    update situs.langganan x set harian = x.harian and pilih = 'kontes', kontes = x.kontes and pilih = 'harian', diubah = now() where x.id = l.id returning * into l;
  end if;
  return jsonb_build_object('harian', l.harian, 'kontes', l.kontes, 'email', (select left(us.email, 2) || '***@' || split_part(us.email, '@', 2) from auth.users us where us.id = l.id));
end $$;

-- ------------------------------------------------------------------ email reminders, sender (secret key only)
-- signed up for a contest before its start (table situs.terdaftar, in newer versions of skema.sql)
create or replace function situs.sudah_daftar(s text, u uuid) returns boolean language plpgsql stable set search_path = '' as $$
declare ada boolean := false;
begin
  if to_regclass('situs.terdaftar') is not null then
    execute 'select exists (select 1 from situs.terdaftar t where t.slug = $1 and t.id = $2)' into ada using s, u;
  end if;
  return ada;
end $$;

-- The emails that have to go out now, marked as taken so that a second run does not send them again.
-- maks: how many may go out in 24 hours; contests come first, and when there are more members than
-- that, whoever waited longest for the daily problem. One that failed is tried 3 times.
create or replace function public.surel_antrian(maks integer) returns jsonb language plpgsql security definer set search_path = '' as $$
declare h jsonb := (select p.nilai from situs.pengaturan p where p.kunci = 'soal_harian');
  wib timestamp := now() at time zone 'Asia/Jakarta'; sisa integer; hasil jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('surel', 0));
  delete from situs.surel_kirim s where s.waktu < now() - interval '90 days';
  sisa := maks - (select count(*) from situs.surel_kirim s where s.waktu > now() - interval '24 hours');
  if sisa <= 0 then return '[]'::jsonb; end if;
  with calon as (
    -- two reminders for a contest: a day before, and in the last two hours
    select l.id, 'kontes' jenis, k.slug || case when k.mulai <= now() + interval '2 hours' then ':segera' else ':besok' end kunci,
      case when k.mulai <= now() + interval '2 hours' then 1 else 2 end dulu,
      jsonb_build_object('slug', k.slug, 'nama', k.nama, 'asal', k.asal, 'mulai', situs.ms(k.mulai), 'selesai', situs.ms(k.selesai), 'durasi', k.durasi) isi
    from situs.langganan l join situs.kontes k on k.terbit and k.mulai > now() and k.mulai <= now() + interval '24 hours'
    -- (arsip: a contest taken off the list, in newer versions of skema.sql)
    where l.kontes and not coalesce((to_jsonb(k) ->> 'arsip')::boolean, false)
      and ((to_jsonb(k) ->> 'lembaga') is null or situs.sudah_daftar(k.slug, l.id)) -- an organizer's contest: only who signed up
    union all
    select l.id, 'harian', h ->> 'tanggal', 3, h from situs.langganan l
    where l.harian and h ->> 'tanggal' = to_char(wib, 'YYYY-MM-DD') and extract(hour from wib) between 6 and 20
  ), pilih as (
    select c.* from calon c join auth.users us on us.id = c.id and us.email is not null and us.email_confirmed_at is not null
    left join situs.surel_kirim s on s.id = c.id and s.jenis = c.jenis and s.kunci = c.kunci
    where s.id is null or (s.coba < 3 and (s.status = 'gagal' or (s.status = 'ambil' and s.waktu < now() - interval '2 hours')))
    order by c.dulu, (select max(z.waktu) from situs.surel_kirim z where z.id = c.id and z.jenis = c.jenis) nulls first, c.id
    limit sisa
  ), ambil as (
    insert into situs.surel_kirim as s (id, jenis, kunci) select p.id, p.jenis, p.kunci from pilih p
    on conflict (id, jenis, kunci) do update set status = 'ambil', coba = s.coba + 1, waktu = now() returning s.id, s.jenis, s.kunci
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'jenis', p.jenis, 'kunci', p.kunci, 'isi', p.isi, 'nama', a.nama, 'email', us.email, 'token', l.token) order by p.dulu), '[]'::jsonb) into hasil
  from pilih p join ambil using (id, jenis, kunci) join situs.anggota a on a.id = p.id join auth.users us on us.id = p.id join situs.langganan l on l.id = p.id;
  return hasil;
end $$;

-- data: [{ id, jenis, kunci, hasil }] with hasil 'terkirim', 'gagal', or 'lepas' (not tried: next run)
create or replace function public.surel_hasil(data jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from situs.surel_kirim s using jsonb_to_recordset(data) x (id uuid, jenis text, kunci text, hasil text)
  where s.id = x.id and s.jenis = x.jenis and s.kunci = x.kunci and x.hasil = 'lepas';
  update situs.surel_kirim s set status = x.hasil from jsonb_to_recordset(data) x (id uuid, jenis text, kunci text, hasil text)
  where s.id = x.id and s.jenis = x.jenis and s.kunci = x.kunci and x.hasil in ('terkirim', 'gagal');
end $$;

-- ------------------------------------------------------------------ who may call what
do $$ declare f record; begin
  for f in select p.oid::regprocedure as fn, n.nspname as s, p.proname as nama from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'situs' or (n.nspname = 'public' and (p.proname like 'diskusi\_%' or p.proname like 'surel\_%' or p.proname like 'kelola\_diskusi%'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.fn);
    if f.s = 'public' then
      execute format('grant execute on function %s to %s', f.fn,
        case when f.nama in ('surel_antrian', 'surel_hasil') then 'service_role' when f.nama = 'surel_berhenti' then 'anon, authenticated' else 'authenticated' end);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
