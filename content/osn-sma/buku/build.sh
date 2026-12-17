#!/bin/sh
# ===========================================================================
#  Membangun buku dengan LuaLaTeX (TeX Live 2023+ atau MiKTeX terbaru).
#
#  sh build.sh                         seluruh buku, kedua edisi:
#                                      buku-guru.pdf, buku-siswa.pdf, dan
#                                      buku-materi.pdf (tanpa latihan; Kelas 3)
#  sh build.sh ge-trigonometri ...     hanya bab yang disebut (nama file di bab/,
#                                      tanpa .tex): buku-guru-bab.pdf dan
#                                      buku-siswa-bab.pdf, dengan nomor bab, soal,
#                                      petunjuk, dan halaman yang sama dengan
#                                      buku penuh.
#  EDISI=guru sh build.sh ...          hanya satu edisi (guru, siswa, atau materi; materi tidak dibuat bawaan).
#
#  File sementara (aux, log, toc) disimpan di build/guru dan build/siswa,
#  terpisah per edisi. Buku penuh dikompilasi 3 kali agar daftar isi, nomor
#  halaman, dan rujukan stabil.
# ===========================================================================
set -e
cd "$(dirname "$0")"

pilih=""
for b in "$@"; do
  b=${b%.tex}; b=${b#bab/}
  if [ ! -f "bab/$b.tex" ]; then echo "Tidak ada file bab/$b.tex"; exit 1; fi
  pilih="${pilih:+$pilih,}bab/$b"
done

for e in ${EDISI:-guru siswa}; do
  out="build/$e"
  mkdir -p "$out/bab"
  if [ -z "$pilih" ]; then
    for i in 1 2 3; do
      lualatex -interaction=nonstopmode -halt-on-error -output-directory="$out" \
        "buku-$e.tex" > "$out/kompilasi.log" || { tail -40 "$out/buku-$e.log"; exit 1; }
      [ -f "$out/buku-$e.idx" ] && makeindex -q -s osn-indeks.ist -o "$out/buku-$e.ind" "$out/buku-$e.idx"
    done
    cp "$out/buku-$e.pdf" "buku-$e.pdf"
    echo "buku-$e.pdf selesai"
  else
    if [ ! -f "$out/buku-$e.aux" ]; then
      echo "Catatan: buku penuh edisi $e belum pernah dibangun di folder ini;"
      echo "nomor halaman bab lain belum diketahui. Jalankan 'sh build.sh' sekali."
    fi
    for i in 1 2; do
      lualatex -interaction=nonstopmode -halt-on-error -output-directory="$out" \
        -jobname="buku-$e" "\def\pilihbab{$pilih}\input{buku-$e}" > "$out/kompilasi.log" \
        || { tail -40 "$out/buku-$e.log"; exit 1; }
    done
    cp "$out/buku-$e.pdf" "buku-$e-bab.pdf"
    echo "buku-$e-bab.pdf selesai ($pilih)"
  fi
  echo "  $(grep -c '^!' "$out/buku-$e.log" || true) error, $(grep -c 'undefined' "$out/buku-$e.log" || true) peringatan rujukan"
done
