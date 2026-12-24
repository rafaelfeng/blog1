-- The console of the managers (konsol.html, docs/konsol.md): are sessions started, materials shared and
-- logbooks filled in on time; review of logbooks; figures of the whole site; who changed what.
--
-- How to use: run supabase/skema.sql and supabase/kursus.sql first, then this whole file in the SQL
-- Editor. Running it again is safe, and so is running the other files again later.
-- Test of the access rules on an empty local Postgres: supabase/uji-konsol.sql.
--
-- Files are kept in Google Drive: this file only stores and counts links.
-- As everywhere, the browser reads no table. The functions kelola_konsol_* are for managers only
-- (situs.wajib_pengelola); kursus_masuk and kursus_pantau are for the tutor of the session.

do $$ begin
  if to_regprocedure('situs.wajib_sesi(bigint)') is null then raise exception 'Jalankan supabase/skema.sql dan supabase/kursus.sql dulu, lalu berkas ini.'; end if;
end $$;

-- ------------------------------------------------------------------ tables
-- a tutor started a session. dicatat: the manager who wrote the time by hand
create table if not exists situs.kursus_masuk (
  sesi bigint primary key references situs.kursus_sesi (no) on delete cascade,
  id uuid references situs.anggota (id) on delete set null, waktu timestamptz not null default now(),
  dicatat uuid references situs.anggota (id) on delete set null
);
-- what a manager says about a logbook. diperbarui: the tutor changed it after that
create table if not exists situs.konsol_tinjau (
  sesi bigint primary key references situs.kursus_sesi (no) on delete cascade,
  status text not null check (status in ('disetujui', 'perbaiki', 'diperbarui')), catatan text not null default '',
  oleh uuid references situs.anggota (id) on delete set null, waktu timestamptz not null default now()
);
create table if not exists situs.kursus_ingat (
  no bigint generated always as identity primary key,
  sesi bigint not null references situs.kursus_sesi (no) on delete cascade, hal text[] not null, waktu timestamptz not null default now()
);
create index if not exists kursus_ingat_sesi on situs.kursus_ingat (sesi);
-- what managers changed; kept for 400 days
create table if not exists situs.konsol_jejak (
  no bigint generated always as identity primary key, waktu timestamptz not null default now(),
  oleh uuid references situs.anggota (id) on delete set null,
  tabel text not null, aksi text not null check (aksi in ('buat', 'ubah', 'hapus')),
  orang text not null default '', hal text not null default '', kelas text not null default '', ubah jsonb not null default '{}'::jsonb
);
create index if not exists konsol_jejak_waktu on situs.konsol_jejak (waktu);
-- who shared a material, and when a recording was linked. Rows from before this file: not known / the day of the logbook
alter table situs.kursus_materi add column if not exists oleh uuid default auth.uid() references situs.anggota (id) on delete set null;
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'situs' and table_name = 'kursus_sesi' and column_name = 'direkam') then
    alter table situs.kursus_sesi add column direkam timestamptz;
    update situs.kursus_sesi set direkam = diisi where rekaman <> '';
  end if;
end $$;

