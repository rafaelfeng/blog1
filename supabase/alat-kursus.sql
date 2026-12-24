-- Tools of the courses: the Google Drive folder of a class, approval of materials and simulations,
-- messages about a logbook, the figures of a tutor, and the saved results of the simulation page.
--
-- How to use: run supabase/skema.sql and supabase/kursus.sql first, then this whole file in the SQL
-- Editor. Running it again is safe, and so is running the other two again later. The pages also work
-- without it and hide these parts. What everything is for: docs/kursus.md, "Tools".
-- Test of the access rules on an empty local Postgres: supabase/uji-alat-kursus.sql.
--
-- The rules are those of kursus.sql: no table can be read by the browser, each function checks the caller.

do $$ begin
  if to_regprocedure('situs.wajib_sesi(bigint)') is null then raise exception 'Jalankan supabase/kursus.sql dulu, lalu berkas ini.'; end if;
end $$;

-- ------------------------------------------------------------------ tables
-- where recordings, material and notes of a class live; tinjau = a manager approves what a tutor shares
create table if not exists situs.kursus_drive (
  kursus text primary key references situs.kursus (slug) on update cascade on delete cascade,
  folder text not null default '', catatan text not null default '', tinjau boolean not null default true,
  oleh uuid references situs.anggota (id) on delete set null, diubah timestamptz not null default now()
);
-- what waits for a manager. Material becomes a row of kursus_materi only when it is approved; a
-- simulation (a quiz with a time limit) stays hidden until then.
create table if not exists situs.kursus_tinjau (
  no bigint generated always as identity primary key,
  kursus text not null references situs.kursus (slug) on update cascade on delete cascade,
  jenis text not null check (jenis in ('materi', 'simulasi')),
  sesi bigint references situs.kursus_sesi (no) on delete set null,
  judul text not null default '', tautan text not null default '',
  tugas bigint unique references situs.kursus_tugas (no) on delete cascade,
  status text not null default 'menunggu' check (status in ('menunggu', 'setuju', 'revisi')), catatan text not null default '',
  oleh uuid references situs.anggota (id) on delete set null, dibuat timestamptz not null default now(),
  peninjau uuid references situs.anggota (id) on delete set null, ditinjau timestamptz,
  check ((jenis = 'simulasi') = (tugas is not null))
);
create index if not exists kursus_tinjau_kursus on situs.kursus_tinjau (kursus);
create index if not exists kursus_tinjau_status on situs.kursus_tinjau (status, no);
-- between the managers and the tutor of a session, about its logbook; pupils never see it
create table if not exists situs.kursus_jurnal_pesan (
  no bigint generated always as identity primary key,
  sesi bigint not null references situs.kursus_sesi (no) on delete cascade,
  oleh uuid references situs.anggota (id) on delete set null, pengelola boolean not null default false,
  isi text not null, dibuat timestamptz not null default now()
);
create index if not exists kursus_jurnal_pesan_sesi on situs.kursus_jurnal_pesan (sesi, no);
-- results of the simulation page, private to the member; the id comes from the browser, so sending twice changes nothing
create table if not exists situs.simulasi (
  id uuid not null, orang uuid not null references situs.anggota (id) on delete cascade,
  waktu timestamptz not null default now(), isi jsonb not null, primary key (orang, id)
);
-- who shared a material; supabase/konsol.sql adds the same column
alter table situs.kursus_materi add column if not exists oleh uuid default auth.uid() references situs.anggota (id) on delete set null;

