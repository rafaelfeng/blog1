"""Membuat word/nexstep-modul.dotx (templat) dan word/contoh-modul.docx (contoh materi)."""
import io, zipfile
from docx import Document
from docx.enum.style import WD_STYLE_TYPE as ST
from docx.enum.text import WD_ALIGN_PARAGRAPH as AL, WD_TAB_ALIGNMENT as TAB
from docx.oxml import parse_xml, OxmlElement
from docx.oxml.ns import qn, nsdecls
from docx.shared import Pt, Cm, RGBColor
from xml.sax.saxutils import escape
from umum import *

W, LEBAR = nsdecls('w'), 17.0   # lebar teks dalam cm
M = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"'
rgb = RGBColor.from_string
tw = lambda cm: int(round(cm * 567))

# ---- rumus Word (Insert > Equation). f'...' memakai pembantu ini
_t = lambda s, tegak=False: f'<m:r>{"<m:rPr><m:sty m:val=" + chr(34) + "p" + chr(34) + "/></m:rPr>" if tegak else ""}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">{escape(s)}</m:t></m:r>'
pecahan = lambda a, b: f'<m:f><m:num>{a}</m:num><m:den>{b}</m:den></m:f>'
akar = lambda a: f'<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>{a}</m:e></m:rad>'
kurung = lambda a, l='⌈', r='⌉': f'<m:d><m:dPr><m:begChr m:val="{l}"/><m:endChr m:val="{r}"/></m:dPr><m:e>{a}</m:e></m:d>'
R = _t
def rumus(p, isi): p._p.append(parse_xml(f'<m:oMath {M} {W}>{isi}</m:oMath>'))

def gaya(d, nama, dasar=None, jenis=ST.PARAGRAPH, huruf=None, sz=None, c=None, b=None, i=None, seb=None, ses=None, isi=None, garis=None, lanjut=None, kiri=0):
    s = d.styles[nama] if nama in [x.name for x in d.styles] else d.styles.add_style(nama, jenis)
    if dasar: s.base_style = d.styles[dasar]
    if jenis == ST.PARAGRAPH and nama not in ('Normal',): s.quick_style = True
    s.hidden = False; s.unhide_when_used = False
    f = s.font
    if huruf:
        f.name = huruf; rf = s.element.get_or_add_rPr().find(qn('w:rFonts'))
        for a in list(rf.attrib):
            if 'Theme' in a: del rf.attrib[a]
        for a in ('ascii', 'hAnsi', 'cs', 'eastAsia'): rf.set(qn('w:' + a), huruf)
    if sz: f.size = Pt(sz)
    if c: f.color.rgb = rgb(c)
    if b is not None: f.bold = b
    if i is not None: f.italic = i
    if jenis == ST.PARAGRAPH:
        pf = s.paragraph_format
        if seb is not None: pf.space_before = Pt(seb)
        if ses is not None: pf.space_after = Pt(ses)
        if isi:
            pPr = s.element.get_or_add_pPr(); g = garis or isi
            sisi = ''.join(f'<w:{k} w:val="single" w:sz="{6 if garis else 4}" w:space="{sp}" w:color="{g}"/>' for k, sp in (('top', 8), ('left', 10), ('bottom', 8), ('right', 10)))
            pPr.insert_element_before(parse_xml(f'<w:pBdr {W}>{sisi}</w:pBdr>'), 'w:shd', 'w:tabs', 'w:spacing', 'w:ind', 'w:jc', 'w:outlineLvl')
            pPr.insert_element_before(parse_xml(f'<w:shd {W} w:val="clear" w:color="auto" w:fill="{isi}"/>'), 'w:tabs', 'w:spacing', 'w:ind', 'w:jc', 'w:outlineLvl')
            pf.left_indent = Cm(.4 + kiri); pf.right_indent = Cm(.4); pf.keep_together = True
        if lanjut: s.next_paragraph_style = d.styles[lanjut]
    return s

