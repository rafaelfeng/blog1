-- Pengawasan ujian: protection against cheating in contests and in the quizzes and simulations of a
-- class, switched on per contest or quiz (docs/jaga-ujian.md).
--
-- How to use: run supabase/skema.sql and supabase/kursus.sql first, then this whole file in the SQL
-- Editor. Running it again is safe. Test on an empty local Postgres: supabase/uji-jaga-ujian.sql.
--
-- What the browser reports (leaving the page, leaving full screen) can be held back by somebody who
-- knows how. What the database decides itself cannot: counting, handing in at the limit, and which
-- login may save answers. The deadline was already the server's (skema.sql, kursus.sql).

do $$ begin
  if to_regclass('situs.kursus_tugas') is null then raise exception 'Jalankan supabase/skema.sql dan supabase/kursus.sql dulu, lalu berkas ini.'; end if;
end $$;

-- ------------------------------------------------------------------ settings
-- pindah: count leaving the page. batas: how often until the answers are handed in (0: only count).
-- penuh: full screen. salin: no copying, pasting, right click or printing. acakSoal, acakOpsi: another
-- order for everyone. perangkat: one login at a time. tanda: the name behind the problems.
-- '{}' means that nothing is on.
create or replace function situs.jaga_rapi(j jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.n, x.v), '{}'::jsonb) from (
    select n, 'true'::jsonb v from unnest(array['pindah', 'penuh', 'salin', 'acakSoal', 'acakOpsi', 'perangkat', 'tanda']) n where j -> n = 'true'::jsonb
    union all
    select 'batas', to_jsonb(least((j ->> 'batas')::numeric, 20)::integer)
    where jsonb_typeof(j -> 'batas') = 'number' and (j ->> 'batas')::numeric >= 1 and (j -> 'pindah' = 'true'::jsonb or j -> 'penuh' = 'true'::jsonb)) x
$$;
alter table situs.kontes add column if not exists jaga jsonb not null default '{}'::jsonb;
alter table situs.kursus_tugas add column if not exists jaga jsonb not null default '{}'::jsonb;

-- The form of a contest is stored as typed in `naskah`, with these settings in it, so saving a contest
-- needs no other function. The order of the problems stays once somebody has started.
create or replace function situs.jaga_dari_naskah() returns trigger language plpgsql set search_path = '' as $$
declare b jsonb := situs.jaga_rapi(new.naskah -> 'jaga');
begin
  if tg_op = 'UPDATE' and exists (select 1 from situs.ikut i where i.slug = new.slug) then
    b := (b - 'acakSoal' - 'acakOpsi') || (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(old.jaga) e where e.key in ('acakSoal', 'acakOpsi'));
  end if;
  new.jaga := b;
  return new;
end $$;
drop trigger if exists jaga_dari_naskah on situs.kontes;
create trigger jaga_dari_naskah before insert or update of naskah on situs.kontes for each row execute function situs.jaga_dari_naskah();
-- contests that were saved before this file was run
update situs.kontes k set naskah = k.naskah where k.naskah ? 'jaga' and k.jaga = '{}'::jsonb and not exists (select 1 from situs.ikut i where i.slug = k.slug);

