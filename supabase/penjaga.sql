-- The guard of the problem bank (docs/bot.md): hands out the keys of the encrypted problems, a limited
-- number a day, and refuses programs that say themselves that they are not a browser.
--
-- How to use: run supabase/skema.sql and supabase/kursus.sql first, then this whole file in the SQL
-- Editor. Running it again is safe. Test on an empty local Postgres: supabase/uji-penjaga.sql.

do $$ begin
  if to_regclass('situs.kursus_murid') is null then raise exception 'Jalankan supabase/skema.sql dan supabase/kursus.sql dulu, lalu berkas ini.'; end if;
end $$;

-- Which problems somebody opened on a day. siapa: the id of a member, 'ip:…' (a hash that changes every
-- day, never the address itself) for a visitor, 'tamu' for all visitors together.
create table if not exists situs.soal_jatah (
  siapa text not null,
  hari date not null,
  ids text[] not null default '{}',
  jumlah integer not null default 0,
  primary key (siapa, hari)
);
create index if not exists soal_jatah_hari on situs.soal_jatah (hari);
alter table situs.soal_jatah enable row level security;
revoke all on situs.soal_jatah from public, anon, authenticated;

create or replace function situs.kepala(nama text) returns text language sql stable set search_path = '' as $$
  select coalesce(nullif(current_setting('request.headers', true), '')::json ->> nama, '')
$$;

-- Does this caller say that it is a program? Every browser calls itself Mozilla/…; curl, wget, Python and
-- the like do not, and the well-known AI bots give their name. A program can lie about this, so the limits
-- below do not depend on it. 'cubot' is a brand of phones.
create or replace function situs.mesin() returns boolean language sql stable set search_path = '' as $$
  select situs.kepala('user-agent') !~ '^Mozilla/'
    or situs.kepala('user-agent') ~* '(^|[^u])bot([^a-z]|$)|crawl|spider|scrap|curl|wget|python|httpx|aiohttp|node-fetch|axios|okhttp|java/|go-http|libwww|headless|phantomjs|puppeteer|playwright|selenium|claude-user|chatgpt-user|perplexity-user|meta-external|anthropic|bytespider|ccbot|cohere|diffbot|firecrawl'
$$;

-- PostgREST runs this before every call of the interface: contests, quizzes, courses, forum, everything.
-- The deploy uses the secret key (service_role) and is let through.
create or replace function public.penjaga() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if current_setting('role', true) = 'service_role' or coalesce(nullif(current_setting('request.jwt.claims', true), '')::json ->> 'role', '') = 'service_role' then return; end if;
  if situs.mesin() then
    raise sqlstate 'PGRST' using message = '{"code":"mesin","message":"mesin","details":"Automatic access is not allowed.","hint":null}', detail = '{"status":403,"headers":{}}';
  end if;
end $$;

create or replace function situs.jatah(nama text) returns integer language sql stable set search_path = '' as $$
  select coalesce((select (p.nilai ->> nama)::integer from situs.pengaturan p where p.kunci = 'jatah'),
    case nama when 'tamu' then 20 when 'tamu_semua' then 4000 when 'anggota' then 300 when 'anggota_bulan' then 3000 when 'pengajar' then 2000 end)
$$;

-- The keys of these problems: { k: { id: [statement, solution] }, habis, anggota }. The solution is null
-- for visitors. A problem counts once a day, however often it is opened. When the day is full the first
-- ones that still fit are given and `habis` is true. The derivation is the one in scripts/lib/soal-kunci.js.
create or replace function public.soal_buka(ids text[]) returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  u uuid := auth.uid(); aku text; batas integer; sisa integer; punya text[]; baru text[]; beri text[]; bank text;
  hari_ini date := (now() at time zone 'Asia/Jakarta')::date; ip text; induk text; n integer;
