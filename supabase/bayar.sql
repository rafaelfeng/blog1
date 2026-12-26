-- One record of every payment: books, class registrations, class invoices, contest fees, rented spaces
-- and anything else. A member sends a photo of the transfer; a manager compares it with the bank account
-- and accepts it. A payment that was confirmed by WhatsApp is written down by the manager, with a note.
--
-- How to use: Supabase, SQL Editor, paste this whole file, Run. After skema.sql and kursus.sql. Running
-- it again is safe. What it is for: docs/pembayaran.md.

-- ------------------------------------------------------------------ tables
-- jenis and rujuk say what is paid: 'buku' number of the order, 'daftar' number of the registration,
-- 'tagihan' number of the invoice, 'sewa' address of the space, 'kontes' and 'lain' have no rujuk.
-- cara: 'unggah' proof on the site, 'wa' confirmed by WhatsApp, 'lama' from before this file.
create table if not exists situs.pembayaran (
  no bigint generated always as identity (start with 9001) primary key,
  id uuid not null references situs.anggota (id) on delete cascade,      -- who it is for
  pengirim uuid references situs.anggota (id) on delete set null,        -- who sent it: also a parent or a manager
  jenis text not null check (jenis in ('buku', 'daftar', 'tagihan', 'sewa', 'kontes', 'lain')),
  rujuk text not null default '', judul text not null,
  jumlah integer not null check (jumlah > 0), harga integer,             -- what arrived, what was asked
  tanggal date not null,
  cara text not null default 'unggah' check (cara in ('unggah', 'wa', 'lama')),
  status text not null default 'menunggu' check (status in ('menunggu', 'diterima', 'ditolak', 'batal')),
  pesan text not null default '', catatan text not null default '',      -- of the payer, of the manager
  berkas uuid references situs.kursus_berkas (id) on delete set null,    -- a proof that was sent before this file
  dibuat timestamptz not null default now(), diputus timestamptz, oleh uuid references situs.anggota (id) on delete set null
);
create unique index if not exists pembayaran_menunggu on situs.pembayaran (jenis, rujuk) where status = 'menunggu' and rujuk <> '';
create unique index if not exists pembayaran_diterima on situs.pembayaran (jenis, rujuk) where status = 'diterima' and jenis in ('buku', 'tagihan');
create index if not exists pembayaran_id on situs.pembayaran (id);
create index if not exists pembayaran_pengirim on situs.pembayaran (pengirim);
create index if not exists pembayaran_berkas on situs.pembayaran (berkas) where berkas is not null;
-- apart, so that no list reads the photos
create table if not exists situs.pembayaran_foto (
  no bigint primary key references situs.pembayaran (no) on delete cascade, isi bytea not null
);
alter table situs.pembayaran_foto alter column isi set storage external;
do $$ declare t text; begin
  foreach t in array array['pembayaran', 'pembayaran_foto'] loop
    execute format('alter table situs.%I enable row level security', t);
    execute format('revoke all on situs.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- ------------------------------------------------------------------ helpers
create or replace function situs.hari_wib(t timestamptz) returns date language sql immutable set search_path = '' as $$ select (t at time zone 'Asia/Jakarta')::date $$;

-- everything that is still to be paid, of one member or (null) of everybody. harga null: agreed by WhatsApp
create or replace function situs.bayar_terbuka(u uuid) returns table (jenis text, rujuk text, id uuid, judul text, harga integer, tenggat date, dibuat timestamptz) language sql stable set search_path = '' as $$
  select 'buku', p.no::text, p.id, 'Buku ' || coalesce((select b.judul from situs.buku b where b.slug = p.buku), p.buku) || ', Kelas ' || p.kelas, nullif(p.harga, 0), null::date, p.dibuat
    from situs.pesanan p where p.status = 'menunggu' and (u is null or p.id = u)
  union all select 'daftar', m.urut::text, m.id, 'Pendaftaran ' || c.nama || coalesce((select ', grup ' || g.orang || ' orang' from situs.kursus_grup g where g.no = m.grup), ''), h.harga, null, m.dibuat
    -- one bill for a group, for the member who made it
    from situs.kursus_murid m join situs.kursus c on c.slug = m.kursus cross join lateral (select situs.harga_daftar(m) harga) h where m.status = 'menunggu' and h.harga > 0 and (u is null or m.id = u)
  union all select 'tagihan', t.no::text, t.id, t.judul || ', ' || c.nama, t.jumlah, t.tenggat, t.dibuat
    from situs.kursus_tagihan t join situs.kursus c on c.slug = t.kursus where t.status in ('belum', 'diperiksa') and (u is null or t.id = u)
  -- a space that was asked for, or whose period ends within 30 days
  union all select 'sewa', l.slug, w.id, 'Ruang kontes ' || l.nama,
      (select nullif((x ->> 'harga')::integer, 0) from situs.pengaturan g, jsonb_array_elements(g.nilai) x where g.kunci = 'sewa' and x ->> 'kode' = l.paket limit 1), situs.hari_wib(l.sampai), l.dibuat
    from situs.lembaga l join lateral (select t.id from situs.lembaga_tim t where t.lembaga = l.slug and t.peran = 'pemilik' and (u is null or t.id = u) order by t.id limit 1) w on true
    where (l.status = 'menunggu' or (l.status = 'aktif' and l.sampai < now() + interval '30 days'))
      -- paid already, and only waits for the approval or the longer period on kelola-sewa.html
      and not exists (select 1 from situs.pembayaran b where b.jenis = 'sewa' and b.rujuk = l.slug and b.status = 'diterima' and b.diputus > coalesce(l.sejak, l.dibuat))
$$;
-- may the caller read this payment? Its member, who sent it, a parent, a manager
create or replace function situs.boleh_bayar(b situs.pembayaran) returns boolean language sql stable set search_path = '' as $$
  select b.id = auth.uid() or coalesce(b.pengirim = auth.uid(), false) or situs.wali_dari(b.id) or situs.pengelola_situs()
$$;
create or replace function situs.bayar_json(b situs.pembayaran) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('no', b.no, 'jenis', b.jenis, 'rujuk', b.rujuk, 'judul', b.judul, 'jumlah', b.jumlah, 'harga', b.harga, 'tanggal', b.tanggal, 'cara', b.cara, 'status', b.status,
    'pesan', b.pesan, 'catatan', b.catatan, 'dari', situs.nama_anggota(b.id), 'dibuat', situs.ms(b.dibuat), 'diputus', situs.ms(b.diputus),
    'foto', b.berkas is not null or exists (select 1 from situs.pembayaran_foto f where f.no = b.no))
$$;
-- the photo of one payment (JPEG, made small in the browser). 40 MB in all, about 500 proofs
create or replace function situs.bayar_foto_simpan(n bigint, d text) returns void language plpgsql set search_path = '' as $$
declare b bytea;
begin
  if length(coalesce(d, '')) > 420000 then raise exception 'terlalu besar'; end if;
  begin b := decode(d, 'base64'); exception when others then raise exception 'berkas'; end;
  if b is null or length(b) < 100 or substr(b, 1, 3) <> '\xffd8ff'::bytea then raise exception 'berkas'; end if;
  perform pg_advisory_xact_lock(71240502);
  if (select coalesce(sum(length(f.isi)), 0) from situs.pembayaran_foto f where f.no <> n) + length(b) > 40 * 1048576 then raise exception 'penuh'; end if;
  insert into situs.pembayaran_foto (no, isi) values (n, b) on conflict (no) do update set isi = excluded.isi;
end $$;
create or replace function situs.bayar_periksa_isi(p jsonb) returns void language plpgsql stable set search_path = '' as $$
declare t date;
begin
  if coalesce(p ->> 'jumlah', '') !~ '^[0-9]{1,9}$' or (p ->> 'jumlah')::integer < 1000 then raise exception 'jumlah'; end if;
  begin t := (p ->> 'tanggal')::date; exception when others then raise exception 'tanggal'; end;
  if t is null or t > situs.hari_ini() or t < situs.hari_ini() - 400 then raise exception 'tanggal'; end if;
end $$;

-- ------------------------------------------------------------------ the member (bayar.html)
create or replace function public.bayar_saya() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := situs.saya();
begin
  return jsonb_build_object('versi', 1, 'sekarang', situs.ms(now()),
    'terbuka', (select coalesce(jsonb_agg(jsonb_build_object('jenis', t.jenis, 'rujuk', t.rujuk, 'judul', t.judul, 'harga', t.harga, 'tenggat', t.tenggat, 'dari', situs.nama_anggota(t.id), 'anak', t.id <> u,
        'menunggu', (select b.no from situs.pembayaran b where b.jenis = t.jenis and b.rujuk = t.rujuk and b.status = 'menunggu'),
        'catatan', coalesce((select case when b.status = 'ditolak' then b.catatan end from situs.pembayaran b where b.jenis = t.jenis and b.rujuk = t.rujuk order by b.no desc limit 1), '')) order by t.tenggat nulls last, t.dibuat), '[]'::jsonb)
      from (select u id union select w.anak from situs.kursus_wali w where w.wali = u) o cross join lateral situs.bayar_terbuka(o.id) t),
    'riwayat', (select coalesce(jsonb_agg(situs.bayar_json(b) order by b.no desc), '[]'::jsonb)
      from (select * from situs.pembayaran x where x.id = u or x.pengirim = u or x.id in (select w.anak from situs.kursus_wali w where w.wali = u) order by x.no desc limit 100) y join situs.pembayaran b on b.no = y.no));
end $$;
-- p: { jenis, rujuk, judul (kontes, lain), jumlah, tanggal, pesan, data: photo }. A second proof for the
-- same thing takes the place of the one that still waits.
create or replace function public.bayar_kirim(p jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); j text := p ->> 'jenis'; r text := coalesce(p ->> 'rujuk', ''); t record; siapa uuid := u; nama text; h integer; n bigint;
begin
  perform situs.bayar_periksa_isi(p);
  perform 1 from situs.anggota a where a.id = u for update; -- one at a time per member, for the limits
  if j in ('kontes', 'lain') then
    r := ''; nama := situs.rapi(p ->> 'judul', 120);
    if length(nama) < 3 then raise exception 'judul'; end if;
    if j = 'kontes' and nama !~* '^kontes' then nama := 'Kontes ' || nama; end if;
  else
    select x.* into t from (select u id union select w.anak from situs.kursus_wali w where w.wali = u) o cross join lateral situs.bayar_terbuka(o.id) x where x.jenis = j and x.rujuk = r limit 1;
    if not found then raise exception 'tidak ada'; end if;
    siapa := t.id; nama := t.judul; h := t.harga;
  end if;
  if (select count(*) from situs.pembayaran b where b.pengirim = u and b.dibuat > now() - interval '1 day') >= 20 then raise exception 'maksimal'; end if;
  insert into situs.pembayaran as b (id, pengirim, jenis, rujuk, judul, jumlah, harga, tanggal, pesan)
  values (siapa, u, j, r, left(nama, 200), (p ->> 'jumlah')::integer, h, (p ->> 'tanggal')::date, situs.rapi(p ->> 'pesan', 300))
  on conflict (jenis, rujuk) where status = 'menunggu' and rujuk <> ''
  do update set pengirim = excluded.pengirim, jumlah = excluded.jumlah, harga = excluded.harga, tanggal = excluded.tanggal, pesan = excluded.pesan, berkas = null, dibuat = now()
  returning b.no into n;
  perform situs.bayar_foto_simpan(n, p ->> 'data');
  if j = 'tagihan' then
    delete from situs.kursus_berkas f using situs.kursus_tagihan x where x.no = r::bigint and f.id = x.bukti;
    update situs.kursus_tagihan x set status = 'diperiksa', bukti = null, catatan = '' where x.no = r::bigint;
  end if;
  return n;
end $$;
create or replace function public.bayar_foto(nomor bigint) returns text language plpgsql stable security definer set search_path = '' as $$
declare b situs.pembayaran; t text;
begin
  perform situs.saya();
  select * into b from situs.pembayaran x where x.no = nomor;
  if not found or not situs.boleh_bayar(b) then raise exception 'tidak ada'; end if;
  select translate(encode(x.isi, 'base64'), E'\n', '') into t from (select f.isi from situs.pembayaran_foto f where f.no = nomor union all select k.isi from situs.kursus_berkas k where k.id = b.berkas) x limit 1;
  if t is null then raise exception 'tidak ada'; end if;
  return t;
end $$;

-- ------------------------------------------------------------------ the manager (kelola-bayar.html)
-- What follows from an accepted payment: the book opens, the pupil gets into the class, the invoice is
-- paid. sampai: last day of the class for a registration. A rented space is opened on kelola-sewa.html.
create or replace function situs.bayar_berlaku(b situs.pembayaran, sampai text) returns void language plpgsql set search_path = '' as $$
declare o situs.pesanan; m situs.kursus_murid;
begin
  perform set_config('situs.bayar', '1', true); -- the triggers below keep quiet meanwhile
  if b.jenis = 'tagihan' then
    if exists (select 1 from situs.kursus_tagihan t where t.no = b.rujuk::bigint and t.status <> 'lunas') then perform public.kelola_kursus_tagihan(b.rujuk::bigint, '{"status": "lunas"}'); end if;
  elsif b.jenis = 'buku' then
    select * into o from situs.pesanan p where p.no = b.rujuk::bigint and p.status = 'menunggu';
    if found then perform public.kelola_kelas(o.id, o.kelas, null, o.buku); end if;
  elsif b.jenis = 'daftar' then
    select * into m from situs.kursus_murid x where x.urut = b.rujuk::bigint;
    if m.status = 'aktif' then
      insert into situs.kursus_tagihan (kursus, id, judul, jumlah, status, lunas) values (m.kursus, m.id, 'Pendaftaran', b.jumlah, 'lunas', now());
    elsif m.id is not null then
      perform public.kelola_kursus_murid(m.kursus, jsonb_build_object('id', m.id, 'status', 'aktif', 'sampai', coalesce(sampai, ''), 'catatan', '', 'bayar', b.jumlah, 'judul', 'Pendaftaran'));
    end if;
  end if;
  perform set_config('situs.bayar', '', true);
end $$;
create or replace function situs.bayar_kabari(b situs.pembayaran) returns void language plpgsql set search_path = '' as $$
begin
  -- an invoice has its own notice (situs.kabar_kursus)
  if b.jenis = 'tagihan' or b.status not in ('diterima', 'ditolak') then return; end if;
  perform situs.kabari(array(select distinct x from unnest(array[b.id, b.pengirim]) x where x is not null and x <> auth.uid()), 'tagihan',
    case when b.status = 'diterima' then 'Pembayaran diterima: ' else 'Bukti belum bisa diterima: ' end || b.judul, b.catatan, '../bayar.html');
end $$;

create or replace function public.kelola_bayar() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  return jsonb_build_object('versi', 1, 'sekarang', situs.ms(now()),
    'ruang', (select coalesce(sum(length(f.isi)), 0) from situs.pembayaran_foto f),
    'lama', (select count(*) from situs.pembayaran_foto f join situs.pembayaran b on b.no = f.no where b.status <> 'menunggu' and b.diputus < now() - interval '365 days'),
    'bayar', (select coalesce(jsonb_agg(situs.bayar_json(b) || jsonb_build_object('oleh', situs.nama_anggota(b.oleh), 'pengirim', case when b.pengirim <> b.id then situs.nama_anggota(b.pengirim) end, 'wa', a.wa, 'email', us.email) order by b.status <> 'menunggu', b.no desc), '[]'::jsonb)
      from (select x.no from situs.pembayaran x order by x.status <> 'menunggu', x.no desc limit 1000) y join situs.pembayaran b on b.no = y.no join situs.anggota a on a.id = b.id join auth.users us on us.id = b.id),
    -- to be paid, and no proof has arrived
    'terbuka', (select coalesce(jsonb_agg(jsonb_build_object('jenis', t.jenis, 'rujuk', t.rujuk, 'judul', t.judul, 'harga', t.harga, 'tenggat', t.tenggat, 'dibuat', situs.ms(t.dibuat), 'dari', a.nama, 'wa', a.wa, 'email', us.email) order by t.dibuat), '[]'::jsonb)
      from situs.bayar_terbuka(null) t join situs.anggota a on a.id = t.id join auth.users us on us.id = t.id
      where not exists (select 1 from situs.pembayaran b where b.jenis = t.jenis and b.rujuk = t.rujuk and b.status = 'menunggu')));
end $$;
-- how many proofs wait, for the menu
create or replace function public.kelola_bayar_tunggu() returns integer language plpgsql stable security definer set search_path = '' as $$
begin
  perform situs.wajib_pengelola();
  return (select count(*) from situs.pembayaran b where b.status = 'menunggu');
end $$;
-- p: { status: 'diterima' | 'ditolak' (with a note) | 'batal' (an accepted one was a mistake), catatan, jumlah, sampai }
create or replace function public.kelola_bayar_putus(nomor bigint, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_pengelola(); b situs.pembayaran; s text := p ->> 'status'; c text := situs.rapi(p ->> 'catatan', 300);
begin
  select * into b from situs.pembayaran x where x.no = nomor for update;
  if not found or coalesce(s, '') not in ('diterima', 'ditolak', 'batal') then raise exception 'tidak ada'; end if;
  if b.status <> (case when s = 'batal' then 'diterima' else 'menunggu' end) then raise exception 'sudah diputus'; end if;
  if s <> 'diterima' and c = '' then raise exception 'isi'; end if;
  if s = 'diterima' and coalesce(p ->> 'jumlah', b.jumlah::text) !~ '^[1-9][0-9]{0,8}$' then raise exception 'jumlah'; end if;
  update situs.pembayaran x set status = s, catatan = c, jumlah = case when s = 'diterima' then coalesce((p ->> 'jumlah')::integer, x.jumlah) else x.jumlah end, diputus = now(), oleh = u where x.no = nomor returning * into b;
  if s = 'diterima' then perform situs.bayar_berlaku(b, p ->> 'sampai');
  elsif b.jenis = 'tagihan' then
    perform set_config('situs.bayar', '1', true);
    if exists (select 1 from situs.kursus_tagihan t where t.no = b.rujuk::bigint and t.status <> 'batal') then perform public.kelola_kursus_tagihan(b.rujuk::bigint, jsonb_build_object('status', 'belum', 'catatan', c)); end if;
    perform set_config('situs.bayar', '', true);
  end if;
  perform situs.bayar_kabari(b);
end $$;
-- A payment that was confirmed by WhatsApp. p: { jenis, rujuk | surel and judul, jumlah, tanggal, catatan
-- (needed: who confirmed it and how), data: photo if there is one, sampai }
create or replace function public.kelola_bayar_catat(p jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.wajib_pengelola(); j text := p ->> 'jenis'; r text := coalesce(p ->> 'rujuk', ''); c text := situs.rapi(p ->> 'catatan', 300); t record; siapa uuid; nama text; h integer; b situs.pembayaran;
begin
  perform situs.bayar_periksa_isi(p);
  if length(c) < 3 then raise exception 'catatan'; end if;
  if r <> '' then
    select x.* into t from situs.bayar_terbuka(null) x where x.jenis = j and x.rujuk = r limit 1;
    if not found then raise exception 'tidak ada'; end if;
    siapa := t.id; nama := t.judul; h := t.harga;
  else
    if j not in ('kontes', 'lain') then raise exception 'tidak ada'; end if;
    nama := situs.rapi(p ->> 'judul', 120);
    if length(nama) < 3 then raise exception 'judul'; end if;
    if j = 'kontes' and nama !~* '^kontes' then nama := 'Kontes ' || nama; end if;
    select a.id into siapa from situs.anggota a join auth.users x on x.id = a.id where lower(x.email) = lower(btrim(p ->> 'surel'));
    if siapa is null then raise exception 'email tidak ada'; end if;
  end if;
  insert into situs.pembayaran as z (id, pengirim, jenis, rujuk, judul, jumlah, harga, tanggal, cara, status, catatan, diputus, oleh)
  values (siapa, u, j, r, left(nama, 200), (p ->> 'jumlah')::integer, h, (p ->> 'tanggal')::date, 'wa', 'menunggu', c, now(), u)
  on conflict (jenis, rujuk) where status = 'menunggu' and rujuk <> ''
  do update set jumlah = excluded.jumlah, tanggal = excluded.tanggal, cara = 'wa', catatan = excluded.catatan, diputus = now(), oleh = excluded.oleh
  returning * into b;
  if coalesce(p ->> 'data', '') <> '' then perform situs.bayar_foto_simpan(b.no, p ->> 'data'); end if;
  update situs.pembayaran x set status = 'diterima' where x.no = b.no returning * into b;
  perform situs.bayar_berlaku(b, p ->> 'sampai');
  perform situs.bayar_kabari(b);
  return b.no;
end $$;
-- makes room: photos of payments that were decided more than a year ago. The records stay
create or replace function public.kelola_bayar_rapikan() returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  perform situs.wajib_pengelola();
  delete from situs.pembayaran_foto f using situs.pembayaran b where b.no = f.no and b.status <> 'menunggu' and b.diputus < now() - interval '365 days';
  get diagnostics n = row_count;
  return n;
end $$;

-- ------------------------------------------------------------------ the other pages
-- Orders and invoices can also be decided on kelola.html and kelola-kursus.html. These triggers keep the
-- record complete, whichever page was used.
create or replace function situs.bayar_ikuti() returns trigger language plpgsql set search_path = '' as $$
declare j text := case tg_table_name when 'pesanan' then 'buku' else 'tagihan' end; r text := new.no::text; lama text := case when tg_op = 'UPDATE' then old.status else '' end; lunas boolean; n bigint; nama text; h integer; f uuid; c text;
begin
  if coalesce(current_setting('situs.bayar', true), '') = '1' then return null; end if;
  if j = 'buku' then
    lunas := new.status = 'aktif'; h := new.harga; c := 'Pesanan dibatalkan.';
    nama := 'Buku ' || coalesce((select b.judul from situs.buku b where b.slug = new.buku), new.buku) || ', Kelas ' || new.kelas;
  else
    lunas := new.status = 'lunas'; h := new.jumlah; f := new.bukti; c := coalesce(nullif(new.catatan, ''), 'Tagihan dibatalkan.');
    nama := new.judul || ', ' || (select k.nama from situs.kursus k where k.slug = new.kursus);
    -- a proof that was sent with the old form
    if new.status = 'diperiksa' and f is not null and (tg_op = 'INSERT' or f is distinct from old.bukti) then
      insert into situs.pembayaran as b (id, pengirim, jenis, rujuk, judul, jumlah, harga, tanggal, berkas) values (new.id, coalesce(auth.uid(), new.id), j, r, left(nama, 200), h, h, situs.hari_ini(), f)
      on conflict (jenis, rujuk) where status = 'menunggu' and rujuk <> '' do update set berkas = excluded.berkas, pengirim = excluded.pengirim, dibuat = now() returning b.no into n;
      delete from situs.pembayaran_foto x where x.no = n;
      return null;
    end if;
  end if;
  if lunas and lama is distinct from new.status then
    update situs.pembayaran b set status = 'diterima', diputus = now(), oleh = auth.uid() where b.jenis = j and b.rujuk = r and b.status = 'menunggu';
    if found then return null; end if;
    -- "Terima" on the page of requests: the proof of the registration belongs to this paid invoice
    if j = 'tagihan' and tg_op = 'INSERT' then
      update situs.pembayaran b set status = 'diterima', jumlah = h, diputus = now(), oleh = auth.uid() from situs.kursus_murid m where m.kursus = new.kursus and m.id = new.id and b.jenis = 'daftar' and b.rujuk = m.urut::text and b.status = 'menunggu';
      if found then return null; end if;
    end if;
    if h > 0 then
      insert into situs.pembayaran (id, pengirim, jenis, rujuk, judul, jumlah, harga, tanggal, cara, status, catatan, berkas, diputus, oleh)
      values (new.id, auth.uid(), j, r, left(nama, 200), h, h, situs.hari_ini(), case when f is null then 'wa' else 'unggah' end, 'diterima', case when f is null then 'Ditandai lunas oleh pengelola tanpa bukti di situs.' else '' end, f, now(), auth.uid())
      on conflict do nothing;
    end if;
  elsif not lunas and tg_op = 'UPDATE' and lama <> new.status and new.status in ('belum', 'batal') then
    update situs.pembayaran b set status = case b.status when 'menunggu' then 'ditolak' else 'batal' end, catatan = left(c, 300), diputus = now(), oleh = auth.uid() where b.jenis = j and b.rujuk = r and b.status in ('menunggu', 'diterima');
  end if;
  return null;
end $$;
drop trigger if exists bayar on situs.pesanan;
create trigger bayar after insert or update on situs.pesanan for each row execute function situs.bayar_ikuti();
drop trigger if exists bayar on situs.kursus_tagihan;
create trigger bayar after insert or update on situs.kursus_tagihan for each row execute function situs.bayar_ikuti();
-- the record of changes (konsol.sql), when it is there
do $$ begin
  if to_regprocedure('situs.jejak()') is not null then
    drop trigger if exists jejak on situs.pembayaran;
    create trigger jejak after insert or update or delete on situs.pembayaran for each row execute function situs.jejak('jumlah', 'status', 'catatan');
  end if;
end $$;

-- payments from before this file; written once, the unique indexes keep a second run from adding more
insert into situs.pembayaran (id, jenis, rujuk, judul, jumlah, harga, tanggal, cara, status, berkas, dibuat, diputus)
select x.* from (
  select t.id, 'tagihan', t.no::text rujuk, left(t.judul || ', ' || c.nama, 200), t.jumlah, t.jumlah harga, situs.hari_wib(coalesce(t.lunas, t.dibuat)), case when t.bukti is null then 'lama' else 'unggah' end, case t.status when 'lunas' then 'diterima' else 'menunggu' end, t.bukti, coalesce(t.lunas, t.dibuat) waktu, t.lunas
    from situs.kursus_tagihan t join situs.kursus c on c.slug = t.kursus where (t.status = 'lunas' or (t.status = 'diperiksa' and t.bukti is not null)) and not exists (select 1 from situs.pembayaran b where b.jenis = 'tagihan' and b.rujuk = t.no::text)
      -- a paid registration has its record under 'daftar'
      and not exists (select 1 from situs.pembayaran b join situs.kursus_murid m on m.urut::text = b.rujuk where b.jenis = 'daftar' and b.status = 'diterima' and m.kursus = t.kursus and m.id = t.id and t.lunas between b.diputus - interval '1 minute' and b.diputus + interval '1 minute')
  union all select p.id, 'buku', p.no::text, left('Buku ' || coalesce(k.judul, p.buku) || ', Kelas ' || p.kelas, 200), p.harga, p.harga, situs.hari_wib(coalesce(p.diproses, p.dibuat)), 'lama', 'diterima', null, coalesce(p.diproses, p.dibuat), p.diproses
    from situs.pesanan p left join situs.buku k on k.slug = p.buku where p.status = 'aktif' and p.harga > 0 and not exists (select 1 from situs.pembayaran b where b.jenis = 'buku' and b.rujuk = p.no::text)) x
order by x.waktu
on conflict do nothing;

-- ------------------------------------------------------------------ who may call what
do $$ declare f record; begin
  for f in select p.oid::regprocedure as fn, n.nspname as s from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'situs' or (n.nspname = 'public' and (p.proname like 'bayar\_%' or p.proname like 'kelola\_bayar%'))
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.fn);
    if f.s = 'public' then execute format('grant execute on function %s to authenticated', f.fn); end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
