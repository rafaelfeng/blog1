-- Courses: classes with a syllabus, tutors, enrollment, invoices, sessions with a logbook, materials,
-- quizzes, questions, reports, tickets, notices, and parents who follow their child.
--
-- How to use: run supabase/skema.sql first, then this whole file in the SQL Editor. Running it again
-- is safe, and so is running skema.sql again later. What everything is for: docs/kursus.md.
-- Test of the access rules on an empty local Postgres: supabase/uji-kursus.sql.
--
-- As in skema.sql, the browser cannot read a table; it calls the functions in `public` below, and
-- each one checks the caller. Who may do what in a class is decided by situs.peran_kursus alone:
--   kelola  a manager of the site
--   guru    an approved tutor of this class
--   ganti   an approved tutor who stands in for one session: sees the class, writes that session only
--   murid   an active pupil whose period has not ended
-- A parent (situs.kursus_wali) has no role in a class: kursus_keluarga gives them what they may read.
-- Parameters are called kode, nomor, siapa and p; no column has one of these names.

do $$ begin
  if to_regprocedure('situs.pengelola_situs()') is null then raise exception 'Jalankan supabase/skema.sql dulu, lalu berkas ini.'; end if;
end $$;

-- ------------------------------------------------------------------ tables
create table if not exists situs.pengajar (
  id uuid primary key references situs.anggota (id) on delete cascade,
  status text not null default 'menunggu' check (status in ('menunggu', 'aktif', 'henti', 'ditolak')),
  jenjang text[] not null default '{}', bidang text not null default '', pengalaman text not null default '',
  bio text not null default '',             -- shown to everyone next to their classes
  waktu integer[] not null default '{}',    -- hours they can teach in a week: day (1 = Monday) * 100 + hour, WIB
  ganti boolean not null default false,     -- willing to stand in for others
  catatan text not null default '', dibuat timestamptz not null default now()
);
create table if not exists situs.kursus (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$'),
  nama text not null, jenis text not null default 'kelompok' check (jenis in ('privat', 'kelompok', 'intensif')),
  jenjang text not null default '' check (jenjang in ('', 'SD', 'SMP', 'SMA')),
  ket text not null default '', jadwal text not null default '', mulai date, selesai date,
  harga integer not null default 0 check (harga >= 0), satuan text not null default 'paket' check (satuan in ('paket', 'bulan', 'sesi')),
  kuota integer not null default 0 check (kuota >= 0), -- 0 = no limit
  -- draf: only managers. buka: takes new pupils. jalan: listed, but takes nobody new. selesai: over
  status text not null default 'draf' check (status in ('draf', 'buka', 'jalan', 'selesai')),
  tampil boolean not null default true,     -- in the public list (never for a private class)
  honor integer not null default 0 check (honor >= 0), -- rupiah for the tutor per session taught
  tempat text not null default '',          -- usual meeting link or place; only for people in the class
  papan text not null default '',           -- notice of the tutor to the class
  dibuat timestamptz not null default now()
);
create table if not exists situs.kursus_pengajar (
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  id uuid not null references situs.pengajar (id) on delete cascade, primary key (kursus, id)
);
create index if not exists kursus_pengajar_id on situs.kursus_pengajar (id);
create table if not exists situs.kursus_murid (
  urut bigint generated always as identity (start with 5001) unique, -- number for the transfer
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  status text not null default 'menunggu' check (status in ('menunggu', 'aktif', 'berhenti', 'ditolak')),
  pesan text not null default '',           -- from the pupil, with the request
  catatan text not null default '',         -- from the manager, shown to the pupil
  sampai date,                              -- last day that is paid for; null = until the class ends
  dibuat timestamptz not null default now(), diproses timestamptz,
  primary key (kursus, id)
);
create index if not exists kursus_murid_id on situs.kursus_murid (id);
create table if not exists situs.kursus_sesi (
  no bigint generated always as identity primary key,
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  judul text not null default '', mulai timestamptz not null, menit integer not null default 90 check (menit between 15 and 600),
  tempat text not null default '',          -- '' = the usual one of the class
  siapkan text not null default '',         -- what to prepare, written before the session
  pengajar uuid references situs.pengajar (id) on delete set null, -- who stands in, or who taught it
  ganti boolean not null default false,     -- pengajar stands in for the tutor of the class
  status text not null default 'jadwal' check (status in ('jadwal', 'selesai', 'batal')),
  alasan text not null default '',          -- of a cancelled session
  ringkas text not null default '', pr text not null default '', rekaman text not null default '',
  diisi timestamptz, honor integer not null default 0, dibayar timestamptz
);
create index if not exists kursus_sesi_kursus on situs.kursus_sesi (kursus, mulai);
create index if not exists kursus_sesi_pengajar on situs.kursus_sesi (pengajar);
create table if not exists situs.kursus_hadir (
  sesi bigint not null references situs.kursus_sesi (no) on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  status text not null check (status in ('hadir', 'izin', 'sakit', 'alpa')),
  catatan text not null default '',         -- about this pupil, for this pupil
  primary key (sesi, id)
);
create table if not exists situs.kursus_tugas (
  no bigint generated always as identity primary key,
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  judul text not null, petunjuk text not null default '',
  buka timestamptz not null default now(), tutup timestamptz, menit integer not null default 0 check (menit between 0 and 600),
  tampil boolean not null default false, nilai_tampil boolean not null default true,
  oleh uuid references situs.anggota (id) on delete set null, dibuat timestamptz not null default now(),
  check (tutup is null or tutup > buka)
);
create index if not exists kursus_tugas_kursus on situs.kursus_tugas (kursus);
create table if not exists situs.kursus_butir (
  tugas bigint not null references situs.kursus_tugas (no) on delete cascade, urutan integer not null,
  -- pilihan: one answer. ganda: several. bs: true or false. singkat: short. uraian: text or photos, marked by the tutor
  jenis text not null check (jenis in ('pilihan', 'ganda', 'bs', 'singkat', 'uraian')),
  isi text not null default '', bank text not null default '', -- LaTeX text, or the id of a problem of the bank
  opsi jsonb not null default '[]'::jsonb,
  poin numeric not null default 1 check (poin > 0 and poin <= 100), salah numeric not null default 0 check (salah <= 0 and salah >= -100),
  primary key (tugas, urutan)
);
-- apart from the questions, so that no function returns it by accident
create table if not exists situs.kursus_kunci (
  tugas bigint not null, urutan integer not null, kunci text not null default '', kanon text not null default '', bahas text not null default '',
  primary key (tugas, urutan), foreign key (tugas, urutan) references situs.kursus_butir (tugas, urutan) on delete cascade
);
create table if not exists situs.kursus_kerja (
  tugas bigint not null references situs.kursus_tugas (no) on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  mulai timestamptz not null default now(), batas timestamptz, kumpul timestamptz,
  dinilai timestamptz, komentar text not null default '',
  primary key (tugas, id)
);
create table if not exists situs.kursus_jawab (
  tugas bigint not null, id uuid not null, urutan integer not null,
  isi text not null default '', kanon text not null default '',
  nilai numeric, catatan text not null default '', -- by the tutor; a mark here counts instead of the automatic one
  primary key (tugas, id, urutan), foreign key (tugas, id) references situs.kursus_kerja (tugas, id) on delete cascade
);
-- files of materials, and photos of essay answers (pemilik, tugas and urutan set)
create table if not exists situs.kursus_berkas (
  id uuid primary key default gen_random_uuid(),
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  pemilik uuid not null references situs.anggota (id) on delete cascade,
  tugas bigint references situs.kursus_tugas (no) on delete cascade, urutan integer,
  nama text not null default '', tipe text not null, isi bytea not null, waktu timestamptz not null default clock_timestamp()
);
alter table situs.kursus_berkas alter column isi set storage external;
create index if not exists kursus_berkas_tugas on situs.kursus_berkas (tugas, pemilik, urutan);
create index if not exists kursus_berkas_kursus on situs.kursus_berkas (kursus);
create table if not exists situs.kursus_materi (
  no bigint generated always as identity primary key,
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  sesi bigint references situs.kursus_sesi (no) on delete set null,
  judul text not null, tautan text not null default '', -- https address, or soal:id,id for problems of the bank
  berkas uuid references situs.kursus_berkas (id) on delete cascade, dibuat timestamptz not null default now()
);
create index if not exists kursus_materi_kursus on situs.kursus_materi (kursus);
create table if not exists situs.kursus_rapor (
  no bigint generated always as identity primary key,
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  periode text not null, dari date not null, hingga date not null, isi jsonb not null default '{}'::jsonb,
  angka jsonb,                              -- attendance and marks, fixed at the moment of publishing
  terbit timestamptz, oleh uuid references situs.anggota (id) on delete set null,
  unique (kursus, id, periode), check (hingga >= dari)
);
-- Tickets: questions and reports to the managers. The tutor of a class never sees one about the class.
create table if not exists situs.kursus_tiket (
  no bigint generated always as identity (start with 101) primary key,
  id uuid not null references situs.anggota (id) on delete cascade,
  jenis text not null check (jenis in ('privat', 'kelas', 'pengganti', 'lain')),
  kursus text references situs.kursus (slug) on update cascade on delete set null,
  sesi bigint references situs.kursus_sesi (no) on delete set null,
  judul text not null, status text not null default 'baru' check (status in ('baru', 'proses', 'selesai')),
  dibuat timestamptz not null default now(), berubah timestamptz not null default now()
);
create index if not exists kursus_tiket_id on situs.kursus_tiket (id);
create table if not exists situs.kursus_tiket_pesan (
  urut bigint generated always as identity primary key,
  tiket bigint not null references situs.kursus_tiket (no) on delete cascade,
  oleh uuid references situs.anggota (id) on delete set null, pengelola boolean not null default false,
  isi text not null, waktu timestamptz not null default now()
);
create index if not exists kursus_tiket_pesan_tiket on situs.kursus_tiket_pesan (tiket);

-- ---- added with the course area (December 2026); "if not exists" so that an older database gets them too
alter table situs.kursus add column if not exists untuk text not null default '';   -- who the class is meant for
alter table situs.kursus add column if not exists capaian text not null default ''; -- what a pupil can do afterwards, one per line
-- the application of a tutor: the answers in groups (situs.rapi_lamaran), when a manager opened it, when it was decided
alter table situs.pengajar add column if not exists lamaran jsonb not null default '{}'::jsonb;
alter table situs.pengajar add column if not exists dibaca timestamptz;
alter table situs.pengajar add column if not exists diputus timestamptz;
-- how a class is shown and promoted: sampul 0 = the drawing is chosen by the name (src/assets/js/kelas-kartu.js),
-- unggulan = large at the top of kursus/, promo = may appear in the pop-up (src/assets/js/promo.js), until promo_sampai
alter table situs.kursus add column if not exists sampul smallint not null default 0 check (sampul between 0 and 6);
alter table situs.kursus add column if not exists unggulan boolean not null default false;
alter table situs.kursus add column if not exists promo boolean not null default true;
alter table situs.kursus add column if not exists promo_teks text not null default '';
alter table situs.kursus add column if not exists promo_sampai date;
-- packages and friends: termasuk = what is in the price, one per line; seri = classes with the same text are packages
-- of one camp and stand beside each other; grup = prices for friends who enroll together, [{"orang": 3, "total": 900000}]
alter table situs.kursus add column if not exists termasuk text not null default '';
alter table situs.kursus add column if not exists seri text not null default '';
alter table situs.kursus add column if not exists grup jsonb not null default '[]'::jsonb;
-- friends who enroll together. The one who makes the group (ketua) pays the total, the others come in with the code.
-- total is fixed when the group is made. aktif: when a manager let the group in; its free places stay reserved
create table if not exists situs.kursus_grup (
  no bigint generated always as identity primary key,
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  ketua uuid not null references situs.anggota (id) on delete cascade,
  orang integer not null check (orang between 2 and 10), total integer not null check (total > 0),
  sandi text not null unique, aktif timestamptz, dibuat timestamptz not null default now()
);
create index if not exists kursus_grup_kursus on situs.kursus_grup (kursus);
create index if not exists kursus_grup_ketua on situs.kursus_grup (ketua);
alter table situs.kursus_murid add column if not exists grup bigint references situs.kursus_grup (no) on delete set null;
create index if not exists kursus_murid_grup on situs.kursus_murid (grup) where grup is not null;
alter table situs.kursus_murid add column if not exists catatan_guru text not null default ''; -- of the tutors, never shown to the pupil
-- '' material or answer photo, 'tanya' photo of a question, 'bukti' proof of a transfer
alter table situs.kursus_berkas add column if not exists jenis text not null default '';
-- the syllabus: chapters in order; public on the page of the class
create table if not exists situs.kursus_bab (
  no bigint generated always as identity primary key,
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  urutan integer not null, judul text not null, ket text not null default '', selesai timestamptz
);
create index if not exists kursus_bab_kursus on situs.kursus_bab (kursus, urutan);
alter table situs.kursus_sesi add column if not exists bab bigint references situs.kursus_bab (no) on delete set null;
-- what a pupil says about one session: will be absent, homework done, how it was (read by managers only)
create table if not exists situs.kursus_izin (
  sesi bigint not null references situs.kursus_sesi (no) on delete cascade, id uuid not null references situs.anggota (id) on delete cascade,
  alasan text not null, waktu timestamptz not null default now(), primary key (sesi, id)
);
create table if not exists situs.kursus_pr (
  sesi bigint not null references situs.kursus_sesi (no) on delete cascade, id uuid not null references situs.anggota (id) on delete cascade,
  waktu timestamptz not null default now(), primary key (sesi, id)
);
create table if not exists situs.kursus_umpan (
  sesi bigint not null references situs.kursus_sesi (no) on delete cascade, id uuid not null references situs.anggota (id) on delete cascade,
  nilai integer not null check (nilai between 1 and 5), isi text not null default '', waktu timestamptz not null default now(), primary key (sesi, id)
);
-- questions in a class; pribadi: only for the tutors
create table if not exists situs.kursus_tanya (
  no bigint generated always as identity primary key,
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  judul text not null, isi text not null default '', berkas uuid references situs.kursus_berkas (id) on delete set null,
  pribadi boolean not null default false, beres boolean not null default false,
  waktu timestamptz not null default now(), berubah timestamptz not null default now()
);
create index if not exists kursus_tanya_kursus on situs.kursus_tanya (kursus, berubah desc);
create table if not exists situs.kursus_tanya_balas (
  no bigint generated always as identity primary key,
  tanya bigint not null references situs.kursus_tanya (no) on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  isi text not null default '', berkas uuid references situs.kursus_berkas (id) on delete set null,
  guru boolean not null default false, waktu timestamptz not null default now()
);
create index if not exists kursus_tanya_balas_tanya on situs.kursus_tanya_balas (tanya);
-- notices of one member
create table if not exists situs.kursus_kabar (
  no bigint generated always as identity primary key,
  id uuid not null references situs.anggota (id) on delete cascade,
  jenis text not null, judul text not null, isi text not null default '', tautan text not null default '',
  waktu timestamptz not null default now(), dibaca timestamptz
);
create index if not exists kursus_kabar_id on situs.kursus_kabar (id, no desc);
-- invoices. The site moves no money: the manager marks what has arrived.
create table if not exists situs.kursus_tagihan (
  no bigint generated always as identity (start with 7001) primary key,
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  id uuid not null references situs.anggota (id) on delete cascade,
  judul text not null, jumlah integer not null check (jumlah > 0), tenggat date,
  hingga date,                              -- paid: the class stays open until this day
  status text not null default 'belum' check (status in ('belum', 'diperiksa', 'lunas', 'batal')),
  bukti uuid references situs.kursus_berkas (id) on delete set null, catatan text not null default '',
  dibuat timestamptz not null default now(), lunas timestamptz
);
create index if not exists kursus_tagihan_id on situs.kursus_tagihan (id);
create index if not exists kursus_tagihan_kursus on situs.kursus_tagihan (kursus);
-- a parent and a child. The child makes a code, the parent types it in: nobody can follow a child without it.
create table if not exists situs.kursus_wali (
  wali uuid not null references situs.anggota (id) on delete cascade, anak uuid not null references situs.anggota (id) on delete cascade,
  dibuat timestamptz not null default now(), primary key (wali, anak), check (wali <> anak)
);
create index if not exists kursus_wali_anak on situs.kursus_wali (anak);
create table if not exists situs.kursus_wali_kode (
  anak uuid primary key references situs.anggota (id) on delete cascade, sandi text not null unique, sampai timestamptz not null
);