def penomoran(d):
    """Nomor otomatis: soal (dengan pilihan A sampai E), langkah bukti, butir."""
    n = d.part.numbering_part.element
    for e in list(n): n.remove(e)
    def lv(i, fmt, txt, kiri, gtg, st=None, c=BIRU, huruf='Arial', sz=None):
        return (f'<w:lvl w:ilvl="{i}"><w:start w:val="1"/><w:numFmt w:val="{fmt}"/>' + (f'<w:pStyle w:val="{st}"/>' if st else '') +
                f'<w:lvlText w:val="{txt}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="{tw(kiri)}" w:hanging="{tw(gtg)}"/></w:pPr>'
                f'<w:rPr><w:rFonts w:ascii="{huruf}" w:hAnsi="{huruf}" w:cs="{huruf}"/><w:b/><w:color w:val="{c}"/>{f"<w:sz w:val={chr(34)}{sz}{chr(34)}/>" if sz else ""}</w:rPr></w:lvl>')
    ab = [lv(0, 'decimal', '%1.', .9, .9, 'NexStepSoal') + lv(1, 'upperLetter', '%2', 1.7, .8, 'NexStepPilihan'),
          lv(0, 'decimal', '%1', .55, .55, 'NexStepNomorLangkah'), lv(0, 'bullet', '•', .7, .5, 'ListBullet') + lv(1, 'bullet', '•', 1.3, .5),
          lv(0, 'decimal', '%1.', .7, .7, 'ListNumber')]
    for k, x in enumerate(ab): n.append(parse_xml(f'<w:abstractNum {W} w:abstractNumId="{k}"><w:multiLevelType w:val="multilevel"/>{x}</w:abstractNum>'))
    for k in range(len(ab)): n.append(parse_xml(f'<w:num {W} w:numId="{k + 1}"><w:abstractNumId w:val="{k}"/></w:num>'))

def pakai_nomor(s, num, lvl=0):
    pPr = s.element.get_or_add_pPr(); e = pPr.find(qn('w:numPr'))
    if e is not None: pPr.remove(e)
    pPr.insert_element_before(parse_xml(f'<w:numPr {W}>' + (f'<w:ilvl w:val="{lvl}"/>' if lvl else '') + f'<w:numId w:val="{num}"/></w:numPr>'), 'w:suppressLineNumbers', 'w:pBdr', 'w:shd', 'w:tabs', 'w:spacing', 'w:ind', 'w:contextualSpacing', 'w:jc', 'w:outlineLvl')

def merek(p, h, huruf=TINTA, aksen=BIRU, logo=None):
    p.add_run().add_picture(logo, height=Cm(h)); 
    for k in 'TBLR': p._p.findall('.//' + qn('wp:inline'))[-1].set('dist' + k, '0')
    g = p._p.findall('.//' + qn('wp:docPr'))[-1]; g.set('descr', 'Logo NexStep'); g.set('name', 'Logo')
    for t, c in (('  Ne', huruf), ('x', aksen), ('Step', huruf)):
        r = p.add_run(t); r.bold = True; r.font.color.rgb = rgb(c); r.font.size = Pt(h * 28.35 * .62)
        r.font.name = 'Cambria' if t == 'x' else 'Arial'; r.italic = t == 'x'
    # huruf sejajar tengah logo
    pPr = p._p.get_or_add_pPr(); pPr.append(parse_xml(f'<w:textAlignment {W} w:val="center"/>'))

def bidang(p, kode, contoh):
    for x in (f'<w:fldChar {W} w:fldCharType="begin"/>', f'<w:instrText {W} xml:space="preserve"> {kode} </w:instrText>', f'<w:fldChar {W} w:fldCharType="separate"/>', None, f'<w:fldChar {W} w:fldCharType="end"/>'):
        r = p.add_run('' if x else contoh)
        if x: r._r.append(parse_xml(x))

