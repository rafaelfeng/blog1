"""Membuat powerpoint/nexstep-slide.potx (tata letak) dan powerpoint/contoh-slide.pptx (contoh materi)."""
import copy, io, zipfile
from lxml import etree
from pptx import Presentation
from pptx.util import Inches, Emu
from pptx.opc.package import Part
from pptx.opc.packuri import PackURI
from pptx.opc.constants import RELATIONSHIP_TYPE as RT, CONTENT_TYPE as CT
from pptx.parts.slide import SlideLayoutPart
from xml.sax.saxutils import escape
from umum import *

NS = ('xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
      'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
      'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"')
E = lambda x: int(round(x * 914400))
# warna tema: huruf, latar, dan aksen; nama tema dipakai supaya semua ikut berubah lewat Desain > Varian
TEMA = dict(dk1=TINTA, lt1='FFFFFF', dk2=PAPAN, lt2=BIRU_MUDA, accent1=BIRU, accent2=KUNING, accent3=HIJAU,
            accent4=BIRU_TUA, accent5=REDUP, accent6='A86A00', hlink=BIRU, folHlink=REDUP)

def warna(c, alfa=None):
    a = f'<a:alpha val="{alfa}"/>' if alfa else ''
    if c in ('tx1', 'bg1', 'tx2', 'bg2') or c.startswith('accent'):
        return f'<a:schemeClr val="{c}">{a}</a:schemeClr>'
    return f'<a:srgbClr val="{c}">{a}</a:srgbClr>'