do $$ declare t text; begin
  foreach t in array array['kursus_masuk', 'konsol_tinjau', 'kursus_ingat', 'konsol_jejak'] loop
    execute format('alter table situs.%I enable row level security', t);
    execute format('revoke all on situs.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ the rules of "on time"
-- masuk: minutes after the start. materi: hours before the start. jurnal, rekaman: hours after the end.
-- sejak: sessions from before this file was run are not blamed for a start that nobody could press.
insert into situs.pengaturan (kunci, nilai) values ('konsol', jsonb_build_object('masuk', 5, 'materi', 0, 'jurnal', 24, 'rekaman', 48, 'wajib_materi', true, 'wajib_rekaman', true, 'sejak', situs.ms(now()))) on conflict (kunci) do nothing;
create or replace function situs.aturan_konsol() returns jsonb language sql stable set search_path = '' as $$ select p.nilai from situs.pengaturan p where p.kunci = 'konsol' $$;
create or replace function situs.di_drive(t text) returns boolean language sql immutable set search_path = '' as $$ select t ~* '^https://(drive|docs)\.google\.com/' $$;
create or replace function situs.bulan_wib(t timestamptz) returns text language sql stable set search_path = '' as $$ select to_char(t at time zone 'Asia/Jakarta', 'YYYY-MM') $$;
-- who has to teach a session: who stands in, who taught it, else the tutors of the class
create or replace function situs.guru_sesi(s situs.kursus_sesi) returns uuid[] language sql stable set search_path = '' as $$
  select case when s.pengajar is not null then array[s.pengajar] else array(select g.id from situs.kursus_pengajar g where g.kursus = s.kursus order by g.id) end
$$;
-- Material that waits for a yes (supabase/alat-kursus.sql) was handed in too: a slow manager must not
-- make a tutor late. That file may be missing, so its table is only looked at when it is there.
create or replace function situs.materi_tunggu(nomor bigint) returns jsonb language plpgsql stable set search_path = '' as $$
declare j jsonb;
begin
  if to_regclass('situs.kursus_tinjau') is not null then
    execute 'select jsonb_build_object(''jumlah'', count(*), ''pertama'', min(t.dibuat)) from situs.kursus_tinjau t where t.sesi = $1 and t.jenis = ''materi'' and t.status = ''menunggu''' into j using nomor;
  end if;
  return coalesce(j, '{"jumlah": 0}');
end $$;
create or replace function situs.pantau_json(s situs.kursus_sesi) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('no', s.no, 'kursus', s.kursus, 'nama', c.nama, 'judul', s.judul, 'mulai', situs.ms(s.mulai), 'menit', s.menit, 'status', s.status, 'alasan', s.alasan, 'ganti', s.ganti,
    'masuk', (select situs.ms(m.waktu) from situs.kursus_masuk m where m.sesi = s.no), 'dicatat', (select m.dicatat is not null from situs.kursus_masuk m where m.sesi = s.no),
    'materi', (select jsonb_build_object('jumlah', count(x.no), 'pertama', situs.ms(least(min(x.dibuat), (t ->> 'pertama')::timestamptz)), 'drive', count(*) filter (where situs.di_drive(x.tautan)), 'tunggu', (t ->> 'jumlah')::int)
      from situs.materi_tunggu(s.no) t left join situs.kursus_materi x on x.sesi = s.no group by t),
    'diisi', situs.ms(s.diisi), 'rekaman', s.rekaman, 'direkam', situs.ms(s.direkam),
    'tinjau', (select jsonb_build_object('status', t.status, 'catatan', t.catatan, 'waktu', situs.ms(t.waktu)) from situs.konsol_tinjau t where t.sesi = s.no))
  from situs.kursus c where c.slug = s.kursus
$$;

-- ------------------------------------------------------------------ the tutor
-- "start the session": from half an hour before until the end. The first one counts.
create or replace function public.kursus_masuk(nomor bigint) returns bigint language plpgsql security definer set search_path = '' as $$
declare s situs.kursus_sesi := situs.wajib_sesi(nomor); u uuid := auth.uid();
begin
  if not situs.pengajar_aktif(u) or not u = any (situs.guru_sesi(s)) then raise exception 'bukan pengajar'; end if;
  if s.status = 'batal' then raise exception 'batal'; end if;
  if now() < s.mulai - interval '30 minutes' then raise exception 'belum mulai'; end if;
  if now() > s.mulai + make_interval(mins => s.menit) then raise exception 'tutup'; end if;
  insert into situs.kursus_masuk (sesi, id) values (s.no, u) on conflict (sesi) do nothing;
  return (select situs.ms(m.waktu) from situs.kursus_masuk m where m.sesi = s.no);
end $$;
-- the own sessions of the last three weeks and the next day, with what is still missing
create or replace function public.kursus_pantau() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  if not situs.pengajar_aktif(u) then raise exception 'bukan pengajar'; end if;
  return jsonb_build_object('aturan', situs.aturan_konsol(), 'sesi', (select coalesce(jsonb_agg(situs.pantau_json(s) order by s.mulai), '[]'::jsonb) from situs.kursus_sesi s
    where s.mulai between now() - interval '21 days' and now() + interval '1 day' and s.status <> 'batal' and u = any (situs.guru_sesi(s))));
end $$;

-- ------------------------------------------------------------------ triggers
-- a logbook that is changed after it was looked at has to be looked at again
create or replace function situs.jurnal_berubah() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.rekaman <> old.rekaman then new.direkam := case when new.rekaman = '' then null when old.rekaman = '' then now() else coalesce(old.direkam, now()) end; end if;
  if old.status = 'selesai' and (new.ringkas, new.pr, new.rekaman, new.judul) is distinct from (old.ringkas, old.pr, old.rekaman, old.judul) and not situs.pengelola_situs() then
    update situs.konsol_tinjau t set status = 'diperbarui', waktu = now() where t.sesi = new.no;
  end if;
  return new;
end $$;
drop trigger if exists jurnal_berubah on situs.kursus_sesi;
create trigger jurnal_berubah before update on situs.kursus_sesi for each row execute function situs.jurnal_berubah();

-- The record of what managers do. Arguments: the columns that are worth a line. It never stops the
-- change itself, and changes that follow from another one (cascades) are not written down.
create or replace function situs.jejak() returns trigger language plpgsql set search_path = '' as $$
declare r jsonb; l jsonb; x jsonb := '{}'; c text; k text; s situs.kursus_sesi; n bigint;
begin
  if pg_trigger_depth() > 1 or not situs.pengelola_situs() then return null; end if;
  begin
    r := to_jsonb(case when tg_op = 'DELETE' then old else new end);
    if tg_table_name = 'pengaturan' and r ->> 'kunci' <> 'konsol' then return null; end if;
    if tg_op = 'UPDATE' then l := to_jsonb(old); end if;
    foreach c in array tg_argv loop
      if tg_op <> 'UPDATE' then x := x || jsonb_build_object(c, r -> c);
      elsif r -> c is distinct from l -> c then x := x || jsonb_build_object(c, jsonb_build_array(l -> c, r -> c)); end if;
    end loop;
    if tg_op = 'UPDATE' and x = '{}' then return null; end if;
    if r ? 'sesi' then select * into s from situs.kursus_sesi y where y.no = (r ->> 'sesi')::bigint; elsif tg_table_name = 'kursus_sesi' then s := case when tg_op = 'DELETE' then old else new end; end if;
    k := coalesce(r ->> 'kursus', s.kursus);
    insert into situs.konsol_jejak (oleh, tabel, aksi, orang, hal, kelas, ubah) values (auth.uid(), tg_table_name, case tg_op when 'INSERT' then 'buat' when 'UPDATE' then 'ubah' else 'hapus' end,
      coalesce(case when r ->> 'id' ~ '^[0-9a-f-]{36}$' then situs.nama_anggota((r ->> 'id')::uuid) when tg_table_name = 'kursus_sesi' then situs.nama_anggota((r ->> 'pengajar')::uuid) end, ''),
      left(coalesce(nullif(r ->> 'nama', ''), nullif(r ->> 'judul', ''), case when s.no is not null then coalesce(nullif(s.judul, ''), 'sesi ' || situs.waktu_teks(s.mulai)) end, r ->> 'buku', r ->> 'soal', ''), 200),
      coalesce((select y.nama from situs.kursus y where y.slug = k), ''), x) returning no into n;
    if n % 200 = 0 then delete from situs.konsol_jejak j where j.waktu < now() - interval '400 days'; end if;
  exception when others then raise warning 'jejak: %', sqlerrm; end;
  return null;
end $$;
do $$ declare t text; x text[]; begin
  foreach x slice 1 in array array[
    ['kursus', 'nama,status,harga,honor,kuota,mulai,selesai,tampil'], ['kursus_murid', 'status,sampai'], ['pengajar', 'status'], ['kursus_tagihan', 'jumlah,status,tenggat'],
    ['kursus_sesi', 'status,mulai,pengajar,dibayar'], ['konsol_tinjau', 'status,catatan'], ['kursus_ingat', 'hal'], ['kursus_masuk', 'waktu'], ['keanggotaan', 'kelas,sampai'], ['pesanan', 'status'],
    ['kontes', 'terbit,rilis,arsip,mulai,selesai'], ['lembaga', 'status,paket,sampai'], ['blokir', 'alasan,sampai'], ['laporan_soal', 'status'], ['komentar', 'status'], ['pengaturan', 'nilai']] loop
    t := x[1];
    if to_regclass('situs.' || t) is null then continue; end if;
    execute format('drop trigger if exists jejak on situs.%I', t);
    execute format('create trigger jejak after insert or update or delete on situs.%I for each row execute function situs.jejak(%s)', t, (select string_agg(quote_literal(c), ', ') from unnest(string_to_array(x[2], ',')) c));
  end loop;
end $$;

-- ------------------------------------------------------------------ the console
-- what waits, and the figures of today
create or replace function public.kelola_konsol() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare b text := situs.bulan_wib(now()); lapor bigint := 0; tegur bigint := 0; setuju bigint := 0;
begin
  perform situs.wajib_pengelola();
  if to_regclass('situs.laporan_soal') is not null then
    lapor := (select count(*) from situs.laporan_soal l where l.status = 'baru');
    tegur := (select count(distinct k.no) from situs.komentar k join situs.komentar_lapor l on l.komentar = k.no where k.status <> 'hapus' and not k.aman);
  end if;
  if to_regclass('situs.kursus_tinjau') is not null then execute 'select count(*) from situs.kursus_tinjau t where t.status = ''menunggu''' into setuju; end if;
  return jsonb_build_object('versi', 1, 'sekarang', situs.ms(now()), 'aturan', situs.aturan_konsol(),
    'antre', jsonb_build_object(
      'pesanan', (select count(*) from situs.pesanan p where p.status = 'menunggu'), 'daftar', (select count(*) from situs.kursus_murid m where m.status = 'menunggu'),
      'bukti', (select count(*) from situs.kursus_tagihan t where t.status = 'diperiksa'), 'lamaran', (select count(*) from situs.pengajar g where g.status = 'menunggu'),
      'tiket', (select count(*) from situs.kursus_tiket t where t.status = 'baru'), 'sewa', (select count(*) from situs.lembaga l where l.status = 'menunggu'),
      'tanya', (select count(*) from situs.tanya t where t.dijawab is null and t.jawaban is null), 'laporan', lapor, 'komentar', tegur, 'setuju', setuju,
      'jurnal', (select count(*) from situs.kursus_sesi s left join situs.konsol_tinjau t on t.sesi = s.no where s.status = 'selesai' and s.diisi > now() - interval '60 days' and (t.sesi is null or t.status = 'diperbarui'))),
    'angka', jsonb_build_object(
      'anggota', (select count(*) from situs.anggota), 'anggota_baru', (select count(*) from situs.anggota a where a.dibuat > now() - interval '30 days'),
      'murid', (select count(distinct m.id) from situs.kursus_murid m where situs.murid_aktif(m.kursus, m.id) and exists (select 1 from situs.kursus c where c.slug = m.kursus and c.status <> 'selesai')),
      'kelas', (select count(*) from situs.kursus c where c.status in ('buka', 'jalan')), 'pengajar', (select count(*) from situs.pengajar g where g.status = 'aktif'),
      'masuk', (select coalesce(sum(t.jumlah), 0) from situs.kursus_tagihan t where t.status = 'lunas' and situs.bulan_wib(t.lunas) = b) + (select coalesce(sum(p.harga), 0) from situs.pesanan p where p.status = 'aktif' and situs.bulan_wib(p.diproses) = b),
      'piutang', (select coalesce(sum(t.jumlah), 0) from situs.kursus_tagihan t where t.status in ('belum', 'diperiksa')),
      'honor', (select coalesce(sum(s.honor), 0) from situs.kursus_sesi s where s.status = 'selesai' and s.dibayar is null)),
    'pengelola', (select coalesce(jsonb_agg(a.nama order by a.nama), '[]'::jsonb) from situs.pengelola p join situs.anggota a on a.id = p.id));
end $$;

-- every session of these days (WIB) with what the tutor did and when
create or replace function public.kelola_konsol_tepat(dari date, hingga date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  if dari is null or hingga is null or hingga < dari or hingga - dari > 400 then raise exception 'waktu'; end if;
  return (select coalesce(jsonb_agg(situs.pantau_json(s) || jsonb_build_object(
      'guru', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nama', a.nama, 'wa', a.wa) order by a.nama), '[]'::jsonb) from situs.anggota a where a.id = any (situs.guru_sesi(s))),
      'murid', (select count(*) from situs.kursus_murid m where m.kursus = s.kursus and m.status = 'aktif'),
      'hadir', (select count(*) from situs.kursus_hadir h where h.sesi = s.no and h.status = 'hadir'), 'dicek', (select count(*) from situs.kursus_hadir h where h.sesi = s.no),
      'nilai', (select round(avg(f.nilai), 2) from situs.kursus_umpan f where f.sesi = s.no),
      'ingat', (select situs.ms(max(i.waktu)) from situs.kursus_ingat i where i.sesi = s.no)) order by s.mulai desc, s.no), '[]'::jsonb)
    from situs.kursus_sesi s join situs.kursus c on c.slug = s.kursus
    where s.mulai >= dari::timestamp at time zone 'Asia/Jakarta' and s.mulai < (hingga + 1)::timestamp at time zone 'Asia/Jakarta' and (c.status <> 'draf' or s.status = 'selesai'));
end $$;

-- the logbooks of these days, with attendance and the notes about pupils
create or replace function public.kelola_konsol_jurnal(dari date, hingga date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  if dari is null or hingga is null or hingga < dari or hingga - dari > 400 then raise exception 'waktu'; end if;
  return (select coalesce(jsonb_agg(situs.pantau_json(s) || jsonb_build_object('ringkas', s.ringkas, 'pr', s.pr, 'honor', s.honor, 'bab', (select b.judul from situs.kursus_bab b where b.no = s.bab),
      'guru', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'nama', a.nama, 'wa', a.wa)), '[]'::jsonb) from situs.anggota a where a.id = any (situs.guru_sesi(s))),
      'daftar', (select coalesce(jsonb_agg(jsonb_build_object('nama', situs.nama_anggota(h.id), 'status', h.status, 'catatan', h.catatan) order by situs.nama_anggota(h.id)), '[]'::jsonb) from situs.kursus_hadir h where h.sesi = s.no)) order by s.mulai desc), '[]'::jsonb)
    from (select * from situs.kursus_sesi y where y.status = 'selesai' and y.mulai >= dari::timestamp at time zone 'Asia/Jakarta' and y.mulai < (hingga + 1)::timestamp at time zone 'Asia/Jakarta' order by y.mulai desc limit 500) z join situs.kursus_sesi s on s.no = z.no);
