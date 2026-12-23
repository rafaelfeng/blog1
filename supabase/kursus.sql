-- Courses: classes, tutors, enrollment, sessions with a logbook, materials, quizzes, reports, tickets.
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
create or replace function situs.kursus_json(c situs.kursus) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('slug', c.slug, 'nama', c.nama, 'jenis', c.jenis, 'jenjang', c.jenjang, 'ket', c.ket, 'jadwal', c.jadwal, 'mulai', c.mulai, 'selesai', c.selesai,
    'harga', c.harga, 'satuan', c.satuan, 'kuota', c.kuota, 'status', c.status, 'pengajar', situs.pengajar_kelas(c.slug),
    'terisi', (select count(*) from situs.kursus_murid m where m.kursus = c.slug and m.status = 'aktif'))
$$;
create or replace function public.kursus_daftar() returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(situs.kursus_json(c) || jsonb_build_object('saya', (select m.status from situs.kursus_murid m where m.kursus = c.slug and m.id = auth.uid()))
    order by c.status <> 'buka', c.mulai nulls last, c.nama), '[]'::jsonb)
  from situs.kursus c where c.status in ('buka', 'jalan') and c.tampil and c.jenis <> 'privat'
$$;
create or replace function public.kursus_ikut(kode text, p jsonb default '{}') returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); c situs.kursus; m situs.kursus_murid;
begin
  select * into c from situs.kursus x where x.slug = kode and x.status = 'buka' and x.tampil and x.jenis <> 'privat' for update;
  if not found then raise exception 'tutup'; end if;
  if exists (select 1 from situs.kursus_pengajar g where g.kursus = kode and g.id = u) then raise exception 'pengajar sendiri'; end if;
  select * into m from situs.kursus_murid x where x.kursus = kode and x.id = u;
  if m.status = 'aktif' then raise exception 'sudah ikut'; end if;
  if c.kuota > 0 and (select count(*) from situs.kursus_murid x where x.kursus = kode and x.status = 'aktif') >= c.kuota then raise exception 'penuh kelas'; end if;
  if m.kursus is null and (select count(*) from situs.kursus_murid x where x.id = u and x.status = 'menunggu') >= 5 then raise exception 'maksimal'; end if;
  insert into situs.kursus_murid as x (kursus, id, pesan) values (kode, u, situs.teks(p ->> 'pesan', 600))
  on conflict (kursus, id) do update set status = 'menunggu', pesan = excluded.pesan, dibuat = now(), diproses = null, catatan = ''
  returning * into m;
  return jsonb_build_object('no', m.urut, 'nama', c.nama, 'harga', c.harga, 'satuan', c.satuan);
end $$;
create or replace function public.kursus_ikut_batal(kode text) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  delete from situs.kursus_murid m where m.kursus = kode and m.id = u and m.status = 'menunggu';
  if not found then raise exception 'tidak ada'; end if;
end $$;

-- ------------------------------------------------------------------ own page of pupils and tutors
create or replace function situs.sesi_json(s situs.kursus_sesi) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('no', s.no, 'kursus', s.kursus, 'judul', s.judul, 'mulai', situs.ms(s.mulai), 'menit', s.menit, 'tempat', coalesce(nullif(s.tempat, ''), c.tempat),
    'siapkan', s.siapkan, 'status', s.status, 'alasan', s.alasan, 'ganti', s.ganti, 'pengajar', case when s.ganti then situs.nama_anggota(s.pengajar) end,
    'ringkas', s.ringkas, 'pr', s.pr, 'rekaman', s.rekaman, 'diisi', situs.ms(s.diisi))
  from situs.kursus c where c.slug = s.kursus