do $$ declare t text; begin
  foreach t in array array['kursus_drive', 'kursus_tinjau', 'kursus_jurnal_pesan', 'simulasi'] loop
    execute format('alter table situs.%I enable row level security', t);
    execute format('revoke all on situs.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ approval
create or replace function situs.perlu_tinjau(k text) returns boolean language sql stable set search_path = '' as $$
  select not situs.pengelola_situs() and coalesce((select d.tinjau from situs.kursus_drive d where d.kursus = k), true)
$$;
create or replace function situs.semua_pengelola() returns uuid[] language sql stable set search_path = '' as $$ select array(select p.id from situs.pengelola p) $$;
-- The rule stands on the tables, so that no function and no older page goes around it. Work in the SQL
-- editor has no member behind it and is not held up.
create or replace function situs.jaga_tinjau() returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null or not situs.perlu_tinjau(new.kursus) then return new; end if;
  if tg_table_name = 'kursus_materi' then
    -- a set of problems from the problem bank is public anyway
    if new.tautan not like 'soal:%' then raise exception 'perlu persetujuan'; end if;
  elsif new.tampil and new.menit > 0 and not (tg_op = 'UPDATE' and old.tampil and old.menit > 0)
    and not exists (select 1 from situs.kursus_tinjau x where x.tugas = new.no and x.status = 'setuju') then raise exception 'perlu persetujuan'; end if;
  return new;
end $$;
drop trigger if exists jaga_tinjau on situs.kursus_materi;
create trigger jaga_tinjau before insert on situs.kursus_materi for each row execute function situs.jaga_tinjau();
drop trigger if exists jaga_tinjau on situs.kursus_tugas;
create trigger jaga_tinjau before insert or update of tampil, menit on situs.kursus_tugas for each row execute function situs.jaga_tinjau();

create or replace function situs.tinjau_json(x situs.kursus_tinjau) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('no', x.no, 'kursus', x.kursus, 'nama', c.nama, 'jenis', x.jenis, 'sesi', x.sesi, 'sesiJudul', s.judul, 'sesiMulai', situs.ms(s.mulai),
    'judul', case when x.tugas is null then x.judul else t.judul end, 'tautan', x.tautan, 'tugas', x.tugas, 'menit', t.menit, 'soal', (select count(*) from situs.kursus_butir b where b.tugas = x.tugas),
    'status', x.status, 'catatan', x.catatan, 'oleh', situs.nama_anggota(x.oleh), 'dibuat', situs.ms(x.dibuat), 'ditinjau', situs.ms(x.ditinjau))
  from situs.kursus c left join situs.kursus_sesi s on s.no = x.sesi left join situs.kursus_tugas t on t.no = x.tugas where c.slug = x.kursus
$$;

-- ------------------------------------------------------------------ one class
-- the additions to kursus_ruang; a pupil gets the folder and nothing about approvals
create or replace function public.kursus_alat(kode text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); r text := situs.peran_kursus(kode); d situs.kursus_drive; j jsonb;
begin
  if r is null then raise exception 'bukan anggota kelas'; end if;
  select * into d from situs.kursus_drive x where x.kursus = kode;
  j := jsonb_build_object('folder', coalesce(d.folder, ''), 'catatan', coalesce(d.catatan, ''));
  if r = 'murid' then return j; end if;
  return j || jsonb_build_object('tinjau', coalesce(d.tinjau, true), 'langsung', not situs.perlu_tinjau(kode),
    'usulan', (select coalesce(jsonb_agg(situs.tinjau_json(x) order by x.no desc), '[]'::jsonb) from situs.kursus_tinjau x
      where x.kursus = kode and (x.status <> 'setuju' or x.jenis = 'simulasi') and (r <> 'ganti' or x.oleh = u)),
    'pesan', (select coalesce(jsonb_object_agg(y.sesi, y.n), '{}'::jsonb) from (select p.sesi, count(*) n from situs.kursus_jurnal_pesan p join situs.kursus_sesi s on s.no = p.sesi
      where s.kursus = kode and (r <> 'ganti' or (s.ganti and s.pengajar = u)) group by p.sesi) y));
end $$;
-- p: { folder?, catatan?, tinjau? (managers only) }
create or replace function public.kursus_drive_simpan(kode text, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_guru(kode); f text := situs.tautan(p ->> 'folder');
begin
  if f <> '' and f !~* '^https://(drive|docs)\.google\.com/' then raise exception 'drive'; end if;
  if not exists (select 1 from situs.kursus c where c.slug = kode) then raise exception 'tidak ada'; end if;
  insert into situs.kursus_drive as d (kursus, folder, catatan, tinjau, oleh) values (kode, f, situs.teks(p ->> 'catatan', 600), case when situs.pengelola_situs() then coalesce((p ->> 'tinjau')::boolean, true) else true end, u)
  on conflict (kursus) do update set folder = case when p ? 'folder' then excluded.folder else d.folder end, catatan = case when p ? 'catatan' then excluded.catatan else d.catatan end,
    tinjau = case when p ? 'tinjau' and situs.pengelola_situs() then excluded.tinjau else d.tinjau end, oleh = u, diubah = now();
end $$;

-- ------------------------------------------------------------------ proposals
-- p: { no? (a proposal that came back), sesi?, judul, tautan }. Gives 'terbit' or 'menunggu'.
create or replace function public.kursus_materi_usul(kode text, p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); s bigint := (p ->> 'sesi')::bigint; n bigint := (p ->> 'no')::bigint; t text := situs.tautan(p ->> 'tautan'); j text := situs.rapi(p ->> 'judul', 160); x situs.kursus_tinjau;
begin
  if s is not null then
    if (situs.wajib_sesi(s)).kursus <> kode then raise exception 'tidak ada'; end if;
  else perform situs.wajib_guru(kode); end if;
  if j = '' then raise exception 'judul'; end if;
  if t = '' then raise exception 'materi'; end if;
  if n is not null then
    select * into x from situs.kursus_tinjau y where y.no = n and y.kursus = kode and y.jenis = 'materi' and y.status <> 'setuju' and (y.oleh = u or situs.peran_kursus(kode) in ('kelola', 'guru')) for update;
    if not found then raise exception 'tidak ada'; end if;
  end if;
  if not situs.perlu_tinjau(kode) then
    perform public.kursus_materi_simpan(kode, jsonb_build_object('judul', j, 'tautan', t) || case when s is null then '{}'::jsonb else jsonb_build_object('sesi', s) end);
    delete from situs.kursus_tinjau y where y.no = n;
    return 'terbit';
  end if;
  if n is not null then update situs.kursus_tinjau y set sesi = s, judul = j, tautan = t, status = 'menunggu', dibuat = now(), ditinjau = null, peninjau = null where y.no = n;
  else
    if (select count(*) from situs.kursus_tinjau y where y.kursus = kode and y.status <> 'setuju') >= 100 then raise exception 'maksimal'; end if;
    insert into situs.kursus_tinjau (kursus, jenis, sesi, judul, tautan, oleh) values (kode, 'materi', s, j, t, u);
  end if;
  perform situs.kabari(situs.semua_pengelola(), 'tinjau', 'Materi menunggu persetujuan: ' || j, (select c.nama from situs.kursus c where c.slug = kode), 'ruang.html?k=' || kode || '#materi');
  return 'menunggu';
end $$;
create or replace function public.kursus_simulasi_usul(nomor bigint) returns text language plpgsql security definer set search_path = '' as $$
declare t situs.kursus_tugas := situs.wajib_tugas(nomor); u uuid := auth.uid();
begin
  if not situs.perlu_tinjau(t.kursus) then return 'terbit'; end if;
  if not exists (select 1 from situs.kursus_butir b where b.tugas = t.no) then raise exception 'soal belum lengkap'; end if;
  insert into situs.kursus_tinjau as x (kursus, jenis, tugas, oleh) values (t.kursus, 'simulasi', t.no, u)
  on conflict (tugas) do update set status = 'menunggu', oleh = u, dibuat = now(), ditinjau = null, peninjau = null where x.status = 'revisi';
  if found then perform situs.kabari(situs.semua_pengelola(), 'tinjau', 'Simulasi menunggu persetujuan: ' || t.judul, (select c.nama from situs.kursus c where c.slug = t.kursus), 'ruang.html?k=' || t.kursus || '#tugas'); end if;
  return (select x.status from situs.kursus_tinjau x where x.tugas = t.no);
end $$;
-- takes back a proposal that is not approved
create or replace function public.kursus_tinjau_batal(nomor bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  delete from situs.kursus_tinjau x where x.no = nomor and x.status <> 'setuju' and (x.oleh = u or coalesce(situs.peran_kursus(x.kursus), '') in ('kelola', 'guru'));
  if not found then raise exception 'tidak ada'; end if;
end $$;
-- for managers. saring: '' = everything of the last half year, or a status
create or replace function public.kursus_tinjau_daftar(saring text default 'menunggu') returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  return (select coalesce(jsonb_agg(situs.tinjau_json(x) order by x.dibuat), '[]'::jsonb) from situs.kursus_tinjau x where (saring = '' and x.dibuat > now() - interval '183 days') or x.status = saring);
end $$;
-- the manager decides; sending something back needs a message for the tutor
create or replace function public.kursus_tinjau_putus(nomor bigint, setuju boolean, pesan text default '') returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_pengelola(); x situs.kursus_tinjau; c text := situs.teks(pesan, 1000); j text;
begin
  select * into x from situs.kursus_tinjau y where y.no = nomor for update;
  if not found then raise exception 'tidak ada'; end if;
  if x.status = 'setuju' then raise exception 'sudah disetujui'; end if;
  if not setuju and c = '' then raise exception 'alasan'; end if;
  update situs.kursus_tinjau y set status = case when setuju then 'setuju' else 'revisi' end, catatan = c, peninjau = u, ditinjau = now() where y.no = nomor;
  if setuju and x.jenis = 'materi' then insert into situs.kursus_materi (kursus, sesi, judul, tautan, oleh, dibuat) values (x.kursus, x.sesi, x.judul, x.tautan, x.oleh, x.dibuat); end if; -- a slow approval does not make the tutor late
  j := coalesce(nullif(x.judul, ''), (select t.judul from situs.kursus_tugas t where t.no = x.tugas));
  perform situs.kabari(array[x.oleh], 'tinjau', case when setuju then 'Disetujui: ' else 'Perlu diperbaiki: ' end || j, c, 'ruang.html?k=' || x.kursus || case x.jenis when 'materi' then '#materi' else '#tugas' end);
end $$;

-- ------------------------------------------------------------------ messages about a logbook
create or replace function public.kursus_jurnal_pesan(nomor bigint) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s situs.kursus_sesi := situs.wajib_sesi(nomor);
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('no', p.no, 'oleh', situs.nama_anggota(p.oleh), 'pengelola', p.pengelola, 'saya', p.oleh is not distinct from auth.uid(), 'isi', p.isi, 'dibuat', situs.ms(p.dibuat)) order by p.no), '[]'::jsonb)
    from situs.kursus_jurnal_pesan p where p.sesi = s.no);
