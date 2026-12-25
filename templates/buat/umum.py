"""Warna, logo, dan isi contoh yang dipakai bersama oleh slide.py dan word.py."""
import pathlib, subprocess, tempfile
AKAR = pathlib.Path(__file__).resolve().parents[2]
TEMPLAT = AKAR / 'templates'
LOGO = AKAR / 'src/assets/img/logo.svg'
BIRU, BIRU_TUA, BIRU_MUDA = '2340D6', '162C9E', 'E9EEFD'
KUNING, KUNING_MUDA = 'FFCF33', 'FFF3C4'
PAPAN, TINTA, REDUP, GARIS = '101B52', '121A3E', '59638A', 'D9E1F7'
HIJAU, HIJAU_MUDA, ABU = '1F7A4D', 'E6F4EC', 'F0F1F5'
_tmp = pathlib.Path(tempfile.mkdtemp())

def logo_png(px=512):
    p = _tmp / f'logo-{px}.png'
    subprocess.run(['rsvg-convert', '-w', str(px), '-h', str(px), str(LOGO), '-o', str(p)], check=True)
    return str(p)

def logo_pdf():
    subprocess.run(['rsvg-convert', '-f', 'pdf', '-w', '64', '-h', '64', str(LOGO), '-o', str(TEMPLAT / 'tex/nexstep-logo.pdf')], check=True)

def gambar(nama, w, h, svg):
    """PNG 3x dari SVG berukuran w x h."""
    s = _tmp / (nama + '.svg'); p = _tmp / (nama + '.png')
    s.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">{svg}</svg>')
    subprocess.run(['rsvg-convert', '-w', str(w * 3), str(s), '-o', str(p)], check=True)
    return str(p)
TITIK = [(.3, .6), (.55, 1.55), (1.6, .35), (1.25, 1.3), (1.75, 1.8)]  # contoh lima titik, persegi sisi 2
