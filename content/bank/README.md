# Bank soal

Bank soal adalah basis data soal olimpiade di situs (`/bank/`), terpisah dari buku. Setiap
soal satu berkas: `soal/<kompetisi>/<tahun>/<id>.tex`. Berkas itu LaTeX biasa dengan header
di baris komentar:

```tex
% ---
% id: imo-2019-1
% status: terbit            # draf | tinjau | terbit (hanya "terbit" tampil di situs)
% sumber:
%   label: IMO 2019/1        # wajib, tampil di situs
%   kompetisi: IMO
%   tahun: 2019
%   nomor: 1
%   jenjang: SMA             # SD | SMP | SMA, untuk kompetisi yang punya beberapa jenjang
%   babak: Final             # babak, bila ada (Penyisihan, Final, Hari 1, ...)
%   peserta: beregu          # individu | beregu: kontes perorangan dan beregu dari kompetisi yang sama
%   bidang: ge               # al | ko | ge | tb, bila berkas sumber menyebut bidangnya; topik ditebak di dalamnya
%   url: https://...         # tautan ke sumber asli
%   penulis: ...             # penulis atau pengusul soal, bila diketahui
%   atribusi: ...            # wajib, tampil di bawah soal
%   lisensi: ...             # wajib: dasar pemakaian (izin tertulis, CC BY 4.0, ...)
%   asal: impor
%   ditambahkan: 2026-12-17
% klasifikasi:               # pilihan editor; kosongkan agar otomatis
%   tingkat: 7
%   topik: [al.fungsi]
% jawaban: 12                # jawaban singkat: soal isian bisa diperiksa otomatis
% ---
\begin{problem}
...
\end{problem}

\begin{hints}
  \hint{...}
\end{hints}

\begin{solution}
...                          % hanya untuk guru (terenkripsi di situs)
\end{solution}
```

## Dua bahasa

Soal boleh punya dua bahasa: `\begin{problem}` untuk bahasa Indonesia dan `\begin{problem-en}` untuk bahasa
Inggris. Halaman soal dan paket lalu memberi pilihan ID, EN, atau dua-duanya. Bila hanya ada satu bahasa,
tulis di `\begin{problem}`. Saringan "Indonesia + Inggris / Satu bahasa" di editor menunjukkan mana yang
belum lengkap.

## Klasifikasi

Setiap soal punya **klasifikasi otomatis** yang dihitung ulang setiap kali situs dibangun,
dan **pilihan editor** (`klasifikasi:`) yang selalu menang. Bidang yang tidak diisi editor
tetap otomatis, jadi memperbaiki aturan langsung memperbaiki semua soal yang belum diputuskan.

| Kolom | Otomatis dari |
|---|---|
| `kompetisi`, `tahun`, nomor | `sumber`, atau dibaca dari label (`IMO 2019/1`, `AIME 2020 I/7`, `ISL 2018 G3`, `OSN 2017 Soal 4`) |
| `negara` | `kompetisi.yml` |
| `jenjang` (SD/SMP/SMA) | `sumber.jenjang`, atau dibaca dari label/atribusi, atau jenjang kompetisi di `kompetisi.yml` |
| `tingkat` (1-10) | `kompetisi.yml`, per nomor soal (misalnya IMO 1 dan 4 lebih mudah dari 3 dan 6), lalu naik atau turun paling banyak 1 menurut isi soal (perlu bukti, soal cerita, hitung langsung, topik lanjut, panjang soal) |
| `topik` | kata kunci di `taksonomi.yml` ditambah model yang belajar dari buku (lihat di bawah); huruf kode ISL A/C/G/N menentukan bidang |
| `jenis` | kompetisi, atau kata "buktikan / prove / tentukan semua" |
| `bahasa` | kata-kata umum Indonesia dan Inggris |

**Model topik** (`scripts/lib/topik-model.js`) dilatih ulang setiap kali situs dibangun, dari
soal latihan di buku (setiap bab satu topik), contoh di `contoh-topik.yml`, dan setiap soal yang
topiknya dipilih editor. Jadi mengoreksi topik satu soal juga memperbaiki tebakan soal lain. Soal
Inggris dibaca lewat `terjemahan/glosarium.yml`. Alasan setiap tebakan tampil di formulir editor.

Ubah `taksonomi.yml` untuk menambah topik atau kata kunci, dan `kompetisi.yml` untuk
menambah kompetisi atau mengatur tingkatnya. Bintang di situs mengikuti tingkat:
1-2 ★, 3-4 ★★, 5-10 ★★★.