def dasar(judul):
    d = Document(); s = d.sections[0]
    s.page_width, s.page_height = Cm(21), Cm(29.7); s.left_margin = s.right_margin = Cm(2); s.top_margin, s.bottom_margin = Cm(2.4), Cm(2.1)
    s.header_distance, s.footer_distance = Cm(1), Cm(1); s.different_first_page_header_footer = True
    d.styles.element.find('.//' + qn('w:rPrDefault')).find('.//' + qn('w:lang')).set(qn('w:val'), 'id-ID')
    g = lambda *a, **k: gaya(d, *a, **k)
    g('Normal', huruf='Cambria', sz=11, c=TINTA, seb=0, ses=6); d.styles['Normal'].paragraph_format.line_spacing = 1.15
    for n, sz, seb in ((1, 17, 20), (2, 13, 14), (3, 11, 10)):
        h = g(f'Heading {n}', huruf='Arial', sz=sz, c=TINTA if n < 3 else BIRU, b=True, seb=seb, ses=6); h.paragraph_format.keep_with_next = True
    g('NexStep Judul', 'Normal', huruf='Arial', sz=25, c='FFFFFF', b=True, seb=16, ses=2); g('NexStep Subjudul', 'Normal', huruf='Arial', sz=13, c='FFFFFF', ses=12)
    g('NexStep Keterangan', 'Normal', huruf='Arial', sz=9.5, c='C9D2F5', ses=17)
    for nama, isi, garis in (('Tujuan', BIRU_MUDA, None), ('Definisi', BIRU_MUDA, None), ('Teorema', KUNING_MUDA, None), ('Contoh', 'FFFFFF', '9AA8EA'), ('Strategi', HIJAU_MUDA, None), ('Catatan', ABU, None)):
        g('NexStep ' + nama, 'Normal', isi=isi, garis=garis, seb=0, ses=0)
    k = g('NexStep Soal', 'Normal', seb=12, ses=4); k.paragraph_format.keep_with_next = True
    g('NexStep Pilihan', 'Normal', ses=1)
    for nama, isi in (('Petunjuk', KUNING_MUDA), ('Jawaban', HIJAU_MUDA), ('Pembahasan', BIRU_MUDA)):
        g('NexStep ' + nama, 'Normal', sz=10, isi=isi, seb=0, ses=0, kiri=.9)
    g('NexStep Nomor Langkah', 'Normal', ses=0); g('NexStep Alasan', 'Normal', sz=10, c=REDUP, ses=0); g('NexStep Gambar', 'Normal', seb=8, ses=8); d.styles['NexStep Gambar'].paragraph_format.alignment = AL.CENTER
    g('NexStep Jarak', 'Normal', sz=5, ses=0)
    for nama, c in (('Biru', BIRU_TUA), ('Hijau', HIJAU), ('Tinta', TINTA)): g('NexStep Kata ' + nama, jenis=ST.CHARACTER, huruf='Arial', sz=9.5, c=c, b=True)
    g('List Bullet', ses=3); g('List Number', ses=3); penomoran(d)
    for n, a in (('NexStep Soal', (1,)), ('NexStep Pilihan', (1, 1)), ('NexStep Nomor Langkah', (2,)), ('List Bullet', (3,)), ('List Number', (4,))): pakai_nomor(d.styles[n], *a)
    d.styles.element.append(parse_xml(f'<w:style {W} w:type="table" w:customStyle="1" w:styleId="NexStepTabel"><w:name w:val="NexStep Tabel"/><w:basedOn w:val="TableNormal"/><w:uiPriority w:val="1"/><w:qFormat/>'
        f'<w:tblPr><w:tblBorders><w:bottom w:val="single" w:sz="4" w:space="0" w:color="{GARIS}"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="{GARIS}"/></w:tblBorders>'
        f'<w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr>'
        f'<w:tblStylePr w:type="firstRow"><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:b/><w:color w:val="{BIRU_TUA}"/><w:sz w:val="19"/></w:rPr><w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="{BIRU_MUDA}"/></w:tcPr></w:tblStylePr></w:style>'))
    logo = logo_png(256)
    h = s.header; h.is_linked_to_previous = False; p = h.paragraphs[0]; merek(p, .6, logo=logo)
    t = d.styles['Header'].element.find('.//' + qn('w:tabs')); t.getparent().remove(t)
    p.paragraph_format.tab_stops.add_tab_stop(Cm(LEBAR), TAB.RIGHT); p.add_run('\t'); a = len(p.runs)
    bidang(p, 'STYLEREF "NexStep Judul"', judul)
    for r in p.runs[a:]: r.font.name = 'Arial'; r.font.size = Pt(9); r.font.color.rgb = rgb(REDUP)
    for f in (s.footer, s.first_page_footer):
        f.is_linked_to_previous = False; p = f.paragraphs[0]; p.alignment = AL.RIGHT; bidang(p, 'PAGE', '1')
        for r in p.runs: r.font.name = 'Arial'; r.font.size = Pt(9); r.bold = True
    s.first_page_header.is_linked_to_previous = False
    d.settings.element.find(qn('w:zoom')).set(qn('w:percent'), '100')
    d.logo = logo; c = d.core_properties; c.author = 'NexStep'; c.last_modified_by = 'NexStep'; c.title = judul; c.language = 'id-ID'; c.comments = ''
    return d

