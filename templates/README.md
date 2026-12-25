# Templat materi ajar NexStep

Tiga templat dengan tampilan yang sama: slide PowerPoint, modul Word, dan modul LaTeX. Ketiganya memuat
contoh materi yang sama, *Prinsip Sarang Merpati*, supaya kamu bisa melihat cara memakainya.

| Untuk | Mulai dari | Contoh jadi |
| --- | --- | --- |
| Slide di kelas | `powerpoint/nexstep-slide.potx` | `powerpoint/contoh-slide.pptx` |
| Modul atau lembar latihan di Word | `word/nexstep-modul.dotx` | `word/contoh-modul.docx` |
| Modul atau lembar latihan di LaTeX | `tex/nexstep.cls` dan `tex/nexstep-logo.pdf` | `tex/contoh-modul.tex` |

## PowerPoint

1. Klik dua kali `nexstep-slide.potx`. PowerPoint membuka presentasi baru, templatnya tidak berubah.
2. Tambah slide lewat **Beranda > Slide Baru** (*Home > New Slide*), lalu pilih tata letak: Judul materi, Pembatas
   bagian, Judul dan isi, Dua kolom, Definisi, Teorema, Bukti 3 langkah, Bukti 4 langkah, Contoh soal, Gambar dan
   penjelasan, Latihan, Judul saja, Penutup.
3. Klik tulisan abu-abu dan ketik. Logo dan nomor slide sudah ada di tata letak. Nomor soal di *Latihan* muncul sendiri.
4. Rumus: tekan `Alt` + `=`, lalu ketik misalnya `\sqrt(2)` atau `N/n`.
5. Tulis jawaban dan catatan untukmu sendiri di **Catatan** (*Notes*), jangan di slide.

Google Slides: unggah `contoh-slide.pptx` ke Drive, buka dengan Google Slides, lalu ganti isinya.

## Word

1. Klik dua kali `nexstep-modul.dotx`. Word membuka dokumen baru yang sudah berisi susunan modul.
2. Ganti judul di blok biru. Judul di kepala halaman berikutnya ikut berubah saat dokumen dicetak atau dibuka lagi.
3. Untuk menambah bagian, salin kotak yang sudah ada, atau pakai gaya di **Beranda > Gaya** (*Home > Styles*):
   `NexStep Definisi`, `Teorema`, `Contoh`, `Strategi`, `Catatan`, `Soal`, `Pilihan`, `Petunjuk`, `Jawaban`,
   `Pembahasan`. Nomor soal dan huruf pilihan muncul sendiri. Nomor definisi, teorema, dan contoh diketik.
4. Bukti ditulis di tabel dua kolom, *Langkah* dan *Alasan*. Tekan `Tab` di sel terakhir untuk langkah baru.
5. Edisi siswa: di panel Gaya, klik kanan `NexStep Pembahasan` > **Ubah** > **Format** > **Font** > centang
   **Tersembunyi** (*Hidden*). Ulangi untuk `Petunjuk` dan `Jawaban`. Bagikan sebagai **PDF**, karena di berkas Word
   teks tersembunyi masih bisa ditampilkan lagi.

## LaTeX

Taruh `nexstep.cls` dan `nexstep-logo.pdf` di folder yang sama dengan berkasmu, atau unggah keduanya ke Overleaf. Bisa
dengan pdfLaTeX, LuaLaTeX, dan XeLaTeX.

```latex
\documentclass[11pt,siswa]{nexstep}   % guru: petunjuk, jawaban, dan pembahasan ikut tercetak
\judul{Prinsip Sarang Merpati}
\kelas{SMP, tingkat OSN-K}
\begin{document}
\buatjudul
...
\end{document}
```

| Ditulis | Hasil |
| --- | --- |
| `\judul` `\subjudul` `\kelas` `\pertemuan` `\pengajar` `\tanggal` | keterangan di blok judul |
| `tujuan`, `definisi`, `teorema`, `lema`, `akibat`, `contoh`, `strategi`, `catatan` | kotak; nama di dalam `[...]`, misalnya `\begin{teorema}[Ceva]` |
| `bukti`, `solusi` | bukti atau penyelesaian biasa |
| `langkahbukti` dengan `\langkah{...}{alasan}` | bukti per langkah, setiap langkah dengan alasannya |
| `soal` dengan `\choices{..}{..}`, `\petunjuk{..}`, `\kunci{..}`, `\sol{..}` | soal bernomor |
| `\ruang{4cm}` | tempat menjawab, hanya di edisi siswa |
| `\khususguru{..}` | hanya di edisi guru |
| `[nsgambar]` pada `tikzpicture` | garis dan warna gambar yang seragam |

Opsi `hemat` mengganti blok judul berwarna dengan garis tepi, untuk dicetak banyak.

Berkas ini juga bisa langsung dipakai di situs: di formulir kuis atau kontes, tekan **Impor dari TeX** dan pilih
berkasnya. Soal, pilihan, jawaban, dan pembahasan terbaca sendiri.

## Aturan tampilan

- Biru muda untuk definisi, kuning muda untuk teorema, hijau muda untuk strategi. Jangan memakai kuning untuk huruf di atas putih.
- Setiap langkah bukti punya alasan. Itu inti NexStep: *Setiap langkah ada alasannya*.
- Satu gagasan per slide. Lebih baik menambah slide daripada mengecilkan huruf.
- Huruf templat Office adalah Arial dan Cambria karena umumnya ada di komputer yang memakai Office. Huruf situs, Plus Jakarta Sans, dipakai
  oleh templat LaTeX (LuaLaTeX dan XeLaTeX) kalau terpasang.

## Setelah logo atau warna berganti

Logo dibaca dari `src/assets/img/logo.svg`, warna ditulis di `buat/umum.py` dan di `tex/nexstep.cls`. Jalankan:

```sh
pip install python-pptx python-docx     # dan rsvg-convert, dari paket librsvg2-bin
python3 templates/buat/buat.py
```

Jangan menyunting berkas `.potx`, `.pptx`, `.dotx`, dan `.docx` di folder ini dengan tangan, karena perintah itu menulisnya
ulang. Ubah `buat/slide.py` atau `buat/word.py`.
