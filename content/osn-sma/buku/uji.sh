#!/bin/sh
# Uji cepat beberapa bab (edisi guru saja). Contoh: sh uji.sh ko-rekursi ge-lingkaran
# Hasil: buku-guru-bab.pdf. Sama dengan: EDISI=guru sh build.sh <bab...>
cd "$(dirname "$0")"
EDISI=guru exec sh build.sh "$@"