do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'situs' and (tablename like 'kursus%' or tablename = 'pengajar') loop
    execute format('alter table situs.%I enable row level security', t);
    execute format('revoke all on situs.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ helpers
create or replace function situs.hari_ini() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Jakarta')::date $$;
create or replace function situs.dari_ms(t text) returns timestamptz language sql immutable set search_path = '' as $$ select to_timestamp(nullif(t, '')::numeric / 1000) $$;
-- text of several lines
create or replace function situs.teks(t text, n integer) returns text language sql immutable set search_path = '' as $$ select left(btrim(replace(coalesce(t, ''), E'\r', ''), E' \n\t'), n) $$;
-- an address that a page may turn into a link; '' stays ''
create or replace function situs.tautan(t text) returns text language plpgsql immutable set search_path = '' as $$
declare x text := btrim(coalesce(t, ''));
begin
  if x <> '' and (length(x) > 600 or x !~* '^https://[^[:space:]<>"]+$') then raise exception 'tautan'; end if;
  return x;
end $$;

create or replace function situs.pengajar_aktif(u uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from situs.pengajar g where g.id = u and g.status = 'aktif')
$$;
create or replace function situs.peran_kursus(k text) returns text language sql stable set search_path = '' as $$
  select case
    when situs.pengelola_situs() then 'kelola'
    when situs.pengajar_aktif(auth.uid()) and exists (select 1 from situs.kursus_pengajar g where g.kursus = k and g.id = auth.uid()) then 'guru'
    when situs.pengajar_aktif(auth.uid()) and exists (select 1 from situs.kursus_sesi s where s.kursus = k and s.ganti and s.pengajar = auth.uid() and s.mulai > now() - interval '14 days') then 'ganti'
    when exists (select 1 from situs.kursus_murid m join situs.kursus c on c.slug = m.kursus where m.kursus = k and m.id = auth.uid() and m.status = 'aktif'
      and c.status <> 'draf' and (m.sampai is null or m.sampai >= situs.hari_ini())) then 'murid' end
$$;
-- the caller, when they run this class; else an error
create or replace function situs.wajib_guru(k text) returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if coalesce(situs.peran_kursus(k), '') not in ('kelola', 'guru') then raise exception 'bukan pengajar'; end if;
  return u;
end $$;
-- the same for one session: also who stands in for it
create or replace function situs.wajib_sesi(n bigint) returns situs.kursus_sesi language plpgsql stable set search_path = '' as $$
declare u uuid := situs.saya(); s situs.kursus_sesi;
begin
  select * into s from situs.kursus_sesi x where x.no = n;
  if not found then raise exception 'tidak ada'; end if;
  if coalesce(situs.peran_kursus(s.kursus), '') in ('kelola', 'guru') or (situs.peran_kursus(s.kursus) = 'ganti' and s.ganti and s.pengajar = u) then return s; end if;
  raise exception 'bukan pengajar';
end $$;
create or replace function situs.wajib_tugas(n bigint) returns situs.kursus_tugas language plpgsql stable set search_path = '' as $$
declare t situs.kursus_tugas;
begin
  perform situs.saya();
  select * into t from situs.kursus_tugas x where x.no = n;
  if not found then raise exception 'tidak ada'; end if;
  perform situs.wajib_guru(t.kursus);
  return t;
end $$;
create or replace function situs.nama_anggota(u uuid) returns text language sql stable set search_path = '' as $$ select a.nama from situs.anggota a where a.id = u $$;
create or replace function situs.pengajar_kelas(k text) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('nama', a.nama, 'bio', g.bio) order by a.nama), '[]'::jsonb)
  from situs.kursus_pengajar x join situs.pengajar g on g.id = x.id and g.status = 'aktif' join situs.anggota a on a.id = x.id where x.kursus = k
$$;

-- a code to type in, without letters that look alike
create or replace function situs.kode_acak() returns text language sql volatile set search_path = '' as $$
  -- the 13th and 17th sign of a uuid are not random; these eight pairs are
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', ('x' || substr(w, i * 2 - 1, 2))::bit(8)::integer % 31 + 1, 1), '' order by i)
  from (select replace(gen_random_uuid()::text, '-', '') w) x, unnest(array[1, 2, 3, 4, 5, 6, 10, 11]) i
$$;
-- "Budi Santoso Wijaya" -> "Budi W.": pupils see each other's names only like this
create or replace function situs.nama_murid(u uuid) returns text language sql stable set search_path = '' as $$
  select left(k[1], 20) || case when array_length(k, 1) > 1 then ' ' || upper(left(k[array_length(k, 1)], 1)) || '.' else '' end from (select regexp_split_to_array(coalesce(nullif(btrim(situs.nama_anggota(u)), ''), 'Murid'), '\s+') k) x
$$;
create or replace function situs.murid_aktif(k text, u uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from situs.kursus_murid m join situs.kursus c on c.slug = m.kursus where m.kursus = k and m.id = u and m.status = 'aktif' and c.status <> 'draf' and (m.sampai is null or m.sampai >= situs.hari_ini()))
$$;
create or replace function situs.wali_dari(u uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from situs.kursus_wali w where w.anak = u and w.wali = auth.uid())
$$;
create or replace function situs.semua_murid(k text) returns uuid[] language sql stable set search_path = '' as $$ select array(select m.id from situs.kursus_murid m where m.kursus = k and situs.murid_aktif(k, m.id)) $$;
create or replace function situs.semua_guru(k text) returns uuid[] language sql stable set search_path = '' as $$ select array(select g.id from situs.kursus_pengajar g where g.kursus = k and situs.pengajar_aktif(g.id)) $$;
create or replace function situs.waktu_teks(t timestamptz) returns text language sql stable set search_path = '' as $$
  select to_char(x, 'DD ') || (array['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'])[extract(month from x)::integer] || to_char(x, ', HH24.MI') || ' WIB' from (select t at time zone 'Asia/Jakarta' x) y
$$;

-- ------------------------------------------------------------------ notices
-- one line in the list of each of these members, except the one who caused it
create or replace function situs.kabari(u uuid[], j text, t text, i text, a text) returns void language sql set search_path = '' as $$
  insert into situs.kursus_kabar (id, jenis, judul, isi, tautan) select distinct x, j, left(t, 200), left(coalesce(i, ''), 300), a from unnest(u) x where x is not null and x is distinct from auth.uid()
$$;
-- the parents of a pupil, with the name of the child in front
create or replace function situs.kabari_wali(v uuid, j text, t text, i text, a text) returns void language sql set search_path = '' as $$
  select situs.kabari(array(select w.wali from situs.kursus_wali w where w.anak = v), j, split_part(situs.nama_anggota(v), ' ', 1) || ': ' || t, i, a)
$$;
-- Triggers and not calls in the functions below, so that no way of changing a row forgets the notice.
-- news about one session, for pupils, tutors, who stands in, and parents
create or replace function situs.kabari_sesi(s situs.kursus_sesi, j text, t text, i text, a text) returns void language plpgsql set search_path = '' as $$
declare m uuid[] := situs.semua_murid(s.kursus);
begin
  perform situs.kabari(m || situs.semua_guru(s.kursus) || case when s.ganti then s.pengajar end, j, upper(left(t, 1)) || substr(t, 2), i, a);
  perform situs.kabari_wali(x, j, t, i, 'keluarga.html#jadwal') from unnest(m) x;
end $$;
create or replace function situs.kabar_kursus() returns trigger language plpgsql set search_path = '' as $$
declare n text; k text; r text; w record;
begin
  case tg_table_name
  when 'kursus' then
    if new.papan <> old.papan and new.papan <> '' then perform situs.kabari(situs.semua_murid(new.slug), 'papan', 'Pengumuman di ' || new.nama, new.papan, 'ruang.html?k=' || new.slug); end if;
  when 'kursus_murid' then
    select c.nama into n from situs.kursus c where c.slug = new.kursus;
    if new.status = 'aktif' and (tg_op = 'INSERT' or old.status <> 'aktif') then perform situs.kabari(array[new.id], 'kelas', 'Kamu diterima di ' || n, new.catatan, 'ruang.html?k=' || new.kursus);
    elsif new.status = 'ditolak' and (tg_op = 'INSERT' or old.status <> 'ditolak') then perform situs.kabari(array[new.id], 'kelas', 'Pendaftaranmu di ' || n || ' belum diterima', new.catatan, 'saya.html#kelas');
    elsif tg_op = 'UPDATE' and new.status = 'berhenti' and old.status = 'aktif' then perform situs.kabari(array[new.id], 'kelas', 'Kamu tidak lagi terdaftar di ' || n, new.catatan, 'saya.html'); end if;
  when 'kursus_materi' then
    select c.nama into n from situs.kursus c where c.slug = new.kursus;
    perform situs.kabari(situs.semua_murid(new.kursus), 'materi', 'Materi baru: ' || new.judul, n, 'ruang.html?k=' || new.kursus || '#materi');
  when 'kursus_sesi' then
    select c.nama into n from situs.kursus c where c.slug = new.kursus;
    r := 'ruang.html?k=' || new.kursus || '#sesi-' || new.no;
    if new.status = 'batal' and old.status <> 'batal' then
      perform situs.kabari_sesi(new, 'batal', 'sesi ' || situs.waktu_teks(new.mulai) || ' dibatalkan', n || case when new.alasan <> '' then ': ' || new.alasan else '' end, r);
    elsif new.status = 'jadwal' and old.status = 'batal' and new.mulai > now() then perform situs.kabari_sesi(new, 'jadwal', 'sesi ' || situs.waktu_teks(new.mulai) || ' jadi diadakan', n, r);
    elsif new.status = 'jadwal' and new.mulai <> old.mulai and new.mulai > now() then perform situs.kabari_sesi(new, 'jadwal', 'sesi ' || situs.waktu_teks(old.mulai) || ' pindah ke ' || situs.waktu_teks(new.mulai), n, r);
    elsif new.status = 'selesai' and old.status <> 'selesai' then perform situs.kabari(situs.semua_murid(new.kursus), 'jurnal', 'Catatan sesi ' || coalesce(nullif(new.judul, ''), 'terakhir') || ' sudah ada', n || case when new.pr <> '' then ', ada pekerjaan rumah' else '' end, r); end if;
    if new.ganti and new.pengajar is not null and new.pengajar is distinct from old.pengajar then perform situs.kabari(array[new.pengajar], 'jadwal', 'Kamu menggantikan sesi ' || situs.waktu_teks(new.mulai), n, r); end if;
    if old.ganti and new.status = 'jadwal' and new.mulai > now() and new.pengajar is distinct from old.pengajar then perform situs.kabari(array[old.pengajar], 'jadwal', 'Kamu tidak jadi menggantikan sesi ' || situs.waktu_teks(new.mulai), n, 'mengajar.html#jadwal'); end if;
  when 'kursus_hadir' then
    if new.status = 'alpa' and (tg_op = 'INSERT' or old.status <> 'alpa') then
      select c.nama, situs.waktu_teks(s.mulai) into n, k from situs.kursus_sesi s join situs.kursus c on c.slug = s.kursus where s.no = new.sesi;
      perform situs.kabari_wali(new.id, 'absen', 'tidak hadir tanpa kabar', n || ', ' || k, 'keluarga.html');
    end if;
  when 'kursus_tugas' then
    select c.nama into n from situs.kursus c where c.slug = new.kursus;
    if new.tampil and (tg_op = 'INSERT' or not old.tampil) then perform situs.kabari(situs.semua_murid(new.kursus), 'tugas', 'Tugas baru: ' || new.judul, n || case when new.tutup is not null then ', tenggat ' || situs.waktu_teks(new.tutup) else '' end, 'tugas.html?t=' || new.no);
    elsif tg_op = 'UPDATE' and new.tampil and new.tutup > now() and new.tutup is distinct from old.tutup then perform situs.kabari(situs.semua_murid(new.kursus), 'tugas', 'Tenggat ' || new.judul || ' menjadi ' || situs.waktu_teks(new.tutup), n, 'tugas.html?t=' || new.no); end if;
    if tg_op = 'UPDATE' and new.nilai_tampil and not old.nilai_tampil then
      perform situs.kabari(array(select x.id from situs.kursus_kerja x where x.tugas = new.no and situs.kerja_beres(x)), 'nilai', 'Nilai ' || new.judul || ' sudah dibagikan', n, 'tugas.html?t=' || new.no);
    end if;
  when 'kursus_kerja' then
    if new.dinilai is not null and old.dinilai is null then
      select t.judul, c.nama into k, n from situs.kursus_tugas t join situs.kursus c on c.slug = t.kursus where t.no = new.tugas and t.nilai_tampil;
      if found then perform situs.kabari(array[new.id], 'nilai', 'Nilai ' || k || ' sudah keluar', n, 'tugas.html?t=' || new.tugas); end if;
    end if;
  when 'kursus_rapor' then
    if new.terbit is not null and old.terbit is null then
      select c.nama into n from situs.kursus c where c.slug = new.kursus;
      perform situs.kabari(array[new.id], 'rapor', 'Rapor ' || new.periode || ' sudah terbit', n, 'rapor.html?n=' || new.no);
      perform situs.kabari_wali(new.id, 'rapor', 'rapor ' || new.periode || ' sudah terbit', n, 'rapor.html?n=' || new.no);
    end if;
  when 'kursus_tagihan' then
    select c.nama into n from situs.kursus c where c.slug = new.kursus;
    if tg_op = 'INSERT' and new.status = 'belum' then
      k := new.judul || case when new.tenggat is not null then ', paling lambat ' || to_char(new.tenggat, 'DD-MM-YYYY') else '' end;
      perform situs.kabari(array[new.id], 'tagihan', 'Tagihan baru ' || n, k, 'saya.html#tagihan');
      perform situs.kabari_wali(new.id, 'tagihan', 'tagihan baru ' || n, k, 'keluarga.html#tagihan');
    elsif tg_op = 'UPDATE' and new.status <> old.status and (new.status = 'lunas' or (new.status = 'belum' and old.status = 'diperiksa')) then
      k := case when new.status = 'lunas' then 'sudah lunas' else 'belum bisa diterima, periksa catatannya' end;
      perform situs.kabari(array[new.id], 'tagihan', 'Pembayaran ' || new.judul || ' ' || k, n, 'saya.html#tagihan');
      perform situs.kabari_wali(new.id, 'tagihan', 'pembayaran ' || new.judul || ' ' || k, n, 'keluarga.html#tagihan');
    end if;
  when 'kursus_tiket_pesan' then
    if new.pengelola then select t.id, t.judul into w from situs.kursus_tiket t where t.no = new.tiket; perform situs.kabari(array[w.id], 'tiket', 'Balasan untuk "' || w.judul || '"', new.isi, 'bantuan.html'); end if;
  when 'kursus_tanya' then
    perform situs.kabari(situs.semua_guru(new.kursus), 'tanya', 'Pertanyaan baru: ' || new.judul, situs.nama_anggota(new.id), 'ruang.html?k=' || new.kursus || '#tanya-' || new.no);
  when 'kursus_tanya_balas' then
    select x.id, x.judul, x.kursus, x.pribadi into w from situs.kursus_tanya x where x.no = new.tanya;
    perform situs.kabari(array(select b.id from situs.kursus_tanya_balas b where b.tanya = new.tanya and (b.guru or situs.murid_aktif(w.kursus, b.id))) || w.id, 'tanya', 'Jawaban baru: ' || w.judul, case when new.guru then situs.nama_anggota(new.id) else situs.nama_murid(new.id) end, 'ruang.html?k=' || w.kursus || '#tanya-' || new.tanya);
  else null; end case;
  return null;
end $$;
do $$ declare t text; begin
  foreach t in array array['kursus', 'kursus_murid', 'kursus_materi', 'kursus_sesi', 'kursus_hadir', 'kursus_tugas', 'kursus_kerja', 'kursus_rapor', 'kursus_tagihan', 'kursus_tiket_pesan', 'kursus_tanya', 'kursus_tanya_balas'] loop
    execute format('drop trigger if exists kabar on situs.%I', t);
    execute format('create trigger kabar after %s on situs.%I for each row execute function situs.kabar_kursus()', case when t in ('kursus', 'kursus_sesi', 'kursus_kerja', 'kursus_rapor') then 'update'
      when t in ('kursus_materi', 'kursus_tiket_pesan', 'kursus_tanya', 'kursus_tanya_balas') then 'insert' else 'insert or update' end, t);
  end loop;
end $$;
create or replace function public.kursus_kabar() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('no', x.no, 'jenis', x.jenis, 'judul', x.judul, 'isi', x.isi, 'tautan', x.tautan, 'waktu', situs.ms(x.waktu), 'baru', x.dibaca is null) order by x.no desc), '[]'::jsonb)
    from (select * from situs.kursus_kabar y where y.id = u order by y.no desc limit 60) x);
