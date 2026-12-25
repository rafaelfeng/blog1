-- Langkah demi Langkah: who may open the premium weeks of the training plans (docs/langkah.md).
--
-- How to use: run supabase/skema.sql and supabase/kursus.sql first, then this whole file in the SQL
-- Editor. Running it again is safe. It adds functions only, no tables.
-- Test on an empty local Postgres: supabase/uji-langkah.sql.

do $$ begin
  if to_regclass('situs.kursus_murid') is null then raise exception 'Jalankan supabase/skema.sql dan supabase/kursus.sql dulu, lalu berkas ini.'; end if;
end $$;

-- How this member gets in, or null. `untuk` in site.yml (sent by the deploy) says which of the two
-- ways count: kelas (an active pupil of a class that is not over, paid up to today) and buku (a
-- membership of any book). Managers and active tutors always get in, to see what pupils see.
create or replace function situs.jalur_langkah(u uuid) returns text language sql stable set search_path = '' as $$
  with a as (select coalesce((select p.nilai -> 'untuk' from situs.pengaturan p where p.kunci = 'langkah'), '["kelas", "buku"]'::jsonb) untuk)
  select case
    when exists (select 1 from situs.pengelola p where p.id = u) then 'pengelola'
    when situs.pengajar_aktif(u) then 'pengajar'
    when a.untuk ? 'kelas' and exists (select 1 from situs.kursus_murid m join situs.kursus c on c.slug = m.kursus
      where m.id = u and m.status = 'aktif' and c.status in ('buka', 'jalan')
        and (m.sampai is null or m.sampai >= situs.hari_ini()) and (c.selesai is null or c.selesai >= situs.hari_ini())) then 'kelas'
    when a.untuk ? 'buku' and exists (select 1 from situs.keanggotaan k where k.id = u and (k.sampai is null or k.sampai > now())) then 'buku'
  end from a
$$;

-- The key is made from `induk`, as in scripts/lib/langkah.js, so no new key has to be stored.
create or replace function public.langkah_akses() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare j text := situs.jalur_langkah(situs.saya());
begin
  if j is null then return jsonb_build_object('boleh', false); end if;
  return jsonb_build_object('boleh', true, 'lewat', j,
    'kunci', (select encode(sha256(convert_to(k.nilai || ':langkah', 'UTF8')), 'base64') from situs.kunci_isi k where k.nama = 'induk'));
end $$;

revoke all on function situs.jalur_langkah(uuid) from public, anon, authenticated;
revoke all on function public.langkah_akses() from public, anon;
grant execute on function public.langkah_akses() to authenticated;
notify pgrst, 'reload schema';