## Menambah soal

- **Di editor** (`/editor/`, tab *Bank soal*): "+ Soal baru", atau buka soal untuk mengubah
  sumber, klasifikasi, teks, petunjuk, dan solusinya. Setiap simpan menjadi commit.
- **Banyak sekaligus** dari JSON atau CSV:

  ```sh
  node scripts/bank.js impor batch.json            # uji coba
  node scripts/bank.js impor batch.json --write    # tulis berkas (status bawaan: tinjau)
  node scripts/bank.js cek --semua                 # periksa semua soal dan klasifikasinya
  ```

  Kolom: `id`, `label`, `atribusi`, `lisensi`, `soal` (wajib), dan `kompetisi`, `tahun`,
  `nomor`, `babak`, `peserta` (individu/beregu), `negara`, `url`, `penulis`, `petunjuk` (daftar; di CSV dipisah `||`),
  `solusi`, `jawaban`, `topik`, `tingkat`, `jenis`, `status`. Nama kolom Inggris (`source`,
  `attribution`, `license`, `statement`, ...) juga diterima. Contoh: `contoh-impor.json`.

Importer tidak mengunduh apa pun dan tidak peduli dari mana soal berasal, tetapi menolak
soal tanpa label sumber, atribusi, dan lisensi. Pastikan izin pemakaian soal sudah jelas
sebelum mengubah statusnya menjadi `terbit`.

## Masukan: TeX, PDF, dan teks biasa

Tab **Masukan** di editor menerima berkas `.tex`, `.pdf`, `.txt`, `.md` atau teks yang
ditempel, bersama satu lembar sumber untuk seluruh kiriman (kompetisi, tahun, babak, negara,
tautan, penulis, **atribusi**, **lisensi**). Sistem lalu:

1. memisahkan soal: `\begin{problem}` dan sejenisnya, `\item` di daftar bernomor, judul
   "Problem N" / "Soal N", atau nomor di awal baris (`1.`, `2)`);
2. menulis ulang ke gaya kita: makro buatan sendiri diuraikan, `$$..$$` jadi `\[..\]`,
   `\leq` jadi `\le`, `\R` jadi `\mathbb{R}`; dari teks biasa atau PDF, simbol seperti
   `≤ √ ∠ ² π` jadi LaTeX dan rumus dibungkus `$...$`; petunjuk ("Hint 1:"), solusi
   ("Solution", "Penyelesaian") dan jawaban ("Answer:") dipisahkan;
3. menyimpan setiap soal sebagai draf berstatus **tinjau**, dengan teks aslinya di
   `masuk/<kiriman>/asli/` dan catatan hal yang perlu diperiksa (rumus dari teks biasa,
   soal yang menyebut gambar, soal sangat pendek, perintah LaTeX asing, kemungkinan duplikat).

TeX dan teks dikonversi langsung di browser. PDF dikonversi oleh GitHub Action *Masukan*
(`.github/workflows/intake.yml`, memakai `pdftotext`) dalam beberapa menit. PDF hasil pindai
(tanpa lapisan teks) dilaporkan, tidak ditebak: ketik ulang atau unggah versi teksnya.

**Beberapa kompetisi dalam satu teks.** Beri judul di atas tiap bagian (`\section*{LMNas 33 UGM
Semifinal (SMA)}` atau baris biasa `OMITS 2021 SMP Penyisihan`). Teks dipotong menjadi satu paket
per kompetisi, tahun, jenjang, babak, dan individu/beregu (`Intake.splitContests`). Judul cukup
menyebut yang berubah: "Babak Final" di bawah "OMITS 2021 SMP" berarti OMITS 2021 SMP Final. "Kunci
Jawaban ..." dan "Solusi ..." dipasang ke soal bernomor sama. Semua paket tampil di pratinjau dan
bisa diubah sebelum dikirim; paket yang sudah ada di bank tidak ikut kecuali dicentang. Id dan
label memuat jenjang hanya untuk SD dan SMP (`omits-its-2021-smp-penyisihan-3`). `tetap: true` di
`sumber.yml` berarti isian lembar sumber menang atas judul di dalam teks.

**Berkas bundel.** Berkas `.txt` dengan kepala `% Judul : AHSME 1983` dan satu blok komentar per soal
dibaca lengkap (`Intake.fromBundle`):

