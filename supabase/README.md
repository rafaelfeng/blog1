# Kelas buku berbayar: penyiapan

Buku dijual dalam tiga kelas. Angka kecil berarti isi lebih banyak:

| | Kelas 3 | Kelas 2 | Kelas 1 |
|---|---|---|---|
| Materi (teori, teorema, contoh soal dengan penyelesaian) | ✓ | ✓ | ✓ |
| Latihan soal dan petunjuk | | ✓ | ✓ |
| Jawaban dan solusi | | | ✓ |
| PDF | edisi materi | edisi siswa | edisi guru |

Situs tetap di GitHub Pages. Akun, daftar pembeli, dan isi berbayar ada di **Supabase**;
pembayaran lewat **Midtrans**. Selama `jual.aktif: false` di `site.yml`, situs tidak berubah.

## Cara kerja

1. Build (`npm run build`) memindahkan isi bab berbayar ke `dist-kelas/kelas-1|2|3/…`
   (`scripts/lib/kelas.js`). Halaman publik hanya memuat judul, nomor, tingkat, dan sumber
   soal, dengan kotak "untuk pemilik Kelas N". Bab di `jual.gratis` tetap terbuka penuh.
2. GitHub Actions mengunggah `dist-kelas/` ke bucket privat `buku` (`scripts/upload-kelas.js`).
3. Pembeli membuat akun di `akun.html`, memilih kelas, dan membayar di halaman Midtrans
   (fungsi `buat-pesanan`). Pemilik kelas yang lebih kecil cukup membayar selisih harganya.
4. Midtrans memanggil fungsi `midtrans-notifikasi`. Fungsi ini memeriksa tanda tangan,
   membaca ulang status dari Midtrans, lalu mencatat hak akses di tabel `akses`.
5. Di setiap halaman, `assets/js/kelas.js` meminta isi berbayar dari bucket. Supabase
   hanya memberikannya bila kelas pembeli cukup (policy `buku sesuai kelas`).

## Langkah penyiapan (sekali)

1. **Supabase:** buat proyek di <https://supabase.com> (region Singapura paling dekat).
   Catat *Project URL*, kunci *anon* (publik), dan kunci *service_role* (rahasia).
2. **Database:** buka SQL Editor, tempel isi `migrations/0001_kelas_buku.sql`, jalankan.
   Lalu isi harga (rupiah):
   ```sql
   update produk set harga = 150000 where kelas = 3;
   update produk set harga = 250000 where kelas = 2;
   update produk set harga = 400000 where kelas = 1;
   ```
3. **Auth:** Authentication → URL Configuration: *Site URL* = alamat situs, dan tambahkan
   `https://<situs>/akun.html` ke *Redirect URLs*. Email konfirmasi bisa dibiarkan aktif.
4. **Midtrans:** daftar di <https://dashboard.midtrans.com>. Mulai dengan *Sandbox*.
   Catat *Server Key*. Di Settings → Payment → Notification URL isi
   `https://<ref>.supabase.co/functions/v1/midtrans-notifikasi`, dan Finish URL
   `https://<situs>/akun.html`.
5. **Fungsi Edge** (dengan [Supabase CLI](https://supabase.com/docs/guides/cli)):
   ```sh
   supabase link --project-ref <ref>
   supabase secrets set MIDTRANS_SERVER_KEY=SB-Mid-server-... MIDTRANS_PRODUCTION=false SITE_URL=https://<situs>
   supabase functions deploy buat-pesanan
   supabase functions deploy midtrans-notifikasi --no-verify-jwt
   ```
6. **GitHub:** Settings → Secrets → Actions: `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY`.
7. **site.yml:** isi `jual.supabase_url` dan `jual.supabase_anon_key`, pilih bab
   `jual.gratis`, lalu `jual.aktif: true`. Setelah build berikutnya penjualan berjalan.
8. Coba beli dengan kartu uji Sandbox Midtrans. Setelah lancar, ganti ke kunci Production
   dan `MIDTRANS_PRODUCTION=true`.

## Sehari-hari

- **Memberi akses tanpa bayar** (guru, pengulas): Table Editor → `akses` → baris baru dengan
  `user_id` pengguna itu (lihat Authentication → Users), `kelas`, dan `catatan`.
- **Mencabut akses:** set `dicabut = true`. Pengembalian dana lewat Midtrans mencabutnya otomatis.
- **Langganan berjangka:** isi `berlaku_sampai`.
- Akun guru lama (`TEACHERS`) tetap membuka solusi di bab gratis; untuk bab berbayar,
  beri guru akses Kelas 1.

## Batas yang perlu diketahui

- Isi yang sudah dibuka pembeli tetap bisa disalin atau difoto, seperti buku cetak. Tanda
  air di halaman cetak membantu melacak kebocoran.
- Cek jawaban otomatis dimatikan di bab berbayar (hash jawaban pendek bisa ditebak, dan
  jawaban termasuk isi Kelas 1).
- Repositori harus privat: berkas `.tex` di sana memuat seluruh isi buku.