end $$;
-- everything up to this number has been seen; old notices go
create or replace function public.kursus_kabar_baca(nomor bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  update situs.kursus_kabar x set dibaca = now() where x.id = u and x.no <= nomor and x.dibaca is null;
  delete from situs.kursus_kabar x where x.id = u and x.waktu < now() - interval '120 days';
end $$;

-- a file from the browser: checks what it is by its first bytes, and the room that is left
create or replace function situs.simpan_berkas(k text, u uuid, d text, nama_berkas text, maks integer, hanya_foto boolean, t bigint default null, b_no integer default null) returns uuid language plpgsql set search_path = '' as $$
declare b bytea; jenis_isi text; f uuid;
begin
  if length(coalesce(d, '')) > maks * 4 / 3 + 100 then raise exception 'terlalu besar'; end if;
  begin b := decode(d, 'base64'); exception when others then raise exception 'berkas'; end;
  jenis_isi := case when substr(b, 1, 3) = '\xffd8ff'::bytea then 'image/jpeg' when substr(b, 1, 8) = '\x89504e470d0a1a0a'::bytea then 'image/png'
    when substr(b, 1, 5) = '\x255044462d'::bytea then 'application/pdf' end;
  if length(b) < 100 or jenis_isi is null or (hanya_foto and jenis_isi <> 'image/jpeg') then raise exception 'berkas'; end if;
  perform pg_advisory_xact_lock(71240501);
  -- the free database holds 500 MB; contests may use 350 of it for photos (skema.sql)
  if (select coalesce(sum(length(x.isi)), 0) from situs.kursus_berkas x) + length(b) > 80 * 1048576 then raise exception 'penuh'; end if;
  insert into situs.kursus_berkas (kursus, pemilik, tugas, urutan, nama, tipe, isi) values (k, u, t, b_no, situs.rapi(nama_berkas, 120), jenis_isi, b) returning id into f;
  return f;
end $$;

create or replace function situs.simpan_foto(k text, u uuid, d text, j text) returns uuid language plpgsql set search_path = '' as $$
declare f uuid;
begin
  if coalesce(d, '') = '' then return null; end if;
  f := situs.simpan_berkas(k, u, d, '', 600000, true);
  update situs.kursus_berkas x set jenis = j where x.id = f;
  return f;
end $$;

-- ------------------------------------------------------------------ quizzes: state and marks
create or replace function situs.kerja_selesai(w situs.kursus_kerja) returns boolean language sql stable set search_path = '' as $$ select w.kumpul is not null or coalesce(now() >= w.batas, false) $$;
-- every mark is there: the tutor has finished, or nothing needs a tutor
create or replace function situs.kerja_beres(w situs.kursus_kerja) returns boolean language sql stable set search_path = '' as $$
  select situs.kerja_selesai(w) and (w.dinilai is not null or not exists (select 1 from situs.kursus_butir b where b.tugas = w.tugas and b.jenis = 'uraian'))
$$;
-- points of every question of one attempt. benar is null for an essay without a mark
create or replace function situs.nilai_kerja(t bigint, u uuid) returns table (urutan integer, poin numeric, nilai numeric, benar boolean) language sql stable set search_path = '' as $$
  select b.urutan, b.poin, coalesce(j.nilai, case when x.kosong then 0 when b.jenis = 'uraian' then 0 when x.benar then b.poin else b.salah end),
    case when j.nilai is not null then j.nilai >= b.poin when b.jenis = 'uraian' then null else x.benar end
  from situs.kursus_butir b join situs.kursus_kunci k on k.tugas = b.tugas and k.urutan = b.urutan
  left join situs.kursus_jawab j on j.tugas = b.tugas and j.id = u and j.urutan = b.urutan
  cross join lateral (select coalesce(j.isi, '') = '' kosong,
    coalesce(j.isi, '') <> '' and case when b.jenis = 'singkat' then k.kanon <> '' and j.kanon = k.kanon else j.isi = k.kunci end benar) x
  where b.tugas = t
$$;
create or replace function situs.total_kerja(t bigint, u uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('nilai', greatest(0, coalesce(sum(x.nilai), 0)), 'maks', coalesce(sum(x.poin), 0)) from situs.nilai_kerja(t, u) x
$$;
-- what a pupil sees of a quiz in a list
create or replace function situs.tugas_murid(t situs.kursus_tugas, u uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('no', t.no, 'kursus', t.kursus, 'judul', t.judul, 'buka', situs.ms(t.buka), 'tutup', situs.ms(t.tutup), 'menit', t.menit,
    'soal', (select count(*) from situs.kursus_butir b where b.tugas = t.no),
    'status', case when w.tugas is null then case when now() < t.buka then 'nanti' when now() >= t.tutup then 'lewat' else 'belum' end
      when not situs.kerja_selesai(w) then 'jalan' when not situs.kerja_beres(w) then 'dikoreksi' else 'selesai' end,
    'hasil', case when w.tugas is not null and t.nilai_tampil and situs.kerja_beres(w) then situs.total_kerja(t.no, u) end)
  from (select 1) satu left join situs.kursus_kerja w on w.tugas = t.no and w.id = u
$$;
-- sheets that wait for the tutor
create or replace function situs.perlu_nilai(t bigint) returns bigint language sql stable set search_path = '' as $$
  select count(*) from situs.kursus_kerja w where w.tugas = t and situs.kerja_selesai(w) and not situs.kerja_beres(w)
$$;

-- ------------------------------------------------------------------ list of classes, enrollment
-- places that are taken: pupils, and what is still free in a group that was let in
create or replace function situs.kursus_terisi(k text) returns bigint language sql stable set search_path = '' as $$
  select (select count(*) from situs.kursus_murid m where m.kursus = k and m.status = 'aktif')
    + (select coalesce(sum(greatest(0, g.orang - (select count(*) from situs.kursus_murid m where m.grup = g.no and m.status in ('aktif', 'berhenti')))), 0)::bigint from situs.kursus_grup g where g.kursus = k and g.aktif is not null)
$$;
-- what this registration costs: the total for the one who made the group, nothing for the friends
create or replace function situs.harga_daftar(m situs.kursus_murid) returns integer language sql stable set search_path = '' as $$
  select case when g.no is null then c.harga when g.ketua = m.id then g.total else 0 end from situs.kursus c left join situs.kursus_grup g on g.no = m.grup where c.slug = m.kursus
$$;
create or replace function situs.grup_json(m situs.kursus_murid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('no', g.no, 'kode', g.sandi, 'orang', g.orang, 'total', g.total, 'ketua', g.ketua = m.id, 'dari', situs.nama_murid(g.ketua), 'aktif', g.aktif is not null,
    'isi', (select jsonb_agg(situs.nama_murid(x.id) order by x.id <> g.ketua, x.urut) from situs.kursus_murid x where x.grup = g.no))
  from situs.kursus_grup g where g.no = m.grup
$$;
-- a group that was not let in ends with the registration of the one who made it; the friends hear why
create or replace function situs.grup_bubar(n bigint, k uuid) returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from situs.kursus_grup g where g.no = n and g.ketua = k and g.aktif is null) then return; end if;
  update situs.kursus_murid m set status = 'ditolak', grup = null, diproses = now(), catatan = 'Pendaftaran grupnya dibatalkan. Kamu bisa mendaftar lagi, sendiri atau dengan grup lain.' where m.grup = n and m.id <> k and m.status = 'menunggu';
  delete from situs.kursus_grup g where g.no = n;
end $$;
create or replace function situs.kursus_json(c situs.kursus) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('slug', c.slug, 'nama', c.nama, 'jenis', c.jenis, 'jenjang', c.jenjang, 'ket', c.ket, 'jadwal', c.jadwal, 'mulai', c.mulai, 'selesai', c.selesai,
    'harga', c.harga, 'satuan', c.satuan, 'kuota', c.kuota, 'status', c.status, 'sampul', c.sampul, 'pengajar', situs.pengajar_kelas(c.slug),
    'termasuk', c.termasuk, 'seri', c.seri, 'grup', c.grup, 'terisi', situs.kursus_terisi(c.slug),
    'maju', (select jsonb_build_object('sesi', count(*) filter (where s.status = 'selesai'), 'dari', count(*) filter (where s.status <> 'batal')) from situs.kursus_sesi s where s.kursus = c.slug))
$$;
create or replace function situs.silabus(k text) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('no', b.no, 'judul', b.judul, 'ket', b.ket, 'selesai', situs.ms(b.selesai), 'sesi', (select count(*) from situs.kursus_sesi s where s.bab = b.no and s.status <> 'batal')) order by b.urutan), '[]'::jsonb)
  from situs.kursus_bab b where b.kursus = k
$$;
-- The list and the page of one class are the only functions of the courses that a visitor may call (the
-- last part of this file): no meeting link, no fee of a tutor, no private class, no pupil.
create or replace function public.kursus_daftar() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(situs.kursus_json(c) || jsonb_build_object('unggulan', c.unggulan, 'promo', c.promo and (c.promo_sampai is null or c.promo_sampai >= (now() at time zone 'Asia/Jakarta')::date), 'promo_teks', c.promo_teks,
      'saya', (select m.status from situs.kursus_murid m where m.kursus = c.slug and m.id = s.u))
    order by c.status <> 'buka', not c.unggulan, c.mulai nulls last, c.nama), '[]'::jsonb)
  from (select auth.uid() u) s cross join situs.kursus c where c.status in ('buka', 'jalan') and c.tampil and c.jenis <> 'privat'
$$;
-- the page of one class for everybody
create or replace function public.kursus_info(kode text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c situs.kursus;
begin
  select * into c from situs.kursus x where x.slug = kode and x.status in ('buka', 'jalan') and x.tampil and x.jenis <> 'privat';
  if not found then raise exception 'tidak ada'; end if;
  return situs.kursus_json(c) || jsonb_build_object('untuk', c.untuk, 'capaian', c.capaian, 'bab', situs.silabus(kode), 'saya', (select m.status from situs.kursus_murid m where m.kursus = kode and m.id = auth.uid()),
    'sesi', (select coalesce(jsonb_agg(jsonb_build_object('mulai', situs.ms(s.mulai), 'menit', s.menit, 'judul', s.judul) order by s.mulai), '[]'::jsonb) from (select * from situs.kursus_sesi y where y.kursus = kode and y.status = 'jadwal' and y.mulai > now() order by y.mulai limit 6) s));
end $$;
-- a WhatsApp number that can be called: 9 to 15 digits
create or replace function situs.nomor_wa(t text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(t, '') ~ '^[0-9+() .-]+$' and length(regexp_replace(t, '[^0-9]', '', 'g')) between 9 and 15
$$;
-- p: { pesan, wa: needed unless the account has a number, orang: 2 or more to make a group at the price of the
-- class, sandi: the code of a group to come into, bayar: { jumlah, tanggal, pesan, data } the proof of the
-- transfer, taken in the same step (supabase/bayar.sql), so there is never one without the other }.
-- The answer has bukti: the number of that payment
create or replace function public.kursus_ikut(kode text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); c situs.kursus; m situs.kursus_murid; g situs.kursus_grup; n integer := coalesce(nullif(p ->> 'orang', '')::integer, 1); s text := upper(regexp_replace(coalesce(p ->> 'sandi', ''), '[^A-Za-z0-9]', '', 'g')); t integer; w text := situs.rapi(p ->> 'wa', 20); b bigint;
begin
  select * into c from situs.kursus x where x.slug = kode and x.status in ('buka', 'jalan') and x.tampil and x.jenis <> 'privat' for update;
  if not found then raise exception 'tutup'; end if;
  if s <> '' then
    select * into g from situs.kursus_grup x where x.sandi = s and x.kursus = kode;
    if not found then raise exception 'kode grup'; end if;
  end if;
  if w <> '' then
    if not situs.nomor_wa(w) then raise exception 'wa'; end if;
    update situs.anggota a set wa = w where a.id = u;
  elsif not (select situs.nomor_wa(a.wa) from situs.anggota a where a.id = u) then raise exception 'wa'; end if;
  -- friends of a group that has paid still come in after the class stopped taking pupils
  if c.status <> 'buka' and g.aktif is null then raise exception 'tutup'; end if;
  if exists (select 1 from situs.kursus_pengajar x where x.kursus = kode and x.id = u) then raise exception 'pengajar sendiri'; end if;
  select * into m from situs.kursus_murid x where x.kursus = kode and x.id = u;
  if m.status = 'aktif' then raise exception 'sudah ikut'; end if;
  if m.status = 'menunggu' and (m.grup is not null or g.no is not null or n > 1) then raise exception 'sudah daftar'; end if;
  if g.no is not null then
    if (select count(*) from situs.kursus_murid x where x.grup = g.no and x.id <> u) >= g.orang then raise exception 'grup penuh'; end if;
  elsif c.kuota > 0 and situs.kursus_terisi(kode) + n > c.kuota then raise exception 'penuh kelas'; end if;
  if m.kursus is null and (select count(*) from situs.kursus_murid x where x.id = u and x.status = 'menunggu') >= 5 then raise exception 'maksimal'; end if;
  if g.no is null and n > 1 then
    select (x ->> 'total')::integer into t from jsonb_array_elements(c.grup) x where (x ->> 'orang')::integer = n;
    if t is null then raise exception 'pilihan grup'; end if;
    insert into situs.kursus_grup (kursus, ketua, orang, total, sandi) values (kode, u, n, t, situs.kode_acak()) returning * into g;
  end if;
  insert into situs.kursus_murid as x (kursus, id, pesan, grup) values (kode, u, situs.teks(p ->> 'pesan', 600), g.no)
  on conflict (kursus, id) do update set status = 'menunggu', pesan = excluded.pesan, grup = excluded.grup, sampai = null, dibuat = now(), diproses = null, catatan = ''
  returning * into m;
  -- the group is paid for already
  if g.aktif is not null then update situs.kursus_murid x set status = 'aktif', diproses = now(), sampai = (select y.sampai from situs.kursus_murid y where y.kursus = kode and y.id = g.ketua) where x.kursus = kode and x.id = u returning * into m; end if;
  if jsonb_typeof(p -> 'bayar') = 'object' and m.status = 'menunggu' and situs.harga_daftar(m) > 0 then
    b := public.bayar_kirim((p -> 'bayar') || jsonb_build_object('jenis', 'daftar', 'rujuk', m.urut::text));
  end if;
  return jsonb_build_object('no', m.urut, 'nama', c.nama, 'harga', situs.harga_daftar(m), 'satuan', c.satuan, 'status', m.status, 'grup', situs.grup_json(m), 'bukti', b);
end $$;
create or replace function public.kursus_ikut_batal(kode text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); m situs.kursus_murid;
begin
  perform 1 from situs.kursus x where x.slug = kode for update;
  delete from situs.kursus_murid x where x.kursus = kode and x.id = u and x.status = 'menunggu' returning * into m;
  if not found then raise exception 'tidak ada'; end if;
  perform situs.grup_bubar(m.grup, u);
end $$;

-- ------------------------------------------------------------------ own page of pupils and tutors
create or replace function situs.sesi_json(s situs.kursus_sesi) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('no', s.no, 'kursus', s.kursus, 'judul', s.judul, 'mulai', situs.ms(s.mulai), 'menit', s.menit, 'tempat', coalesce(nullif(s.tempat, ''), c.tempat),
    'siapkan', s.siapkan, 'status', s.status, 'alasan', s.alasan, 'ganti', s.ganti, 'pengajar', case when s.ganti then situs.nama_anggota(s.pengajar) end,
    'ringkas', s.ringkas, 'pr', s.pr, 'rekaman', s.rekaman, 'diisi', situs.ms(s.diisi), 'bab', s.bab)
  from situs.kursus c where c.slug = s.kursus
$$;
-- what a pupil did with a session
create or replace function situs.sesi_murid(n bigint, u uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('hadir', (select h.status from situs.kursus_hadir h where h.sesi = n and h.id = u), 'izin', (select i.alasan from situs.kursus_izin i where i.sesi = n and i.id = u),
    'prBeres', exists (select 1 from situs.kursus_pr r where r.sesi = n and r.id = u), 'umpan', (select f.nilai from situs.kursus_umpan f where f.sesi = n and f.id = u))
$$;
create or replace function situs.tagihan_json(t situs.kursus_tagihan) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('no', t.no, 'kursus', t.kursus, 'nama', (select c.nama from situs.kursus c where c.slug = t.kursus), 'judul', t.judul, 'jumlah', t.jumlah, 'tenggat', t.tenggat, 'hingga', t.hingga, 'status', t.status, 'bukti', t.bukti, 'catatan', t.catatan, 'dibuat', situs.ms(t.dibuat), 'lunas', situs.ms(t.lunas))
$$;
create or replace function situs.tagihan_murid(u uuid) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(situs.tagihan_json(t) order by t.no desc), '[]'::jsonb) from situs.kursus_tagihan t where t.id = u and t.status <> 'batal'
$$;
create or replace function public.kursus_saya() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); g situs.pengajar;
begin
  select * into g from situs.pengajar x where x.id = u;
  return jsonb_build_object('versi', 2, 'lamar', 2, 'sekarang', situs.ms(now()), 'tagihan', situs.tagihan_murid(u),
    'wali', (select coalesce(jsonb_agg(jsonb_build_object('id', w.wali, 'nama', situs.nama_anggota(w.wali)) order by w.dibuat), '[]'::jsonb) from situs.kursus_wali w where w.anak = u),
    -- questions that no tutor has answered
    'tanya', case when g.status = 'aktif' then (select coalesce(jsonb_agg(jsonb_build_object('no', q.no, 'kursus', q.kursus, 'judul', q.judul, 'nama', c.nama, 'dari', situs.nama_anggota(q.id), 'waktu', situs.ms(q.waktu)) order by q.no), '[]'::jsonb)
      from situs.kursus_tanya q join situs.kursus c on c.slug = q.kursus join situs.kursus_pengajar k on k.kursus = q.kursus and k.id = u where not q.beres and not exists (select 1 from situs.kursus_tanya_balas b where b.tanya = q.no and b.guru)) else '[]'::jsonb end,
    'pengajar', case when g.id is not null then jsonb_build_object('status', g.status, 'jenjang', g.jenjang, 'bidang', g.bidang, 'pengalaman', g.pengalaman, 'bio', g.bio, 'waktu', g.waktu, 'ganti', g.ganti, 'catatan', g.catatan,
      'lamaran', g.lamaran, 'dikirim', situs.ms(g.dibuat), 'dibaca', situs.ms(g.dibaca), 'diputus', situs.ms(g.diputus)) end,
    'kelas', (select coalesce(jsonb_agg(situs.kursus_json(c) || jsonb_build_object('no', m.urut, 'bayar', situs.harga_daftar(m), 'grupku', situs.grup_json(m), 'ikut', m.status, 'catatan', m.catatan, 'sampai', m.sampai, 'terbuka', case when m.status = 'aktif' and c.status <> 'draf' and (m.sampai is null or m.sampai >= situs.hari_ini()) then true else false end)
        order by c.status = 'selesai', c.nama), '[]'::jsonb) from situs.kursus_murid m join situs.kursus c on c.slug = m.kursus where m.id = u),
    'mengajar', case when g.status = 'aktif' then (select coalesce(jsonb_agg(situs.kursus_json(c) || jsonb_build_object('ganti', x.ganti) order by c.status = 'selesai', c.nama), '[]'::jsonb)
      from (select k.kursus, false ganti from situs.kursus_pengajar k where k.id = u
        union select s.kursus, true from situs.kursus_sesi s where s.ganti and s.pengajar = u and s.mulai > now() - interval '14 days'
          and not exists (select 1 from situs.kursus_pengajar k where k.kursus = s.kursus and k.id = u)) x join situs.kursus c on c.slug = x.kursus) else '[]'::jsonb end,
    -- sessions from two months ago until four months ahead
    'sesi', (select coalesce(jsonb_agg(situs.sesi_json(s) || jsonb_build_object('nama', c.nama, 'jenis', c.jenis, 'ajar', x.ajar) || case when coalesce(x.ajar, false) then '{}'::jsonb else situs.sesi_murid(s.no, u) end order by s.mulai), '[]'::jsonb)
      from situs.kursus_sesi s join situs.kursus c on c.slug = s.kursus
      cross join lateral (select g.status = 'aktif' and case when s.ganti then s.pengajar = u else exists (select 1 from situs.kursus_pengajar k where k.kursus = s.kursus and k.id = u) end ajar) x
      where s.mulai between now() - interval '62 days' and now() + interval '124 days' and (coalesce(x.ajar, false)
        or exists (select 1 from situs.kursus_murid m where m.kursus = s.kursus and m.id = u and m.status = 'aktif' and c.status <> 'draf' and (m.sampai is null or m.sampai >= situs.hari_ini())))),
    'tugas', (select coalesce(jsonb_agg(situs.tugas_murid(t, u) || jsonb_build_object('nama', c.nama) order by t.tutup nulls last, t.no desc), '[]'::jsonb)
      from situs.kursus_tugas t join situs.kursus c on c.slug = t.kursus join situs.kursus_murid m on m.kursus = c.slug and m.id = u
      where t.tampil and m.status = 'aktif' and c.status <> 'draf' and (m.sampai is null or m.sampai >= situs.hari_ini())),
    'periksa', case when g.status = 'aktif' then (select coalesce(jsonb_agg(jsonb_build_object('no', t.no, 'kursus', t.kursus, 'judul', t.judul, 'nama', c.nama, 'lembar', situs.perlu_nilai(t.no)) order by t.no), '[]'::jsonb)
      from situs.kursus_tugas t join situs.kursus c on c.slug = t.kursus join situs.kursus_pengajar k on k.kursus = c.slug and k.id = u where situs.perlu_nilai(t.no) > 0) else '[]'::jsonb end,
    'rapor', (select coalesce(jsonb_agg(jsonb_build_object('no', r.no, 'nama', c.nama, 'periode', r.periode, 'terbit', situs.ms(r.terbit)) order by r.terbit desc), '[]'::jsonb)
      from situs.kursus_rapor r join situs.kursus c on c.slug = r.kursus where r.id = u and r.terbit is not null));
end $$;
-- work that waits, for the header
create or replace function public.kursus_peran() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); a boolean := situs.pengajar_aktif(situs.saya());
begin
  return jsonb_build_object('pengajar', a, 'pelamar', exists (select 1 from situs.pengajar g where g.id = u and g.status = 'menunggu'), 'murid', exists (select 1 from situs.kursus_murid m where m.id = u and m.status = 'aktif'),
    'wali', exists (select 1 from situs.kursus_wali w where w.wali = u), 'kabar', (select count(*) from situs.kursus_kabar x where x.id = u and x.dibaca is null),
    -- the classes for the menu of the course area
    'kelas', (select coalesce(jsonb_agg(jsonb_build_object('k', c.slug, 'n', c.nama, 'p', y.p) order by c.nama), '[]'::jsonb) from (select m.kursus, 'murid' p from situs.kursus_murid m where m.id = u and situs.murid_aktif(m.kursus, u)
      union all select k.kursus, 'pengajar' from situs.kursus_pengajar k where a and k.id = u) y join situs.kursus c on c.slug = y.kursus where c.status <> 'selesai'),
    'mengajar', case when a then (select count(*) from situs.kursus_sesi s where s.status = 'jadwal' and s.mulai + make_interval(mins => s.menit) < now()
        and case when s.ganti then s.pengajar = u else exists (select 1 from situs.kursus_pengajar k where k.kursus = s.kursus and k.id = u) end)
      + (select coalesce(sum(situs.perlu_nilai(t.no)), 0) from situs.kursus_tugas t join situs.kursus_pengajar k on k.kursus = t.kursus and k.id = u)
      + (select count(*) from situs.kursus_tanya q join situs.kursus_pengajar k on k.kursus = q.kursus and k.id = u where not q.beres and not exists (select 1 from situs.kursus_tanya_balas b where b.tanya = q.no and b.guru)) else 0 end,
    'kelola', case when situs.pengelola_situs() then (select count(*) from situs.kursus_murid m where m.status = 'menunggu')
      + (select count(*) from situs.pengajar g where g.status = 'menunggu') + (select count(*) from situs.kursus_tiket t where t.status = 'baru') + (select count(*) from situs.kursus_tagihan t where t.status = 'diperiksa') else 0 end);