def tabel(d, kol, baris, judul_baris=True):
    t = d.add_table(baris, len(kol)); t.autofit = False
    for i, w in enumerate(kol):
        t.columns[i].width = Cm(w)
        for c in t.columns[i].cells: c.width = Cm(w)
    return t

def blok_judul(d, judul, sub, ket):
    t = tabel(d, (12.5, 4.5), 1); pr = t._tbl.tblPr
    pr.insert_element_before(parse_xml(f'<w:tblCellMar {W}><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar>'), 'w:tblLook')
    for c in t.rows[0].cells: c._tc.get_or_add_tcPr().append(parse_xml(f'<w:shd {W} w:val="clear" w:color="auto" w:fill="{PAPAN}"/>'))
    a, b = t.rows[0].cells
    a._tc.tcPr.append(parse_xml(f'<w:tcMar {W}><w:left w:w="400" w:type="dxa"/></w:tcMar>'))
    b._tc.tcPr.append(parse_xml(f'<w:vAlign {W} w:val="bottom"/>'))
    # jarak lewat paragraf: Word memakai margin atas dan bawah terbesar untuk seluruh baris
    merek(a.paragraphs[0], .85, 'FFFFFF', KUNING, d.logo); a.paragraphs[0].paragraph_format.space_before = Pt(17)
    for x, s in ((judul, 'Judul'), (sub, 'Subjudul'), (ket, 'Keterangan')): a.add_paragraph(x, 'NexStep ' + s)
    n, u = 7, 18
    svg = f'<rect width="{(n + 1) * u}" height="{n * u}" fill="#{PAPAN}"/>' + ''.join(f'<rect x="{i * u}" y="{(n - i) * u}" width="{u}" height="{i * u}" fill="{"#" + KUNING if i == n else "#fff"}" fill-opacity="{1 if i == n else .06 + .05 * i}"/>' for i in range(1, n + 1))
    p = b.paragraphs[0]; p.alignment = AL.RIGHT; p.paragraph_format.space_after = Pt(0); p.paragraph_format.line_spacing = 1
    p.add_run().add_picture(gambar('tangga', (n + 1) * u, n * u, svg), width=Cm(4.4)); p._p.find('.//' + qn('wp:docPr')).set('descr', '')
    d.add_paragraph(style='NexStep Jarak').paragraph_format.space_after = Pt(6)

class Tulis:
    """Paragraf dari potongan: teks biasa, atau ('r', rumus)."""
    def __init__(self, d): self.d = d
    def isi(self, p, potong):
        for x in ([potong] if isinstance(potong, (str, tuple)) else potong):
            rumus(p, x[1]) if isinstance(x, tuple) else p.add_run(x)
        return p
    def p(self, potong, st=None): return self.isi(self.d.add_paragraph(style=st), potong)
    def kotak(self, st, kata, nama, *isi, warna='Biru'):
        p = self.d.add_paragraph(style='NexStep ' + st); p.paragraph_format.keep_with_next = True
        p.add_run(kata, 'NexStep Kata ' + warna)
        if nama: r = p.add_run('  ' + nama); r.font.name = 'Arial'; r.font.size = Pt(9.5)
        for x in isi: self.p(x, 'NexStep ' + st)
        self.jarak()
    def bantu(self, st, isi, warna): q = self.d.add_paragraph(style='NexStep ' + st); q.add_run(st + '  ', 'NexStep Kata ' + warna); self.isi(q, isi); self.jarak(0)
    def jarak(self, pt=5): self.d.add_paragraph(style='NexStep Jarak').paragraph_format.space_after = Pt(pt)
    def langkah(self, *baris):
        t = tabel(self.d, (10.5, 6.5), len(baris) + 1); t.style = self.d.styles['NexStep Tabel']
        t._tbl.tblPr.insert_element_before(parse_xml(f'<w:tblInd {W} w:w="120" w:type="dxa"/>'), 'w:tblBorders', 'w:shd', 'w:tblLayout', 'w:tblCellMar', 'w:tblLook')
        for c, x in zip(t.rows[0].cells, ('Langkah', 'Alasan')): c.paragraphs[0].add_run(x, 'NexStep Kata Biru'); c.paragraphs[0].paragraph_format.space_after = Pt(0)
        t.rows[0]._tr.get_or_add_trPr().append(parse_xml(f'<w:tblHeader {W}/>'))
        for r, (a, b) in zip(t.rows[1:], baris):
            r._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {W}/>'))
            for c, x, s in zip(r.cells, (a, b), ('Nomor Langkah', 'Alasan')): c.paragraphs[0].style = self.d.styles['NexStep ' + s]; self.isi(c.paragraphs[0], x)
        self.jarak()

