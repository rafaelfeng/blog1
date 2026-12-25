"""Membuat ulang semua templat dari logo dan warna situs: python3 templates/buat/buat.py
Perlu: pip install python-pptx python-docx, dan rsvg-convert (paket librsvg2-bin)."""
import slide, umum, word
umum.logo_pdf(); slide.buat(); word.buat()