```tex
% === Soal 4 | Topik: geometri | Sumber: AHSME 1983 | Tipe: mcq ===
Teks soal
% \begin{tikzpicture} ... % \end{tikzpicture}   -> gambar soal
(A) ... sampai (E) ...                          -> \choices
% images: /uploads/...png                       -> diabaikan; tanpa TikZ, soal ditandai "gambar"
% Kunci: D                                      -> jawaban
% --- solution ---
Pembahasan lengkap: [AoPS Problem 4](https://...)   -> sumber.diskusi (tautan di bawah soal)
```

`Sumber` menentukan kompetisi, tahun, dan babak; beberapa berkas boleh ditempel atau dipilih sekaligus.
`Topik` (aljabar, geometri, kombinatorika, teori-bilangan) menjadi `sumber.bidang`, dan topik rincinya
ditebak di dalam bidang itu. Bila jumlah soal berbeda dari `% Item`, pratinjau menyebutkannya.

**Menghapus.** Di tab *Bank soal*, centang soal atau paket (Shift+klik untuk satu rentang), lalu
**Hapus**. Satu penghapusan adalah satu commit; "Urungkan" mengembalikan berkas yang sama persis.

**Tinjau sebelum terbit.** Di daftar kiriman, "Tinjau" membuka soal di samping teks aslinya.
Perbaiki teks dan klasifikasinya, lalu tekan **Terbitkan**.

**Sebagian draf.** Centang soal di daftar tab Bank soal (atau tapis dulu menurut kompetisi, tahun, dan
babak), lalu "Terbitkan N soal" di bilah pilihan. Tiap paket juga punya tombol sendiri. "Jadikan draf (N)"
menarik soal yang sudah terbit kembali. Situs di GitHub Pages dibatasi 1 GB: jangan terbitkan semua draf
sekaligus bila jumlahnya ribuan.

**Semua draf sekaligus.** Tombol "Terbitkan semua draf" (tab Bank soal dan Masukan) membaca semua
draf, lalu menanyakan berapa yang terbit. Draf yang masih punya `periksa` atau `catatan` hanya ikut
bila dicentang. Satu kali terbit adalah satu commit; "Kembalikan jadi draf" di tab Bank soal
mengurungkannya tanpa menimpa soal yang sudah diubah sejak itu.

Dari baris perintah:

```sh
node scripts/intake.js                  # konversi kiriman baru di content/bank/masuk/
node scripts/intake.js <kiriman> --ulang  # konversi ulang (mengganti draf yang masih "tinjau")
```

Soal `contoh-2026-*` hanya contoh format; hapus setelah soal sungguhan masuk.

## Terjemahan otomatis

Soal berbahasa Inggris diterjemahkan ke bahasa Indonesia oleh GitHub Action *Terjemahkan soal*
(tab Actions di GitHub, *Run workflow*: pilih kompetisi dan banyaknya soal). Teks Inggrisnya
tetap disimpan dan bisa dibuka lewat tombol EN. Perlu secret `GEMINI_API_KEY`.

Penerjemah belajar dari terjemahan yang sudah ada:

- pasangan soal di `terjemahan/referensi/` dan soal bank yang sudah punya dua bahasa;
- gaya bahasa soal di buku;
- istilah di `terjemahan/glosarium.yml` dan `terjemahan/makna-ganda.yml`.

Hasil mesin ditandai `terjemahan: { oleh: mesin, jejak: ... }` dan di halaman soal tertulis bahwa
terjemahannya belum diperiksa. Begitu teks Indonesianya diperbaiki di editor, soal itu menjadi
acuan untuk terjemahan berikutnya. Bila hasilnya sudah benar tanpa perubahan, tambahkan
`diperiksa: true` di baris `terjemahan`.

Terjemahan hanya dipakai bila semua rumus, angka, gambar, dan perintah LaTeX-nya sama dengan
aslinya. Yang gagal pemeriksaan itu tetap berbahasa Inggris.

```sh
node scripts/terjemah.js status                                # sudah sampai mana
node scripts/terjemah.js jalan --kompetisi "IWYMIC" --coba     # lihat permintaannya, tanpa mengirim
```

## Soal harian

Setiap hari pukul 09.00 WIB, `scripts/harian.js` (dijalankan oleh `.github/workflows/harian.yml`)
memilih satu soal acak berstatus `terbit` sebagai soal hari ini (tingkat 1 sampai 6) dan, pada
jalan pertama setiap pekan, satu soal pekan ini (tingkat 5 sampai 10). Pilihan disimpan di
`harian.yml`; editor boleh mengganti baris di sana untuk memilih soal sendiri.