Nn = lambda: kurung(pecahan(R('N'), R('n')))
def contoh(d):
    T, q = Tulis(d), lambda x: ('r', R(x) if '<' not in x else x)
    blok_judul(d, 'Prinsip Sarang Merpati', 'Kombinatorika dasar', 'SMP, tingkat OSN-K   ·   Pertemuan 1   ·   Nama pengajar')
    T.kotak('Tujuan', 'Setelah materi ini kamu bisa', '', '1.  mengenali benda dan kotak dalam sebuah soal,', '2.  menulis bukti dengan prinsip sarang merpati, langkah demi langkah,', '3.  memilih kotak sendiri untuk soal geometri dan bilangan.')
    d.add_heading('Gagasan utama', 1)
    T.p('Tiga merpati masuk ke dua sarang. Pasti ada sarang yang berisi paling sedikit dua merpati. Kita tidak tahu sarang yang mana, tetapi kita yakin sarang itu ada.')
    T.kotak('Definisi', 'Definisi 1', 'Pembagian ke dalam kotak', ['Membagi ', q('N'), ' benda ke dalam ', q('n'), ' kotak berarti menaruh setiap benda di tepat satu kotak. Sebuah kotak boleh kosong.'])
    T.kotak('Teorema', 'Teorema 1', 'Prinsip sarang merpati', ['Jika ', q('N'), ' benda dibagi ke dalam ', q('n'), ' kotak, ada kotak yang berisi paling sedikit ', q(Nn()), ' benda.'], warna='Tinta')
    d.add_heading('Bukti', 3)
    T.langkah((['Andaikan setiap kotak berisi kurang dari ', q(Nn()), ' benda.'], 'Kita memakai bukti dengan kontradiksi.'),
              (['Setiap kotak berisi kurang dari ', q(pecahan(R('N'), R('n'))), ' benda.'], ['Bilangan bulat yang kurang dari ', q(kurung(R('x'))), ' juga kurang dari ', q('x'), '.']),
              (['Banyak semua benda kurang dari ', q(R('n·') + pecahan(R('N'), R('n')) + R('=N')), '.'], ['Jumlahkan isi ', q('n'), ' kotak.']),
              ('Ini mustahil, jadi pengandaian tadi salah.', ['Banyak semua benda tepat ', q('N'), '.']))
    T.kotak('Strategi', 'Strategi', '', 'Tanyakan dua hal: apa bendanya, dan apa kotaknya? Biasanya benda sudah ada di soal, sedangkan kotak harus kamu buat sendiri.', warna='Hijau')
    d.add_heading('Contoh', 1)
    T.kotak('Contoh', 'Contoh 1', 'Lima titik di dalam persegi', ['Lima titik terletak di dalam persegi dengan panjang sisi ', q('2'), '. Buktikan bahwa ada dua titik yang jaraknya paling jauh ', q(akar(R('2'))), '.'])
    d.add_heading('Penyelesaian', 3)
    T.p(['Bagi persegi itu menjadi empat persegi satuan. Ada lima titik dan empat persegi, jadi ada persegi satuan yang memuat paling sedikit dua titik, karena ', q(kurung(pecahan(R('5'), R('4'))) + R('=2')),
         '. Titik pada garis batas kita masukkan ke salah satu persegi di sebelahnya. Jarak dua titik di dalam satu persegi satuan paling jauh sama dengan diagonalnya, yaitu ', q(akar(R('2'))), '.'])
    u = 100; P = [(10 + a * u, 10 + (2 - b) * u) for a, b in TITIK]
    svg = (f'<rect x="110" y="10" width="100" height="100" fill="#{BIRU_MUDA}"/><path d="M10 10H210V210H10ZM110 10V210M10 110H210" fill="none" stroke="#{TINTA}" stroke-width="2"/>'
           f'<path d="M{P[3][0]} {P[3][1]}L{P[4][0]} {P[4][1]}" stroke="#{BIRU}" stroke-width="3"/>' + ''.join(f'<circle cx="{a}" cy="{b}" r="5" fill="#{BIRU}"/>' for a, b in P))
    p = d.add_paragraph(style='NexStep Gambar'); p.add_run().add_picture(gambar('titik', 220, 220, svg), width=Cm(4.4)); p._p.find('.//' + qn('wp:docPr')).set('descr', 'Persegi dibagi empat, dengan lima titik. Dua titik berada di persegi kecil yang sama.')
    d.add_heading('Latihan', 1)
    T.p('Sebuah laci berisi banyak kaus kaki berwarna merah, biru, dan putih. Paling sedikit berapa kaus kaki yang harus diambil tanpa melihat supaya pasti ada dua yang warnanya sama?', 'NexStep Soal')
    for x in '23456': T.p(q(x), 'NexStep Pilihan')
    T.jarak(); T.bantu('Jawaban', 'C', 'Hijau'); T.bantu('Pembahasan', 'Kotaknya adalah tiga warna. Tiga kaus kaki bisa berbeda warna semua, sedangkan empat kaus kaki pasti memuat dua yang sewarna.', 'Biru')
    T.p(['Enam bilangan berbeda dipilih dari ', q('1, 2, 3, …, 10'), '. Buktikan bahwa ada dua di antaranya yang jumlahnya ', q('11'), '.'], 'NexStep Soal')
    T.bantu('Petunjuk', ['Pasangkan bilangan yang jumlahnya ', q('11'), '.'], 'Tinta')
    T.bantu('Pembahasan', ['Kotaknya adalah lima pasangan ', q('{1, 10}, {2, 9}, {3, 8}, {4, 7}, {5, 6}'), '. Enam bilangan masuk ke lima pasangan, jadi ada pasangan yang kedua anggotanya terpilih.'], 'Biru')