end $$;
create or replace function public.kursus_jurnal_balas(nomor bigint, isi text) returns void language plpgsql security definer set search_path = '' as $$
declare s situs.kursus_sesi := situs.wajib_sesi(nomor); t text := situs.teks(isi, 2000); a boolean := situs.pengelola_situs(); n text;
begin
  if t = '' then raise exception 'isi'; end if;
  if (select count(*) from situs.kursus_jurnal_pesan p where p.sesi = s.no) >= 200 then raise exception 'maksimal'; end if;
  insert into situs.kursus_jurnal_pesan (sesi, oleh, pengelola, isi) values (s.no, auth.uid(), a, t);
  select c.nama || ', ' || situs.waktu_teks(s.mulai) into n from situs.kursus c where c.slug = s.kursus;
  perform situs.kabari(case when a then case when s.pengajar is not null then array[s.pengajar] else situs.semua_guru(s.kursus) end
    else array(select distinct p.oleh from situs.kursus_jurnal_pesan p where p.sesi = s.no and p.pengelola) end, 'jurnal', 'Pesan tentang jurnal ' || n, t, 'ruang.html?k=' || s.kursus || '#sesi-' || s.no);
end $$;

-- ------------------------------------------------------------------ the figures of a tutor
-- bulan: the last six months. The rating is an average over all sessions, and only from five ratings
-- of three pupils on, so that no tutor can tell who gave what.
create or replace function public.kursus_kinerja() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya(); b date := date_trunc('month', situs.hari_ini())::date;
begin
  if not situs.pengajar_aktif(u) then raise exception 'bukan pengajar'; end if;
  return jsonb_build_object(
    'bulan', (select jsonb_agg(jsonb_build_object('bulan', to_char(m, 'YYYY-MM'), 'sesi', r.n, 'menit', r.menit, 'honor', r.honor, 'dibayar', r.bayar) order by m)
      from generate_series(b - interval '5 months', b, interval '1 month') m cross join lateral (
        select count(*) n, coalesce(sum(s.menit), 0) menit, coalesce(sum(s.honor), 0) honor, coalesce(sum(s.honor) filter (where s.dibayar is not null), 0) bayar
        from situs.kursus_sesi s where s.pengajar = u and s.status = 'selesai' and date_trunc('month', s.mulai at time zone 'Asia/Jakarta') = m) r),
    'total', (select jsonb_build_object('sesi', count(*), 'menit', coalesce(sum(s.menit), 0)) from situs.kursus_sesi s where s.pengajar = u and s.status = 'selesai'),
    -- a logbook is on time when it was written within a day after the session
    'jurnal', (select jsonb_build_object('tepat', count(*) filter (where s.diisi <= s.mulai + make_interval(mins => s.menit) + interval '24 hours'), 'dari', count(*))
      from situs.kursus_sesi s where s.pengajar = u and s.status = 'selesai' and s.mulai > now() - interval '92 days'),
    'murid', (select count(distinct m.id) from situs.kursus_murid m join situs.kursus_pengajar k on k.kursus = m.kursus and k.id = u where situs.murid_aktif(m.kursus, m.id)),
    'umpan', (select case when count(*) >= 5 and count(distinct f.id) >= 3 then jsonb_build_object('rata', round(avg(f.nilai), 1), 'dari', count(*)) end
      from situs.kursus_umpan f join situs.kursus_sesi s on s.no = f.sesi where s.pengajar = u));
