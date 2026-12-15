# Panduan kompilasi

Buku ini harus dikompilasi dengan **LuaLaTeX**, karena sistem petunjuk dan solusi
ditulis dalam Lua (`osn-soal.lua`). Ada dua dokumen utama:

| File | Isi |
|---|---|
| `buku-guru.tex` | Edisi Guru: petunjuk dan Solusi Latihan Soal |
| `buku-siswa.tex` | Edisi Siswa: petunjuk saja |

Keduanya memanggil `inti.tex`, yang memuat urutan bab. Jangan kompilasi
`inti.tex` secara langsung.

## Mengapa harus dikompilasi beberapa kali

Seperti buku LaTeX lain, daftar isi, kotak *Isi Bab Ini*, dan rujukan
"soal di hlm. …" baru terisi pada kompilasi kedua. Jika hanya dikompilasi
sekali, daftar isi kosong dan buku menjadi kurang lebih 20 halaman lebih
pendek. Kompilasilah sampai stabil, biasanya 3 kali. `latexmk`, Overleaf, dan
`build.sh` melakukannya secara otomatis.

Nomor petunjuk sudah benar sejak kompilasi pertama: `osn-soal.lua` menghitung
dulu semua petunjuk di semua bab sebelum dokumen diproses.

## Overleaf

1. Unggah isi `sumber-latex.tar.gz`. Bisa juga membuat zip dari folder `buku`
   lalu memilih *New Project → Upload Project*.
2. Buka *Menu*, lalu pilih:
   - *Compiler*: **LuaLaTeX**
   - *Main document*: `buku-guru.tex` atau `buku-siswa.tex`
   - *TeX Live version*: yang terbaru
3. Klik *Recompile*. Overleaf memakai `latexmk` dan file `latexmkrc`, sehingga
   kompilasi diulang sampai stabil.

### Memeriksa satu bab saja di Overleaf

1. Kompilasi buku penuh sekali untuk edisi yang sedang diperiksa, agar nomor
   halaman semua bab tersimpan.
2. Buka `pilih-bab.tex`, hapus tanda `%` di depan `\includeonly`, lalu tulis
   bab yang ingin diperiksa dengan awalan `bab/`, dipisah koma:

   ```latex
   \includeonly{bab/ge-trigonometri,bab/ko-rekursi}
   ```

3. Klik *Recompile*. PDF hanya memuat bab yang dipilih, beserta petunjuk
   (dan pada Edisi Guru, solusinya). Nomor bab, soal, petunjuk, dan halaman
   sama dengan buku penuh. Sampul, kata pengantar, dan daftar isi dilewati
   agar cepat.
4. Sebelum mencetak buku lengkap, kembalikan tanda `%`.

Catatan: jika Anda berganti antara `buku-guru.tex` dan `buku-siswa.tex` di
proyek yang sama, kompilasi buku penuh sekali lagi sebelum memakai
`pilih-bab.tex`. Nomor halaman kedua edisi sedikit berbeda, karena Edisi Guru
mencetak baris "Solusi: hlm. …" di bawah setiap soal.

## Desktop (TeX Live / MiKTeX)

Perlu: TeX Live 2023 atau lebih baru (atau MiKTeX terbaru), dengan paket
`fira`, `newpx`, `fontawesome5`, `tcolorbox`, `etoc`, dan `pdfpages`.
TeX Live *full* sudah memuat semuanya.

**Dengan skrip (Linux, macOS, Git Bash/WSL di Windows):**

```sh
sh build.sh                              # buku penuh, kedua edisi
sh build.sh ge-trigonometri ko-rekursi   # hanya bab tertentu -> buku-guru-bab.pdf, buku-siswa-bab.pdf
EDISI=siswa sh build.sh                  # hanya satu edisi
sh uji.sh ko-rekursi                     # uji cepat satu bab, edisi guru saja
```

File sementara disimpan di `build/guru` dan `build/siswa`, terpisah per edisi.
Kompilasi per bab memakai nomor halaman dari kompilasi penuh terakhir di
folder itu, jadi jalankan `sh build.sh` sekali sebelum memakainya.

**Dengan latexmk (semua sistem, termasuk Windows tanpa sh):**

```sh
latexmk buku-guru.tex
latexmk buku-siswa.tex
```

Untuk kompilasi per bab dengan latexmk, pakai `pilih-bab.tex` seperti di
Overleaf.

**Dengan TeXstudio / VS Code:** pilih LuaLaTeX sebagai kompiler, lalu
kompilasi 3 kali. Bisa juga memakai resep `latexmk`, yang membaca `latexmkrc`.

## TeXShop (Mac)

`buku-guru.tex` dan `buku-siswa.tex` sudah memuat baris
`% !TEX TS-program = lualatex`, sehingga TeXShop otomatis memakai LuaLaTeX.

TeXShop hanya menjalankan LuaLaTeX **sekali** setiap kali tombol *Typeset*
ditekan. Daftar isi dan kotak *Isi Bab Ini* baru terisi pada kompilasi kedua,
jadi pilih salah satu cara berikut.

- **Cara cepat:** tekan *Typeset* (⌘T) tiga kali berturut-turut.
- **Cara otomatis (disarankan, cukup sekali disiapkan):**
  1. Di Finder, buka `~/Library/TeXShop/Engines/Inactive/Latexmk/`.
  2. Salin `lualatexmk.engine` ke `~/Library/TeXShop/Engines/`.
  3. Mulai ulang TeXShop.
  4. Ganti baris pertama `buku-guru.tex` dan `buku-siswa.tex` menjadi
     `% !TEX TS-program = lualatexmk`.

  Setelah itu, satu kali *Typeset* menjalankan `latexmk` dengan `latexmkrc`
  milik proyek, dan kompilasi diulang sampai stabil.

Setiap file bab dan file pendukung memuat `% !TEX root = buku-guru.tex`. Jadi,
*Typeset* dari file mana pun akan mengompilasi Edisi Guru. Untuk Edisi Siswa,
buka `buku-siswa.tex` dan tekan *Typeset* dari jendela itu. Untuk mencetak sebagian bab di TeXShop, pakai
`pilih-bab.tex` seperti di Overleaf.

Jika kotak *Isi Bab Ini* tetap kosong setelah tiga kali *Typeset*, hapus
file sementara lewat menu *File → Trash AUX Files*. Lalu hapus juga file
`.aux` di folder `bab/`, dan kompilasi tiga kali lagi. Jangan memakai
*Trash AUX Files* di antara ketiga kompilasi itu.

## Agar nomor halaman sama di semua komputer

- Selalu kompilasi sampai stabil (lihat di atas).
- Angka dan tanda kurung di dalam rumus dikunci ke TeX Gyre Pagella X di
  `gaya.tex`. Tanpa itu, newpx versi baru (misalnya MacTeX 2025) dapat memakai
  Latin Modern untuk angka di rumus.
- Fira Sans dimuat menurut nama file dari paket `fira` milik TeX, bukan dari
  font yang terpasang di sistem operasi. Dengan begitu, Fira Sans versi lain
  di komputer tidak terpakai.
- Versi TeX Live yang sangat berbeda masih dapat menggeser beberapa baris,
  karena paket `newpx` dan kernel LaTeX ikut berubah. PDF yang saya kirim
  dibangun dengan TeX Live 2023. Jika hasil Anda berbeda beberapa halaman
  setelah kompilasi stabil, versi TeX Live kemungkinan penyebabnya.

## Menambah bab

Tambahkan baris `\bab{nama-file}` di `inti.tex` pada urutan yang diinginkan.
Nama file ditulis tanpa `bab/` dan tanpa `.tex`.