begin
  if situs.mesin() then raise exception 'mesin'; end if;
  if ids is null or cardinality(ids) not between 1 and 100 or exists (select 1 from unnest(ids) x where x is null or x !~ '^[a-z0-9][a-z0-9-]{0,159}$') then raise exception 'soal'; end if;
  if u is not null and not exists (select 1 from situs.anggota a where a.id = u) then u := null; end if;
  select k.nilai into induk from situs.kunci_isi k where k.nama = 'induk';

  if u is null then
    -- Supabase stands behind Cloudflare, which writes the address of the caller itself
    ip := coalesce(nullif(situs.kepala('cf-connecting-ip'), ''), btrim(split_part(situs.kepala('x-forwarded-for'), ',', 1)));
    -- an IPv6 connection has a whole /64 of addresses
    if ip like '%:%' then begin ip := network(set_masklen(ip::inet, 64))::text; exception when others then null; end; end if;
    aku := 'ip:' || encode(sha256(convert_to(induk || ':' || hari_ini || ':' || ip, 'UTF8')), 'hex');
    batas := situs.jatah('tamu');
  else
    aku := u::text;
    batas := case when exists (select 1 from situs.pengelola p where p.id = u) then null
      when situs.pengajar_aktif(u) then situs.jatah('pengajar') else situs.jatah('anggota') end;
  end if;

  insert into situs.soal_jatah (siapa, hari) values (aku, hari_ini) on conflict do nothing;
  get diagnostics n = row_count;
  if n > 0 then delete from situs.soal_jatah j where j.hari < hari_ini - 31 or (j.hari < hari_ini - 1 and j.siapa like 'ip:%'); end if;
  select j.ids into punya from situs.soal_jatah j where j.siapa = aku and j.hari = hari_ini for update;

  select coalesce(array_agg(x.id order by x.no), '{}') into baru
    from (select t.id, min(t.no) as no from unnest(soal_buka.ids) with ordinality t (id, no) group by t.id) x where x.id <> all (punya);
  if batas is not null then
    sisa := greatest(0, batas - cardinality(punya));
    if u is not null and batas = situs.jatah('anggota') then
      sisa := least(sisa, greatest(0, situs.jatah('anggota_bulan') - (select coalesce(sum(j.jumlah), 0)::integer from situs.soal_jatah j where j.siapa = aku and j.hari > hari_ini - 30)));
    end if;
    if u is null and cardinality(baru) > 0 then
      insert into situs.soal_jatah (siapa, hari) values ('tamu', hari_ini) on conflict do nothing;
      select least(sisa, greatest(0, situs.jatah('tamu_semua') - j.jumlah)) into sisa from situs.soal_jatah j where j.siapa = 'tamu' and j.hari = hari_ini for update;
    end if;
    beri := baru[1:sisa];
  else beri := baru; end if;
  if cardinality(beri) > 0 then
    update situs.soal_jatah j set ids = j.ids || beri, jumlah = j.jumlah + cardinality(beri) where j.siapa = aku and j.hari = hari_ini;
    if u is null then update situs.soal_jatah j set jumlah = j.jumlah + cardinality(beri) where j.siapa = 'tamu' and j.hari = hari_ini; end if;
  end if;

  bank := encode(sha256(convert_to(induk || ':bank', 'UTF8')), 'hex');
  return jsonb_build_object('anggota', u is not null, 'habis', cardinality(beri) < cardinality(baru), 'k', (
    select coalesce(jsonb_object_agg(x.id, jsonb_build_array(
      encode(sha256(convert_to(encode(sha256(convert_to(bank || ':soal:' || x.id, 'UTF8')), 'hex'), 'UTF8')), 'base64'),
      case when u is not null then encode(sha256(convert_to(encode(sha256(convert_to(bank || ':solusi:' || x.id, 'UTF8')), 'hex'), 'UTF8')), 'base64') end)), '{}'::jsonb)
    from (select distinct unnest(soal_buka.ids) as id) x where x.id = any (punya || beri)));
end $$;

-- For the manager, in the SQL Editor: who opened most problems in the last days.
--   select * from situs.pembuka_terbanyak(7);
create or replace function situs.pembuka_terbanyak(hari integer default 7) returns table (email text, soal bigint, hari_aktif bigint) language sql stable set search_path = '' as $$
  select coalesce(a.email::text, 'pengunjung'), sum(j.jumlah), count(distinct j.hari) from situs.soal_jatah j left join auth.users a on a.id::text = j.siapa
  where j.hari > (now() at time zone 'Asia/Jakarta')::date - pembuka_terbanyak.hari and j.siapa <> 'tamu' group by 1 order by 2 desc limit 50
$$;

revoke all on function situs.kepala(text), situs.mesin(), situs.jatah(text), situs.pembuka_terbanyak(integer) from public, anon, authenticated;
revoke all on function public.soal_buka(text[]), public.penjaga() from public, anon, authenticated;
grant execute on function public.soal_buka(text[]) to anon, authenticated;
grant execute on function public.penjaga() to anon, authenticated, service_role;

-- To switch the refusal of programs off again:
--   alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'authenticator') then
    execute 'alter role authenticator set pgrst.db_pre_request = ''public.penjaga''';
  end if;
end $$;
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
