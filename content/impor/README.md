# Impor soal dalam jumlah besar

`scripts/import-soal.js` memasukkan banyak soal sekaligus dari berkas **JSON** atau **CSV**
ke daftar latihan bab-bab buku. Formatnya tidak bergantung pada sumber soal: setiap baris
wajib menyebut sumbernya, tautannya, pemilik soalnya, dan izin pemakaiannya. Baris tanpa
data itu ditolak.

```sh
node scripts/import-soal.js content/impor/contoh.json           # uji coba: hanya laporan
node scripts/import-soal.js content/impor/contoh.json --write   # tulis ke bab/*.tex
```

Pastikan izin memakai soal itu sudah ada sebelum menjalankan `--write`.

## Kolom

| Kolom | Wajib | Isi |
|---|---|---|
| `id` | ya | Pengenal tetap dari sumbernya, misalnya `aops-c12345-p6789`. Dipakai agar impor ulang tidak menggandakan soal. |
| `chapter` | ya | Nama berkas bab tanpa `.tex`, misalnya `ge-sudut`. |
| `source` | ya | Label singkat yang tampil di depan soal, misalnya `AIME 2019 I/5`. |
| `source_url` | ya | Tautan ke halaman asli soal. |
| `attribution` | ya | Pemilik soal atau penulis yang dikutip, misalnya `MAA, lewat AoPS`. |
| `license` | ya | Dasar pemakaian: `izin tertulis 2026-12-20`, `CC BY 4.0`, dan sebagainya. Disimpan sebagai komentar di berkas bab, tidak tampil. |
| `statement` | ya | Soal dalam LaTeX. |
| `level` | tidak | `1`, `2`, atau `3` (bintang). Bawaan `2`. |
| `type` | tidak | `isian` atau `uraian`. |
| `hints` | tidak | Daftar petunjuk. Di CSV, pisahkan dengan `||`. |
| `solution` | tidak | Solusi (hanya untuk guru). |
| `answer` | tidak | Kunci jawaban. Satu angka membuat soal isian bisa dicek otomatis. |
| `tags` | tidak | Kata kunci untuk pencarian (belum dipakai). |

## Hasil di berkas bab

```tex
% impor: aops-c12345-p6789 | izin tertulis 2026-12-20
\item[2] \textbf{(AIME 2019 I/5)} Soal ...\sumberurl{https://...}{MAA, lewat AoPS}
    \petunjuk{...}
    \sol{...}
    \kunci{...}
```

`\sumberurl` mencetak “Sumber: …” beserta tautannya, di buku dan di situs.