class Lembar:
    """Kumpulan bentuk untuk satu tata letak."""
    def __init__(self): self.x, self.id = [], 1
    def _id(self): self.id += 1; return self.id
    def bentuk(self, x, y, w, h, isi=None, alfa=None, geom='rect', garis=None, adj=None, nama='Bidang'):
        i = self._id()
        av = f'<a:avLst><a:gd name="adj" fmla="val {adj}"/></a:avLst>' if adj is not None else '<a:avLst/>'
        f = f'<a:solidFill>{warna(isi, alfa)}</a:solidFill>' if isi else '<a:noFill/>'
        l = f'<a:ln w="9525"><a:solidFill>{warna(garis)}</a:solidFill></a:ln>' if garis else '<a:ln><a:noFill/></a:ln>'
        self.x.append(f'<p:sp><p:nvSpPr><p:cNvPr id="{i}" name="{nama} {i}"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>'
            f'<a:xfrm><a:off x="{E(x)}" y="{E(y)}"/><a:ext cx="{E(w)}" cy="{E(h)}"/></a:xfrm><a:prstGeom prst="{geom}">{av}</a:prstGeom>{f}{l}</p:spPr>'
            '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="id-ID"/></a:p></p:txBody></p:sp>')
    def petak(self, w=13.333, h=7.5, s=.5, c='bg1', alfa=9000):
        i, W, H, S = self._id(), E(w), E(h), E(s)
        p = ''.join(f'<a:moveTo><a:pt x="{x}" y="0"/></a:moveTo><a:lnTo><a:pt x="{x}" y="{H}"/></a:lnTo>' for x in range(S, W, S))
        p += ''.join(f'<a:moveTo><a:pt x="0" y="{y}"/></a:moveTo><a:lnTo><a:pt x="{W}" y="{y}"/></a:lnTo>' for y in range(S, H, S))
        self.x.append(f'<p:sp><p:nvSpPr><p:cNvPr id="{i}" name="Kertas berpetak"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>'
            f'<a:xfrm><a:off x="0" y="0"/><a:ext cx="{W}" cy="{H}"/></a:xfrm><a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/>'
            f'<a:pathLst><a:path w="{W}" h="{H}" fill="none">{p}</a:path></a:pathLst></a:custGeom><a:noFill/><a:ln w="6350"><a:solidFill>{warna(c, alfa)}</a:solidFill></a:ln></p:spPr>'
            '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="id-ID"/></a:p></p:txBody></p:sp>')
    def tangga(self, n, s=.5):
        """Anak tangga di atas petak, yang terakhir kuning."""
        for i in range(1, n + 1):
            akhir = i == n
            self.bentuk(13.333 - (n - i + 1) * s, 7.5 - i * s, s, i * s, 'accent2' if akhir else 'bg1', None if akhir else 8000 + 22000 * i // n, nama='Langkah')
    def teks(self, x, y, w, h, runs, sz=11, algn='l', anchor='ctr'):
        i = self._id()
        self.x.append(f'<p:sp><p:nvSpPr><p:cNvPr id="{i}" name="Teks {i}"/><p:cNvSpPr txBox="1"/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>'
            f'<a:xfrm><a:off x="{E(x)}" y="{E(y)}"/><a:ext cx="{E(w)}" cy="{E(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>'
            f'<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="{anchor}"/><a:lstStyle/><a:p><a:pPr algn="{algn}"/>{runs}</a:p></p:txBody></p:sp>')
    def merek(self, x, y, h, huruf='tx1', aksen='accent1'):
        i = self._id()
        self.x.append(f'<p:pic><p:nvPicPr><p:cNvPr id="{i}" name="Logo" descr="Logo NexStep"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr userDrawn="1"/></p:nvPicPr>'
            f'<p:blipFill><a:blip r:embed="LOGO"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="{E(x)}" y="{E(y)}"/><a:ext cx="{E(h)}" cy="{E(h)}"/></a:xfrm>'
            '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>')
        sz = int(h * 72 * .62) * 100
        r = lambda t, c, f='': f'<a:r><a:rPr lang="id-ID" sz="{sz}" b="1"{" i=" + chr(34) + "1" + chr(34) if f else ""}><a:solidFill>{warna(c)}</a:solidFill>{f}</a:rPr><a:t>{t}</a:t></a:r>'
        self.teks(x + h * 1.3, y, h * 5, h, r('Ne', huruf) + r('x', aksen, '<a:latin typeface="Cambria"/>') + r('Step', huruf))
    def nomor(self, c='accent5'):
        self.teks(11.6, 6.86, 1.13, .3, f'<a:fld id="{{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}}" type="slidenum"><a:rPr lang="id-ID" sz="1100" b="1"><a:solidFill>{warna(c)}</a:solidFill></a:rPr><a:t>‹#›</a:t></a:fld>', algn='r')
    def tempat(self, jenis, idx, x, y, w, h, prompt, sz=20, c='tx1', b=0, anchor='t', butir=False, nama=None, algn='l', nomor=False, jarak=600, tanda='accent1'):
        """Placeholder: tempat isi yang bisa diketik."""
        i = self._id()
        ph = f'<p:ph type="{jenis}"' + (f' idx="{idx}"' if idx else '') + '/>' if jenis else f'<p:ph idx="{idx}"/>'
        lv = ''
        for k in range(1, 6):
            z = max(sz - 2 * (k - 1), 14) * 100 if sz >= 14 else sz * 100
            if nomor and k == 1: bu, ml = f'<a:buClr>{warna("accent1")}</a:buClr><a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"/>', 'marL="457200" indent="-457200"'
            elif butir or k > 1: bu, ml = f'<a:buClr>{warna(tanda)}</a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/>', f'marL="{285750 * k}" indent="-285750"'
            else: bu, ml = '<a:buNone/>', 'marL="0" indent="0"'
            lv += (f'<a:lvl{k}pPr {ml} algn="{algn}"><a:lnSpc><a:spcPct val="{95 if b else 105}000"/></a:lnSpc><a:spcBef><a:spcPts val="{jarak if jenis != "title" and k == 1 else 200}"/></a:spcBef>{bu}'
                   f'<a:defRPr sz="{z}" b="{b}"><a:solidFill>{warna(c)}</a:solidFill></a:defRPr></a:lvl{k}pPr>')
        self.x.append(f'<p:sp><p:nvSpPr><p:cNvPr id="{i}" name="{nama or prompt[:24]}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>{ph}</p:nvPr></p:nvSpPr><p:spPr>'
            f'<a:xfrm><a:off x="{E(x)}" y="{E(y)}"/><a:ext cx="{E(w)}" cy="{E(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
            f'<p:txBody><a:bodyPr lIns="0" tIns="0" rIns="0" bIns="0" anchor="{anchor}"><a:normAutofit/></a:bodyPr><a:lstStyle>{lv}</a:lstStyle>'
            f'<a:p><a:r><a:rPr lang="id-ID"/><a:t>{escape(prompt)}</a:t></a:r></a:p></p:txBody></p:sp>')
    def judul(self, prompt='Ketik judul slide'):
        self.tempat('title', None, .6, .5, 12.13, .85, prompt, 32, b=1, anchor='ctr', nama='Judul')
    def pohon(self):
        return ('<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/>'
                '<a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>' + ''.join(self.x) + '</p:spTree>')

def kotak(L, x, y, w, h, isi=None, garis=None):
    L.bentuk(x, y, w, h, isi, geom='roundRect', garis=garis, adj=int(.14 / min(w, h) * 100000), nama='Kotak')

def tata_letak():
    """[(nama, latar, Lembar, tampilkan bentuk master)]"""
    d = []
    L = Lembar(); L.petak(); L.tangga(8); L.merek(1, 1, .6, 'bg1', 'accent2')
    L.tempat('ctrTitle', None, 1, 2.45, 8.6, 1.6, 'Ketik judul materi', 48, 'bg1', 1, 'b', nama='Judul')
    L.tempat('subTitle', 1, 1, 4.25, 8, .6, 'Ketik topik atau subjudul', 24, 'bg1', nama='Subjudul')
    L.tempat('body', 10, 1, 6.05, 7.4, .5, 'Kelas, pertemuan, nama pengajar', 16, 'bg2', anchor='ctr', nama='Keterangan')
    d.append(('Judul materi', 'tx2', L, 0))
    L = Lembar(); L.petak(alfa=14000); L.tangga(4)
    L.tempat('body', 10, 1, 2.1, 3, .9, '1', 54, 'accent2', 1, 'b', nama='Nomor bagian')
    L.tempat('title', None, 1, 3.1, 9.5, .95, 'Ketik nama bagian', 44, 'bg1', 1, nama='Judul')
    L.tempat('body', 11, 1, 4.25, 9, 1, 'Satu kalimat tentang isi bagian ini', 20, 'bg1', nama='Keterangan')
    d.append(('Pembatas bagian', 'accent1', L, 0))
    L = Lembar(); L.judul()
    L.tempat(None, 1, .6, 1.7, 12.13, 4.8, 'Ketik isi, atau pilih ikon untuk tabel, grafik, dan gambar', 24, butir=True, nama='Isi', jarak=1000)
    d.append(('Judul dan isi', None, L, 1))
    L = Lembar(); L.judul()
    for k, x in enumerate((.6, 6.87)):
        L.tempat('body', 10 + k, x, 1.7, 5.86, .5, 'Judul kolom', 20, 'accent1', 1, 'ctr', nama='Judul kolom')
        L.tempat(None, 1 + k, x, 2.35, 5.86, 4.15, 'Isi kolom', 20, butir=True, nama='Isi kolom')
    d.append(('Dua kolom', None, L, 1))
    for nama, isi, c, contoh in (('Definisi', 'bg2', 'accent4', 'Definisi 1. Nama istilah'), ('Teorema', KUNING_MUDA, 'tx1', 'Teorema 1. Nama teorema')):
        L = Lembar(); L.judul(); kotak(L, .6, 1.7, 12.13, 2.45, isi)
        L.tempat('body', 10, .95, 1.95, 11.4, .4, contoh, 18, c, 1, 'ctr', nama='Nama')
        L.tempat('body', 1, .95, 2.5, 11.4, 1.45, f'Ketik bunyi {nama.lower()}', 24, nama='Bunyi')
        L.tempat(None, 2, .6, 4.5, 12.13, 2, 'Contoh, bukan contoh, atau penjelasan', 20, butir=True, nama='Penjelasan')
        d.append((nama, None, L, 1))
    for n in (3, 4):
        L = Lembar(); L.judul('Ketik yang dibuktikan'); t = 4.55 / n
        L.teks(8.6, 1.5, 4.13, .35, f'<a:r><a:rPr lang="id-ID" sz="1400" b="1"><a:solidFill>{warna("accent5")}</a:solidFill></a:rPr><a:t>Alasan</a:t></a:r>')
        L.teks(1.5, 1.5, 4.13, .35, f'<a:r><a:rPr lang="id-ID" sz="1400" b="1"><a:solidFill>{warna("accent5")}</a:solidFill></a:rPr><a:t>Langkah</a:t></a:r>')
        for k in range(n):
            y = 1.95 + k * t
            kotak(L, .6, y, 7.6, t - .15, 'bg2')
            L.bentuk(.8, y + (t - .15) / 2 - .24, .48, .48, 'accent1', geom='ellipse', nama='Nomor')
            L.teks(.8, y + (t - .15) / 2 - .24, .48, .48, f'<a:r><a:rPr lang="id-ID" sz="1600" b="1"><a:solidFill>{warna("bg1")}</a:solidFill></a:rPr><a:t>{k + 1}</a:t></a:r>', algn='ctr')
            L.tempat('body', 10 + k, 1.5, y + .08, 6.5, t - .31, f'Langkah {k + 1}', 20, anchor='ctr', nama=f'Langkah {k + 1}', jarak=0)
            L.tempat('body', 20 + k, 8.6, y + .08, 4.13, t - .31, 'Mengapa boleh?', 16, 'accent5', anchor='ctr', nama=f'Alasan {k + 1}', jarak=0)
        d.append((f'Bukti {n} langkah', None, L, 1))
    L = Lembar(); L.judul('Contoh 1. Ketik nama contoh'); kotak(L, .6, 1.7, 5.2, 4.8, None, 'accent1')
    for x, w, t, i, p in ((.9, 4.6, 'Soal', 1, 'Ketik soal'), (6.3, 6.43, 'Penyelesaian', 2, 'Ketik penyelesaian')):
        L.teks(x, 1.92, w, .35, f'<a:r><a:rPr lang="id-ID" sz="1600" b="1"><a:solidFill>{warna("accent1")}</a:solidFill></a:rPr><a:t>{t}</a:t></a:r>')
        L.tempat('body' if i == 1 else None, i, x, 2.4, w, 3.9, p, 20, nama=t, jarak=900)
    d.append(('Contoh soal', None, L, 1))
    L = Lembar(); L.judul()
    L.tempat('pic', 10, .6, 1.7, 6.4, 4.8, 'Pilih ikon untuk memasukkan gambar', 16, 'accent5', nama='Gambar')
    L.tempat('body', 1, 7.5, 1.7, 5.23, 4.8, 'Ketik penjelasan gambar', 20, butir=True, nama='Penjelasan')
    d.append(('Gambar dan penjelasan', None, L, 1))
    L = Lembar(); L.judul('Latihan')
    L.tempat('body', 1, .6, 1.7, 12.13, 4.8, 'Ketik soal. Tekan Enter untuk soal berikutnya, nomornya muncul sendiri', 22, nomor=True, nama='Soal', jarak=1800)
    d.append(('Latihan', None, L, 1))
    L = Lembar(); L.judul(); d.append(('Judul saja', None, L, 1))
    L = Lembar(); L.petak(); L.tangga(8); L.merek(1, 1, .6, 'bg1', 'accent2')
    L.tempat('title', None, 1, 2.3, 8.6, 1.1, 'Ringkasan', 40, 'bg1', 1, 'ctr', nama='Judul')
    L.tempat('body', 1, 1, 3.6, 8.2, 2.9, 'Hal yang harus diingat, dan tugas untuk pertemuan berikutnya', 22, 'bg1', butir=True, nama='Isi', jarak=1000, tanda='accent2')
    d.append(('Penutup', 'tx2', L, 0))
    return d

def latar(c): return f'<p:bg><p:bgPr><a:solidFill>{warna(c)}</a:solidFill><a:effectLst/></p:bgPr></p:bg>' if c else ''

def dasar():
    prs = Presentation(); prs.slide_width, prs.slide_height = Emu(12192000), Emu(6858000)
    m = prs.slide_masters[0]; mp = m.part; pkg = mp.package
    # tema
    tp = mp.part_related_by(RT.THEME); t = etree.fromstring(tp.blob); A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
    t.set('name', 'NexStep'); cs = t.find(f'.//{A}clrScheme'); cs.set('name', 'NexStep')
    for k, v in TEMA.items():
        e = cs.find(A + k); [e.remove(z) for z in list(e)]; etree.SubElement(e, A + 'srgbClr').set('val', v)
    fs = t.find(f'.//{A}fontScheme'); fs.set('name', 'NexStep')
    for f in fs: f.find(A + 'latin').set('typeface', 'Arial')
    tp._blob = etree.tostring(t, xml_declaration=True, encoding='UTF-8', standalone=True)
    logo = logo_png()
    def isi(part, xml):
        if 'LOGO' in xml:
            _, rid = part.get_or_add_image_part(logo); xml = xml.replace('"LOGO"', f'"{rid}"')
        return etree.fromstring(xml)
    # master
    L = Lembar(); L.judul('Judul')
    L.tempat('body', 1, .6, 1.7, 12.13, 4.8, 'Isi', 24, butir=True, nama='Isi'); L.merek(.6, 6.83, .36); L.nomor()
    el = m._element; c = el.find('{*}cSld')
    baru = isi(mp, f'<p:cSld {NS}><p:bg><p:bgPr><a:solidFill>{warna("bg1")}</a:solidFill><a:effectLst/></p:bgPr></p:bg>{L.pohon()}</p:cSld>')
    el.replace(c, baru)
    # tata letak: buang yang lama, tulis yang baru
    for lay in list(m.slide_layouts): m.slide_layouts.remove(lay)
    daftar = el.find('{*}sldLayoutIdLst')
    from pptx.oxml import parse_xml
    for n, (nama, lt, L, tampil) in enumerate(tata_letak(), 1):
        x = f'<p:sldLayout {NS} preserve="1" userDrawn="1"{"" if tampil else " showMasterSp=" + chr(34) + "0" + chr(34)}><p:cSld name="{nama}">{latar(lt)}{L.pohon()}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>'
        lp = SlideLayoutPart(PackURI(f'/ppt/slideLayouts/slideLayout{n}.xml'), CT.PML_SLIDE_LAYOUT, pkg, parse_xml(x.replace('LOGO', 'rId999')))
        lp.relate_to(mp, RT.SLIDE_MASTER)
        if 'LOGO' in x:
            _, rid = lp.get_or_add_image_part(logo)
            lp._element.find('.//{*}blip').set('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed', rid)
        e = etree.SubElement(daftar, '{http://schemas.openxmlformats.org/presentationml/2006/main}sldLayoutId')
        e.set('id', str(2147483700 + n)); e.set('{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id', mp.relate_to(lp, RT.SLIDE_LAYOUT))
    cp = prs.core_properties; cp.author = 'NexStep'; cp.title = 'Templat slide NexStep'; cp.language = 'id-ID'; cp.last_modified_by = 'NexStep'
    return prs

def tulis(ph, teks):
    """Baris dipisah \\n; bagian di antara $ memakai huruf rumus."""
    from pptx.oxml.ns import qn
    tf = ph.text_frame
    for i, baris in enumerate(teks.split('\n')):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        for k, bag in enumerate(baris.split('$')):
            if not bag: continue
            r = p.add_run(); r.text = bag; r._r.get_or_add_rPr().set('lang', 'id-ID')
            if k % 2: r.font.name = 'Cambria'; r.font.italic = bag.isalpha() or None

def slide(prs, nama, catatan=None, **isi):
    lay = next(l for l in prs.slide_layouts if l.name == nama); s = prs.slides.add_slide(lay)
    for ph in list(s.placeholders):
        k = f'i{ph.placeholder_format.idx}'
        if k in isi: tulis(ph, isi[k])
        else: ph._element.getparent().remove(ph._element)
    if catatan: s.notes_slide.notes_text_frame.text = catatan
    return s

def lima_titik(s, x, y, u):
    """Gambar contoh dari bentuk asli PowerPoint, supaya bisa disunting."""
    from pptx.enum.shapes import MSO_SHAPE, MSO_CONNECTOR
    from pptx.dml.color import RGBColor
    from pptx.enum.dml import MSO_THEME_COLOR as T
    from pptx.util import Pt
    def polos(o):
        e = o._element.find('{*}style')
        if e is not None: o._element.remove(e)
    for i in range(2):
        for j in range(2):
            k = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(x + i * u), Inches(y + j * u), Inches(u), Inches(u)); k.name = 'Persegi satuan'
            k.fill.solid(); k.fill.fore_color.theme_color = T.BACKGROUND_2 if (i, j) == (1, 0) else T.BACKGROUND_1
            k.line.color.theme_color = T.TEXT_1; k.line.width = Pt(1.5); polos(k)
    P = [(x + a * u, y + (2 - b) * u) for a, b in TITIK]
    c = s.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, *(Inches(v) for v in P[3] + P[4])); c.line.color.theme_color = T.ACCENT_1; c.line.width = Pt(2.5); c.name = 'Jarak'; polos(c)
    for a, b in P:
        o = s.shapes.add_shape(MSO_SHAPE.OVAL, Inches(a - .08), Inches(b - .08), Inches(.16), Inches(.16)); o.name = 'Titik'
        o.fill.solid(); o.fill.fore_color.theme_color = T.ACCENT_1; o.line.fill.background(); polos(o)