end $$;

-- ------------------------------------------------------------------ one class
create or replace function public.kursus_ruang(kode text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); r text := situs.peran_kursus(kode); c situs.kursus; atur boolean := coalesce(situs.peran_kursus(kode), '') in ('kelola', 'guru'); g boolean;
begin
  if r is null then raise exception 'bukan anggota kelas'; end if;
  g := r <> 'murid';
  select * into c from situs.kursus x where x.slug = kode;
  if not found then raise exception 'tidak ada'; end if;
  return situs.kursus_json(c) || jsonb_build_object('versi', 2, 'bab', situs.silabus(kode), 'untuk', c.untuk, 'capaian', c.capaian, 'sekarang', situs.ms(now()), 'peran', r, 'tempat', c.tempat, 'papan', c.papan,
    -- names for the tutor; never an email or phone number, and never for another pupil
    'murid', case when g then (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nama', a.nama, 'kelas', a.peran, 'sekolah', a.sekolah, 'pesan', m.pesan, 'catatan', m.catatan_guru) order by a.nama), '[]'::jsonb)
      from situs.kursus_murid m join situs.anggota a on a.id = m.id where m.kursus = kode and m.status = 'aktif') end,
    'sesi', (select coalesce(jsonb_agg(situs.sesi_json(s) || jsonb_build_object('atur', atur or (r = 'ganti' and s.ganti and s.pengajar = u),
        'hadir', case when g then (select coalesce(jsonb_object_agg(h.id, jsonb_build_object('s', h.status, 'c', h.catatan)), '{}'::jsonb) from situs.kursus_hadir h where h.sesi = s.no)
          else (select jsonb_build_object('s', h.status, 'c', h.catatan) from situs.kursus_hadir h where h.sesi = s.no and h.id = u) end)
        || case when g then jsonb_build_object('izin', (select coalesce(jsonb_object_agg(i.id, i.alasan), '{}'::jsonb) from situs.kursus_izin i where i.sesi = s.no), 'prBeres', (select coalesce(jsonb_agg(x.id), '[]'::jsonb) from situs.kursus_pr x where x.sesi = s.no))
          else situs.sesi_murid(s.no, u) - 'hadir' end order by s.mulai), '[]'::jsonb)
      from situs.kursus_sesi s where s.kursus = kode),
    'materi', (select coalesce(jsonb_agg(jsonb_build_object('no', x.no, 'sesi', x.sesi, 'judul', x.judul, 'tautan', x.tautan, 'berkas', x.berkas, 'tipe', f.tipe, 'ukuran', length(f.isi), 'waktu', situs.ms(x.dibuat)) order by x.no), '[]'::jsonb)
      from situs.kursus_materi x left join situs.kursus_berkas f on f.id = x.berkas where x.kursus = kode),
    'tugas', case when atur then (select coalesce(jsonb_agg(jsonb_build_object('no', t.no, 'judul', t.judul, 'buka', situs.ms(t.buka), 'tutup', situs.ms(t.tutup), 'menit', t.menit, 'tampil', t.tampil, 'nilaiTampil', t.nilai_tampil,
          'soal', (select count(*) from situs.kursus_butir b where b.tugas = t.no), 'mulai', (select count(*) from situs.kursus_kerja w where w.tugas = t.no),
          'kumpul', (select count(*) from situs.kursus_kerja w where w.tugas = t.no and situs.kerja_selesai(w)), 'perlu', situs.perlu_nilai(t.no)) order by t.no desc), '[]'::jsonb) from situs.kursus_tugas t where t.kursus = kode)
      when r = 'murid' then (select coalesce(jsonb_agg(situs.tugas_murid(t, u) order by t.no desc), '[]'::jsonb) from situs.kursus_tugas t where t.kursus = kode and t.tampil) else '[]'::jsonb end,
    'rapor', case when r <> 'ganti' then (select coalesce(jsonb_agg(jsonb_build_object('no', x.no, 'id', case when atur then x.id end, 'nama', case when atur then situs.nama_anggota(x.id) end, 'periode', x.periode,
        'dari', x.dari, 'hingga', x.hingga, 'isi', x.isi, 'terbit', situs.ms(x.terbit)) order by x.no desc), '[]'::jsonb)
      from situs.kursus_rapor x where x.kursus = kode and (atur or (x.id = u and x.terbit is not null))) else '[]'::jsonb end);