end $$;

-- ------------------------------------------------------------------ the simulation page
-- p: { id, waktu, ... }; the browser decides what is in it, the size is limited
create or replace function public.simulasi_simpan(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if jsonb_typeof(p) is distinct from 'object' or pg_column_size(p) > 24000 or length(p::text) > 60000 then raise exception 'terlalu besar'; end if;
  insert into situs.simulasi as x (id, orang, waktu, isi) values ((p ->> 'id')::uuid, u, least(now(), coalesce(situs.dari_ms(p ->> 'waktu'), now())), p) on conflict (orang, id) do update set isi = excluded.isi;
  delete from situs.simulasi x where x.orang = u and x.id in (select y.id from situs.simulasi y where y.orang = u order by y.waktu desc offset 200);
end $$;
create or replace function public.simulasi_saya() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return (select coalesce(jsonb_agg(x.isi order by x.waktu desc), '[]'::jsonb) from situs.simulasi x where x.orang = u);
end $$;
create or replace function public.simulasi_hapus(siapa uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  delete from situs.simulasi x where x.orang = u and x.id = siapa;
end $$;

-- ------------------------------------------------------------------ who may call what
do $$ declare f record; begin
  for f in select p.oid::regprocedure as fn, n.nspname as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'situs' and p.proname in ('perlu_tinjau', 'semua_pengelola', 'jaga_tinjau', 'tinjau_json'))
      or (n.nspname = 'public' and (p.proname like 'simulasi\_%' or p.proname in ('kursus_alat', 'kursus_drive_simpan', 'kursus_materi_usul', 'kursus_simulasi_usul', 'kursus_tinjau_batal', 'kursus_tinjau_daftar', 'kursus_tinjau_putus', 'kursus_jurnal_pesan', 'kursus_jurnal_balas', 'kursus_kinerja')))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.fn);
    if f.s = 'public' then execute format('grant execute on function %s to authenticated', f.fn); end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