def templat(d):
    T = Tulis(d)
    blok_judul(d, 'Judul materi', 'Topik', 'Kelas   ·   Pertemuan   ·   Nama pengajar')
    T.kotak('Tujuan', 'Setelah materi ini kamu bisa', '', '1.  tujuan pertama,', '2.  tujuan kedua.')
    d.add_heading('Nama bagian', 1); T.p('Ketik penjelasan di sini.')
    T.kotak('Definisi', 'Definisi 1', 'Nama istilah', 'Ketik definisi.'); T.kotak('Teorema', 'Teorema 1', 'Nama teorema', 'Ketik teorema.', warna='Tinta')
    d.add_heading('Bukti', 3); T.langkah(('Ketik langkah. Tekan Tab di sel terakhir untuk baris baru.', 'Mengapa langkah ini boleh?'), ('Langkah berikutnya.', 'Alasannya.'))
    T.kotak('Strategi', 'Strategi', '', 'Ketik saran cara berpikir.', warna='Hijau'); T.kotak('Contoh', 'Contoh 1', 'Nama contoh', 'Ketik soal contoh.')
    d.add_heading('Penyelesaian', 3); T.p('Ketik penyelesaian.'); T.kotak('Catatan', 'Catatan', '', 'Ketik hal yang sering keliru.')
    d.add_heading('Latihan', 1); T.p('Ketik soal pertama.', 'NexStep Soal')
    for x in ('Pilihan pertama', 'Pilihan kedua', 'Pilihan ketiga', 'Pilihan keempat', 'Pilihan kelima'): T.p(x, 'NexStep Pilihan')
    T.jarak(); T.bantu('Petunjuk', 'Ketik petunjuk.', 'Tinta'); T.bantu('Jawaban', 'A', 'Hijau'); T.bantu('Pembahasan', 'Ketik pembahasan.', 'Biru')
    T.p('Ketik soal berikutnya.', 'NexStep Soal')

def simpan(d, ke, templat=False):
    b = io.BytesIO(); d.save(b)
    with zipfile.ZipFile(b) as z, zipfile.ZipFile(ke, 'w') as o:
        for n in z.namelist():
            x = z.read(n)
            if n == '[Content_Types].xml' and templat: x = x.replace(b'wordprocessingml.document.main', b'wordprocessingml.template.main')
            o.writestr(zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)), x, zipfile.ZIP_DEFLATED)

def buat():
    (TEMPLAT / 'word').mkdir(exist_ok=True)
    d = dasar('Judul materi'); templat(d); simpan(d, TEMPLAT / 'word/nexstep-modul.dotx', True)
    d = dasar('Prinsip Sarang Merpati'); contoh(d); simpan(d, TEMPLAT / 'word/contoh-modul.docx')
if __name__ == '__main__': buat()