-- ------------------------------------------------------------------ tables
-- jenis 'kontes' (kunci: slug) or 'kuis' (kunci: number of the quiz)
create table if not exists situs.ujian_ruang (
  jenis text not null check (jenis in ('kontes', 'kuis')), kunci text not null,
  id uuid not null references situs.anggota (id) on delete cascade,
  sesi text not null default '',             -- login that may save answers
  aktif timestamptz not null default now(),
  dihentikan timestamptz,                    -- handed in by the limit
  primary key (jenis, kunci, id)
);
-- keluar: left the page. layar: left full screen. tutup: closed the room and came back. These count.
-- foto: away to take a photo. salin: copying was tried. perangkat: went on with another login.
-- tanpa-layar: a device without full screen. These are only notes.
create table if not exists situs.ujian_catatan (
  no bigint generated always as identity primary key,
  jenis text not null, kunci text not null, id uuid not null,
  apa text not null check (apa in ('keluar', 'layar', 'tutup', 'foto', 'salin', 'perangkat', 'tanpa-layar')),
  lama integer not null default 0,           -- seconds
  maaf boolean not null default false,       -- does not count any more
  waktu timestamptz not null default now(),
  foreign key (jenis, kunci, id) references situs.ujian_ruang (jenis, kunci, id) on delete cascade
);
create index if not exists ujian_catatan_siapa on situs.ujian_catatan (jenis, kunci, id);
do $$ declare t text; begin
  foreach t in array array['ujian_ruang', 'ujian_catatan'] loop
    execute format('alter table situs.%I enable row level security', t);
    execute format('revoke all on situs.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- an attempt that is deleted (start again, contest deleted) takes its notes with it
create or replace function situs.ujian_lepas() returns trigger language plpgsql security definer set search_path = '' as $$
declare o jsonb := to_jsonb(old);
begin
  delete from situs.ujian_ruang r where r.jenis = tg_argv[0] and r.kunci = coalesce(o ->> 'slug', o ->> 'tugas') and r.id = old.id;
  return old;
end $$;
drop trigger if exists ujian_lepas on situs.ikut;
create trigger ujian_lepas after delete on situs.ikut for each row execute function situs.ujian_lepas('kontes');
drop trigger if exists ujian_lepas on situs.kursus_kerja;
create trigger ujian_lepas after delete on situs.kursus_kerja for each row execute function situs.ujian_lepas('kuis');

-- ------------------------------------------------------------------ helpers
create or replace function situs.jaga_ujian(j text, k text) returns jsonb language sql stable set search_path = '' as $$
  select case j when 'kontes' then (select x.jaga from situs.kontes x where x.slug = k)
    when 'kuis' then (select x.jaga from situs.kursus_tugas x where x.no::text = k) end
$$;
-- The login of the caller. It is in the signed token and stays the same when the token is renewed,
-- so a browser cannot make one up.
create or replace function situs.sesi_ini() returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id', '')
$$;
create or replace function situs.kali_keluar(j text, k text, u uuid) returns integer language sql stable set search_path = '' as $$
  select count(*)::integer from situs.ujian_catatan c where c.jenis = j and c.kunci = k and c.id = u and not c.maaf and c.apa in ('keluar', 'layar', 'tutup')
$$;
-- is this attempt still open? Locks it, so that handing in happens once.
create or replace function situs.ujian_jalan(j text, k text, u uuid) returns boolean language plpgsql set search_path = '' as $$
begin
  if j = 'kontes' then perform 1 from situs.ikut i where i.slug = k and i.id = u and i.kumpul is null and now() < i.batas for update;
  else perform 1 from situs.kursus_kerja w where w.tugas::text = k and w.id = u and w.kumpul is null and (w.batas is null or now() < w.batas) for update; end if;
  return found;
end $$;
create or replace function situs.wajib_awasi(j text, k text) returns void language plpgsql stable set search_path = '' as $$
begin
  if j = 'kontes' then perform situs.wajib_kelola(k);
  elsif j = 'kuis' and k ~ '^\d{1,15}$' then perform situs.wajib_tugas(k::bigint);
  else raise exception 'tidak ada'; end if;
end $$;

-- One login at a time: the database refuses the answers of every other one. The tutor who writes a
-- mark into kursus_jawab is somebody else than the owner of the row and is not held up.
create or replace function situs.jaga_perangkat() returns trigger language plpgsql set search_path = '' as $$
declare j text := tg_argv[0]; k text := coalesce(to_jsonb(new) ->> 'slug', to_jsonb(new) ->> 'tugas'); s text;
begin
  if auth.uid() is distinct from new.id or situs.jaga_ujian(j, k) -> 'perangkat' is null then return new; end if;
  insert into situs.ujian_ruang (jenis, kunci, id, sesi) values (j, k, new.id, situs.sesi_ini()) on conflict do nothing;
  select r.sesi into s from situs.ujian_ruang r where r.jenis = j and r.kunci = k and r.id = new.id;
  if s <> situs.sesi_ini() then raise exception 'perangkat lain'; end if;
  return new;
end $$;
drop trigger if exists jaga_perangkat on situs.jawaban;
create trigger jaga_perangkat before insert or update on situs.jawaban for each row execute function situs.jaga_perangkat('kontes');
drop trigger if exists jaga_perangkat on situs.kursus_jawab;
create trigger jaga_perangkat before insert or update on situs.kursus_jawab for each row execute function situs.jaga_perangkat('kuis');

-- ------------------------------------------------------------------ participant
-- What applies, for the page before the start, and how the caller stands.
create or replace function public.ujian_info(jenis text, kunci text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := auth.uid(); r text;
begin
  if ujian_info.jenis = 'kontes' then
    if not exists (select 1 from situs.kontes k where k.slug = ujian_info.kunci and (k.terbit or situs.boleh_kelola(k.slug))) then raise exception 'tidak ada'; end if;
  else
    select situs.peran_kursus(t.kursus) into r from situs.kursus_tugas t where t.no::text = ujian_info.kunci and (t.tampil or situs.peran_kursus(t.kursus) <> 'murid');
    if r is null then raise exception 'tidak ada'; end if;
  end if;
  return jsonb_build_object('jaga', situs.jaga_ujian(ujian_info.jenis, ujian_info.kunci), 'keluar', situs.kali_keluar(ujian_info.jenis, ujian_info.kunci, u),
    'dihentikan', exists (select 1 from situs.ujian_ruang x where x.jenis = ujian_info.jenis and x.kunci = ujian_info.kunci and x.id = u and x.dihentikan is not null));
end $$;

-- Opening the room, and every 20 seconds after that. lain: another login holds it. ambil: go on here.
create or replace function public.ujian_masuk(jenis text, kunci text, ambil boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); a jsonb := situs.jaga_ujian(ujian_masuk.jenis, ujian_masuk.kunci); r situs.ujian_ruang; s text := situs.sesi_ini();
begin
  if not situs.ujian_jalan(ujian_masuk.jenis, ujian_masuk.kunci, u) then raise exception 'tutup'; end if;
  insert into situs.ujian_ruang (jenis, kunci, id, sesi) values (ujian_masuk.jenis, ujian_masuk.kunci, u, s) on conflict do nothing;
  select * into r from situs.ujian_ruang x where x.jenis = ujian_masuk.jenis and x.kunci = ujian_masuk.kunci and x.id = u for update;
  if r.sesi <> s and (ujian_masuk.ambil or a -> 'perangkat' is null) then
    if a -> 'perangkat' is not null then insert into situs.ujian_catatan (jenis, kunci, id, apa) values (r.jenis, r.kunci, u, 'perangkat'); end if;
    r.sesi := s;
  end if;
  if r.sesi = s then update situs.ujian_ruang x set sesi = s, aktif = now() where x.jenis = r.jenis and x.kunci = r.kunci and x.id = u; end if;
  return jsonb_build_object('jaga', a, 'keluar', situs.kali_keluar(r.jenis, r.kunci, u), 'lain', r.sesi <> s);
end $$;

-- One event from the room. lama in seconds; for `selesai` it completes the last time away. The answer
-- says how often it is now, and whether that was one time too many: then the attempt is handed in.
create or replace function public.ujian_catat(jenis text, kunci text, apa text, lama integer default 0) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := situs.saya(); a jsonb := situs.jaga_ujian(ujian_catat.jenis, ujian_catat.kunci); n integer; d integer := least(greatest(coalesce(ujian_catat.lama, 0), 0), 86400); habis boolean := false;
begin
  if not situs.ujian_jalan(ujian_catat.jenis, ujian_catat.kunci, u) then raise exception 'tutup'; end if;
  insert into situs.ujian_ruang (jenis, kunci, id, sesi) values (ujian_catat.jenis, ujian_catat.kunci, u, situs.sesi_ini()) on conflict do nothing;
  if ujian_catat.apa = 'selesai' then
    update situs.ujian_catatan c set lama = d where c.no = (select max(x.no) from situs.ujian_catatan x where x.jenis = ujian_catat.jenis and x.kunci = ujian_catat.kunci and x.id = u and x.apa in ('keluar', 'layar')) and c.lama = 0;
  elsif ujian_catat.apa not in ('keluar', 'layar', 'tutup', 'foto', 'salin', 'tanpa-layar') then raise exception 'apa';
  -- a script that floods this only fills its own 300 lines
  elsif (select count(*) from situs.ujian_catatan c where c.jenis = ujian_catat.jenis and c.kunci = ujian_catat.kunci and c.id = u) < 300 then
    insert into situs.ujian_catatan (jenis, kunci, id, apa, lama) values (ujian_catat.jenis, ujian_catat.kunci, u, ujian_catat.apa, d);
  end if;
  n := situs.kali_keluar(ujian_catat.jenis, ujian_catat.kunci, u);
  if (a ->> 'batas')::integer <= n then
    habis := true;
    update situs.ujian_ruang r set dihentikan = now() where r.jenis = ujian_catat.jenis and r.kunci = ujian_catat.kunci and r.id = u;
    if ujian_catat.jenis = 'kontes' then update situs.ikut i set kumpul = now() where i.slug = ujian_catat.kunci and i.id = u;
    else update situs.kursus_kerja w set kumpul = now() where w.tugas::text = ujian_catat.kunci and w.id = u; end if;
  end if;
  return jsonb_build_object('keluar', n, 'kumpul', habis);
end $$;

-- ------------------------------------------------------------------ organizer and tutor
create or replace function public.ujian_atur(nomor bigint, p jsonb) returns jsonb language plpgsql security definer set search_path = '' as $$
declare t situs.kursus_tugas := situs.wajib_tugas(nomor); b jsonb := situs.jaga_rapi(p);
begin
  if exists (select 1 from situs.kursus_kerja w where w.tugas = t.no) then
    b := (b - 'acakSoal' - 'acakOpsi') || (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(t.jaga) e where e.key in ('acakSoal', 'acakOpsi'));
  end if;
  update situs.kursus_tugas x set jaga = b where x.no = t.no;
  return b;
end $$;

-- Who left, how often and how long; and for a contest pairs with the same rare wrong answers: the
-- same wrong answer in at least 3 problems, each given by at most 4 participants. A hint, not proof.
create or replace function public.ujian_awasi(jenis text, kunci text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare j text := ujian_awasi.jenis; s text := ujian_awasi.kunci;
begin
  perform situs.wajib_awasi(j, s);
  return jsonb_build_object('sekarang', situs.ms(now()), 'jaga', situs.jaga_ujian(j, s),
    'orang', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'nama', a.nama, 'sekolah', a.sekolah, 'dihentikan', situs.ms(r.dihentikan), 'keluar', situs.kali_keluar(j, s, r.id), 'lama', c.lama, 'salin', c.salin, 'perangkat', c.perangkat, 'tanpaLayar', c.tanpa > 0,
          'catatan', (select coalesce(jsonb_agg(jsonb_build_object('apa', x.apa, 'lama', x.lama, 'waktu', situs.ms(x.waktu), 'maaf', x.maaf) order by x.no desc), '[]'::jsonb)
            from (select * from situs.ujian_catatan y where y.jenis = j and y.kunci = s and y.id = r.id order by y.no desc limit 40) x))
        order by situs.kali_keluar(j, s, r.id) desc, c.perangkat desc, a.nama), '[]'::jsonb)
      from situs.ujian_ruang r join situs.anggota a on a.id = r.id
      cross join lateral (select coalesce(sum(x.lama) filter (where x.apa in ('keluar', 'layar', 'tutup')), 0) lama, count(*) filter (where x.apa = 'salin') salin,
        count(*) filter (where x.apa = 'perangkat') perangkat, count(*) filter (where x.apa = 'tanpa-layar') tanpa from situs.ujian_catatan x where x.jenis = j and x.kunci = s and x.id = r.id) c
      where r.jenis = j and r.kunci = s and exists (select 1 from situs.ujian_catatan x where x.jenis = j and x.kunci = s and x.id = r.id)),
    'mirip', case when j = 'kontes' then (
      with salah as materialized (select w.id, w.no, w.kanon, count(*) over (partition by w.no, w.kanon) n
          from situs.jawaban w join situs.soal q on q.slug = w.slug and q.no = w.no and q.jenis = 'isian'
          where w.slug = s and w.kanon <> '' and not situs.jawaban_benar(w.slug, w.no, w.kanon)),
        pasang as (select x.id a, y.id b, array_agg(x.no order by x.no) soal from salah x join salah y on y.no = x.no and y.kanon = x.kanon and x.id < y.id
          where x.n <= 4 group by x.id, y.id having count(*) >= 3 order by count(*) desc limit 30)
      select coalesce(jsonb_agg(jsonb_build_object('a', m.nama, 'b', n.nama, 'soal', p.soal) order by cardinality(p.soal) desc), '[]'::jsonb)
      from pasang p join situs.anggota m on m.id = p.a join situs.anggota n on n.id = p.b) else '[]'::jsonb end);