end $$;
create or replace function public.kursus_papan(kode text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_guru(kode);
  update situs.kursus c set papan = situs.teks(p ->> 'papan', 2000), tempat = situs.rapi(p ->> 'tempat', 300) where c.slug = kode;
end $$;

-- p: { no?, judul, mulai: [ms, ..], menit, tempat, siapkan }. Several times make several sessions;
-- the title and the preparation belong to the first of them.
create or replace function public.kursus_sesi_simpan(kode text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare s situs.kursus_sesi; w timestamptz; n integer := (p ->> 'menit')::integer; m jsonb; b bigint := (select x.no from situs.kursus_bab x where x.no = (p ->> 'bab')::bigint and x.kursus = kode);
begin
  if n is null or n not between 15 and 600 then raise exception 'menit'; end if;
  if p ? 'no' then
    s := situs.wajib_sesi((p ->> 'no')::bigint);
    w := situs.dari_ms(p -> 'mulai' ->> 0);
    if w is null then raise exception 'waktu'; end if;
    if s.status = 'selesai' and w > now() then raise exception 'waktu'; end if;
    update situs.kursus_sesi x set judul = situs.rapi(p ->> 'judul', 160), mulai = w, menit = n, tempat = situs.rapi(p ->> 'tempat', 300), siapkan = situs.teks(p ->> 'siapkan', 2000), bab = b where x.no = s.no;
    return;
  end if;
  perform situs.wajib_guru(kode);
  m := p -> 'mulai';
  if jsonb_typeof(m) is distinct from 'array' or jsonb_array_length(m) not between 1 and 30 then raise exception 'waktu'; end if;
  if (select count(*) from situs.kursus_sesi x where x.kursus = kode) + jsonb_array_length(m) > 400 then raise exception 'maksimal'; end if;
  insert into situs.kursus_sesi (bab, kursus, judul, mulai, menit, tempat, siapkan)
  select b, kode, case when i = 1 then situs.rapi(p ->> 'judul', 160) else '' end, situs.dari_ms(x), n, situs.rapi(p ->> 'tempat', 300), case when i = 1 then situs.teks(p ->> 'siapkan', 2000) else '' end from jsonb_array_elements_text(m) with ordinality e(x, i);
  perform situs.kabari(situs.semua_murid(kode), 'jadwal', case when jsonb_array_length(m) > 1 then jsonb_array_length(m) || ' sesi baru, mulai ' else 'Sesi baru ' end || situs.waktu_teks(situs.dari_ms(m ->> 0)), (select c.nama from situs.kursus c where c.slug = kode), 'ruang.html?k=' || kode || '#sesi');
end $$;
-- cancel (with the reason) or plan again
create or replace function public.kursus_sesi_batal(nomor bigint, alasan text, batal boolean default true) returns void language plpgsql security definer set search_path = '' as $$
declare s situs.kursus_sesi := situs.wajib_sesi(kursus_sesi_batal.nomor);
begin
  if s.status = 'selesai' then raise exception 'sudah diisi'; end if;
  update situs.kursus_sesi x set status = case when batal then 'batal' else 'jadwal' end, alasan = case when batal then situs.rapi(kursus_sesi_batal.alasan, 300) else '' end where x.no = s.no;
end $$;
create or replace function public.kursus_sesi_hapus(nomor bigint) returns void language plpgsql security definer set search_path = '' as $$
declare s situs.kursus_sesi := situs.wajib_sesi(nomor);
begin
  perform situs.wajib_guru(s.kursus);
  if s.status = 'selesai' then raise exception 'sudah diisi'; end if;
  if s.status = 'jadwal' and s.mulai > now() then
    perform situs.kabari_sesi(s, 'batal', 'sesi ' || situs.waktu_teks(s.mulai) || ' dihapus dari jadwal', (select c.nama from situs.kursus c where c.slug = s.kursus), 'ruang.html?k=' || s.kursus || '#sesi');
  end if;
  delete from situs.kursus_sesi x where x.no = s.no;
end $$;
-- The logbook of a session: what was done, homework, recording, attendance [{ id, s, c }].
create or replace function public.kursus_jurnal(nomor bigint, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare s situs.kursus_sesi := situs.wajib_sesi(nomor); u uuid := auth.uid(); v uuid;
begin
  if s.mulai > now() then raise exception 'belum mulai'; end if;
  if s.status = 'batal' then raise exception 'batal'; end if;
  if situs.teks(p ->> 'ringkas', 4000) = '' then raise exception 'ringkas'; end if;
  -- who taught: who stood in, else the tutor who writes this, else the only tutor of the class
  v := s.pengajar;
  if v is null then
    select k.id into v from situs.kursus_pengajar k where k.kursus = s.kursus order by k.id <> u limit 1;
  end if;
  update situs.kursus_sesi x set judul = coalesce(nullif(situs.rapi(p ->> 'judul', 160), ''), x.judul), ringkas = situs.teks(p ->> 'ringkas', 4000), pr = situs.teks(p ->> 'pr', 2000), rekaman = situs.tautan(p ->> 'rekaman'),
    status = 'selesai', diisi = coalesce(x.diisi, now()), pengajar = v,
    honor = case when x.status = 'selesai' then x.honor else (select c.honor from situs.kursus c where c.slug = s.kursus) end where x.no = s.no;
  insert into situs.kursus_hadir (sesi, id, status, catatan)
  select s.no, (h ->> 'id')::uuid, h ->> 's', situs.teks(h ->> 'c', 1000) from jsonb_array_elements(coalesce(p -> 'hadir', '[]')) h
  where exists (select 1 from situs.kursus_murid m where m.kursus = s.kursus and m.id = (h ->> 'id')::uuid and m.status = 'aktif')
  on conflict (sesi, id) do update set status = excluded.status, catatan = excluded.catatan;
end $$;

-- ------------------------------------------------------------------ materials
-- p: { sesi?, judul, tautan } or { sesi?, judul, data (base64), nama }
create or replace function public.kursus_materi_simpan(kode text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); s bigint := (p ->> 'sesi')::bigint; f uuid; t text := btrim(coalesce(p ->> 'tautan', '')); j text := situs.rapi(p ->> 'judul', 160);
begin
  if s is not null then
    if (situs.wajib_sesi(s)).kursus <> kode then raise exception 'tidak ada'; end if;
  else perform situs.wajib_guru(kode); end if;
  if j = '' then raise exception 'judul'; end if;
  if (select count(*) from situs.kursus_materi x where x.kursus = kode) >= 500 then raise exception 'maksimal'; end if;
  if t like 'soal:%' then
    if t !~ '^soal:[a-z0-9-]+(,[a-z0-9-]+){0,39}$' then raise exception 'soal bank'; end if;
  else t := situs.tautan(t); end if;
  if coalesce(p ->> 'data', '') <> '' then f := situs.simpan_berkas(kode, u, p ->> 'data', p ->> 'nama', 3 * 1048576, false); t := '';
  elsif t = '' then raise exception 'materi'; end if;
  insert into situs.kursus_materi (kursus, sesi, judul, tautan, berkas) values (kode, s, j, t, f);
end $$;
create or replace function public.kursus_materi_hapus(nomor bigint) returns void language plpgsql security definer set search_path = '' as $$
declare x situs.kursus_materi;
begin
  perform situs.saya();
  select * into x from situs.kursus_materi m where m.no = nomor;
  if not found then raise exception 'tidak ada'; end if;
  if x.sesi is not null then perform situs.wajib_sesi(x.sesi); else perform situs.wajib_guru(x.kursus); end if;
  delete from situs.kursus_materi m where m.no = nomor;
  delete from situs.kursus_berkas f where f.id = x.berkas;
end $$;
-- a file: material for everyone in the class, a photo of an answer for its owner and the tutors
create or replace function public.kursus_berkas(siapa uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); f situs.kursus_berkas; r text;
begin
  select * into f from situs.kursus_berkas x where x.id = siapa;
  r := situs.peran_kursus(f.kursus);
  -- a proof of payment: who sent it, the pupil of the invoice, the parents, the managers
  if f.jenis = 'bukti' then
    if not (f.pemilik = u or situs.pengelola_situs() or exists (select 1 from situs.kursus_tagihan t where t.bukti = f.id and (t.id = u or situs.wali_dari(t.id)))) then raise exception 'tidak ada'; end if;
  -- a photo of a private question: its writer and the tutors
  elsif f.id is null or r is null or (f.tugas is not null and f.pemilik <> u and r not in ('kelola', 'guru'))
    or (f.jenis = 'tanya' and f.pemilik <> u and r not in ('kelola', 'guru') and exists (select 1 from situs.kursus_tanya q left join situs.kursus_tanya_balas b on b.tanya = q.no where q.pribadi and q.id <> u and (q.berkas = f.id or b.berkas = f.id))) then raise exception 'tidak ada'; end if;
  return jsonb_build_object('nama', f.nama, 'tipe', f.tipe, 'data', translate(encode(f.isi, 'base64'), E'\n', ''));
end $$;

-- ------------------------------------------------------------------ quizzes: the tutor
-- isi and bahas: up to 8000 letters of LaTeX, and behind them a comment line with the finished pictures
-- (src/assets/js/gambar-tex.js)
create or replace function situs.isi_butir(t bigint, d jsonb) returns void language plpgsql set search_path = '' as $$
declare b jsonb; i integer := 0; o jsonb; j text; k text;
begin
  for b in select * from jsonb_array_elements(d) loop
    i := i + 1; j := b ->> 'jenis'; k := btrim(coalesce(b ->> 'kunci', '')); o := case when j in ('pilihan', 'ganda') then coalesce(b -> 'opsi', '[]') else '[]'::jsonb end;
    if coalesce(j, '') not in ('pilihan', 'ganda', 'bs', 'singkat', 'uraian') or (situs.teks(b ->> 'isi', 8000) = '' and coalesce(b ->> 'bank', '') = '')
      or coalesce(b ->> 'bank', '') !~ '^[a-z0-9-]{0,120}$' then raise exception 'soal belum lengkap'; end if;
    if j in ('pilihan', 'ganda') and (jsonb_array_length(o) not between 2 and 8 or k !~ '^[A-H]+$' or (j = 'pilihan' and length(k) <> 1)
      or ascii(right(k, 1)) - 64 > jsonb_array_length(o)) then raise exception 'soal belum lengkap'; end if;
    if (j = 'bs' and k not in ('B', 'S')) or (j = 'singkat' and coalesce(b ->> 'kanon', '') = '') then raise exception 'soal belum lengkap'; end if;
    insert into situs.kursus_butir (tugas, urutan, jenis, isi, bank, opsi, poin, salah) values (t, i, j, situs.teks(b ->> 'isi', 400000), coalesce(b ->> 'bank', ''),
      (select coalesce(jsonb_agg(situs.teks(x, 1000)), '[]'::jsonb) from jsonb_array_elements_text(o) x), coalesce((b ->> 'poin')::numeric, 1), coalesce((b ->> 'salah')::numeric, 0))
    on conflict (tugas, urutan) do update set isi = excluded.isi, bank = excluded.bank, opsi = excluded.opsi, poin = excluded.poin, salah = excluded.salah, jenis = excluded.jenis;
    insert into situs.kursus_kunci (tugas, urutan, kunci, kanon, bahas) values (t, i, left(k, 2000), left(coalesce(b ->> 'kanon', ''), 300), situs.teks(b ->> 'bahas', 400000))
    on conflict (tugas, urutan) do update set kunci = excluded.kunci, kanon = excluded.kanon, bahas = excluded.bahas;
  end loop;
end $$;
-- Once a pupil has started, questions cannot be added, removed or changed in kind; text, keys and points can.
create or replace function public.kursus_tugas_simpan(kode text, p jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_guru(kode); n bigint := (p ->> 'no')::bigint; b jsonb := coalesce(p -> 'butir', '[]'); t0 timestamptz := coalesce(situs.dari_ms(p ->> 'buka'), now()); t1 timestamptz := situs.dari_ms(p ->> 'tutup'); m integer := coalesce((p ->> 'menit')::integer, 0);
begin
  if situs.rapi(p ->> 'judul', 160) = '' then raise exception 'judul'; end if;
  if t1 <= t0 then raise exception 'waktu'; end if;
  if m not between 0 and 600 then raise exception 'menit'; end if;
  if jsonb_typeof(b) <> 'array' or jsonb_array_length(b) not between 1 and 100 then raise exception 'soal belum lengkap'; end if;
  if n is null then
    if (select count(*) from situs.kursus_tugas t where t.kursus = kode) >= 200 then raise exception 'maksimal'; end if;
    insert into situs.kursus_tugas (kursus, judul, petunjuk, buka, tutup, menit, tampil, nilai_tampil, oleh) values (kode, situs.rapi(p ->> 'judul', 160), situs.teks(p ->> 'petunjuk', 2000), t0, t1, m,
      coalesce((p ->> 'tampil')::boolean, false), coalesce((p ->> 'nilaiTampil')::boolean, true), u) returning no into n;
  else
    if (situs.wajib_tugas(n)).kursus <> kode then raise exception 'tidak ada'; end if;
    perform 1 from situs.kursus_tugas t where t.no = n for update;
    if exists (select 1 from situs.kursus_kerja w where w.tugas = n) then
      if (select coalesce(jsonb_agg(x.jenis order by x.urutan), '[]'::jsonb) from situs.kursus_butir x where x.tugas = n) <> (select jsonb_agg(x -> 'jenis') from jsonb_array_elements(b) x)
        or exists (select 1 from situs.kursus_butir x where x.tugas = n and jsonb_array_length(x.opsi) > jsonb_array_length(coalesce(b -> (x.urutan - 1) -> 'opsi', '[]'))) then raise exception 'sudah dikerjakan'; end if;
      if m <> (select t.menit from situs.kursus_tugas t where t.no = n) then raise exception 'sudah dikerjakan'; end if;
      -- a new closing time also moves the deadline of who is still working
      update situs.kursus_kerja w set batas = least(case when m > 0 then w.mulai + make_interval(mins => m) end, t1) where w.tugas = n and w.kumpul is null;
    else delete from situs.kursus_butir x where x.tugas = n; end if;
    update situs.kursus_tugas t set judul = situs.rapi(p ->> 'judul', 160), petunjuk = situs.teks(p ->> 'petunjuk', 2000), buka = t0, tutup = t1, menit = m,
      tampil = coalesce((p ->> 'tampil')::boolean, t.tampil), nilai_tampil = coalesce((p ->> 'nilaiTampil')::boolean, t.nilai_tampil) where t.no = n;
  end if;
  perform situs.isi_butir(n, b);
  return n;
end $$;
create or replace function situs.naskah_tugas(n bigint) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('no', b.urutan, 'jenis', b.jenis, 'isi', b.isi, 'bank', b.bank, 'opsi', b.opsi, 'poin', b.poin, 'salah', b.salah, 'kunci', k.kunci, 'kanon', k.kanon, 'bahas', k.bahas) order by b.urutan), '[]'::jsonb)
  from situs.kursus_butir b join situs.kursus_kunci k on k.tugas = b.tugas and k.urutan = b.urutan where b.tugas = n
$$;
-- everything of a quiz for its tutor: questions with keys, and the sheets
create or replace function public.kursus_tugas_guru(nomor bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare t situs.kursus_tugas := situs.wajib_tugas(nomor);
begin
  return jsonb_build_object('no', t.no, 'kursus', t.kursus, 'nama', (select c.nama from situs.kursus c where c.slug = t.kursus), 'judul', t.judul, 'petunjuk', t.petunjuk, 'buka', situs.ms(t.buka), 'tutup', situs.ms(t.tutup), 'menit', t.menit,
    'tampil', t.tampil, 'nilaiTampil', t.nilai_tampil, 'butir', situs.naskah_tugas(t.no),
    'murid', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nama', situs.nama_anggota(x.id), 'mulai', situs.ms(w.mulai), 'selesai', coalesce(situs.kerja_selesai(w), false), 'kumpul', situs.ms(coalesce(w.kumpul, case when w.batas <= now() then w.batas end)),
          'beres', w.tugas is not null and situs.kerja_beres(w), 'dinilai', situs.ms(w.dinilai), 'komentar', coalesce(w.komentar, ''), 'total', case when w.tugas is not null then situs.total_kerja(t.no, x.id) end,
          'jawab', case when w.tugas is not null and situs.kerja_selesai(w) then (select jsonb_agg(jsonb_build_object('no', v.urutan, 'isi', coalesce(j.isi, ''), 'nilai', v.nilai, 'benar', v.benar, 'manual', j.nilai is not null, 'catatan', coalesce(j.catatan, ''),
              'foto', (select coalesce(jsonb_agg(f.id order by f.waktu), '[]'::jsonb) from situs.kursus_berkas f where f.tugas = t.no and f.pemilik = x.id and f.urutan = v.urutan)) order by v.urutan)
            from situs.nilai_kerja(t.no, x.id) v left join situs.kursus_jawab j on j.tugas = t.no and j.id = x.id and j.urutan = v.urutan) end) order by situs.nama_anggota(x.id)), '[]'::jsonb)
      from (select m.id from situs.kursus_murid m where m.kursus = t.kursus and m.status = 'aktif' union select w.id from situs.kursus_kerja w where w.tugas = t.no) x left join situs.kursus_kerja w on w.tugas = t.no and w.id = x.id));
