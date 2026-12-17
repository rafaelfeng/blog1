-- Kelas buku berbayar: produk, pesanan, akses, dan izin baca file per kelas.
--
-- Kelas 1 = semua (materi, latihan, petunjuk, jawaban, solusi)
-- Kelas 2 = tanpa jawaban dan solusi
-- Kelas 3 = materi saja
-- Angka lebih kecil = isi lebih banyak. Pemilik Kelas 1 juga boleh membaca isi Kelas 2 dan 3.
--
-- Isi berbayar ada di bucket privat "buku", folder kelas-1/, kelas-2/, kelas-3/
-- (diunggah oleh GitHub Actions, scripts/upload-kelas.js). Pembeli hanya bisa membaca
-- folder yang sesuai kelasnya; tidak ada yang bisa menulis kecuali service role.

create table if not exists public.produk (
  kelas      smallint primary key check (kelas between 1 and 3),
  nama       text not null,
  isi        text not null,
  harga      integer not null check (harga >= 0),        -- rupiah
  aktif      boolean not null default true
);

insert into public.produk (kelas, nama, isi, harga) values
  (1, 'Kelas 1', 'Materi, latihan soal dengan petunjuk, jawaban, dan solusi lengkap. PDF edisi lengkap.', 0),
  (2, 'Kelas 2', 'Materi dan latihan soal dengan petunjuk, tanpa jawaban dan solusi. PDF edisi siswa.', 0),
  (3, 'Kelas 3', 'Materi saja: teori, teorema, dan contoh soal dengan penyelesaian. PDF edisi materi.', 0)
on conflict (kelas) do nothing;

create table if not exists public.pesanan (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  kelas       smallint not null references public.produk (kelas),
  harga       integer not null,
  status      text not null default 'menunggu'
              check (status in ('menunggu', 'lunas', 'gagal', 'kedaluwarsa', 'dikembalikan')),
  gateway     text not null default 'midtrans',
  gateway_ref text,                 -- transaction_id dari gateway
  redirect_url text,
  dibuat      timestamptz not null default now(),
  dibayar     timestamptz
);
create index if not exists pesanan_user on public.pesanan (user_id);

-- Satu baris per hak akses. Dibuat oleh fungsi notifikasi pembayaran, atau oleh admin
-- (misalnya untuk guru: insert manual dengan pesanan_id null dan catatan).
create table if not exists public.akses (
  id          bigserial primary key,
  user_id     uuid not null references auth.users (id) on delete cascade,
  kelas       smallint not null check (kelas between 1 and 3),
  pesanan_id  uuid references public.pesanan (id) on delete set null,
  berlaku_sampai timestamptz,       -- null = selamanya
  dicabut     boolean not null default false,
  catatan     text,
  dibuat      timestamptz not null default now()
);
create index if not exists akses_user on public.akses (user_id);

-- Kelas terbaik yang masih berlaku untuk pengguna yang sedang masuk (1, 2, 3, atau null).
create or replace function public.kelas_saya() returns smallint
language sql stable security definer set search_path = public as $$
  select min(kelas) from public.akses
  where user_id = auth.uid() and not dicabut and (berlaku_sampai is null or berlaku_sampai > now())
$$;
grant execute on function public.kelas_saya() to authenticated;

alter table public.produk enable row level security;
alter table public.pesanan enable row level security;
alter table public.akses enable row level security;

drop policy if exists "produk dibaca semua" on public.produk;
create policy "produk dibaca semua" on public.produk for select using (true);

drop policy if exists "pesanan milik sendiri" on public.pesanan;
create policy "pesanan milik sendiri" on public.pesanan for select to authenticated using (user_id = auth.uid());

drop policy if exists "akses milik sendiri" on public.akses;
create policy "akses milik sendiri" on public.akses for select to authenticated using (user_id = auth.uid());
-- Tidak ada policy insert/update/delete: hanya service role (fungsi Edge) yang menulis.

-- Bucket privat untuk isi berbayar
insert into storage.buckets (id, name, public) values ('buku', 'buku', false)
on conflict (id) do update set public = false;

-- kelas-N/...: boleh dibaca jika kelas pengguna <= N
drop policy if exists "buku sesuai kelas" on storage.objects;
create policy "buku sesuai kelas" on storage.objects for select to authenticated using (
  bucket_id = 'buku'
  and (storage.foldername(name))[1] ~ '^kelas-[123]$'
  and public.kelas_saya() is not null
  and public.kelas_saya() <= substring((storage.foldername(name))[1] from 7)::smallint
);
