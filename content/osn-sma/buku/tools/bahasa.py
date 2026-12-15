"""Penyeragaman bahasa dan gaya v4 (idempoten). Jalankan: python3 tools/bahasa.py [--tulis]"""
import re, glob, sys

KATA = [
    (r'\bdimana\b', 'di mana'), (r'\bDimana\b', 'Di mana'),
    (r'\bdiatas\b', 'di atas'), (r'\bDiatas\b', 'Di atas'),
    (r'\bdibawah\b', 'di bawah'), (r'\bDibawah\b', 'Di bawah'),
    (r'\bTentunkanlah\b', 'Tentukan'), (r'\bTentukanlah\b', 'Tentukan'), (r'\btentukanlah\b', 'tentukan'),
    (r'\bCarilah\b', 'Tentukan'), (r'\bcarilah\b', 'tentukan'),
    (r'\bHitunglah\b', 'Hitung'), (r'\bhitunglah\b', 'hitung'),
    (r'\bBuktikanlah\b', 'Buktikan'), (r'\bbuktikanlah\b', 'buktikan'),
    (r'\briil\b', 'real'), (r'\bRiil\b', 'Real'),
    (r'\btalibusur\b', 'tali busur'), (r'\bTalibusur\b', 'Tali busur'),
    (r'\bsegi ?empat (siklik|siklis)\b', 'segiempat tali busur'),
    (r'\bSegi ?empat (siklik|siklis)\b', 'Segiempat tali busur'),
    (r'\btitik bagi\b', 'titik pusat lingkaran dalam'),
    (r"Nesbit's Inequality", 'Ketaksamaan Nesbitt'), (r'\bNesbit\b', 'Nesbitt'),
    (r'\$foodcourt\$', r'\\emph{food court}'),
    (r'\bakiabtnya\b', 'akibatnya'), (r'\bcaqra\b', 'cara'), (r'\bbarparitas\b', 'berparitas'),
    (r'\bkontruksi\b', 'konstruksi'), (r'\btrapezium\b', 'trapesium'), (r'\bplat nomer\b', 'pelat nomor'),
    (r'rata- rata', 'rata-rata'), (r'\baritmatik\b', 'aritmetik'), (r'\baritmatika\b', 'aritmetika'),
    (r'\bJadi disimpulkan\b', 'Jadi,'), (r'\bdisimpulkan\b', 'diperoleh'),
    (r'\bdidapat\b', 'diperoleh'), (r'\bDidapat\b', 'Diperoleh'), (r'\bdidapatkan\b', 'diperoleh'),
    (r'\bTinjau bahwa\b', 'Perhatikan bahwa'), (r'\btinjau bahwa\b', 'perhatikan bahwa'),
    (r'\bpersegipanjang\b', 'persegi panjang'), (r'\bsegi-empat\b', 'segiempat'),
    (r'\bmerupakan bilangan real positif\b', 'bilangan real positif'),
    (r'\bnilai dari\b', 'nilai'),
    (r'\bJadi (?=[^,])', 'Jadi, '),
    (r'\bMaka,? ', 'Maka '),
    (r'…', r'\\dots'),
]

# tanda sumber di awal soal -> \textbf{(Sumber)}
SUMBER = [
    r'\{\\bf\s*\{?\s*\((?P<s>[^(){}]*(?:\([^()]*\)[^(){}]*)?)\)\s*\}?\s*\}',      # {\bf(X)} {\bf (X)} {\bf{(X)}}
    r'\\textbf\{\s*\(\s*\{?(?P<s>[^(){}]*?)\}?\s*\)\s*\}',                       # \textbf{(X)} \textbf{({X})}
    r'\(\s*\{\\bf\s+(?P<s>[^(){}]*?)\}\s*\)',                                     # ({\bf X})
    r'\((?P<s>[A-Z][A-Za-z\. ]+ \d{4}[^()]*?)\)',                                 # (India 2002)
]


def rapikan(s):
    n = 0
    for a, b in KATA:
        s, k = re.subn(a, b, s)
        n += k
    # $$ ... $$ -> \[ ... \]
    s, k = re.subn(r'\$\$(.+?)\$\$', lambda m: r'\[' + m.group(1) + r'\]', s, flags=re.S)
    n += k
    # titik-titik
    s, k = re.subn(r'(?<=[A-Za-z0-9\)])\s*\.{3,4}(?=\s*$|\s*\n|\s*[A-Z?]|\s*\\end|\s*\})', r' \\dots', s, flags=re.M)
    n += k
    s, k = re.subn(r'(?<!\\)\.\.\.\.?', r'\\dots', s)
    s = '\n'.join(L.replace('\\dots', '...') if '\\foreach' in L else L for L in s.split('\n'))  # TikZ butuh ...
    n += k
    # sumber
    def sumber(m):
        t = m.group('s').strip()
        t = re.sub(r'\\textbf\{|\\bf\s*|[{}]', '', t).strip()
        return r'\textbf{(%s)}' % t
    lines = s.split('\n')
    for i, L in enumerate(lines):
        m = re.match(r'(\s*\\item(?:\[\d\])?\s*)(.*)', L)
        if not m:
            continue
        head, rest = m.group(1), m.group(2)
        for pat in SUMBER:
            mm = re.match(pat, rest)
            if mm:
                rest = sumber(mm) + ' ' + rest[mm.end():].lstrip()
                n += 1
                break
        lines[i] = head.rstrip() + ' ' + rest if head.rstrip().endswith(']') or rest else head + rest
    s = '\n'.join(lines)
    return s, n


if __name__ == '__main__':
    tot = 0
    for p in sorted(glob.glob('bab/*.tex')):
        s0 = open(p).read()
        s, n = rapikan(s0)
        tot += n
        if '--tulis' in sys.argv and s != s0:
            open(p, 'w').write(s)
        print(p, n)
    print(tot)