end $$;
create or replace function public.kursus_tugas_atur(nomor bigint, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare t situs.kursus_tugas := situs.wajib_tugas(nomor);
begin
  update situs.kursus_tugas x set tampil = coalesce((p ->> 'tampil')::boolean, x.tampil), nilai_tampil = coalesce((p ->> 'nilaiTampil')::boolean, x.nilai_tampil) where x.no = t.no;
end $$;
-- a hidden copy in another class of the same tutor
create or replace function public.kursus_tugas_salin(nomor bigint, kode text) returns bigint language plpgsql security definer set search_path = '' as $$
declare t situs.kursus_tugas := situs.wajib_tugas(nomor); u uuid := situs.wajib_guru(kode); n bigint;
begin
  insert into situs.kursus_tugas (kursus, judul, petunjuk, menit, oleh) values (kode, t.judul, t.petunjuk, t.menit, u) returning no into n;
  perform situs.isi_butir(n, situs.naskah_tugas(t.no));
  return n;
end $$;
create or replace function public.kursus_tugas_hapus(nomor bigint, yakin boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare t situs.kursus_tugas := situs.wajib_tugas(nomor);
begin
  if not yakin and exists (select 1 from situs.kursus_kerja w where w.tugas = t.no) then raise exception 'sudah dikerjakan'; end if;
  delete from situs.kursus_tugas x where x.no = t.no;
end $$;
-- p: { butir: [{ no, nilai (null: automatic), catatan }], komentar, selesai }
create or replace function public.kursus_nilai(nomor bigint, siapa uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare t situs.kursus_tugas := situs.wajib_tugas(nomor); w situs.kursus_kerja; b record;
begin
  select * into w from situs.kursus_kerja x where x.tugas = t.no and x.id = siapa for update;
  if not found then raise exception 'tidak ada'; end if;
  if not situs.kerja_selesai(w) then raise exception 'belum selesai'; end if;
  for b in select (x ->> 'no')::integer n, (x ->> 'nilai')::numeric v, x ->> 'catatan' c, q.poin, q.salah from jsonb_array_elements(coalesce(p -> 'butir', '[]')) x join situs.kursus_butir q on q.tugas = t.no and q.urutan = (x ->> 'no')::integer loop
    if b.v > b.poin or b.v < least(0, b.salah) then raise exception 'nilai'; end if;
    insert into situs.kursus_jawab (tugas, id, urutan, nilai, catatan) values (t.no, siapa, b.n, b.v, situs.teks(b.c, 1000))
    on conflict (tugas, id, urutan) do update set nilai = excluded.nilai, catatan = excluded.catatan;
  end loop;
  -- an essay with an answer needs a mark before the sheet is finished
  if (p ->> 'selesai')::boolean and exists (select 1 from situs.kursus_butir q left join situs.kursus_jawab j on j.tugas = q.tugas and j.id = siapa and j.urutan = q.urutan
    where q.tugas = t.no and q.jenis = 'uraian' and j.nilai is null and (coalesce(j.isi, '') <> '' or exists (select 1 from situs.kursus_berkas f where f.tugas = q.tugas and f.pemilik = siapa and f.urutan = q.urutan))) then raise exception 'uraian belum dinilai'; end if;
  update situs.kursus_kerja x set komentar = situs.teks(p ->> 'komentar', 2000), dinilai = case when (p ->> 'selesai')::boolean then now() else x.dinilai end where x.tugas = t.no and x.id = siapa;
end $$;

-- ------------------------------------------------------------------ quizzes: the pupil
create or replace function situs.tugas_saya(n bigint) returns situs.kursus_tugas language plpgsql stable set search_path = '' as $$
declare t situs.kursus_tugas;
begin
  perform situs.saya();
  select * into t from situs.kursus_tugas x where x.no = n and x.tampil;
  if not found or situs.peran_kursus(t.kursus) is distinct from 'murid' then raise exception 'tidak ada'; end if;
  return t;
end $$;
-- Questions come with the start. The key comes when the mark is shown and nobody can hand in any more.
create or replace function public.kursus_tugas_buka(nomor bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); t situs.kursus_tugas := situs.tugas_saya(nomor); w situs.kursus_kerja; h boolean; k boolean;
begin
  select * into w from situs.kursus_kerja x where x.tugas = t.no and x.id = u;
  h := w.tugas is not null and t.nilai_tampil and situs.kerja_beres(w);
  k := h and (t.tutup is null or now() >= t.tutup);
  return situs.tugas_murid(t, u) || jsonb_build_object('sekarang', situs.ms(now()), 'nama', (select c.nama from situs.kursus c where c.slug = t.kursus), 'petunjuk', t.petunjuk, 'poin', (select sum(b.poin) from situs.kursus_butir b where b.tugas = t.no),
    'mulai', situs.ms(w.mulai), 'batas', situs.ms(w.batas), 'kumpul', situs.ms(w.kumpul), 'komentar', case when h then w.komentar end, 'kunci', k,
    'butir', case when w.tugas is not null then (select jsonb_agg(jsonb_build_object('no', b.urutan, 'jenis', b.jenis, 'isi', b.isi, 'bank', b.bank, 'opsi', b.opsi, 'poin', b.poin, 'salah', b.salah, 'jawab', coalesce(j.isi, ''),
        'foto', (select coalesce(jsonb_agg(f.id order by f.waktu), '[]'::jsonb) from situs.kursus_berkas f where f.tugas = t.no and f.pemilik = u and f.urutan = b.urutan))
        || case when k then jsonb_build_object('nilai', v.nilai, 'benar', v.benar, 'catatan', coalesce(j.catatan, ''), 'kunci', q.kunci, 'bahas', q.bahas)
          when h and b.jenis = 'uraian' then jsonb_build_object('nilai', v.nilai, 'catatan', coalesce(j.catatan, '')) else '{}'::jsonb end order by b.urutan)
      from situs.kursus_butir b join situs.kursus_kunci q on q.tugas = b.tugas and q.urutan = b.urutan join situs.nilai_kerja(t.no, u) v on v.urutan = b.urutan
      left join situs.kursus_jawab j on j.tugas = b.tugas and j.id = u and j.urutan = b.urutan where b.tugas = t.no) end);
end $$;
create or replace function public.kursus_tugas_mulai(nomor bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); t situs.kursus_tugas;
begin
  perform 1 from situs.kursus_tugas x where x.no = nomor for share; -- not while the tutor changes the questions
  t := situs.tugas_saya(nomor);
  if now() < t.buka then raise exception 'belum mulai'; end if;
  if now() >= t.tutup and not exists (select 1 from situs.kursus_kerja w where w.tugas = t.no and w.id = u) then raise exception 'tutup'; end if;
  insert into situs.kursus_kerja (tugas, id, batas) values (t.no, u, least(case when t.menit > 0 then now() + make_interval(mins => t.menit) end, t.tutup)) on conflict do nothing;
end $$;
create or replace function situs.kerja_jalan(n bigint) returns situs.kursus_kerja language plpgsql set search_path = '' as $$
declare u uuid := situs.saya(); t situs.kursus_tugas := situs.tugas_saya(n); w situs.kursus_kerja;
begin
  select * into w from situs.kursus_kerja x where x.tugas = t.no and x.id = u for update;
  if not found or w.kumpul is not null or clock_timestamp() > w.batas + interval '5 seconds' then raise exception 'tutup'; end if;
  return w;
end $$;
-- p: { "1": { isi, kanon }, .. }: only the answers that changed
create or replace function public.kursus_jawab(nomor bigint, p jsonb, kumpul boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare w situs.kursus_kerja := situs.kerja_jalan(nomor);
begin
  insert into situs.kursus_jawab (tugas, id, urutan, isi, kanon)
  select w.tugas, w.id, b.urutan, situs.teks(x.value ->> 'isi', 8000), left(coalesce(x.value ->> 'kanon', ''), 300) from jsonb_each(coalesce(p, '{}')) x join situs.kursus_butir b on b.tugas = w.tugas and b.urutan::text = x.key
  on conflict (tugas, id, urutan) do update set isi = excluded.isi, kanon = excluded.kanon;
  if kursus_jawab.kumpul then update situs.kursus_kerja x set kumpul = now() where x.tugas = w.tugas and x.id = w.id; end if;
end $$;
create or replace function public.kursus_foto_tambah(nomor bigint, soal integer, data text) returns uuid language plpgsql security definer set search_path = '' as $$
declare w situs.kursus_kerja := situs.kerja_jalan(nomor);
begin
  if not exists (select 1 from situs.kursus_butir b where b.tugas = w.tugas and b.urutan = soal and b.jenis = 'uraian') then raise exception 'soal'; end if;
  if (select count(*) from situs.kursus_berkas f where f.tugas = w.tugas and f.pemilik = w.id and f.urutan = soal) >= 4 then raise exception 'maksimal'; end if;
  return situs.simpan_berkas((select t.kursus from situs.kursus_tugas t where t.no = w.tugas), w.id, data, '', 600000, true, w.tugas, soal);
end $$;
create or replace function public.kursus_foto_hapus(siapa uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); f situs.kursus_berkas;
begin
  select * into f from situs.kursus_berkas x where x.id = siapa and x.pemilik = u and x.tugas is not null;
  if not found then raise exception 'tidak ada'; end if;
  perform situs.kerja_jalan(f.tugas);
  delete from situs.kursus_berkas x where x.id = f.id;
end $$;

-- ------------------------------------------------------------------ reports
create or replace function situs.angka_rapor(k text, u uuid, d date, h date) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'hadir', (select jsonb_build_object('hadir', count(*) filter (where x.status = 'hadir'), 'izin', count(*) filter (where x.status = 'izin'), 'sakit', count(*) filter (where x.status = 'sakit'), 'alpa', count(*) filter (where x.status = 'alpa'))
      from situs.kursus_hadir x join situs.kursus_sesi s on s.no = x.sesi where s.kursus = k and x.id = u and s.status = 'selesai' and (s.mulai at time zone 'Asia/Jakarta')::date between d and h),
    'materi', (select coalesce(jsonb_agg(s.judul order by s.mulai), '[]'::jsonb) from situs.kursus_sesi s join situs.kursus_hadir x on x.sesi = s.no and x.id = u and x.status = 'hadir'
      where s.kursus = k and s.status = 'selesai' and s.judul <> '' and (s.mulai at time zone 'Asia/Jakarta')::date between d and h),
    'tugas', (select coalesce(jsonb_agg(jsonb_build_object('judul', t.judul, 'waktu', situs.ms(w.mulai)) || situs.total_kerja(t.no, u) order by w.mulai), '[]'::jsonb)
      from situs.kursus_kerja w join situs.kursus_tugas t on t.no = w.tugas where t.kursus = k and w.id = u and situs.kerja_beres(w) and (w.mulai at time zone 'Asia/Jakarta')::date between d and h))
$$;
-- isi: { paham, mandiri, aktif, tekun: 1-4, kuat, tingkatkan, saran }
create or replace function public.kursus_rapor_simpan(kode text, p jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_guru(kode); v uuid := (p ->> 'id')::uuid; n bigint := (p ->> 'no')::bigint; t boolean := coalesce((p ->> 'terbit')::boolean, false); d date := nullif(p ->> 'dari', '')::date; h date := nullif(p ->> 'hingga', '')::date; i jsonb := p -> 'isi'; x text;
begin
  if n is not null then select r.id into v from situs.kursus_rapor r where r.no = n and r.kursus = kode; end if;
  if v is null or not exists (select 1 from situs.kursus_murid m where m.kursus = kode and m.id = v and m.status in ('aktif', 'berhenti')) then raise exception 'tidak ada'; end if;
  if situs.rapi(p ->> 'periode', 80) = '' or d is null or h is null or h < d then raise exception 'periode'; end if;
  foreach x in array array['paham', 'mandiri', 'aktif', 'tekun'] loop
    if coalesce(i ->> x, '') !~ '^[1-4]?$' or (t and coalesce(i ->> x, '') = '') then raise exception 'penilaian'; end if;
  end loop;
  i := jsonb_build_object('paham', i ->> 'paham', 'mandiri', i ->> 'mandiri', 'aktif', i ->> 'aktif', 'tekun', i ->> 'tekun', 'kuat', situs.teks(i ->> 'kuat', 2000), 'tingkatkan', situs.teks(i ->> 'tingkatkan', 2000), 'saran', situs.teks(i ->> 'saran', 2000));
  begin
    if n is null then
      insert into situs.kursus_rapor (kursus, id, periode, dari, hingga, isi, oleh) values (kode, v, situs.rapi(p ->> 'periode', 80), d, h, i, u) returning no into n;
    else
      update situs.kursus_rapor r set periode = situs.rapi(p ->> 'periode', 80), dari = d, hingga = h, isi = i, oleh = u where r.no = n;
    end if;
  exception when unique_violation then raise exception 'rapor ada'; end;
  update situs.kursus_rapor r set terbit = case when t then now() end, angka = case when t then situs.angka_rapor(kode, v, d, h) end where r.no = n;
  return n;
end $$;
create or replace function public.kursus_rapor_hapus(nomor bigint) returns void language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  perform situs.saya();
  select r.kursus into k from situs.kursus_rapor r where r.no = nomor;
  if k is null then raise exception 'tidak ada'; end if;
  perform situs.wajib_guru(k);
  delete from situs.kursus_rapor r where r.no = nomor;
end $$;
create or replace function public.kursus_rapor(nomor bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); r situs.kursus_rapor;
begin
  select * into r from situs.kursus_rapor x where x.no = nomor;
  -- a published report stays readable for its pupil after the class
  if r.no is null or not (coalesce(situs.peran_kursus(r.kursus), '') in ('kelola', 'guru') or ((r.id = u or situs.wali_dari(r.id)) and r.terbit is not null)) then raise exception 'tidak ada'; end if;
  return (select jsonb_build_object('no', r.no, 'kursus', c.nama, 'jenjang', c.jenjang, 'periode', r.periode, 'dari', r.dari, 'hingga', r.hingga, 'isi', r.isi, 'terbit', situs.ms(r.terbit), 'angka', coalesce(r.angka, situs.angka_rapor(r.kursus, r.id, r.dari, r.hingga)),
    'murid', a.nama, 'sekolah', a.sekolah, 'kelas', a.peran, 'pengajar', situs.nama_anggota(r.oleh)) from situs.kursus c, situs.anggota a where c.slug = r.kursus and a.id = r.id);
end $$;

-- ------------------------------------------------------------------ syllabus, homework, absence, feedback
-- p.bab: the whole list [{ no?, judul, ket }]; what is missing goes, its sessions stay
create or replace function public.kursus_silabus(kode text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare d jsonb := coalesce(p -> 'bab', '[]'); x record;
begin
  perform situs.wajib_guru(kode);
  if jsonb_typeof(d) <> 'array' or jsonb_array_length(d) > 60 then raise exception 'maksimal'; end if;
  if exists (select 1 from jsonb_array_elements(d) e where situs.rapi(e ->> 'judul', 160) = '') then raise exception 'judul'; end if;
  delete from situs.kursus_bab b where b.kursus = kode and not exists (select 1 from jsonb_array_elements(d) e where (e ->> 'no')::bigint = b.no);
  for x in select e, i from jsonb_array_elements(d) with ordinality y(e, i) loop
    update situs.kursus_bab b set urutan = x.i, judul = situs.rapi(x.e ->> 'judul', 160), ket = situs.teks(x.e ->> 'ket', 600) where b.no = (x.e ->> 'no')::bigint and b.kursus = kode;
    if not found then insert into situs.kursus_bab (kursus, urutan, judul, ket) values (kode, x.i, situs.rapi(x.e ->> 'judul', 160), situs.teks(x.e ->> 'ket', 600)); end if;
  end loop;
end $$;
create or replace function public.kursus_bab_beres(nomor bigint, sudah boolean) returns void language plpgsql security definer set search_path = '' as $$
declare k text := (select b.kursus from situs.kursus_bab b where b.no = nomor);
begin
  perform situs.saya();
  if k is null then raise exception 'tidak ada'; end if;
  perform situs.wajib_guru(k);
  update situs.kursus_bab b set selesai = case when sudah then coalesce(b.selesai, now()) end where b.no = nomor;
end $$;
-- a session of the own class, for a pupil
create or replace function situs.sesi_saya(n bigint, u uuid) returns situs.kursus_sesi language plpgsql stable set search_path = '' as $$
declare s situs.kursus_sesi;
begin
  select * into s from situs.kursus_sesi x where x.no = n;
  if not found or not situs.murid_aktif(s.kursus, u) then raise exception 'tidak ada'; end if;
  return s;
end $$;
-- "I cannot come", by the pupil or a parent (p.id: the child); without a reason it is taken back
create or replace function public.kursus_izin(nomor bigint, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); v uuid := coalesce((p ->> 'id')::uuid, situs.saya()); s situs.kursus_sesi; a text := situs.rapi(p ->> 'alasan', 300);
begin
  if v <> u and not situs.wali_dari(v) then raise exception 'tidak ada'; end if;
  s := situs.sesi_saya(nomor, v);
  if s.status <> 'jadwal' or s.mulai < now() then raise exception 'sudah mulai'; end if;
  if a = '' then delete from situs.kursus_izin i where i.sesi = s.no and i.id = v; return; end if;
  insert into situs.kursus_izin as i (sesi, id, alasan) values (s.no, v, a) on conflict (sesi, id) do update set alasan = excluded.alasan, waktu = now();
  perform situs.kabari(case when s.ganti then array[s.pengajar] else situs.semua_guru(s.kursus) end, 'izin', situs.nama_anggota(v) || ' izin pada ' || situs.waktu_teks(s.mulai), a, 'ruang.html?k=' || s.kursus || '#sesi-' || s.no);
end $$;
create or replace function public.kursus_pr_beres(nomor bigint, sudah boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); s situs.kursus_sesi := situs.sesi_saya(nomor, situs.saya());
begin
  if s.pr = '' then raise exception 'tidak ada'; end if;
  if sudah then insert into situs.kursus_pr (sesi, id) values (s.no, u) on conflict do nothing; else delete from situs.kursus_pr x where x.sesi = s.no and x.id = u; end if;
end $$;
create or replace function public.kursus_umpan(nomor bigint, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); s situs.kursus_sesi := situs.sesi_saya(nomor, situs.saya()); n integer := (p ->> 'nilai')::integer;
begin
  if s.status <> 'selesai' then raise exception 'belum mulai'; end if;
  if n is null or n not between 1 and 5 then raise exception 'umpan'; end if;
  insert into situs.kursus_umpan as x (sesi, id, nilai, isi) values (s.no, u, n, situs.teks(p ->> 'isi', 1000)) on conflict (sesi, id) do update set nilai = excluded.nilai, isi = excluded.isi, waktu = now();
end $$;
create or replace function public.kursus_catatan(kode text, siapa uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_guru(kode);
  update situs.kursus_murid m set catatan_guru = situs.teks(p ->> 'isi', 2000) where m.kursus = kode and m.id = siapa;
  if not found then raise exception 'tidak ada'; end if;
end $$;
-- marks of the whole class: [{ no, judul, maks }] and per pupil { no: { nilai, beres } }
create or replace function public.kursus_buku_nilai(kode text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_guru(kode);
  return jsonb_build_object('tugas', (select coalesce(jsonb_agg(jsonb_build_object('no', t.no, 'judul', t.judul, 'tutup', situs.ms(t.tutup), 'maks', (select sum(b.poin) from situs.kursus_butir b where b.tugas = t.no)) order by t.no), '[]'::jsonb) from situs.kursus_tugas t where t.kursus = kode and t.tampil),
    'murid', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nama', situs.nama_anggota(m.id), 'nilai', (select coalesce(jsonb_object_agg(w.tugas, jsonb_build_object('n', situs.total_kerja(w.tugas, m.id) -> 'nilai', 'beres', situs.kerja_beres(w))), '{}'::jsonb)
        from situs.kursus_kerja w join situs.kursus_tugas t on t.no = w.tugas where t.kursus = kode and t.tampil and w.id = m.id and situs.kerja_selesai(w))) order by situs.nama_anggota(m.id)), '[]'::jsonb)
      from situs.kursus_murid m where m.kursus = kode and m.status = 'aktif'));
end $$;
-- a notice to who has not handed in this quiz, at most twice a day; gives their number
create or replace function public.kursus_ingatkan(nomor bigint) returns integer language plpgsql security definer set search_path = '' as $$
declare t situs.kursus_tugas := situs.wajib_tugas(nomor); v uuid[];
begin
  if not t.tampil or now() < t.buka or now() >= t.tutup then raise exception 'tutup'; end if;
  if exists (select 1 from situs.kursus_kabar x where x.jenis = 'ingat' and x.tautan = 'tugas.html?t=' || t.no and x.waktu > now() - interval '12 hours') then raise exception 'baru diingatkan'; end if;
  v := array(select x from unnest(situs.semua_murid(t.kursus)) x where not exists (select 1 from situs.kursus_kerja w where w.tugas = t.no and w.id = x and situs.kerja_selesai(w)));
  perform situs.kabari(v, 'ingat', 'Jangan lupa: ' || t.judul, case when t.tutup is not null then 'Tenggat ' || situs.waktu_teks(t.tutup) else 'Belum kamu kumpulkan' end, 'tugas.html?t=' || t.no);
  return coalesce(array_length(v, 1), 0);
end $$;

-- ------------------------------------------------------------------ questions in a class
create or replace function situs.wajib_kelas(k text) returns uuid language plpgsql stable set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if situs.peran_kursus(k) is null then raise exception 'bukan anggota kelas'; end if;
  return u;
end $$;
create or replace function public.kursus_tanya(kode text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.wajib_kelas(kode); g boolean := situs.peran_kursus(kode) <> 'murid'; p boolean := situs.peran_kursus(kode) in ('kelola', 'guru');
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('no', q.no, 'judul', q.judul, 'isi', q.isi, 'berkas', q.berkas, 'pribadi', q.pribadi, 'beres', q.beres, 'waktu', situs.ms(q.waktu), 'berubah', situs.ms(q.berubah), 'milik', q.id = u,
      'nama', case when g or q.id = u then situs.nama_anggota(q.id) else situs.nama_murid(q.id) end,
      'balas', (select coalesce(jsonb_agg(jsonb_build_object('no', b.no, 'isi', b.isi, 'berkas', b.berkas, 'guru', b.guru, 'milik', b.id = u, 'waktu', situs.ms(b.waktu), 'nama', case when g or b.guru or b.id = u then situs.nama_anggota(b.id) else situs.nama_murid(b.id) end) order by b.no), '[]'::jsonb) from situs.kursus_tanya_balas b where b.tanya = q.no))
      order by q.berubah desc), '[]'::jsonb)
    from (select * from situs.kursus_tanya x where x.kursus = kode and (p or not x.pribadi or x.id = u) order by x.berubah desc limit 200) q);