def contoh(prs):
    S = lambda *a, **k: slide(prs, *a, **k)
    S('Judul materi', i0='Prinsip Sarang Merpati', i1='Kombinatorika dasar', i10='SMP, tingkat OSN-K  ·  Pertemuan 1  ·  Nama pengajar')
    S('Judul dan isi', i0='Setelah pertemuan ini kamu bisa', i1='mengenali benda dan kotak dalam sebuah soal\nmenulis bukti dengan prinsip sarang merpati, langkah demi langkah\nmemilih kotak sendiri untuk soal geometri dan bilangan')
    S('Pembatas bagian', i10='1', i0='Gagasan utama', i11='Tiga merpati masuk ke dua sarang. Apa yang pasti terjadi?', catatan='Beri waktu satu menit. Minta siswa menulis semua kemungkinan isi sarang: 3+0 dan 2+1.')
    S('Definisi', i0='Benda dan kotak', i10='Definisi 1. Pembagian ke dalam kotak', i1='Membagi $N$ benda ke dalam $n$ kotak berarti menaruh setiap benda di tepat satu kotak.', i2='Sebuah kotak boleh kosong\nSatu benda tidak boleh berada di dua kotak')
    S('Teorema', i0='Prinsip sarang merpati', i10='Teorema 1. Prinsip sarang merpati', i1='Jika $N$ benda dibagi ke dalam $n$ kotak, ada kotak yang berisi paling sedikit $⌈N/n⌉$ benda.', i2='$⌈x⌉$ adalah bilangan bulat terkecil yang tidak kurang dari $x$\nContoh: 13 orang dan 12 bulan lahir, $⌈13/12⌉ = 2$')
    S('Bukti 4 langkah', i0='Mengapa teorema ini benar?', i10='Andaikan setiap kotak berisi kurang dari $⌈N/n⌉$ benda.', i20='Kita memakai bukti dengan kontradiksi.',
      i11='Setiap kotak berisi kurang dari $N/n$ benda.', i21='Bilangan bulat yang kurang dari $⌈x⌉$ juga kurang dari $x$.', i12='Banyak semua benda kurang dari $n · N/n = N$.', i22='Jumlahkan isi $n$ kotak.',
      i13='Ini mustahil, jadi pengandaian tadi salah.', i23='Banyak semua benda tepat $N$.')
    S('Contoh soal', i0='Contoh 1. Enam bilangan', i1='Enam bilangan berbeda dipilih dari $1, 2, 3, …, 10$.\nBuktikan bahwa ada dua di antaranya yang jumlahnya $11$.',
      i2='Kotaknya adalah lima pasangan yang jumlahnya $11$:\n${1, 10}, {2, 9}, {3, 8}, {4, 7}, {5, 6}$\nEnam bilangan masuk ke lima pasangan, dan $⌈6/5⌉ = 2$.\nJadi ada pasangan yang kedua anggotanya terpilih.')
    s = S('Gambar dan penjelasan', i0='Contoh 2. Lima titik di dalam persegi', i1='Sisi persegi besar $2$, sisi persegi kecil $1$\nLima titik, empat persegi kecil: ada persegi kecil yang memuat dua titik\nJarak kedua titik itu paling jauh sama dengan diagonal persegi kecil, yaitu $√2$')
    lima_titik(s, 1.5, 1.8, 2.25)
    S('Dua kolom', i0='Bagaimana memilih kotak?', i10='Bilangan', i1='Pasangan dengan jumlah tertentu\nSisa pembagian\nBilangan yang berurutan', i11='Geometri', i2='Bagi bangun menjadi bagian yang sama besar\nHitung jarak terjauh di dalam satu bagian\nBanyak bagian harus kurang dari banyak titik')
    S('Latihan', i0='Latihan', i1='Sebuah laci berisi banyak kaus kaki merah, biru, dan putih. Paling sedikit berapa kaus kaki yang harus diambil tanpa melihat supaya pasti ada dua yang warnanya sama?\nDari $1, 2, 3, …, 100$ dipilih $51$ bilangan berbeda. Buktikan bahwa ada dua di antaranya yang FPB-nya $1$.',
      catatan='Jawaban nomor 1: 4 kaus kaki.\nNomor 2: kotaknya 50 pasangan {1, 2}, {3, 4}, ..., {99, 100}. Dua bilangan berurutan mempunyai FPB 1.')
    S('Penutup', i0='Ringkasan', i1='Tentukan bendanya, lalu buat kotaknya\nBanyak benda harus lebih dari banyak kotak\nTulis alasan untuk setiap langkah')

def simpan(prs, ke, templat=False):
    b = io.BytesIO(); prs.save(b)
    with zipfile.ZipFile(b) as z, zipfile.ZipFile(ke, 'w', zipfile.ZIP_DEFLATED) as o:
        for n in z.namelist():
            d = z.read(n)
            if n == '[Content_Types].xml' and templat: d = d.replace(b'presentationml.presentation.main', b'presentationml.template.main')
            o.writestr(zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)), d, zipfile.ZIP_DEFLATED)

def buat():
    (TEMPLAT / 'powerpoint').mkdir(exist_ok=True)
    p = dasar(); lay = p.slide_layouts[0]; p.slides.add_slide(lay); simpan(p, TEMPLAT / 'powerpoint/nexstep-slide.potx', True)
    p = dasar(); contoh(p); p.core_properties.title = 'Prinsip Sarang Merpati (contoh)'; simpan(p, TEMPLAT / 'powerpoint/contoh-slide.pptx')
if __name__ == '__main__': buat()