$$;
create or replace function public.kursus_saya() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); g situs.pengajar;
begin
  select * into g from situs.pengajar x where x.id = u;
  return jsonb_build_object('sekarang', situs.ms(now()),
    'pengajar', case when g.id is not null then jsonb_build_object('status', g.status, 'jenjang', g.jenjang, 'bidang', g.bidang, 'pengalaman', g.pengalaman, 'bio', g.bio, 'waktu', g.waktu, 'ganti', g.ganti, 'catatan', g.catatan) end,
    'kelas', (select coalesce(jsonb_agg(situs.kursus_json(c) || jsonb_build_object('no', m.urut, 'ikut', m.status, 'catatan', m.catatan, 'sampai', m.sampai, 'terbuka', case when m.status = 'aktif' and c.status <> 'draf' and (m.sampai is null or m.sampai >= situs.hari_ini()) then true else false end)
        order by c.status = 'selesai', c.nama), '[]'::jsonb) from situs.kursus_murid m join situs.kursus c on c.slug = m.kursus where m.id = u),
    'mengajar', case when g.status = 'aktif' then (select coalesce(jsonb_agg(situs.kursus_json(c) || jsonb_build_object('ganti', x.ganti) order by c.status = 'selesai', c.nama), '[]'::jsonb)
      from (select k.kursus, false ganti from situs.kursus_pengajar k where k.id = u
        union select s.kursus, true from situs.kursus_sesi s where s.ganti and s.pengajar = u and s.mulai > now() - interval '14 days'
          and not exists (select 1 from situs.kursus_pengajar k where k.kursus = s.kursus and k.id = u)) x join situs.kursus c on c.slug = x.kursus) else '[]'::jsonb end,
    -- sessions from two months ago until four months ahead
    'sesi', (select coalesce(jsonb_agg(situs.sesi_json(s) || jsonb_build_object('nama', c.nama, 'jenis', c.jenis, 'ajar', x.ajar) order by s.mulai), '[]'::jsonb)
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
  return jsonb_build_object('pengajar', a, 'murid', exists (select 1 from situs.kursus_murid m where m.id = u and m.status = 'aktif'),
    'mengajar', case when a then (select count(*) from situs.kursus_sesi s where s.status = 'jadwal' and s.mulai + make_interval(mins => s.menit) < now()
        and case when s.ganti then s.pengajar = u else exists (select 1 from situs.kursus_pengajar k where k.kursus = s.kursus and k.id = u) end)
      + (select coalesce(sum(situs.perlu_nilai(t.no)), 0) from situs.kursus_tugas t join situs.kursus_pengajar k on k.kursus = t.kursus and k.id = u) else 0 end,
    'kelola', case when situs.pengelola_situs() then (select count(*) from situs.kursus_murid m where m.status = 'menunggu')
      + (select count(*) from situs.pengajar g where g.status = 'menunggu') + (select count(*) from situs.kursus_tiket t where t.status = 'baru') else 0 end);
end $$;

-- ------------------------------------------------------------------ one class
create or replace function public.kursus_ruang(kode text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); r text := situs.peran_kursus(kode); c situs.kursus; atur boolean := coalesce(situs.peran_kursus(kode), '') in ('kelola', 'guru'); g boolean;
begin
  if r is null then raise exception 'bukan anggota kelas'; end if;
  g := r <> 'murid';
  select * into c from situs.kursus x where x.slug = kode;
  if not found then raise exception 'tidak ada'; end if;
  return situs.kursus_json(c) || jsonb_build_object('sekarang', situs.ms(now()), 'peran', r, 'tempat', c.tempat, 'papan', c.papan,
    -- names for the tutor; never an email or phone number, and never for another pupil
    'murid', case when g then (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'nama', a.nama, 'kelas', a.peran, 'sekolah', a.sekolah, 'pesan', m.pesan) order by a.nama), '[]'::jsonb)
      from situs.kursus_murid m join situs.anggota a on a.id = m.id where m.kursus = kode and m.status = 'aktif') end,
    'sesi', (select coalesce(jsonb_agg(situs.sesi_json(s) || jsonb_build_object('atur', atur or (r = 'ganti' and s.ganti and s.pengajar = u),
        'hadir', case when g then (select coalesce(jsonb_object_agg(h.id, jsonb_build_object('s', h.status, 'c', h.catatan)), '{}'::jsonb) from situs.kursus_hadir h where h.sesi = s.no)
          else (select jsonb_build_object('s', h.status, 'c', h.catatan) from situs.kursus_hadir h where h.sesi = s.no and h.id = u) end) order by s.mulai), '[]'::jsonb)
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
declare s situs.kursus_sesi; w timestamptz; n integer := (p ->> 'menit')::integer; m jsonb;
begin
  if n is null or n not between 15 and 600 then raise exception 'menit'; end if;
  if p ? 'no' then
    s := situs.wajib_sesi((p ->> 'no')::bigint);
    w := situs.dari_ms(p -> 'mulai' ->> 0);
    if w is null then raise exception 'waktu'; end if;
    if s.status = 'selesai' and w > now() then raise exception 'waktu'; end if;
    update situs.kursus_sesi x set judul = situs.rapi(p ->> 'judul', 160), mulai = w, menit = n, tempat = situs.rapi(p ->> 'tempat', 300), siapkan = situs.teks(p ->> 'siapkan', 2000) where x.no = s.no;
    return;
  end if;
  perform situs.wajib_guru(kode);
  m := p -> 'mulai';
  if jsonb_typeof(m) is distinct from 'array' or jsonb_array_length(m) not between 1 and 30 then raise exception 'waktu'; end if;
  if (select count(*) from situs.kursus_sesi x where x.kursus = kode) + jsonb_array_length(m) > 400 then raise exception 'maksimal'; end if;
  insert into situs.kursus_sesi (kursus, judul, mulai, menit, tempat, siapkan)
  select kode, case when i = 1 then situs.rapi(p ->> 'judul', 160) else '' end, situs.dari_ms(x), n, situs.rapi(p ->> 'tempat', 300), case when i = 1 then situs.teks(p ->> 'siapkan', 2000) else '' end from jsonb_array_elements_text(m) with ordinality e(x, i);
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
  if f.id is null or r is null or (f.tugas is not null and f.pemilik <> u and r not in ('kelola', 'guru')) then raise exception 'tidak ada'; end if;
  return jsonb_build_object('nama', f.nama, 'tipe', f.tipe, 'data', translate(encode(f.isi, 'base64'), E'\n', ''));
end $$;

-- ------------------------------------------------------------------ quizzes: the tutor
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
    insert into situs.kursus_butir (tugas, urutan, jenis, isi, bank, opsi, poin, salah) values (t, i, j, situs.teks(b ->> 'isi', 8000), coalesce(b ->> 'bank', ''),
      (select coalesce(jsonb_agg(situs.teks(x, 1000)), '[]'::jsonb) from jsonb_array_elements_text(o) x), coalesce((b ->> 'poin')::numeric, 1), coalesce((b ->> 'salah')::numeric, 0))
    on conflict (tugas, urutan) do update set isi = excluded.isi, bank = excluded.bank, opsi = excluded.opsi, poin = excluded.poin, salah = excluded.salah, jenis = excluded.jenis;
    insert into situs.kursus_kunci (tugas, urutan, kunci, kanon, bahas) values (t, i, left(k, 2000), left(coalesce(b ->> 'kanon', ''), 300), situs.teks(b ->> 'bahas', 8000))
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
  if r.no is null or not (coalesce(situs.peran_kursus(r.kursus), '') in ('kelola', 'guru') or (r.id = u and r.terbit is not null)) then raise exception 'tidak ada'; end if;
  return (select jsonb_build_object('no', r.no, 'kursus', c.nama, 'jenjang', c.jenjang, 'periode', r.periode, 'dari', r.dari, 'hingga', r.hingga, 'isi', r.isi, 'terbit', situs.ms(r.terbit), 'angka', coalesce(r.angka, situs.angka_rapor(r.kursus, r.id, r.dari, r.hingga)),
    'murid', a.nama, 'sekolah', a.sekolah, 'kelas', a.peran, 'pengajar', situs.nama_anggota(r.oleh)) from situs.kursus c, situs.anggota a where c.slug = r.kursus and a.id = r.id);
end $$;

-- ------------------------------------------------------------------ tutors
create or replace function public.kursus_lamar(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); j text[] := array(select x from jsonb_array_elements_text(coalesce(p -> 'jenjang', '[]')) x where x in ('SD', 'SMP', 'SMA'));
begin
  if j = '{}' or situs.rapi(p ->> 'bidang', 200) = '' or length(situs.teks(p ->> 'pengalaman', 3000)) < 20 then raise exception 'lamaran'; end if;
  insert into situs.pengajar as g (id, jenjang, bidang, pengalaman, bio) values (u, j, situs.rapi(p ->> 'bidang', 200), situs.teks(p ->> 'pengalaman', 3000), situs.teks(p ->> 'bio', 500))
  on conflict (id) do update set jenjang = excluded.jenjang, bidang = excluded.bidang, pengalaman = excluded.pengalaman, bio = excluded.bio, status = 'menunggu', dibuat = now()
  where g.status in ('menunggu', 'ditolak');
  if not found then raise exception 'sudah pengajar'; end if;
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
  return jsonb_build_object('sekarang', situs.ms(now()),
    'kelas', (select coalesce(jsonb_agg(situs.kursus_json(c) || jsonb_build_object('tampil', c.tampil, 'honor', c.honor, 'tempat', c.tempat, 'guru', (select coalesce(jsonb_agg(g.id), '[]'::jsonb) from situs.kursus_pengajar g where g.kursus = c.slug),
        'murid', (select coalesce(jsonb_agg(situs.kontak_json(m.id) || jsonb_build_object('no', m.urut, 'status', m.status, 'pesan', m.pesan, 'catatan', m.catatan, 'sampai', m.sampai, 'dibuat', situs.ms(m.dibuat)) order by m.urut), '[]'::jsonb) from situs.kursus_murid m where m.kursus = c.slug),
        'sesi', (select count(*) from situs.kursus_sesi s where s.kursus = c.slug), 'berikut', (select situs.ms(min(s.mulai)) from situs.kursus_sesi s where s.kursus = c.slug and s.status = 'jadwal' and s.mulai > now()),
        'telat', (select count(*) from situs.kursus_sesi s where s.kursus = c.slug and s.status = 'jadwal' and s.mulai + make_interval(mins => s.menit) < now() - interval '1 day'))
      order by c.status = 'selesai', c.nama), '[]'::jsonb) from situs.kursus c),
    'pengajar', (select coalesce(jsonb_agg(situs.kontak_json(g.id) || jsonb_build_object('status', g.status, 'jenjang', g.jenjang, 'bidang', g.bidang, 'pengalaman', g.pengalaman, 'bio', g.bio, 'waktu', g.waktu, 'ganti', g.ganti, 'catatan', g.catatan, 'dibuat', situs.ms(g.dibuat))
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
    status = p ->> 'status', tampil = coalesce((p ->> 'tampil')::boolean, true), honor = coalesce((p ->> 'honor')::integer, 0), tempat = situs.rapi(p ->> 'tempat', 300) where c.slug = kode;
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
-- p: { id or surel, status, sampai, catatan }
create or replace function public.kelola_kursus_murid(kode text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := (p ->> 'id')::uuid; c situs.kursus;
begin
  perform situs.wajib_pengelola();
  select * into c from situs.kursus x where x.slug = kode for update;
  if not found then raise exception 'tidak ada'; end if;
  if v is null then select a.id into v from situs.anggota a join auth.users x on x.id = a.id where lower(x.email) = lower(btrim(p ->> 'surel')); end if;
  if v is null then raise exception 'email tidak ada'; end if;
  if exists (select 1 from situs.kursus_pengajar g where g.kursus = kode and g.id = v) then raise exception 'pengajar sendiri'; end if;
  if p ->> 'status' = 'aktif' and c.kuota > 0 and (select count(*) from situs.kursus_murid m where m.kursus = kode and m.status = 'aktif' and m.id <> v) >= c.kuota then raise exception 'penuh kelas'; end if;
  insert into situs.kursus_murid as m (kursus, id, status, sampai, catatan, diproses) values (kode, v, coalesce(p ->> 'status', 'aktif'), nullif(p ->> 'sampai', '')::date, situs.rapi(p ->> 'catatan', 400), now())
  on conflict (kursus, id) do update set status = excluded.status, sampai = excluded.sampai, catatan = excluded.catatan, diproses = now();
end $$;
create or replace function public.kelola_kursus_pengajar(siapa uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  update situs.pengajar g set status = p ->> 'status', catatan = situs.rapi(p ->> 'catatan', 400) where g.id = siapa;
  if not found then raise exception 'tidak ada'; end if;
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
    if f.s = 'public' then execute format('grant execute on function %s to %s', f.fn, case when f.nama = 'kursus_daftar' then 'anon, authenticated' else 'authenticated' end); end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