end $$;
create or replace function public.kursus_tanya_buat(kode text, p jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_kelas(kode); n bigint;
begin
  if situs.rapi(p ->> 'judul', 160) = '' then raise exception 'judul'; end if;
  if (select count(*) from situs.kursus_tanya x where x.id = u and x.waktu > now() - interval '1 day') >= 20 then raise exception 'maksimal'; end if;
  insert into situs.kursus_tanya (kursus, id, judul, isi, pribadi, berkas) values (kode, u, situs.rapi(p ->> 'judul', 160), situs.teks(p ->> 'isi', 4000), coalesce((p ->> 'pribadi')::boolean, false), situs.simpan_foto(kode, u, p ->> 'foto', 'tanya')) returning no into n;
  return n;
end $$;
create or replace function situs.tanya_saya(n bigint) returns situs.kursus_tanya language plpgsql stable set search_path = '' as $$
declare u uuid := situs.saya(); q situs.kursus_tanya;
begin
  select * into q from situs.kursus_tanya x where x.no = n;
  if not found or situs.peran_kursus(q.kursus) is null or (q.pribadi and q.id <> u and situs.peran_kursus(q.kursus) not in ('kelola', 'guru')) then raise exception 'tidak ada'; end if;
  return q;
end $$;
create or replace function public.kursus_tanya_jawab(nomor bigint, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); q situs.kursus_tanya := situs.tanya_saya(nomor); i text := situs.teks(p ->> 'isi', 4000);
begin
  if i = '' and coalesce(p ->> 'foto', '') = '' then raise exception 'isi'; end if;
  if (select count(*) from situs.kursus_tanya_balas b where b.tanya = q.no) >= 200 then raise exception 'maksimal'; end if;
  insert into situs.kursus_tanya_balas (tanya, id, isi, guru, berkas) values (q.no, u, i, situs.peran_kursus(q.kursus) <> 'murid', situs.simpan_foto(q.kursus, u, p ->> 'foto', 'tanya'));
  update situs.kursus_tanya x set berubah = now() where x.no = q.no;
end $$;
-- p: { beres } the question is solved; { hapus: true } removes it; { hapus: true, balas: no } removes one answer
create or replace function public.kursus_tanya_atur(nomor bigint, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); q situs.kursus_tanya := situs.tanya_saya(nomor); g boolean := coalesce(situs.peran_kursus(q.kursus), '') in ('kelola', 'guru'); b bigint := (p ->> 'balas')::bigint;
begin
  if b is not null then
    if not exists (select 1 from situs.kursus_tanya_balas x where x.no = b and x.tanya = q.no and (g or x.id = u)) then raise exception 'tidak ada'; end if;
    delete from situs.kursus_berkas f where f.id = (select x.berkas from situs.kursus_tanya_balas x where x.no = b);
    delete from situs.kursus_tanya_balas x where x.no = b;
    return;
  end if;
  if not g and q.id <> u then raise exception 'tidak ada'; end if;
  if (p ->> 'hapus')::boolean then
    delete from situs.kursus_berkas f where f.id = q.berkas or f.id in (select x.berkas from situs.kursus_tanya_balas x where x.tanya = q.no);
    delete from situs.kursus_tanya x where x.no = q.no;
  else update situs.kursus_tanya x set beres = coalesce((p ->> 'beres')::boolean, x.beres) where x.no = q.no; end if;
end $$;

-- ------------------------------------------------------------------ invoices and parents
-- the photo of a transfer, by the pupil or a parent
create or replace function public.kursus_bukti(nomor bigint, data text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); t situs.kursus_tagihan; f uuid;
begin
  select * into t from situs.kursus_tagihan x where x.no = nomor and (x.id = u or situs.wali_dari(x.id)) for update;
  if not found then raise exception 'tidak ada'; end if;
  if t.status not in ('belum', 'diperiksa') then raise exception 'sudah lunas'; end if;
  f := situs.simpan_foto(t.kursus, u, data, 'bukti');
  if f is null then raise exception 'berkas'; end if;
  update situs.kursus_tagihan x set bukti = f, status = 'diperiksa' where x.no = t.no;
  delete from situs.kursus_berkas x where x.id = t.bukti;
end $$;
-- a new code of eight signs for one parent, for three days; the old one stops
create or replace function public.kursus_wali_kode() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); k text := situs.kode_acak();
begin
  insert into situs.kursus_wali_kode as x (anak, sandi, sampai) values (u, k, now() + interval '3 days') on conflict (anak) do update set sandi = excluded.sandi, sampai = excluded.sampai;
  return jsonb_build_object('kode', k, 'sampai', situs.ms(now() + interval '3 days'));
end $$;
create or replace function public.kursus_wali_pasang(kode text) returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); v uuid;
begin
  select x.anak into v from situs.kursus_wali_kode x where x.sandi = upper(regexp_replace(coalesce(kode, ''), '[^A-Za-z0-9]', '', 'g')) and x.sampai > now();
  if v is null or v = u then raise exception 'kode wali'; end if;
  if (select count(*) from situs.kursus_wali w where w.anak = v) >= 4 or (select count(*) from situs.kursus_wali w where w.wali = u) >= 10 then raise exception 'maksimal'; end if;
  insert into situs.kursus_wali (wali, anak) values (u, v) on conflict do nothing;
  delete from situs.kursus_wali_kode x where x.anak = v;
  perform situs.kabari(array[v], 'wali', situs.nama_anggota(u) || ' sekarang bisa mengikuti kelasmu', 'Kamu bisa memutusnya kapan saja.', 'saya.html#keluarga');
  return situs.nama_anggota(v);
end $$;
-- either side ends it
create or replace function public.kursus_wali_lepas(siapa uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  delete from situs.kursus_wali w where (w.wali = u and w.anak = siapa) or (w.anak = u and w.wali = siapa);
  if not found then raise exception 'tidak ada'; end if;
end $$;
-- What a parent reads: classes, sessions with the attendance and the note of the tutor, marks that were
-- shared, reports, invoices. No meeting link, no questions, no answers.
create or replace function public.kursus_keluarga() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return jsonb_build_object('sekarang', situs.ms(now()), 'anak', (select coalesce(jsonb_agg(jsonb_build_object('id', w.anak, 'nama', situs.nama_anggota(w.anak), 'tagihan', situs.tagihan_murid(w.anak),
      'kelas', (select coalesce(jsonb_agg(situs.kursus_json(c) || jsonb_build_object('ikut', m.status, 'sampai', m.sampai, 'bab', situs.silabus(c.slug)) order by c.nama), '[]'::jsonb) from situs.kursus_murid m join situs.kursus c on c.slug = m.kursus where m.id = w.anak and m.status in ('aktif', 'menunggu') and c.status <> 'draf'),
      'sesi', (select coalesce(jsonb_agg((situs.sesi_json(s) - 'tempat' - 'rekaman') || jsonb_build_object('nama', c.nama, 'jenis', c.jenis) || situs.sesi_murid(s.no, w.anak) - 'umpan' || jsonb_build_object('catatan', (select h.catatan from situs.kursus_hadir h where h.sesi = s.no and h.id = w.anak)) order by s.mulai), '[]'::jsonb)
        from situs.kursus_sesi s join situs.kursus c on c.slug = s.kursus where situs.murid_aktif(s.kursus, w.anak) and s.mulai between now() - interval '62 days' and now() + interval '62 days'),
      'tugas', (select coalesce(jsonb_agg(situs.tugas_murid(t, w.anak) || jsonb_build_object('nama', c.nama) order by t.no desc), '[]'::jsonb) from situs.kursus_tugas t join situs.kursus c on c.slug = t.kursus where t.tampil and situs.murid_aktif(t.kursus, w.anak)),
      'rapor', (select coalesce(jsonb_agg(jsonb_build_object('no', r.no, 'nama', c.nama, 'periode', r.periode, 'terbit', situs.ms(r.terbit)) order by r.terbit desc), '[]'::jsonb) from situs.kursus_rapor r join situs.kursus c on c.slug = r.kursus where r.id = w.anak and r.terbit is not null))
    order by w.dibuat), '[]'::jsonb) from situs.kursus_wali w where w.wali = u));
end $$;

-- ------------------------------------------------------------------ tutors
-- the answers that only managers read. The choices are the same as in scripts/lib/lamaran-templates.js
create or replace function situs.rapi_lamaran(p jsonb) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'kelas', coalesce(c.slug, ''), 'kelas_nama', coalesce(c.nama, ''), 'alasan', situs.teks(p ->> 'alasan', 1000),
    'status', case when p ->> 'status' in ('Mahasiswa', 'Guru sekolah', 'Pengajar les atau lepas', 'Lulusan, bekerja di bidang lain', 'Lainnya') then p ->> 'status' else '' end,
    'pendidikan', situs.rapi(p ->> 'pendidikan', 160), 'kota', situs.rapi(p ->> 'kota', 60),
    'lama', case when p ->> 'lama' in ('Belum pernah', 'Kurang dari 1 tahun', '1 sampai 3 tahun', 'Lebih dari 3 tahun') then p ->> 'lama' else '' end,
    'prestasi', situs.teks(p ->> 'prestasi', 1000), 'bawaan', situs.teks(p ->> 'bawaan', 1200),
    'alat', (select coalesce(jsonb_agg(x), '[]'::jsonb) from unnest(array['Modul sendiri', 'Kumpulan soal', 'Rekaman mengajar', 'Tablet atau papan tulis digital', 'Kamera dan mikrofon']) x where coalesce(p -> 'alat', '[]') ? x),
    'tautan', situs.tautan(left(p ->> 'tautan', 400)),
    'jam', case when p ->> 'jam' in ('1 sampai 3 jam', '4 sampai 6 jam', '7 sampai 10 jam', 'Lebih dari 10 jam') then p ->> 'jam' else '' end,
    'mulai', case when p ->> 'mulai' ~ '^20[0-9]{2}-[01][0-9]-[0-3][0-9]$' then p ->> 'mulai' else '' end, 'wa', situs.rapi(p ->> 'wa', 20))
  from (select 1) satu left join situs.kursus c on c.slug = p ->> 'kelas' and c.status in ('buka', 'jalan') and c.tampil and c.jenis <> 'privat'
$$;
-- p.lamaran: the answers above. A page from before them sends none and what is stored stays
create or replace function public.kursus_lamar(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); l jsonb := case when jsonb_typeof(p -> 'lamaran') = 'object' then situs.rapi_lamaran(p -> 'lamaran') end;
  j text[] := array(select x from jsonb_array_elements_text(coalesce(p -> 'jenjang', '[]')) x where x in ('SD', 'SMP', 'SMA'));
begin
  if j = '{}' or situs.rapi(p ->> 'bidang', 200) = '' or length(situs.teks(p ->> 'pengalaman', 3000)) < 20 then raise exception 'lamaran'; end if;
  if l is not null and (length(l ->> 'alasan') < 20 or length(l ->> 'bawaan') < 20 or '' in (l ->> 'status', l ->> 'lama', l ->> 'jam') or length(regexp_replace(l ->> 'wa', '[^0-9]', '', 'g')) < 8) then raise exception 'lamaran'; end if;
  insert into situs.pengajar as g (id, jenjang, bidang, pengalaman, bio, lamaran) values (u, j, situs.rapi(p ->> 'bidang', 200), situs.teks(p ->> 'pengalaman', 3000), situs.teks(p ->> 'bio', 500), coalesce(l, '{}'))
  on conflict (id) do update set jenjang = excluded.jenjang, bidang = excluded.bidang, pengalaman = excluded.pengalaman, bio = excluded.bio, lamaran = coalesce(l, g.lamaran),
    -- a change while it waits keeps its place in the queue, but has to be read again
    dibuat = case when g.status = 'ditolak' then now() else g.dibuat end, status = 'menunggu', dibaca = null, diputus = null, catatan = ''
  where g.status in ('menunggu', 'ditolak');
  if not found then raise exception 'sudah pengajar'; end if;
  if l is not null then update situs.anggota a set wa = l ->> 'wa' where a.id = u and a.wa = ''; end if;
end $$;
create or replace function public.kursus_profil(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  update situs.pengajar g set bio = situs.teks(p ->> 'bio', 500), bidang = situs.rapi(p ->> 'bidang', 200), ganti = coalesce((p ->> 'ganti')::boolean, false),
    waktu = array(select distinct x::integer from jsonb_array_elements_text(coalesce(p -> 'waktu', '[]')) x where x ~ '^[1-7](0[6-9]|1[0-9]|2[0-2])$' order by 1) where g.id = u and g.status = 'aktif';
  if not found then raise exception 'bukan pengajar'; end if;
end $$;
-- sessions taught in a month ('2027-01'), with the fee
create or replace function situs.rekap_ajar(u uuid, b text) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('no', s.no, 'nama', c.nama, 'judul', s.judul, 'mulai', situs.ms(s.mulai), 'menit', s.menit, 'ganti', s.ganti, 'honor', s.honor, 'dibayar', situs.ms(s.dibayar)) order by s.mulai), '[]'::jsonb)
  from situs.kursus_sesi s join situs.kursus c on c.slug = s.kursus where s.pengajar = u and s.status = 'selesai' and to_char(s.mulai at time zone 'Asia/Jakarta', 'YYYY-MM') = b