end $$;
-- the verdict on a logbook: { status: 'disetujui' | 'perbaiki' | '' (take it back), catatan }
create or replace function public.kelola_konsol_tinjau(nomor bigint, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_pengelola(); s situs.kursus_sesi; v text := coalesce(p ->> 'status', ''); c text := situs.teks(p ->> 'catatan', 1000);
begin
  select * into s from situs.kursus_sesi x where x.no = nomor;
  if not found or s.status <> 'selesai' then raise exception 'tidak ada'; end if;
  if v = '' then delete from situs.konsol_tinjau t where t.sesi = nomor; return; end if;
  if v not in ('disetujui', 'perbaiki') then raise exception 'tidak ada'; end if;
  if v = 'perbaiki' and c = '' then raise exception 'isi'; end if;
  insert into situs.konsol_tinjau (sesi, status, catatan, oleh) values (nomor, v, c, u)
  on conflict (sesi) do update set status = excluded.status, catatan = excluded.catatan, oleh = excluded.oleh, waktu = now();
  if v = 'perbaiki' or c <> '' then
    perform situs.kabari(situs.guru_sesi(s), 'jurnal', case when v = 'perbaiki' then 'Jurnal perlu dilengkapi: ' else 'Jurnal disetujui: ' end || coalesce(nullif(s.judul, ''), situs.waktu_teks(s.mulai)), c, 'ruang.html?k=' || s.kursus || '#sesi-' || s.no);
  end if;
end $$;
-- approves several at once; those that were sent back and not changed yet stay as they are
create or replace function public.kelola_konsol_setujui(p jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_pengelola(); n integer;
begin
  insert into situs.konsol_tinjau (sesi, status, oleh) select s.no, 'disetujui', u from situs.kursus_sesi s where s.status = 'selesai' and p @> to_jsonb(s.no)
  on conflict (sesi) do update set status = 'disetujui', oleh = excluded.oleh, waktu = now() where konsol_tinjau.status = 'diperbarui';
  get diagnostics n = row_count;
  return n;
end $$;
-- a notice to the tutors of a session about what is missing: ["materi", "jurnal", "rekaman"]
create or replace function public.kelola_konsol_ingatkan(nomor bigint, p jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare s situs.kursus_sesi; h text[];
begin
  perform situs.wajib_pengelola();
  select * into s from situs.kursus_sesi x where x.no = nomor;
  if not found or s.status = 'batal' then raise exception 'tidak ada'; end if;
  h := array(select x from unnest(array['materi', 'jurnal', 'rekaman']) x where p ? x);
  if cardinality(h) = 0 then raise exception 'tidak ada'; end if;
  if exists (select 1 from situs.kursus_ingat i where i.sesi = nomor and i.waktu > now() - interval '6 hours') then raise exception 'baru saja diingatkan'; end if;
  if cardinality(situs.guru_sesi(s)) = 0 then raise exception 'tanpa pengajar'; end if;
  insert into situs.kursus_ingat (sesi, hal) values (nomor, h);
  perform situs.kabari(situs.guru_sesi(s), 'jurnal', 'Mohon lengkapi ' || array_to_string(h, ', ') || ': ' || coalesce(nullif(s.judul, ''), 'sesi ' || situs.waktu_teks(s.mulai)), (select c.nama from situs.kursus c where c.slug = s.kursus) || ', ' || situs.waktu_teks(s.mulai), 'ruang.html?k=' || s.kursus || '#sesi-' || s.no);
  return cardinality(situs.guru_sesi(s));
end $$;
-- the start of a session written by hand, for a tutor who forgot to press; null takes it away
create or replace function public.kelola_konsol_masuk(nomor bigint, waktu bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_pengelola(); s situs.kursus_sesi; w timestamptz := situs.dari_ms(kelola_konsol_masuk.waktu::text);
begin
  select * into s from situs.kursus_sesi x where x.no = nomor;
  if not found or s.status = 'batal' then raise exception 'tidak ada'; end if;
  if w is null then delete from situs.kursus_masuk m where m.sesi = nomor; return; end if;
  if w > now() or w < s.mulai - interval '3 hours' or w > s.mulai + make_interval(mins => s.menit) then raise exception 'waktu'; end if;
  insert into situs.kursus_masuk as m (sesi, id, waktu, dicatat) values (nomor, (situs.guru_sesi(s))[1], w, u) on conflict (sesi) do update set waktu = excluded.waktu, dicatat = excluded.dicatat;
end $$;

-- materials that were shared in these days, and the Drive folder of each class when that table is there
create or replace function public.kelola_konsol_materi(dari date, hingga date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare f jsonb := '[]';
begin
  perform situs.wajib_pengelola();
  if dari is null or hingga is null or hingga < dari or hingga - dari > 400 then raise exception 'waktu'; end if;
  if to_regclass('situs.kursus_drive') is not null then
    execute 'select coalesce(jsonb_agg(jsonb_build_object(''kursus'', d.kursus, ''nama'', c.nama, ''folder'', d.folder, ''catatan'', d.catatan) order by c.nama), ''[]'') from situs.kursus_drive d join situs.kursus c on c.slug = d.kursus where d.folder <> ''''' into f;
  end if;
  return jsonb_build_object('folder', f, 'materi', (select coalesce(jsonb_agg(jsonb_build_object('no', m.no, 'kursus', m.kursus, 'nama', c.nama, 'judul', m.judul, 'tautan', m.tautan, 'berkas', m.berkas, 'ukuran', (select length(b.isi) from situs.kursus_berkas b where b.id = m.berkas), 'dibuat', situs.ms(m.dibuat),
      'oleh', coalesce(situs.nama_anggota(m.oleh), ''), 'sesi', m.sesi, 'topik', s.judul, 'mulai', situs.ms(s.mulai)) order by m.dibuat desc), '[]'::jsonb)
    from (select * from situs.kursus_materi y where y.dibuat >= dari::timestamp at time zone 'Asia/Jakarta' and y.dibuat < (hingga + 1)::timestamp at time zone 'Asia/Jakarta' order by y.dibuat desc limit 500) m
    join situs.kursus c on c.slug = m.kursus left join situs.kursus_sesi s on s.no = m.sesi));
end $$;

-- figures of the last n months (this one included). Each of `deret` is { "2026-12": number }
create or replace function public.kelola_konsol_statistik(bulan integer default 6) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare n integer := least(greatest(coalesce(bulan, 6), 1), 24); a timestamptz; d jsonb;
begin
  perform situs.wajib_pengelola();
  a := (date_trunc('month', now() at time zone 'Asia/Jakarta') - make_interval(months => n - 1)) at time zone 'Asia/Jakarta';
  d := jsonb_build_object(
    'anggota', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.dibuat) b, count(*) n from situs.anggota y where y.dibuat >= a group by 1) x),
    'kursus', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.lunas) b, sum(y.jumlah) n from situs.kursus_tagihan y where y.status = 'lunas' and y.lunas >= a group by 1) x),
    'buku', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.diproses) b, sum(y.harga) n from situs.pesanan y where y.status = 'aktif' and y.diproses >= a group by 1) x),
    'honor', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.mulai) b, sum(y.honor) n from situs.kursus_sesi y where y.status = 'selesai' and y.mulai >= a group by 1) x),
    'sesi', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.mulai) b, count(*) n from situs.kursus_sesi y where y.status = 'selesai' and y.mulai >= a group by 1) x),
    'batal', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.mulai) b, count(*) n from situs.kursus_sesi y where y.status = 'batal' and y.mulai >= a group by 1) x),
    'menit', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.mulai) b, sum(y.menit) n from situs.kursus_sesi y where y.status = 'selesai' and y.mulai >= a group by 1) x),
    'hadir', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.mulai) b, count(*) filter (where h.status = 'hadir') n from situs.kursus_sesi y join situs.kursus_hadir h on h.sesi = y.no where y.mulai >= a group by 1) x),
    'dicek', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.mulai) b, count(*) n from situs.kursus_sesi y join situs.kursus_hadir h on h.sesi = y.no where y.mulai >= a group by 1) x),
    'murid', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.diproses) b, count(*) n from situs.kursus_murid y where y.status in ('aktif', 'berhenti') and y.diproses >= a group by 1) x),
    'peserta', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.mulai) b, count(*) n from situs.ikut y where y.mulai >= a group by 1) x),
    'latihan', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.waktu) b, count(*) n from situs.belajar_soal y where y.selesai and y.waktu >= a group by 1) x));
  if to_regclass('situs.komentar') is not null then
    d := d || jsonb_build_object('diskusi', (select jsonb_object_agg(x.b, x.n) from (select situs.bulan_wib(y.dibuat) b, count(*) n from situs.komentar y where y.status = 'tampil' and y.dibuat >= a group by 1) x));
  end if;
  return jsonb_build_object('bulan', (select jsonb_agg(to_char(x, 'YYYY-MM') order by x) from generate_series(a at time zone 'Asia/Jakarta', now() at time zone 'Asia/Jakarta', interval '1 month') x), 'deret', d,
    'kelas', (select coalesce(jsonb_agg(jsonb_build_object('slug', c.slug, 'nama', c.nama, 'status', c.status, 'jenis', c.jenis, 'kuota', c.kuota,
        'murid', (select count(*) from situs.kursus_murid m where m.kursus = c.slug and m.status = 'aktif'),
        'selesai', (select count(*) from situs.kursus_sesi s where s.kursus = c.slug and s.status = 'selesai' and s.mulai >= a),
        'hadir', (select count(*) filter (where h.status = 'hadir') from situs.kursus_sesi s join situs.kursus_hadir h on h.sesi = s.no where s.kursus = c.slug and s.mulai >= a),
        'dicek', (select count(*) from situs.kursus_sesi s join situs.kursus_hadir h on h.sesi = s.no where s.kursus = c.slug and s.mulai >= a),
        'masuk', (select coalesce(sum(t.jumlah), 0) from situs.kursus_tagihan t where t.kursus = c.slug and t.status = 'lunas' and t.lunas >= a),
        'piutang', (select coalesce(sum(t.jumlah), 0) from situs.kursus_tagihan t where t.kursus = c.slug and t.status in ('belum', 'diperiksa')),
        'honor', (select coalesce(sum(s.honor), 0) from situs.kursus_sesi s where s.kursus = c.slug and s.status = 'selesai' and s.mulai >= a),
        'nilai', (select round(avg(f.nilai), 2) from situs.kursus_umpan f join situs.kursus_sesi s on s.no = f.sesi where s.kursus = c.slug and s.mulai >= a)) order by c.status = 'selesai', c.nama), '[]'::jsonb) from situs.kursus c where c.status <> 'draf'),
    'pengajar', (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'nama', situs.nama_anggota(g.id), 'status', g.status, 'sesi', y.n, 'menit', y.m, 'honor', y.h, 'belum', y.b,
        'nilai', (select round(avg(f.nilai), 2) from situs.kursus_umpan f join situs.kursus_sesi s on s.no = f.sesi where s.pengajar = g.id and s.mulai >= a),
        'penilai', (select count(*) from situs.kursus_umpan f join situs.kursus_sesi s on s.no = f.sesi where s.pengajar = g.id and s.mulai >= a)) order by y.n desc, situs.nama_anggota(g.id)), '[]'::jsonb)
      from situs.pengajar g cross join lateral (select count(*) n, coalesce(sum(s.menit), 0) m, coalesce(sum(s.honor), 0) h, coalesce(sum(s.honor) filter (where s.dibayar is null), 0) b from situs.kursus_sesi s where s.pengajar = g.id and s.status = 'selesai' and s.mulai >= a) y where g.status = 'aktif' or y.n > 0),
    'kontes', (select coalesce(jsonb_agg(jsonb_build_object('slug', k.slug, 'nama', k.nama, 'mulai', situs.ms(k.mulai), 'selesai', situs.ms(k.selesai), 'penyewa', (select l.nama from situs.lembaga l where l.slug = k.lembaga),
        'daftar', (select count(*) from situs.terdaftar t where t.slug = k.slug), 'ikut', (select count(*) from situs.ikut i where i.slug = k.slug), 'kumpul', (select count(*) from situs.ikut i where i.slug = k.slug and i.kumpul is not null),
        'nilai', (select round(avg(f.nilai), 2) from situs.umpan f where f.slug = k.slug)) order by k.mulai desc), '[]'::jsonb) from (select * from situs.kontes z where z.terbit and z.selesai >= a order by z.mulai desc limit 60) k),
    'jenjang', (select coalesce(jsonb_agg(jsonb_build_object('nama', x.j, 'jumlah', x.n) order by x.n desc), '[]'::jsonb) from (select case when y.peran ~ '^Siswa (SD|SMP|SMA)' then substring(y.peran from '^Siswa (SD|SMP|SMA)') when y.peran = '' then 'Belum diisi' else 'Bukan siswa' end j, count(*) n from situs.anggota y group by 1) x),
    'provinsi', (select coalesce(jsonb_agg(jsonb_build_object('nama', x.p, 'jumlah', x.n) order by x.n desc, x.p), '[]'::jsonb) from (select coalesce(nullif(y.provinsi, ''), 'Belum diisi') p, count(*) n from situs.anggota y group by 1 order by 2 desc limit 8) x));
end $$;

-- what managers changed, newest first, a hundred at a time; sebelum: the number of the last line seen
create or replace function public.kelola_konsol_jejak(sebelum bigint default null) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  return (select coalesce(jsonb_agg(jsonb_build_object('no', j.no, 'waktu', situs.ms(j.waktu), 'oleh', coalesce(situs.nama_anggota(j.oleh), 'Akun terhapus'), 'tabel', j.tabel, 'aksi', j.aksi, 'orang', j.orang, 'hal', j.hal, 'kelas', j.kelas, 'ubah', j.ubah) order by j.no desc), '[]'::jsonb)
    from (select * from situs.konsol_jejak y where kelola_konsol_jejak.sebelum is null or y.no < kelola_konsol_jejak.sebelum order by y.no desc limit 100) j);
end $$;
-- the search of the console
create or replace function public.kelola_konsol_cari(kata text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare c text := lower(situs.rapi(kata, 60));
begin
  perform situs.wajib_pengelola();
  if length(c) < 2 then return '{"kelas": [], "orang": [], "kontes": []}'; end if;
  return jsonb_build_object(
    'kelas', (select coalesce(jsonb_agg(jsonb_build_object('slug', x.slug, 'nama', x.nama, 'status', x.status)), '[]'::jsonb) from (select * from situs.kursus k where strpos(lower(k.nama || ' ' || k.slug), c) > 0 order by k.status = 'selesai', k.nama limit 6) x),
    'orang', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nama', x.nama, 'email', x.email, 'sekolah', x.sekolah, 'pengajar', exists (select 1 from situs.pengajar g where g.id = x.id and g.status in ('aktif', 'henti')), 'murid', exists (select 1 from situs.kursus_murid m where m.id = x.id and m.status = 'aktif'))), '[]'::jsonb)
      from (select a.*, u.email from situs.anggota a join auth.users u on u.id = a.id where strpos(lower(concat_ws(' ', a.nama, a.sekolah, a.wa, u.email)), c) > 0 order by a.nama limit 8) x),
    'kontes', (select coalesce(jsonb_agg(jsonb_build_object('slug', x.slug, 'nama', x.nama)), '[]'::jsonb) from (select * from situs.kontes k where strpos(lower(k.nama || ' ' || k.slug), c) > 0 order by k.mulai desc limit 6) x));
end $$;
create or replace function public.kelola_konsol_aturan(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare m integer := (p ->> 'masuk')::integer; t integer := (p ->> 'materi')::integer; j integer := (p ->> 'jurnal')::integer; r integer := (p ->> 'rekaman')::integer;
begin
  perform situs.wajib_pengelola();
  if m is null or t is null or j is null or r is null or m not between 0 and 60 or t not between 0 and 168 or j not between 1 and 336 or r not between 1 and 336 then raise exception 'aturan'; end if;
  update situs.pengaturan x set nilai = x.nilai || jsonb_build_object('masuk', m, 'materi', t, 'jurnal', j, 'rekaman', r, 'wajib_materi', coalesce((p ->> 'wajib_materi')::boolean, true), 'wajib_rekaman', coalesce((p ->> 'wajib_rekaman')::boolean, true)) where x.kunci = 'konsol';
end $$;

-- ------------------------------------------------------------------ who may call what
do $$ declare f record; begin
  for f in select p.oid::regprocedure as fn, n.nspname as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'situs' or (n.nspname = 'public' and (p.proname like 'kelola\_konsol%' or p.proname in ('kursus_masuk', 'kursus_pantau')))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.fn);
    if f.s = 'public' then execute format('grant execute on function %s to authenticated', f.fn); end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