end $$;

-- Forgives what was counted so far. Who was handed in by the limit goes on, if there is time left.
create or replace function public.ujian_maafkan(jenis text, kunci text, siapa uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform situs.wajib_awasi(ujian_maafkan.jenis, ujian_maafkan.kunci);
  update situs.ujian_catatan c set maaf = true where c.jenis = ujian_maafkan.jenis and c.kunci = ujian_maafkan.kunci and c.id = siapa;
  if exists (select 1 from situs.ujian_ruang r where r.jenis = ujian_maafkan.jenis and r.kunci = ujian_maafkan.kunci and r.id = siapa and r.dihentikan is not null) then
    if ujian_maafkan.jenis = 'kontes' then update situs.ikut i set kumpul = null where i.slug = ujian_maafkan.kunci and i.id = siapa and i.batas > now() and not situs.hasil_keluar(i.slug);
      -- the results wait for whoever is working again
      perform situs.tunda_hasil(ujian_maafkan.kunci);
    else update situs.kursus_kerja w set kumpul = null where w.tugas::text = ujian_maafkan.kunci and w.id = siapa and w.dinilai is null and (w.batas is null or w.batas > now()); end if;
    update situs.ujian_ruang r set dihentikan = null where r.jenis = ujian_maafkan.jenis and r.kunci = ujian_maafkan.kunci and r.id = siapa;
  end if;
end $$;

-- ------------------------------------------------------------------ who may call what
do $$ declare f record; begin
  for f in select p.oid::regprocedure as fn, n.nspname as s, p.proname as nama from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where (n.nspname = 'situs' and p.proname in ('jaga_rapi', 'jaga_dari_naskah', 'jaga_ujian', 'jaga_perangkat', 'sesi_ini', 'kali_keluar', 'ujian_jalan', 'ujian_lepas', 'wajib_awasi'))
      or (n.nspname = 'public' and p.proname like 'ujian\_%')
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f.fn);
    if f.s = 'public' then execute format('grant execute on function %s to %s', f.fn, case when f.nama = 'ujian_info' then 'anon, authenticated' else 'authenticated' end); end if;
  end loop;
end $$;
notify pgrst, 'reload schema';