$$;
create or replace function public.kursus_rekap(bulan text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if not exists (select 1 from situs.pengajar g where g.id = u and g.status in ('aktif', 'henti')) then raise exception 'bukan pengajar'; end if;
  return situs.rekap_ajar(u, bulan);
end $$;

-- ------------------------------------------------------------------ tickets
create or replace function public.kursus_tiket_buat(p jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); n bigint; j text := p ->> 'jenis'; k text := nullif(p ->> 'kursus', ''); s bigint := (p ->> 'sesi')::bigint;
begin
  if coalesce(j, '') not in ('privat', 'kelas', 'pengganti', 'lain') or situs.rapi(p ->> 'judul', 160) = '' or situs.teks(p ->> 'isi', 4000) = '' then raise exception 'tiket'; end if;
  if s is not null then k := (situs.wajib_sesi(s)).kursus; end if;
  if j = 'pengganti' and s is null then raise exception 'tiket'; end if;
  if k is not null and situs.peran_kursus(k) is null then raise exception 'tidak ada'; end if;
  if (select count(*) from situs.kursus_tiket t where t.id = u and t.dibuat > now() - interval '1 day') >= 10 then raise exception 'maksimal'; end if;
  insert into situs.kursus_tiket (id, jenis, kursus, sesi, judul) values (u, j, k, s, situs.rapi(p ->> 'judul', 160)) returning no into n;
  insert into situs.kursus_tiket_pesan (tiket, oleh, isi) values (n, u, situs.teks(p ->> 'isi', 4000));
  return n;
end $$;
create or replace function situs.tiket_json(t situs.kursus_tiket) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('no', t.no, 'jenis', t.jenis, 'judul', t.judul, 'status', t.status, 'kursus', t.kursus, 'nama', (select c.nama from situs.kursus c where c.slug = t.kursus), 'dibuat', situs.ms(t.dibuat), 'berubah', situs.ms(t.berubah),
    'pesan', (select jsonb_agg(jsonb_build_object('isi', m.isi, 'waktu', situs.ms(m.waktu), 'pengelola', m.pengelola) order by m.urut) from situs.kursus_tiket_pesan m where m.tiket = t.no),
    'sesi', (select situs.ms(s.mulai) from situs.kursus_sesi s where s.no = t.sesi))
$$;
create or replace function public.kursus_tiket_saya() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return jsonb_build_object('tiket', (select coalesce(jsonb_agg(situs.tiket_json(t) order by t.berubah desc), '[]'::jsonb) from situs.kursus_tiket t where t.id = u),
    'kelas', (select coalesce(jsonb_agg(jsonb_build_object('slug', c.slug, 'nama', c.nama) order by c.nama), '[]'::jsonb) from situs.kursus c where not situs.pengelola_situs() and situs.peran_kursus(c.slug) is not null));
end $$;
create or replace function public.kursus_tiket_balas(nomor bigint, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); t situs.kursus_tiket; g boolean := situs.pengelola_situs(); s text := p ->> 'status'; i text := situs.teks(p ->> 'isi', 4000);
begin
  select * into t from situs.kursus_tiket x where x.no = nomor and (x.id = u or g) for update;
  if not found then raise exception 'tidak ada'; end if;
  if i = '' and s is null then raise exception 'isi'; end if;
  if i <> '' then
    if (select count(*) from situs.kursus_tiket_pesan m where m.tiket = t.no) >= 200 then raise exception 'maksimal'; end if;
    insert into situs.kursus_tiket_pesan (tiket, oleh, pengelola, isi) values (t.no, u, g and t.id <> u, i);
  end if;
  -- a manager sets the state; an answer of the owner opens the ticket again; the owner may close it
  update situs.kursus_tiket x set berubah = now(), status = case when g and s in ('baru', 'proses', 'selesai') then s when s = 'selesai' then 'selesai' when g and t.id <> u then 'proses' else 'baru' end where x.no = t.no;
end $$;

-- ------------------------------------------------------------------ the manager
create or replace function situs.kontak_json(u uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'nama', a.nama, 'kelas', a.peran, 'sekolah', a.sekolah, 'wa', a.wa, 'email', x.email) from situs.anggota a join auth.users x on x.id = a.id where a.id = u
$$;
create or replace function public.kelola_kursus() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  return jsonb_build_object('versi', 4, 'sekarang', situs.ms(now()),
    'tagihan', (select coalesce(jsonb_agg(situs.tagihan_json(t) || jsonb_build_object('id', t.id, 'dari', situs.nama_anggota(t.id), 'wa', (select a.wa from situs.anggota a where a.id = t.id)) order by t.no desc), '[]'::jsonb)
      from situs.kursus_tagihan t where t.status in ('belum', 'diperiksa') or t.dibuat > now() - interval '400 days'),
    'umpan', (select coalesce(jsonb_agg(jsonb_build_object('nilai', f.nilai, 'isi', f.isi, 'waktu', situs.ms(f.waktu), 'dari', situs.nama_anggota(f.id), 'kursus', s.kursus, 'nama', c.nama, 'judul', s.judul, 'mulai', situs.ms(s.mulai), 'pengajar', situs.nama_anggota(s.pengajar)) order by f.waktu desc), '[]'::jsonb)
      from (select * from situs.kursus_umpan y where y.waktu > now() - interval '120 days' order by y.waktu desc limit 300) f join situs.kursus_sesi s on s.no = f.sesi join situs.kursus c on c.slug = s.kursus),
    'kelas', (select coalesce(jsonb_agg(situs.kursus_json(c) || jsonb_build_object('untuk', c.untuk, 'capaian', c.capaian, 'bab', (select count(*) from situs.kursus_bab b where b.kursus = c.slug), 'tampil', c.tampil, 'honor', c.honor, 'tempat', c.tempat, 'unggulan', c.unggulan, 'promo', c.promo, 'promo_teks', c.promo_teks, 'promo_sampai', c.promo_sampai, 'guru', (select coalesce(jsonb_agg(g.id), '[]'::jsonb) from situs.kursus_pengajar g where g.kursus = c.slug),
        'murid', (select coalesce(jsonb_agg(situs.kontak_json(m.id) || jsonb_build_object('no', m.urut, 'bayar', situs.harga_daftar(m), 'grup', situs.grup_json(m), 'status', m.status, 'pesan', m.pesan, 'catatan', m.catatan, 'sampai', m.sampai, 'dibuat', situs.ms(m.dibuat)) order by m.urut), '[]'::jsonb) from situs.kursus_murid m where m.kursus = c.slug),
        'sesi', (select count(*) from situs.kursus_sesi s where s.kursus = c.slug), 'berikut', (select situs.ms(min(s.mulai)) from situs.kursus_sesi s where s.kursus = c.slug and s.status = 'jadwal' and s.mulai > now()),
        'telat', (select count(*) from situs.kursus_sesi s where s.kursus = c.slug and s.status = 'jadwal' and s.mulai + make_interval(mins => s.menit) < now() - interval '1 day'))
      order by c.status = 'selesai', c.nama), '[]'::jsonb) from situs.kursus c),
    'pengajar', (select coalesce(jsonb_agg(situs.kontak_json(g.id) || jsonb_build_object('status', g.status, 'jenjang', g.jenjang, 'bidang', g.bidang, 'pengalaman', g.pengalaman, 'bio', g.bio, 'waktu', g.waktu, 'ganti', g.ganti, 'catatan', g.catatan, 'dibuat', situs.ms(g.dibuat), 'lamaran', g.lamaran, 'dibaca', situs.ms(g.dibaca))
      order by g.status <> 'menunggu', g.dibuat desc), '[]'::jsonb) from situs.pengajar g),
    'tiket', (select coalesce(jsonb_agg(situs.tiket_json(t) || jsonb_build_object('dari', situs.kontak_json(t.id), 'nosesi', t.sesi) order by t.status = 'selesai', t.berubah desc), '[]'::jsonb)
      from (select * from situs.kursus_tiket x where x.status <> 'selesai' or x.berubah > now() - interval '60 days') y join situs.kursus_tiket t on t.no = y.no),
    'berkas', (select coalesce(sum(length(f.isi)), 0) from situs.kursus_berkas f));
end $$;
-- p.baru true: a new class; p.pengajar: ids of all its tutors
create or replace function public.kelola_kursus_simpan(kode text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  if kode is null or kode !~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$' then raise exception 'alamat kelas'; end if;
  if situs.rapi(p ->> 'nama', 120) = '' then raise exception 'nama kelas'; end if;
  if nullif(p ->> 'selesai', '')::date < nullif(p ->> 'mulai', '')::date then raise exception 'waktu'; end if;
  if (p ->> 'baru')::boolean then
    insert into situs.kursus (slug, nama) values (kode, '-') on conflict do nothing;
    if not found then raise exception 'alamat dipakai'; end if;
  end if;
  update situs.kursus c set nama = situs.rapi(p ->> 'nama', 120), jenis = p ->> 'jenis', jenjang = coalesce(p ->> 'jenjang', ''), ket = situs.teks(p ->> 'ket', 1500), jadwal = situs.rapi(p ->> 'jadwal', 200),
    mulai = nullif(p ->> 'mulai', '')::date, selesai = nullif(p ->> 'selesai', '')::date, harga = coalesce((p ->> 'harga')::integer, 0), satuan = p ->> 'satuan', kuota = coalesce((p ->> 'kuota')::integer, 0),
    status = p ->> 'status', tampil = coalesce((p ->> 'tampil')::boolean, true), honor = coalesce((p ->> 'honor')::integer, 0), tempat = situs.rapi(p ->> 'tempat', 300),
    untuk = case when p ? 'untuk' then situs.teks(p ->> 'untuk', 600) else c.untuk end, capaian = case when p ? 'capaian' then situs.teks(p ->> 'capaian', 2000) else c.capaian end,
    termasuk = case when p ? 'termasuk' then situs.teks(p ->> 'termasuk', 1000) else c.termasuk end, seri = case when p ? 'seri' then situs.rapi(p ->> 'seri', 80) else c.seri end,
    grup = case when p ? 'grup' then (select coalesce(jsonb_agg(jsonb_build_object('orang', x.orang, 'total', x.total) order by x.orang), '[]'::jsonb)
      from (select distinct on (y.orang) y.orang, y.total from jsonb_to_recordset(p -> 'grup') y (orang integer, total integer) where y.orang between 2 and 10 and y.total > 0 order by y.orang) x) else c.grup end,
    sampul = coalesce((p ->> 'sampul')::smallint, c.sampul), unggulan = coalesce((p ->> 'unggulan')::boolean, c.unggulan), promo = coalesce((p ->> 'promo')::boolean, c.promo),
    promo_teks = case when p ? 'promo_teks' then situs.rapi(p ->> 'promo_teks', 160) else c.promo_teks end, promo_sampai = case when p ? 'promo_sampai' then nullif(p ->> 'promo_sampai', '')::date else c.promo_sampai end where c.slug = kode;
  if not found then raise exception 'tidak ada'; end if;
  if p ? 'pengajar' then
    delete from situs.kursus_pengajar g where g.kursus = kode and not (p -> 'pengajar') ? g.id::text;
    insert into situs.kursus_pengajar (kursus, id) select kode, x::uuid from jsonb_array_elements_text(p -> 'pengajar') x where situs.pengajar_aktif(x::uuid) on conflict do nothing;
  end if;
end $$;
create or replace function public.kelola_kursus_hapus(kode text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  if exists (select 1 from situs.kursus_murid m where m.kursus = kode and m.status in ('aktif', 'berhenti')) or exists (select 1 from situs.kursus_sesi s where s.kursus = kode and s.status = 'selesai') then raise exception 'kelas terpakai'; end if;
  delete from situs.kursus c where c.slug = kode;
end $$;
-- p: { id or surel, status, sampai, catatan, bayar: rupiah that has arrived, kept as a paid invoice }
create or replace function public.kelola_kursus_murid(kode text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := (p ->> 'id')::uuid; c situs.kursus; lama situs.kursus_murid; gr situs.kursus_grup; n integer;
begin
  perform situs.wajib_pengelola();
  select * into c from situs.kursus x where x.slug = kode for update;
  if not found then raise exception 'tidak ada'; end if;
  if v is null then select a.id into v from situs.anggota a join auth.users x on x.id = a.id where lower(x.email) = lower(btrim(p ->> 'surel')); end if;
  if v is null then raise exception 'email tidak ada'; end if;
  if exists (select 1 from situs.kursus_pengajar g where g.kursus = kode and g.id = v) then raise exception 'pengajar sendiri'; end if;
  select * into lama from situs.kursus_murid x where x.kursus = kode and x.id = v;
  -- a group that comes in with the one who made it; it needs all its places at once
  select * into gr from situs.kursus_grup x where x.no = lama.grup and x.ketua = v and x.aktif is null;
  n := case when lama.status = 'aktif' then 0 when gr.no is null then 1 else gr.orang - (select count(*) from situs.kursus_murid x where x.grup = gr.no and x.status = 'aktif') end;
  if coalesce(p ->> 'status', 'aktif') = 'aktif' and n > 0 and c.kuota > 0 and situs.kursus_terisi(kode) + n > c.kuota then raise exception 'penuh kelas'; end if;
  insert into situs.kursus_murid as m (kursus, id, status, sampai, catatan, diproses) values (kode, v, coalesce(p ->> 'status', 'aktif'), nullif(p ->> 'sampai', '')::date, situs.rapi(p ->> 'catatan', 400), now())
  on conflict (kursus, id) do update set status = excluded.status, sampai = excluded.sampai, catatan = excluded.catatan, diproses = now(),
    grup = case when excluded.status = 'ditolak' then null else m.grup end;
  if gr.no is not null and coalesce(p ->> 'status', 'aktif') = 'aktif' then
    update situs.kursus_grup x set aktif = now() where x.no = gr.no;
    update situs.kursus_murid x set status = 'aktif', sampai = nullif(p ->> 'sampai', '')::date, diproses = now() where x.grup = gr.no and x.status = 'menunggu';
  elsif gr.no is not null and p ->> 'status' = 'ditolak' then perform situs.grup_bubar(gr.no, v); end if;
  if coalesce((p ->> 'bayar')::integer, 0) > 0 then
    insert into situs.kursus_tagihan (kursus, id, judul, jumlah, hingga, status, lunas) values (kode, v, coalesce(nullif(situs.rapi(p ->> 'judul', 120), ''), 'Pendaftaran'), (p ->> 'bayar')::integer, nullif(p ->> 'sampai', '')::date, 'lunas', now());
  end if;
end $$;
-- invoices for these pupils of a class: { judul, jumlah, tenggat, hingga, murid: [id, ..] }
create or replace function public.kelola_kursus_tagih(kode text, p jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform situs.wajib_pengelola();
  if situs.rapi(p ->> 'judul', 120) = '' then raise exception 'judul'; end if;
  if coalesce((p ->> 'jumlah')::integer, 0) <= 0 then raise exception 'jumlah'; end if;
  insert into situs.kursus_tagihan (kursus, id, judul, jumlah, tenggat, hingga)
  select kode, m.id, situs.rapi(p ->> 'judul', 120), (p ->> 'jumlah')::integer, nullif(p ->> 'tenggat', '')::date, nullif(p ->> 'hingga', '')::date from situs.kursus_murid m where m.kursus = kode and m.status = 'aktif' and coalesce(p -> 'murid', '[]') ? m.id::text;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'pilih murid'; end if;
  return n;
end $$;
-- paid (also moves the last day of the class), not in order (with a note), or cancelled
create or replace function public.kelola_kursus_tagihan(nomor bigint, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare t situs.kursus_tagihan; s text := p ->> 'status';
begin
  perform situs.wajib_pengelola();
  select * into t from situs.kursus_tagihan x where x.no = nomor for update;
  if not found or coalesce(s, '') not in ('belum', 'lunas', 'batal') then raise exception 'tidak ada'; end if;
  update situs.kursus_tagihan x set status = s, catatan = situs.rapi(p ->> 'catatan', 300), lunas = case when s = 'lunas' then coalesce(x.lunas, now()) end where x.no = t.no;
  -- a pupil without a last day keeps the class until its end
  if s = 'lunas' and t.hingga is not null then update situs.kursus_murid m set sampai = t.hingga where m.kursus = t.kursus and m.id = t.id and m.sampai < t.hingga; end if;
end $$;
-- a new draft with the same text, tutors, syllabus and hidden quizzes; no pupils, no sessions
create or replace function public.kelola_kursus_salin(kode text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare c situs.kursus; k text := p ->> 'kode'; t record; n bigint; u uuid := situs.saya();
begin
  perform situs.wajib_pengelola();
  select * into c from situs.kursus x where x.slug = kelola_kursus_salin.kode;
  if not found then raise exception 'tidak ada'; end if;
  if k is null or k !~ '^[a-z0-9][a-z0-9-]{1,58}[a-z0-9]$' then raise exception 'alamat kelas'; end if;
  if situs.rapi(p ->> 'nama', 120) = '' then raise exception 'nama kelas'; end if;
  insert into situs.kursus (slug, nama, jenis, jenjang, ket, jadwal, harga, satuan, kuota, tampil, honor, tempat, untuk, capaian, termasuk, seri, grup, sampul, promo, promo_teks) values (k, situs.rapi(p ->> 'nama', 120), c.jenis, c.jenjang, c.ket, c.jadwal, c.harga, c.satuan, c.kuota, c.tampil, c.honor, c.tempat, c.untuk, c.capaian, c.termasuk, c.seri, c.grup, c.sampul, c.promo, c.promo_teks) on conflict do nothing;
  if not found then raise exception 'alamat dipakai'; end if;
  insert into situs.kursus_pengajar (kursus, id) select k, g.id from situs.kursus_pengajar g where g.kursus = c.slug;
  insert into situs.kursus_bab (kursus, urutan, judul, ket) select k, b.urutan, b.judul, b.ket from situs.kursus_bab b where b.kursus = c.slug;
  for t in select * from situs.kursus_tugas x where x.kursus = c.slug order by x.no loop
    insert into situs.kursus_tugas (kursus, judul, petunjuk, menit, oleh) values (k, t.judul, t.petunjuk, t.menit, u) returning no into n;
    perform situs.isi_butir(n, situs.naskah_tugas(t.no));
  end loop;
end $$;
-- every session of a month ('2027-01'), for the calendar of the manager
create or replace function public.kelola_kursus_jadwal(bulan text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  return (select coalesce(jsonb_agg(situs.sesi_json(s) || jsonb_build_object('nama', c.nama, 'jenis', c.jenis, 'guru', case when s.ganti then jsonb_build_array(situs.nama_anggota(s.pengajar)) else (select coalesce(jsonb_agg(situs.nama_anggota(g.id)), '[]'::jsonb) from situs.kursus_pengajar g where g.kursus = s.kursus) end) order by s.mulai), '[]'::jsonb)
    from situs.kursus_sesi s join situs.kursus c on c.slug = s.kursus where to_char(s.mulai at time zone 'Asia/Jakarta', 'YYYY-MM') = bulan);
end $$;
-- a notice to one class, all pupils or all tutors: { kepada: 'murid' | 'pengajar' | the address of a class, judul, isi }
create or replace function public.kelola_kursus_kabari(p jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare v uuid[]; k text := p ->> 'kepada';
begin
  perform situs.wajib_pengelola();
  if situs.rapi(p ->> 'judul', 160) = '' then raise exception 'judul'; end if;
  v := case k when 'murid' then array(select distinct m.id from situs.kursus_murid m where situs.murid_aktif(m.kursus, m.id)) when 'pengajar' then array(select g.id from situs.pengajar g where g.status = 'aktif') else situs.semua_murid(k) || situs.semua_guru(k) end;
  perform situs.kabari(v, 'umum', situs.rapi(p ->> 'judul', 160), situs.teks(p ->> 'isi', 300), case when k in ('murid', 'pengajar') then '' else 'ruang.html?k=' || k end);
  return (select count(distinct x) from unnest(v) x);
end $$;
create or replace function public.kelola_kursus_pengajar(siapa uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare lama text;
begin
  perform situs.wajib_pengelola();
  select g.status into lama from situs.pengajar g where g.id = siapa for update;
  if not found then raise exception 'tidak ada'; end if;
  update situs.pengajar g set status = p ->> 'status', catatan = situs.rapi(p ->> 'catatan', 400), diputus = now(), dibaca = coalesce(g.dibaca, now()) where g.id = siapa;
  if lama <> 'aktif' and p ->> 'status' = 'aktif' then perform situs.kabari(array[siapa], 'lamaran', 'Kamu diterima sebagai pengajar', p ->> 'catatan', 'mengajar.html');
  elsif lama = 'menunggu' and p ->> 'status' = 'ditolak' then perform situs.kabari(array[siapa], 'lamaran', 'Lamaran pengajarmu belum diterima', p ->> 'catatan', '../jadi-pengajar.html'); end if;
end $$;
-- a manager opened this application: the applicant sees that it is being read
create or replace function public.kelola_kursus_lamaran_baca(siapa uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  update situs.pengajar g set dibaca = now() where g.id = siapa and g.status = 'menunggu' and g.dibaca is null;
end $$;
-- who stands in for a session that has not been taught yet; siapa null: the class's own tutor again
create or replace function public.kelola_kursus_ganti(nomor bigint, siapa uuid) returns void language plpgsql security definer set search_path = '' as $$
declare s situs.kursus_sesi;
begin
  perform situs.wajib_pengelola();
  select * into s from situs.kursus_sesi x where x.no = nomor;
  if not found then raise exception 'tidak ada'; end if;
  if s.status = 'selesai' then raise exception 'sudah diisi'; end if;
  if siapa is not null and not situs.pengajar_aktif(siapa) then raise exception 'bukan pengajar'; end if;
  if exists (select 1 from situs.kursus_murid m where m.kursus = s.kursus and m.id = siapa and m.status = 'aktif') then raise exception 'pengajar sendiri'; end if;
  update situs.kursus_sesi x set pengajar = siapa, ganti = siapa is not null where x.no = nomor;
end $$;
create or replace function public.kelola_kursus_honor(bulan text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'nama', situs.nama_anggota(g.id), 'sesi', r.d) order by situs.nama_anggota(g.id)), '[]'::jsonb)
    from situs.pengajar g cross join lateral (select situs.rekap_ajar(g.id, bulan) d) r where jsonb_array_length(r.d) > 0);
end $$;
-- marks the sessions the manager has seen (p: their numbers) as paid, or takes the mark away
create or replace function public.kelola_kursus_bayar(siapa uuid, p jsonb, sudah boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  update situs.kursus_sesi s set dibayar = case when sudah then coalesce(s.dibayar, now()) end where s.pengajar = siapa and s.status = 'selesai' and s.no in (select x::bigint from jsonb_array_elements_text(p) x);
end $$;

-- ------------------------------------------------------------------ who may call what
do $$ declare f record; begin
  for f in select p.oid::regprocedure as fn, n.nspname as s, p.proname as nama from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'situs' or (n.nspname = 'public' and (p.proname like 'kursus\_%' or p.proname like 'kelola\_kursus%'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.fn);
    if f.s = 'public' then execute format('grant execute on function %s to %s', f.fn, 'authenticated'); end if;
    -- what a visitor may see: the open classes, their price and their schedule
    if f.s = 'public' and f.nama in ('kursus_daftar', 'kursus_info') then execute format('grant execute on function %s to anon', f.fn); end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
