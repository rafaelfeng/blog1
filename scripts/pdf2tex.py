#!/usr/bin/env python3
"""PDF -> text with the formulas written as LaTeX, for the intake (scripts/intake.js).

pdftotext loses most formulas of PDFs made by Microsoft Word: Word embeds Cambria Math
with a broken ToUnicode table (every math glyph reads as a space), and it draws
fractions and roots with separate rules that plain text extraction cannot see.

This script
  1. reads each glyph from the embedded font itself (its cmap, glyph names, and the
     GSUB substitutions Word uses for script-size digits and letters), so x, y, +, =,
     digits in exponents and the like come back;
  2. rebuilds the layout of every line: fraction bars become \\frac{..}{..}, radical
     signs with their overline become \\sqrt{..}, small raised or lowered glyphs become
     ^{..} and _{..};
  3. writes math runs between $...$, and marks pictures as [[GAMBAR:<file>]] after
     saving them (with --gambar DIR). By default a picture is copied out of the PDF as
     an exact vector SVG (lines, curves, labels and embedded images as they are, sharp
     at any size). --figur tikz redraws vector drawings as TikZ instead
     ([[TIKZ:<base64 code>]], editable but approximate); --figur png saves 300 dpi PNGs;

  4. reads scanned pages (no text layer) with tesseract OCR, marked [[OCR]] so the intake
     flags those drafts for a careful check.

Usage: python3 scripts/pdf2tex.py file.pdf [--gambar DIR] [--prefix NAME] [--rel PATH] [--ocr auto|on|off] [--figur svg|tikz|png]
Needs pdfminer.six, fonttools and pypdf (pip install -r scripts/requirements.txt); OCR needs tesseract-ocr
(apt install tesseract-ocr tesseract-ocr-ind) and pdftoppm (poppler-utils).
"""
import base64
import io
import re
import sys
import argparse
import statistics

from pdfminer.pdfparser import PDFParser
from pdfminer.pdfdocument import PDFDocument
from pdfminer.pdfpage import PDFPage
from pdfminer.pdfinterp import PDFResourceManager, PDFPageInterpreter
from pdfminer.converter import PDFPageAggregator
from pdfminer.layout import LTChar, LTRect, LTLine, LTFigure, LTImage, LTCurve
from pdfminer.pdffont import PDFCIDFont, PDFTrueTypeFont, PDFType1Font
from pdfminer.pdftypes import resolve1

try:
    from fontTools.ttLib import TTFont
    from fontTools import agl
except ImportError:  # still works, without the glyph repair
    TTFont = None

# ---------------------------------------------------------------- glyph repair
_maps = {}


def _glyph_map(font):
    """gid -> unicode text from the embedded TrueType font, or None."""
    key = id(font)
    if key in _maps:
        return _maps[key]
    m = None
    try:
        ff = resolve1(font.descriptor.get('FontFile2')) if TTFont else None
        if ff is not None:
            tt = TTFont(io.BytesIO(ff.get_data()), lazy=True)
            order = tt.getGlyphOrder()
            inv = {}
            for u, g in (tt.getBestCmap() or {}).items():
                inv.setdefault(g, u)
            # script-size and other variants (ssty, ...): variant glyph -> base glyph
            rev = {}
            if 'GSUB' in tt:
                for lk in tt['GSUB'].table.LookupList.Lookup:
                    for st in lk.SubTable:
                        st = getattr(st, 'ExtSubTable', st)
                        for a, b in (getattr(st, 'mapping', None) or {}).items():
                            if isinstance(b, str):
                                rev.setdefault(b, a)
                        for a, bs in (getattr(st, 'alternates', None) or {}).items():
                            for b in bs:
                                rev.setdefault(b, a)

            # stretched delimiters and big operators (MATH table): size variant / part -> base glyph
            if 'MATH' in tt and tt['MATH'].table.MathVariants:
                mv = tt['MATH'].table.MathVariants
                for cov, cons in ((mv.VertGlyphCoverage, mv.VertGlyphConstruction), (mv.HorizGlyphCoverage, mv.HorizGlyphConstruction)):
                    if not cov:
                        continue
                    for g, c in zip(cov.glyphs, cons):
                        for v in (c.MathGlyphVariantRecord or []):
                            if v.VariantGlyph != g:
                                rev.setdefault(v.VariantGlyph, g)
                        if c.GlyphAssembly:
                            for part in c.GlyphAssembly.PartRecords:
                                if part.glyph != g:
                                    rev.setdefault(part.glyph, g)

            def name_to_text(n):
                for _ in range(6):
                    if n in inv:
                        return chr(inv[n])
                    s = agl.toUnicode(n) if not n.startswith('glyph') else ''
                    if s:
                        return s
                    if n not in rev:
                        return None
                    n = rev[n]
                return None
            m = {}
            if isinstance(font, PDFCIDFont):  # Identity: character code = glyph id
                for gid, n in enumerate(order):
                    t = name_to_text(n)
                    if t:
                        m[gid] = t
            else:  # simple font: character code -> glyph through the font's own cmap
                for sub in tt['cmap'].tables:
                    for code, n in sub.cmap.items():
                        c = code - 0xF000 if 0xF000 <= code <= 0xF0FF else code
                        if 0 <= c < 256 and c not in m:
                            t = name_to_text(n)
                            if t:
                                m[c] = t
    except Exception as e:  # a font we cannot read: keep what pdfminer gives
        print(f'pdf2tex: font {getattr(font, "fontname", "?")}: {e}', file=sys.stderr)
    _maps[key] = m
    return m


def _patch(cls):
    orig = cls.to_unichr

    def to_unichr(self, cid):
        try:
            u = orig(self, cid)
        except Exception:
            u = None
        # Word's math fonts: the ToUnicode table is often blank or wrong (braces read as * and +),
        # so the font's own glyph names win there
        if u is None or (u.strip() == '' and cid != 3) or 'math' in (getattr(self, 'fontname', '') or '').lower():
            m = _glyph_map(self)
            if m and cid in m:
                return m[cid]
        if u is None:
            raise KeyError(cid)
        return u
    cls.to_unichr = to_unichr


for _c in (PDFCIDFont, PDFTrueTypeFont):
    _patch(_c)

# ---------------------------------------------------------------- TeX (Type 1) fonts
# PDFs made by LaTeX use Type 1 fonts (Computer Modern, AMS) whose glyph names are not
# all in the Adobe glyph list, so pdfminer writes (cid:54) for \neq's slash, (cid:96) for
# \ell and the like. The names are read from the font's own encoding (in the embedded
# font program, or the /Differences of the PDF) and mapped here.
TEX_NAMES = {
    'negationslash': '\u0338', 'lscript': 'ℓ', 'element': '∈', 'owner': '∋', 'reflexsubset': '⊆', 'reflexsuperset': '⊇',
    'propersubset': '⊂', 'propersuperset': '⊃', 'arrowright': '→', 'arrowleft': '←', 'arrowboth': '↔', 'arrowdblright': '⇒',
    'arrowdblleft': '⇐', 'arrowdblboth': '⇔', 'arrowup': '↑', 'arrowdown': '↓', 'similar': '∼', 'equivalence': '≡',
    'approxequal': '≈', 'lessequal': '≤', 'greaterequal': '≥', 'perpendicular': '⊥', 'universal': '∀', 'existential': '∃',
    'emptyset': '∅', 'prime': '′', 'periodcentered': '·', 'asteriskmath': '∗', 'divide': '÷', 'multiply': '×',
    'circlemultiply': '⊗', 'circleplus': '⊕', 'union': '∪', 'intersection': '∩', 'logicaland': '∧', 'logicalor': '∨',
    'bar': '|', 'bardbl': '∥', 'angbracketleft': '⟨', 'angbracketright': '⟩', 'floorleft': '⌊', 'floorright': '⌋',
    'ceilingleft': '⌈', 'ceilingright': '⌉', 'infinity': '∞', 'minus': '−', 'plusminus': '±', 'minusplus': '∓',
    'mapsto': '↦', 'triangle': '△', 'nabla': '∇', 'partialdiff': '∂', 'dotlessi': 'ı', 'dotlessj': 'ȷ', 'radical': '√',
    'angle': '∠', 'therefore': '∴', 'because': '∵', 'precedes': '≺', 'follows': '≻', 'lessmuch': '≪', 'greatermuch': '≫',
    'notelement': '∉', 'dividemultiply': '⋇', 'square': '□', 'lozenge': '◊', 'ff': 'ff', 'fi': 'fi', 'fl': 'fl', 'ffi': 'ffi', 'ffl': 'ffl',
    'summation': '∑', 'product': '∏', 'integral': '∫', 'contintegral': '∮', 'coproduct': '∐', 'unionmulti': '⊎',
    'unionsq': '⊔', 'intersectionsq': '⊓', 'wedge': '∧', 'vee': '∨', 'hatwide': '^', 'tildewide': '~',
    # pieces of horizontal braces (cmex): turned into \underbrace / \overbrace
    'bracehtipdownleft': '\ue000', 'bracehtipdownright': '\ue001', 'bracehtipupleft': '\ue002', 'bracehtipupright': '\ue003',
    'arrowvertex': '|', 'bracketleftex': '', 'bracketrightex': '', 'parenleftex': '', 'parenrightex': '', 'braceex': '',
    'bracemid': '', 'braceleftmid': '', 'bracerightmid': '',
}
BRACE_PIECES = '\ue000\ue001\ue002\ue003'


def tex_glyph(name):
    """unicode text for a glyph name of a TeX font, or None."""
    if not name:
        return None
    for n in (name, re.sub(r'(big|Big|bigg|Bigg|text|display|tp|bt|mid|ex)+$', '', name), re.sub(r'\d+$', '', name)):
        if n in TEX_NAMES:
            return TEX_NAMES[n]
        if TTFont and n:
            s = agl.toUnicode(n)
            if s:
                return s
    return None


_t1 = {}


def _type1_names(font):
    """code -> glyph name for a Type 1 font: /Differences first, then the font program."""
    key = id(font)
    if key in _t1:
        return _t1[key]
    names = {}
    try:
        ff = resolve1(font.descriptor.get('FontFile')) if getattr(font, 'descriptor', None) else None
        if ff is not None:
            data = ff.get_data()
            n1 = resolve1(ff.attrs.get('Length1')) or len(data)
            head = data[:n1].decode('latin-1', 'replace')
            for m in re.finditer(r'dup\s+(\d+)\s*/(\S+)\s+put', head):
                names[int(m.group(1))] = m.group(2)
        enc = resolve1((getattr(font, '_spec', None) or {}).get('Encoding'))
        if isinstance(enc, dict):
            code = 0
            for d in resolve1(enc.get('Differences')) or []:
                d = resolve1(d)
                if isinstance(d, int):
                    code = d
                else:
                    names[code] = getattr(d, 'name', str(d)).lstrip('/')
                    code += 1
    except Exception as e:
        print(f'pdf2tex: font {getattr(font, "fontname", "?")}: {e}', file=sys.stderr)
    _t1[key] = names
    return names


_orig_simple_init = PDFType1Font.__init__


def _t1_init(self, rsrcmgr, spec, *a, **k):
    self._spec = spec
    _orig_simple_init(self, rsrcmgr, spec, *a, **k)


PDFType1Font.__init__ = _t1_init
_orig_t1 = PDFType1Font.to_unichr


def _t1_to_unichr(self, cid):
    name = _type1_names(self).get(cid)
    # TeX names that the Adobe list gets wrong or does not know win over pdfminer's guess
    if name in TEX_NAMES:
        return TEX_NAMES[name]
    try:
        return _orig_t1(self, cid)
    except Exception:
        t = tex_glyph(name)
        if t is None:
            raise
        return t


PDFType1Font.to_unichr = _t1_to_unichr

# Symbol and Wingdings-like fonts of Word put their glyphs at U+F020..U+F0FF
SYMBOL_PUA = {
    0x22: '∀', 0x24: '∃', 0x27: '∋', 0x2A: '∗', 0x2D: '−', 0x40: '≅', 0x44: 'Δ', 0x46: 'Φ', 0x47: 'Γ', 0x4C: 'Λ', 0x50: 'Π',
    0x51: 'Θ', 0x53: 'Σ', 0x57: 'Ω', 0x5C: '∴', 0x5E: '⊥', 0x61: 'α', 0x62: 'β', 0x63: 'χ', 0x64: 'δ', 0x65: 'ε', 0x66: 'φ',
    0x67: 'γ', 0x68: 'η', 0x69: 'ι', 0x6A: 'ϕ', 0x6B: 'κ', 0x6C: 'λ', 0x6D: 'μ', 0x6E: 'ν', 0x70: 'π', 0x71: 'θ', 0x72: 'ρ',
    0x73: 'σ', 0x74: 'τ', 0x75: 'υ', 0x77: 'ω', 0x78: 'ξ', 0x79: 'ψ', 0x7A: 'ζ', 0x7E: '∼', 0xA2: '′', 0xA3: '≤', 0xA5: '∞',
    0xAB: '↔', 0xAC: '←', 0xAD: '↑', 0xAE: '→', 0xAF: '↓', 0xB0: '°', 0xB1: '±', 0xB2: '″', 0xB3: '≥', 0xB4: '×', 0xB5: '∝',
    0xB6: '∂', 0xB7: '•', 0xB8: '÷', 0xB9: '≠', 0xBA: '≡', 0xBB: '≈', 0xBC: '…', 0xC4: '⊗', 0xC5: '⊕', 0xC6: '∅', 0xC7: '∩',
    0xC8: '∪', 0xC9: '⊃', 0xCA: '⊇', 0xCB: '⊄', 0xCC: '⊂', 0xCD: '⊆', 0xCE: '∈', 0xCF: '∉', 0xD0: '∠', 0xD1: '∇', 0xD6: '√',
    0xD7: '⋅', 0xD8: '¬', 0xD9: '∧', 0xDA: '∨', 0xDB: '⇔', 0xDC: '⇐', 0xDE: '⇒', 0xE5: '∑', 0xF2: '∫', 0xE1: '⟨', 0xF1: '⟩',
    0xE6: '(', 0xE7: '|', 0xE8: '(', 0xF6: ')', 0xF7: '|', 0xF8: ')', 0xE9: '⌈', 0xEB: '⌊', 0xF9: '⌉', 0xFB: '⌋', 0xA7: '•',
}


def fix_pua(t):
    if t and len(t) == 1 and 0xF020 <= ord(t) <= 0xF0FF:
        c = ord(t) - 0xF000
        return SYMBOL_PUA.get(c, chr(c) if 0x20 <= c < 0x7F else '')
    return t

# ---------------------------------------------------------------- symbols
MATHALPHA = {}
for base, start in ((ord('A'), 0x1D434), (ord('a'), 0x1D44E)):  # italic
    for k in range(26):
        MATHALPHA[chr(start + k)] = chr(base + k)
MATHALPHA['\u210E'] = 'h'  # planck = italic h
for base, start in ((ord('A'), 0x1D400), (ord('a'), 0x1D41A)):  # bold
    for k in range(26):
        MATHALPHA[chr(start + k)] = chr(base + k)
GREEK_IT = 'αβγδεζηθικλμνξοπρςστυφχψω'
for k, ch in enumerate(GREEK_IT):
    MATHALPHA[chr(0x1D6FC + k)] = ch

SYM = {
    '−': '-', '–': '-', '×': r'\times ', '·': r'\cdot ', '⋅': r'\cdot ', '÷': r'\div ', '±': r'\pm ',
    '≤': r'\le ', '≥': r'\ge ', '≠': r'\ne ', '≈': r'\approx ', '≡': r'\equiv ', '∼': r'\sim ',
    '⋯': r'\cdots ', '…': r'\dots ', '∞': r'\infty ', '∠': r'\angle ', '△': r'\triangle ', '°': r'^\circ ',
    '∈': r'\in ', '∉': r'\notin ', '⊂': r'\subset ', '⊆': r'\subseteq ', '∪': r'\cup ', '∩': r'\cap ',
    '→': r'\to ', '⇒': r'\Rightarrow ', '⇔': r'\Leftrightarrow ', '∑': r'\sum ', '∏': r'\prod ',
    '∣': r'\mid ', '∥': r'\parallel ', '⊥': r'\perp ', '⌊': r'\lfloor ', '⌋': r'\rfloor ', '⌈': r'\lceil ', '⌉': r'\rceil ',
    'ℝ': r'\mathbb{R}', 'ℕ': r'\mathbb{N}', 'ℤ': r'\mathbb{Z}', 'ℚ': r'\mathbb{Q}', 'ℂ': r'\mathbb{C}', '∀': r'\forall ', '∃': r'\exists ',
    'π': r'\pi ', 'α': r'\alpha ', 'β': r'\beta ', 'γ': r'\gamma ', 'δ': r'\delta ', 'θ': r'\theta ', 'λ': r'\lambda ',
    'μ': r'\mu ', 'σ': r'\sigma ', 'φ': r'\varphi ', 'ω': r'\omega ', 'Δ': r'\Delta ', 'Ω': r'\Omega ', 'ε': r'\varepsilon ',
    '∶': ':', '′': "'", '″': "''", '〈': r'\langle ', '〉': r'\rangle ', '⟨': r'\langle ', '⟩': r'\rangle ', '∅': r'\emptyset ',
    '{': r'\{', '}': r'\}', '%': r'\%', '\u2061': '', '\u2062': '', '\u2063': '', '\u200b': '',
    '½': r'\tfrac{1}{2}', '¼': r'\tfrac{1}{4}', '¾': r'\tfrac{3}{4}', '⅓': r'\tfrac{1}{3}', '⅔': r'\tfrac{2}{3}',
    '∆': r'\triangle ', '∙': r'\cdot ', '•': r'\cdot ', '∫': r'\int ', '∮': r'\oint ', '∧': r'\wedge ', '∨': r'\vee ', '⟹': r'\implies ',
    '⟸': r'\impliedby ', '⟺': r'\iff ', '∡': r'\measuredangle ', '↔': r'\leftrightarrow ', '⁄': '/', '⋮': r'\vdots ', '∗': '*',
    '∴': r'\therefore ', '∵': r'\because ', '≅': r'\cong ', '∝': r'\propto ', '∂': r'\partial ', '∇': r'\nabla ', '¬': r'\neg ',
    '⊇': r'\supseteq ', '⊃': r'\supset ', '⊄': r'\not\subset ', '∋': r'\ni ', '⊗': r'\otimes ', '⊕': r'\oplus ', 'ℓ': r'\ell ',
    '←': r'\leftarrow ', '↑': r'\uparrow ', '↓': r'\downarrow ', '⇐': r'\Leftarrow ', '↦': r'\mapsto ', '∓': r'\mp ', '□': r'\square ',
    'Γ': r'\Gamma ', 'Θ': r'\Theta ', 'Λ': r'\Lambda ', 'Π': r'\Pi ', 'Σ': r'\Sigma ', 'Φ': r'\Phi ', 'Ψ': r'\Psi ', 'Ξ': r'\Xi ',
    'ζ': r'\zeta ', 'η': r'\eta ', 'ι': r'\iota ', 'κ': r'\kappa ', 'ν': r'\nu ', 'ξ': r'\xi ', 'ρ': r'\rho ', 'τ': r'\tau ', 'υ': r'\upsilon ',
    'χ': r'\chi ', 'ψ': r'\psi ', 'ϕ': r'\phi ', 'ς': r'\varsigma ', 'ı': 'i', '\u0338': r'\not ', '≪': r'\ll ', '≫': r'\gg ',
}
for _k in range(10):  # bold and double-struck digits
    MATHALPHA[chr(0x1D7CE + _k)] = str(_k)
    MATHALPHA[chr(0x1D7D8 + _k)] = str(_k)
BB = {'N': r'\mathbb{N}', 'Z': r'\mathbb{Z}', 'Q': r'\mathbb{Q}', 'R': r'\mathbb{R}', 'C': r'\mathbb{C}', 'P': r'\mathbb{P}'}
# the font of the running text: in LaTeX PDFs set in another face than Computer Modern
# (cm-super, Latin Modern, Times), glyphs of cmr are math (digits, =, +, parentheses)
TEXT_FONT = {'name': ''}
FUNCS = ('sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'max', 'min', 'gcd', 'lcm', 'FPB', 'KPK')


def tex_char(t):
    t = MATHALPHA.get(t, t)
    return SYM.get(t, t)


def font_key(name):
    return re.sub(r'^[A-Z]{6}\+', '', name or '')


def is_math_font(name):
    n = name.lower()
    if 'math' in n or 'symbol' in n or 'cmmi' in n or 'cmsy' in n or 'cmex' in n or 'msbm' in n or 'msam' in n or 'eufm' in n:
        return True
    tf = TEXT_FONT['name'].lower()
    # Computer Modern roman used next to another text face: math mode
    return bool(re.search(r'(^|\+)cm(r|bx|ss)\d', n)) and not re.search(r'(^|\+)cm(r|bx|ss)\d', tf)


def math_glyph(ch, t=None):
    t = ch.get_text() if t is None else t
    if is_math_font(ch.fontname):
        return True
    o = ord(t[0]) if t else 0
    return 0x1D400 <= o <= 0x1D7FF or (t != '' and t in '√∑∏∫≤≥≠≈±×÷⋯∞∠′°∆∙⟹∡↔∧∨∗≅∴∵∝½¼¾⅓⅔')


# ---------------------------------------------------------------- tokens
class Tok:
    """A piece of a line: one glyph or a built structure (fraction, root, script)."""
    __slots__ = ('x0', 'x1', 'y0', 'y1', 'base', 'size', 'tex', 'math', 'raw', 'up')

    def __init__(self, x0, x1, y0, y1, base, size, tex, math, raw='', up=False):
        self.x0, self.x1, self.y0, self.y1 = x0, x1, y0, y1
        self.base, self.size, self.tex, self.math, self.raw = base, size, tex, math, raw
        self.up = up  # an upright latin letter typed in a math font (a word inside a formula)


def char_tok(c):
    t = fix_pua(c.get_text())
    base = c.matrix[5] if c.upright else c.y0
    math = math_glyph(c, t)
    fn = c.fontname.lower()
    if 'msbm' in fn and t in BB:  # blackboard bold of the AMS fonts
        return Tok(c.x0, c.x1, c.y0, c.y1, base, c.size, BB[t], True, t)
    up = math and len(t) == 1 and t.isascii() and t.isalpha() and 'cmmi' not in fn and 'italic' not in fn
    tex = tex_char(t) if math else t.replace('…', '...')
    return Tok(c.x0, c.x1, c.y0, c.y1, base, c.size, tex, math, t, up)


def attach_scripts(items, base, size):
    """Merge raised / lowered smaller tokens into the token before them as ^{..} / _{..},
    recursively (a script can have its own script, like 2^{2^{2016}}). A raised and a
    lowered group at the same place inside ( ) is a binomial coefficient."""
    items = sorted(items, key=lambda t: t.x0)

    def shifted(t):
        if t.tex.startswith(('\\frac', '\\sqrt', '\\binom', '\\underbrace')):
            return False
        return t.tex.strip() and t.size < 0.9 * size and abs(t.base - base) > 0.12 * size

    def script_tex(grp):
        gb = min(grp, key=lambda g: (-g.size, g.x0))  # the script's own baseline: its biggest glyph
        txt = join_math(attach_scripts(grp, gb.base, gb.size))
        return txt

    merged = []
    k = 0
    while k < len(items):
        t = items[k]
        if shifted(t) and (merged or True):
            run = [t]
            while k + 1 < len(items) and shifted(items[k + 1]) and items[k + 1].x0 - max(r.x1 for r in run) < 0.35 * size:
                k += 1
                run.append(items[k])
            up = [r for r in run if r.base > base]
            down = [r for r in run if r.base <= base]
            nxt = items[k + 1] if k + 1 < len(items) else None
            prev = merged[-1] if merged else None
            stacked = up and down and min(r.x1 for r in (up, down) for r in [max(r, key=lambda z: z.x1)]) > max(min(z.x0 for z in up), min(z.x0 for z in down))
            if stacked and prev is not None and prev.raw == '(' and nxt is not None and nxt.raw == ')':
                prev.tex = r'\binom{' + script_tex(up) + '}{' + script_tex(down) + '}'
                prev.x1, prev.math, prev.raw = nxt.x1, True, ''
                k += 2
                continue
            if prev is None:
                merged.extend(run)
                k += 1
                continue
            sub = script_tex(down) if down else ''
            sup = script_tex(up) if up else ''
            sup = re.sub(r'^\^\\circ\s*$', r'\\circ', sup)  # a raised degree sign
            wrap = lambda x: '{' + x + '}' if len(x) > 1 else x
            prev.tex = prev.tex + ('_' + wrap(sub) if sub else '') + ('^' + wrap(sup) if sup else '')
            prev.x1 = max(prev.x1, run[-1].x1)
            prev.math = True
        else:
            merged.append(t)
        k += 1
    return merged


def join_math(toks, scripts=False):
    """LaTeX for a group of math tokens (inside a fraction, root or script)."""
    toks = sorted(toks, key=lambda t: t.x0)
    if scripts and toks:
        main = [t for t in toks if t.tex.strip()]
        if main:
            size = max(t.size for t in main)
            base = statistics.median([t.base for t in main if t.size >= 0.9 * size])
            toks = attach_scripts(toks, base, size)
    out = ''
    for t in toks:
        s = t.tex
        if s.strip() == '':
            continue
        if out and re.match(r'[A-Za-z]', s) and re.search(r'\\[A-Za-z]+$', out):
            out += ' '
        out += s
    return out.strip()


def build_lines(chars, rects, body, extra=None):
    """Group tokens into lines, building fractions, roots and scripts on the way."""
    toks = [char_tok(c) for c in chars] + list(extra or [])
    used = set()
    # 0. horizontal braces of LaTeX (\underbrace{..}_{..}, \overbrace{..}^{..}): drawn as four
    #    cmex pieces joined by rules, with a small label under or over them
    pieces = sorted((t for t in toks if t.raw in BRACE_PIECES), key=lambda t: t.y0)
    groups = []
    for t in pieces:
        if groups and abs(groups[-1][-1].y0 - t.y0) < 3:
            groups[-1].append(t)
        else:
            groups.append([t])
    for g in groups:
        x0, x1 = min(t.x0 for t in g), max(t.x1 for t in g)
        y0, y1 = min(t.y0 for t in g), max(t.y1 for t in g)
        rects = [r for r in rects if not ((r.y1 - r.y0) < 1.6 and r.x0 >= x0 - 1 and r.x1 <= x1 + 1 and y0 - 1.5 <= (r.y0 + r.y1) / 2 <= y1 + 1.5)]
        inx = lambda t: id(t) not in used and t.raw not in BRACE_PIECES and t.x0 >= x0 - 2 and t.x1 <= x1 + 2
        # glyph boxes are font-size boxes, so compare centres
        cy = (y0 + y1) / 2
        mid = lambda t: (t.y0 + t.y1) / 2
        over = [t for t in toks if inx(t) and 0 < mid(t) - cy < 1.3 * body]
        under = [t for t in toks if inx(t) and 0 < cy - mid(t) < 1.3 * body]
        for t in g:
            used.add(id(t))
        small_under = under and max(t.size for t in under) < 0.9 * body
        small_over = over and max(t.size for t in over) < 0.9 * body
        if over and small_under:
            content, label, cmd, mark = over, under, r'\underbrace', '_'
        elif under and small_over:
            content, label, cmd, mark = under, over, r'\overbrace', '^'
        else:
            continue
        lab = ' '.join(line_text(items, min(t.size for t in label)) for _, items in build_lines([], [], min(t.size for t in label), label))
        tex = cmd + '{' + join_math(content, True) + '}' + mark + '{\\text{' + lab.strip() + '}}'
        cb = statistics.median(t.base for t in content)
        tok = Tok(min(t.x0 for t in content), max(t.x1 for t in content), min(t.y0 for t in content + label), max(t.y1 for t in content + label), cb, max(t.size for t in content), tex, True)
        for t in content + label:
            used.add(id(t))
        toks.append(tok)
    toks = [t for t in toks if id(t) not in used]
    # 1. fractions and roots, from thin horizontal rules (innermost first: shortest rules)
    rules = sorted((r for r in rects if (r.y1 - r.y0) < 1.6 and (r.x1 - r.x0) > 2.5), key=lambda r: r.x1 - r.x0)
    for r in rules:
        ry = (r.y0 + r.y1) / 2
        within = lambda t: t.x0 >= r.x0 - 1.5 and t.x1 <= r.x1 + 1.5 and id(t) not in used
        above = [t for t in toks if within(t) and t.y0 >= ry - 1.5 and t.y0 - ry < 0.7 * max(t.size, 6)]
        below = [t for t in toks if within(t) and t.y1 <= ry + 1.5 and ry - t.y1 < 0.7 * max(t.size, 6)]
        # the rest of the numerator / denominator: scripts and glyphs on the same rows
        if above:
            top = max(t.y1 for t in above)
            above = [t for t in toks if within(t) and t.y0 >= ry - 1.5 and t.y0 < top]
        if below:
            bot = min(t.y0 for t in below)
            below = [t for t in toks if within(t) and t.y1 <= ry + 1.5 and t.y1 > bot]
        # a radical: a √ glyph just left of the rule, its top touching the rule
        rad = [t for t in toks if id(t) not in used and t.raw == '√' and abs(t.x1 - r.x0) < 3 and abs(t.y1 - ry) < 0.45 * t.size]
        if rad and below:
            s = rad[0]
            inner = join_math(below, True)
            # the radical's own height decides the line it belongs to
            tok = Tok(s.x0, r.x1, min([s.y0] + [t.y0 for t in below]), r.y1, min(t.base for t in below), max(t.size for t in below), r'\sqrt{' + inner + '}', True)
            for t in below + rad:
                used.add(id(t))
            toks.append(tok)
            continue
        if above and below:
            num, den = join_math(above, True), join_math(below, True)
            size = max(t.size for t in above + below)
            # baseline of the whole fraction: the math axis is ~0.25 em above the baseline
            tok = Tok(r.x0, r.x1, min(t.y0 for t in below), max(t.y1 for t in above), ry - 0.25 * size, size, r'\frac{' + num + '}{' + den + '}', True)
            for t in above + below:
                used.add(id(t))
            toks.append(tok)
    # limits of big operators (sum, product): small glyphs right above / below the sign
    for op in [t for t in toks if t.raw in '∑∏⋃⋂' and id(t) not in used]:
        cx = lambda t: (t.x0 + t.x1) / 2
        near = lambda t: id(t) not in used and t is not op and op.x0 - 2 <= cx(t) <= op.x1 + 2 and t.size < op.size
        top = [t for t in toks if near(t) and t.y0 >= op.y1 - 0.15 * op.size and t.y0 - op.y1 < 0.8 * op.size]
        bot = [t for t in toks if near(t) and t.y1 <= op.y0 + 0.15 * op.size and op.y0 - t.y1 < 0.8 * op.size]
        if top or bot:
            lo, hi = join_math(bot, True), join_math(top, True)
            op.tex = op.tex.strip() + ('_{' + lo + '}' if lo else '') + ('^{' + hi + '}' if hi else '') + ' '
            for t in top + bot:
                used.add(id(t))
    # a radical drawn without a rule (just √ then a group): leave the √ as \sqrt{} of the next token
    toks = [t for t in toks if id(t) not in used]

    # 2. lines: baselines of normal-size tokens
    big = [t for t in toks if t.size >= 0.9 * body and t.tex.strip()]
    bases = sorted(t.base for t in big)
    lines = []  # [baseline, [toks]]
    for b in bases:
        if lines and abs(lines[-1][0] - b) < 0.35 * body:
            continue
        lines.append([b, []])
    if not lines:
        return []
    # 2b. a row of small glyphs standing between two lines is not a script of either: a label
    #     under a brace that Word draws as curves (\underbrace{..}_{label}), or a note on its own
    small = [t for t in toks if t.size < 0.8 * body and t.tex.strip()]
    rows = []
    for t in sorted(small, key=lambda t: -t.base):
        if min(abs(L[0] - t.base) for L in lines) < 0.75 * body:
            continue
        if rows and abs(rows[-1][0] - t.base) < 0.2 * body:
            rows[-1][1].append(t)
        else:
            rows.append([t.base, [t]])
    for rb, row in rows:
        if len(row) < 3:
            continue
        rx0, rx1 = min(t.x0 for t in row), max(t.x1 for t in row)
        upper = [L for L in lines if 0 < L[0] - rb < 1.7 * body]
        L = min(upper, key=lambda L: L[0] - rb) if upper else None
        curves = [r for r in rects if L and rb + 0.2 * body < (r.y0 + r.y1) / 2 < L[0] + 0.2 * body and (r.x1 - r.x0) > 5
                  and r.x1 > rx0 - body and r.x0 < rx1 + body]
        content = []
        if curves:
            bx0, bx1 = min(r.x0 for r in curves), max(r.x1 for r in curves)
            content = [t for t in toks if t.size >= 0.8 * body and abs(t.base - L[0]) < 0.35 * body and bx0 - 1 <= (t.x0 + t.x1) / 2 <= bx1 + 1]
        rowset = set(id(t) for t in row)
        if content:
            lab = line_text(sorted(row, key=lambda t: t.x0), min(t.size for t in row))
            if lab.startswith('$') and lab.endswith('$') and lab.count('$') == 2:
                lab = lab[1:-1]
            cset = set(id(t) for t in content)
            tok = Tok(min(t.x0 for t in content), max(t.x1 for t in content), min(t.y0 for t in row), max(t.y1 for t in content), L[0], body,
                      r'\underbrace{' + join_math(content, True) + r'}_{\text{' + lab.strip() + '}}', True)
            toks = [t for t in toks if id(t) not in cset and id(t) not in rowset] + [tok]
        else:
            lines.append([rb, []])
            lines.sort(key=lambda L: L[0])
    for t in toks:
        mid = (t.y0 + t.y1) / 2
        best = min(lines, key=lambda L: abs(L[0] + 0.3 * body - mid) if t.size < 0.8 * body else abs(L[0] - t.base))
        best[1].append(t)

    # 3. scripts: small tokens raised or lowered against the line's baseline
    out = []
    for base, items in sorted(lines, key=lambda L: -L[0]):
        out.append((base, attach_scripts(items, base, body)))
    return find_matrices(out, body)


PAIRS = {'[': (']', 'bmatrix'), '(': (')', 'pmatrix'), '|': ('|', 'vmatrix')}


def find_matrices(rows, body):
    """A stretched bracket in Word is one glyph on the middle row of a matrix; the rows above
    and below that sit between the brackets and hold only math are the other rows."""
    k = 0
    while k < len(rows):
        base, items = rows[k]
        items = sorted(items, key=lambda t: t.x0)
        found = None
        for i, t in enumerate(items):
            if t.math and t.raw in PAIRS:
                close = PAIRS[t.raw][0]
                for j in range(len(items) - 1, i + 1, -1):
                    if items[j].math and items[j].raw == close:
                        found = (i, j)
                        break
            if found:
                break
        if not found:
            k += 1
            continue
        i, j = found
        a, b = items[i].x1, items[j].x0
        between = lambda its: its and all(t.x0 >= a - 1 and t.x1 <= b + 1 and (t.math or not t.tex.strip()) for t in its)
        up, down = [], []
        u = k - 1
        while u >= 0 and between(rows[u][1]) and rows[u][0] - (rows[u + 1][0] if up else base) < 1.6 * body:
            up.insert(0, u)
            u -= 1
        d = k + 1
        while d < len(rows) and between(rows[d][1]) and (rows[d - 1][0] if down else base) - rows[d][0] < 1.6 * body:
            down.append(d)
            d += 1
        if not up or len(up) != len(down):
            k += 1
            continue

        def cells(its):
            its = sorted([t for t in its if t.tex.strip()], key=lambda t: t.x0)
            groups = []
            for t in its:
                if groups and t.x0 - groups[-1][-1].x1 < 0.8 * body:
                    groups[-1].append(t)
                else:
                    groups.append([t])
            return ' & '.join(join_math(g) for g in groups)
        body_rows = [rows[r][1] for r in up] + [items[i + 1:j]] + [rows[r][1] for r in down]
        cs = [cells(r) for r in body_rows]
        # a real matrix: no stray brackets inside, and the same number of columns in every row
        if any(t.raw in '()[]|' for r in body_rows for t in r) or len(set(c.count(' & ') for c in cs)) != 1:
            k += 1
            continue
        env = PAIRS[items[i].raw][1]
        tex = '\\begin{' + env + '}' + ' \\\\ '.join(cs) + '\\end{' + env + '}'
        tok = Tok(items[i].x0, items[j].x1, items[i].y0, items[i].y1, base, body, tex, True)
        rows[k] = (base, items[:i] + [tok] + items[j + 1:])
        for r in sorted(up + down, reverse=True):
            del rows[r]
        k = k - len(up) + 1
    return rows


def fix_items(items, body):
    """Repairs on one line of tokens before it is written out."""
    items = [t for t in items if t.tex != '']
    out = []
    k = 0
    while k < len(items):
        t = items[k]
        # a radical sign whose bar was not found: \sqrt of the next token (a number, a letter, a fraction)
        if t.raw == '√' and t.tex == '√' and (k + 1 >= len(items) or items[k + 1].raw == '√' or items[k + 1].x0 - t.x1 > 0.6 * body):
            out.append(Tok(t.x0, t.x1, t.y0, t.y1, t.base, t.size, r'\surd ', True))
            k += 1
            continue
        if t.raw == '√' and t.tex == '√' and k + 1 < len(items):
            j = k + 1
            grp = [items[j]]
            if re.fullmatch(r'[0-9]', items[j].tex):
                while j + 1 < len(items) and re.fullmatch(r'[0-9.,]', items[j + 1].tex) and items[j + 1].x0 - items[j].x1 < 0.15 * body:
                    j += 1
                    grp.append(items[j])
            out.append(Tok(t.x0, grp[-1].x1, t.y0, t.y1, grp[0].base, grp[0].size, r'\sqrt{' + ''.join(g.tex for g in grp).strip() + '}', True))
            k = j + 1
            continue
        # a combining arrow over the previous letter: a vector
        if t.raw == '\u20d7' and out:
            out[-1].tex = r'\vec{' + out[-1].tex.strip() + '}'
            k += 1
            continue
        out.append(t)
        k += 1
    # words typed upright inside a formula (Word: "x < 2 atau x > 5"): they are text
    k = 0
    while k < len(out):
        if out[k].up:
            j = k
            while j + 1 < len(out) and out[j + 1].up and out[j + 1].x0 - out[j].x1 < 0.12 * body:
                j += 1
            word = ''.join(t.raw for t in out[k:j + 1])
            if j > k and word not in FUNCS and word.lower() not in ('dx', 'dy', 'dt', 'mod', 'lim', 'det', 'exp', 'arc'):
                for t in out[k:j + 1]:
                    t.math = False
                    t.tex = t.raw
            k = j + 1
        else:
            k += 1
    return out


WORDS = ('dan', 'atau', 'untuk', 'dengan', 'yang', 'adalah', 'jika', 'maka', 'dari', 'bilangan', 'terdiri', 'angka', 'semua',
         'setiap', 'buah', 'kali', 'suku', 'pertama', 'jumlah', 'sisa', 'bagi', 'habis', 'and', 'or', 'for', 'if', 'then', 'where', 'all')
WORD_RE = re.compile(r'(?<![\\A-Za-z{])((?:' + '|'.join(WORDS) + r')(?:\s+(?:[A-Za-z]{2,}))*)(?![A-Za-z}])')


def tidy_math(m):
    """Clean-ups inside one formula."""
    m = re.sub(r'(?:\\cdot\s*){3}', r'\\cdots ', m)
    m = re.sub(r'\.\s?\.\s?\.', r'\\dots ', m)
    m = re.sub(r"\^\{?\s*('+)\s*\}?", r'\1', m)          # f^{'}(x) -> f'(x)
    m = re.sub(r'[_^]\s*(?=[\s:=,;)\]]|$)', '', m)          # empty scripts
    m = re.sub(r'\\sqrt\{\s*\}', r'\\surd ', m)
    m = re.sub(r'(?<=[A-Za-z0-9])(sin|cos|tan|cot|sec|csc|log|ln)(?=[\s^_{(0-9A-Za-z]|$)', r' \\\1 ', m)
    m = re.sub(r'(?<![\\A-Za-z])(sin|cos|tan|cot|csc)(?=[A-Za-z])', r'\\\1 ', m)
    # words written inside a formula ("x < 2 atau x > 5", "terdiri dari 19 angka")
    if not m.lstrip().startswith(('\\text', '\\underbrace')):
        m = WORD_RE.sub(lambda w: r'\text{ ' + w.group(1) + ' }', m)
    return m


def line_text(items, body):
    """Text of one line, math runs between $...$."""
    items = fix_items(items, body)
    parts = []  # (is_math, text)
    last = None
    for t in items:
        if t.tex == '':
            continue
        gap = (t.x0 - last.x1) if last else 0
        space = last is not None and gap > 0.2 * body
        if t.tex.strip() == '':
            if parts and not parts[-1][1].endswith(' '):
                parts[-1] = (parts[-1][0], parts[-1][1] + ' ')
            last = t
            continue
        m = t.math
        # digits, brackets and operators next to math belong to the math run
        if not m and parts and parts[-1][0] and re.fullmatch(r'[0-9().,+\-=<>/|\[\]]', t.tex) and not space:
            m = True
        # a lone letter typed in the text font right before a formula (a$x^2$ -> $ax^2$)
        lone = re.search(r'(?:^|(?<=\s))(?:[A-Za-z]|[0-9]*\(|[A-Za-z]\(|[0-9]+)$', parts[-1][1]) if m and parts and not parts[-1][0] and not space else None
        if lone:
            head, ch = parts[-1][1][:lone.start()], lone.group(0)
            parts[-1] = (False, head)
            parts.append((True, ch))
        if parts and parts[-1][0] == m:
            txt = parts[-1][1]
            if space and not txt.endswith(' '):
                txt += ' '
            if m and re.match(r'[A-Za-z]', t.tex) and re.search(r'\\[A-Za-z]+$', txt):
                txt += ' '
            parts[-1] = (m, txt + t.tex)
        else:
            if space and parts and not parts[-1][1].endswith(' '):
                parts[-1] = (parts[-1][0], parts[-1][1] + ' ')
            parts.append((m, t.tex))
        last = t
    s = ''
    for m, txt in parts:
        if m:
            core = txt.strip()
            # a trailing comma or period stays outside the formula
            tail = ''
            mm = re.search(r'[.,;:]+$', core)
            if mm:
                tail, core = mm.group(0), core[:mm.start()]
            lead = ' ' if txt[:1] == ' ' else ''
            trail = ' ' if txt[-1:] == ' ' else ''
            for f in FUNCS:
                core = re.sub(r'(?<![\\A-Za-z])' + f + r'(?![A-Za-z])', '\\\\' + f + ' ' if f not in ('FPB', 'KPK') else r'\\text{' + f + '}', core)
            s += lead + ('$' + core + '$' if core else '') + tail + trail
        else:
            s += txt
    # overlined digits or letters (a number's digits, like abc with a bar)
    s = re.sub(r'((?:[A-Za-z0-9]\u0305+)+)', lambda m: r'\overline{' + re.sub('\u0305', '', m.group(1)) + '}', s)
    s = re.sub(r'^([A-Ea-e]) \.', r'\1.', s)
    s = re.sub(r'\\not\s*=', r'\\ne ', s)
    s = re.sub(r'\\not\s*\\in\b', r'\\notin', s)
    s = re.sub(r'\^\{?\^\\circ\s*\}?', r'^\\circ', s)
    # a word glued to a formula ("Jika$f$") gets its space back
    # a problem number or a choice letter is not part of a formula: "$1$. ..." and "$a. x = 1 b. x = 2$"
    s = re.sub(r'^\$(\d{1,2})\$\s*([.)])', r'\1\2', s)
    s = re.sub(r'^\$(\d{1,2})([.)])\s*', r'\1\2 $', s)
    segs = s.split('$')
    if len(segs) % 2 == 1:
        for j in range(1, len(segs), 2):
            segs[j] = re.sub(r'(^|\s)([a-eA-E])\s?\.\s+', lambda m: '$ ' + m.group(2) + '. $', segs[j])
        s = re.sub(r'\$\s*\$', ' ', '$'.join(segs))
    segs = s.split('$')
    if len(segs) % 2 == 1:
        for j in range(1, len(segs), 2):
            segs[j] = tidy_math(segs[j])
        for j in range(1, len(segs), 2):
            if re.search(r'[A-Za-z]{2}$', segs[j - 1]):
                segs[j - 1] += ' '
            if re.match(r'[A-Za-z]{2}', segs[j + 1]):
                segs[j + 1] = ' ' + segs[j + 1]
        s = '$'.join(segs)
    s = re.sub(r'\$\s*\$', '', s)
    s = re.sub(r'(\S)\$(?=[A-Za-z])', r'\1$ ', s) if False else s
    s = re.sub(r'[\x00-\x08\x0b\x0e-\x1f]', '', s)
    return re.sub(r'[ \t]+', ' ', s).strip()


_langs = None


def ocr_page(path, pno):
    """Text lines of a scanned page, read by tesseract (Indonesian + English when installed).
    Formulas in a scan come out as plain text: the intake flags these drafts for a careful check."""
    import os
    import shutil
    import subprocess
    import tempfile
    global _langs
    if not shutil.which('tesseract') or not shutil.which('pdftoppm'):
        print(f'pdf2tex: page {pno + 1} is a scan; install tesseract-ocr (and tesseract-ocr-ind) to read it', file=sys.stderr)
        return None
    if _langs is None:
        try:
            have = subprocess.run(['tesseract', '--list-langs'], capture_output=True, text=True).stdout.split()
        except Exception:
            have = []
        _langs = '+'.join(l for l in ('ind', 'eng') if l in have) or 'eng'
    with tempfile.TemporaryDirectory() as tmp:
        base = os.path.join(tmp, 'p')
        try:
            subprocess.run(['pdftoppm', '-r', '300', '-gray', '-png', '-f', str(pno + 1), '-l', str(pno + 1), '-singlefile', path, base], check=True, capture_output=True)
            tsv = subprocess.run(['tesseract', base + '.png', 'stdout', '-l', _langs, '--psm', '4', '-c', 'preserve_interword_spaces=1', 'tsv'],
                                 check=True, capture_output=True, text=True).stdout
        except Exception as e:
            print(f'pdf2tex: OCR of page {pno + 1} failed: {e}', file=sys.stderr)
            return None
    rows = {}
    heights = []
    for ln in tsv.splitlines()[1:]:
        f = ln.split('\t')
        if len(f) < 12 or f[0] != '5' or not f[11].strip() or float(f[10]) < 10:
            continue
        key = (int(f[2]), int(f[3]), int(f[4]))
        left, top, h = int(f[6]), int(f[7]), int(f[9])
        r = rows.setdefault(key, {'top': top, 'bottom': top + h, 'words': []})
        r['top'], r['bottom'] = min(r['top'], top), max(r['bottom'], top + h)
        r['words'].append((left, f[11]))
        heights.append(h)
    if not rows:
        return []
    lh = statistics.median(heights) if heights else 30
    out = []
    prev = None
    for r in sorted(rows.values(), key=lambda r: r['top']):
        if prev is not None and r['top'] - prev > 1.2 * lh:
            out.append('')
        txt = ' '.join(w for _, w in sorted(r['words']))
        out.append(ocr_fix(txt))
        prev = r['bottom']
    return out


def ocr_fix(t):
    """Common OCR slips in math text."""
    t = t.replace('—', '-').replace('–', '-').replace('“', '"').replace('”', '"').replace('’', "'")
    t = re.sub(r'(?<=\d)\s*[xX×]\s*(?=\d)', ' × ', t)
    t = re.sub(r'\s+([.,;:?])', r'\1', t)
    return t


def _color(c):
    """xcolor spec for a PDF colour (gray level, RGB or CMYK)."""
    if c is None:
        return 'black'
    if isinstance(c, (int, float)):
        c = [c]
    c = list(c)
    if len(c) == 1:
        g = max(0.0, min(1.0, float(c[0])))
        return 'black' if g < 0.02 else 'white' if g > 0.98 else f'black!{round((1 - g) * 100)}'
    if len(c) == 4:
        k = float(c[3])
        c = [(1 - min(1, float(x) + k)) for x in c[:3]]
    r, g, b = [max(0, min(255, round(float(x) * 255))) for x in c[:3]]
    if abs(r - g) < 6 and abs(g - b) < 6:
        return _color([r / 255])
    return '{rgb,255:red,%d;green,%d;blue,%d}' % (r, g, b)


def to_tikz(box, body, png=''):
    """TikZ code that redraws a vector picture from its PDF paths and labels, or None."""
    S = 2.54 / 72  # pt -> cm
    ox, oy = box.x0, box.y0
    P = lambda q: '(%s,%s)' % (('%.2f' % ((q[0] - ox) * S)).rstrip('0').rstrip('.'), ('%.2f' % ((q[1] - oy) * S)).rstrip('0').rstrip('.'))
    out = []
    nseg = 0
    for o in box.prims:
        path = getattr(o, 'original_path', None)
        if not path or not (o.stroke or o.fill):
            continue
        parts, cur = [], None
        for op in path:
            k, pts = op[0], op[1:]
            if k == 'm':
                parts.append(P(pts[0]))
                cur = pts[0]
            elif k == 'l':
                parts.append('-- ' + P(pts[0]))
                cur = pts[0]
            elif k == 'c':
                parts.append('.. controls %s and %s .. %s' % (P(pts[0]), P(pts[1]), P(pts[2])))
                cur = pts[2]
            elif k == 'v' and cur is not None:
                parts.append('.. controls %s and %s .. %s' % (P(cur), P(pts[0]), P(pts[1])))
                cur = pts[1]
            elif k == 'y':
                parts.append('.. controls %s and %s .. %s' % (P(pts[0]), P(pts[1]), P(pts[1])))
                cur = pts[1]
            elif k == 'h':
                parts.append('-- cycle')
        if isinstance(o, LTRect) and parts and parts[-1] != '-- cycle':
            parts.append('-- cycle')
        if len(parts) < 2:
            continue
        nseg += len(parts)
        opt = []
        if o.fill:
            opt.append('fill=' + _color(o.non_stroking_color))
        if o.stroke:
            col = _color(o.stroking_color)
            if col != 'black':
                opt.append('draw=' + col)
            lw = float(o.linewidth or 0)
            if lw and abs(lw - 0.4) > 0.15:
                opt.append('line width=%.2fpt' % lw)
            dash = getattr(o, 'dashing_style', None)
            if dash and dash[0]:
                opt.append('dashed')
        cmd = r'\filldraw' if o.fill and o.stroke else r'\fill' if o.fill else r'\draw'
        out.append(cmd + ('[' + ', '.join(opt) + ']' if opt else '') + ' ' + ' '.join(parts) + ';')
    if not out or nseg > 1500:
        return None
    # labels: words of the picture, each at its place
    toks = sorted((char_tok(c) for c in box.labels if c.get_text().strip()), key=lambda t: (-round(t.base), t.x0))
    words = []
    for t in toks:
        w = words[-1] if words else None
        if w and abs(w[-1].base - t.base) < 0.4 * t.size and t.x0 - w[-1].x1 < 0.35 * t.size:
            w.append(t)
        else:
            words.append([t])
    for w in words:
        txt = line_text(w, max(t.size for t in w))
        if not txt:
            continue
        # Greek and symbols typed in a text font are math in a label
        segs = txt.split('$')
        for j in range(0, len(segs), 2):
            segs[j] = ''.join('$' + SYM[ch].strip() + '$' if ord(ch) > 127 and ch in SYM else ch for ch in segs[j])
        txt = '$'.join(segs).replace('$$', '')
        cx, cy = (w[0].x0 + w[-1].x1) / 2, (min(t.y0 for t in w) + max(t.y1 for t in w)) / 2
        out.append(r'\node[font=\small] at %s {%s};' % (P((cx, cy)), txt))
    head = '% digambar ulang dari PDF' + (' (asli: ' + png + ')' if png else '')
    return head + '\n\\begin{tikzpicture}[line cap=round, line join=round]\n' + '\n'.join('  ' + l for l in out) + '\n\\end{tikzpicture}'


LABEL = re.compile(r'^(?:[A-Za-z][A-Za-z0-9\'′]?|\d{1,3}(?:[.,]\d)?|[θαβγδφπ°]|\d+\s?cm)$')


def grow_labels(drawings, chars, body=12):
    """Point labels just outside a drawing (A, B, θ, 4 ...) belong to it, not to the text lines
    next to it. A label is a short word, or a word set smaller than the text ("semut",
    "gula"), with empty space on both sides."""
    toks = sorted((c for c in chars if c.get_text().strip()), key=lambda c: (round(c.y0), c.x0))
    words = []
    for c in toks:
        w = words[-1] if words else None
        if w and abs(w[-1].y0 - c.y0) < 0.4 * c.size and -0.3 * c.size < c.x0 - w[-1].x1 < 0.3 * c.size:
            w.append(c)
        else:
            words.append([c])
    grown = [list(d) for d in drawings]
    for w in words:
        txt = ''.join(c.get_text() for c in w)
        size = max(c.size for c in w)
        small = size < 0.85 * body and len(txt) <= 12 and txt.isalpha()
        if not LABEL.match(txt) and not small:
            continue
        x0, x1, y0, y1 = w[0].x0, w[-1].x1, min(c.y0 for c in w), max(c.y1 for c in w)
        # alone on its row: no other word within 1.5 em to the left or right
        if not small and any(o is not w and not LABEL.match(''.join(c.get_text() for c in o)) and abs(o[0].y0 - w[0].y0) < 0.5 * size and (0 <= x0 - o[-1].x1 < 1.5 * size or 0 <= o[0].x0 - x1 < 1.5 * size) for o in words):
            continue
        best, dist = None, max(2.2 * size, 2.5 * body if small else 0)
        for i, d in enumerate(drawings):  # the original boxes: labels do not chain
            dx = max(d[0] - x1, x0 - d[2], 0)
            dy = max(d[1] - y1, y0 - d[3], 0)
            if max(dx, dy) < dist:
                best, dist = i, max(dx, dy)
        if best is not None:
            g = grown[best]
            grown[best] = [min(g[0], x0), min(g[1], y0), max(g[2], x1), max(g[3], y1)]
    out = grown
    return out


def band_key(c, page):
    """(band, row, text-less key) of a glyph in the top or bottom margin, else None."""
    x0, y0, x1, y1 = page.mediabox
    h = y1 - y0
    if c.y0 > y1 - 0.08 * h:
        return ('top', round(c.y0 / 4))
    if c.y1 < y0 + 0.08 * h:
        return ('bot', round(c.y0 / 4))
    return None


def running_lines(pages):
    """{(page number, band key)} of margin lines whose text (digits aside) repeats on many pages."""
    if len(pages) < 3:
        return set()
    rows = {}
    for pno, (page, layout) in enumerate(pages):
        def walk(o):
            for x in o:
                if isinstance(x, LTChar):
                    k = band_key(x, page)
                    if k:
                        rows.setdefault((pno, k), []).append(x)
                elif isinstance(x, LTFigure) or hasattr(x, '__iter__') and not isinstance(x, LTChar):
                    try:
                        walk(x)
                    except TypeError:
                        pass
        walk(layout)
    sig = {}
    for key, cs in rows.items():
        t = re.sub(r'[\d\s]+', '', ''.join(c.get_text() for c in sorted(cs, key=lambda c: c.x0)))
        sig[key] = t
    count = {}
    for key, t in sig.items():
        count.setdefault(t, set()).add(key[0])
    need = max(3, 0.3 * len(pages))
    # page numbers alone (only digits) are furniture too
    return set(k for k, t in sig.items() if t == '' or len(count[t]) >= need)


def convert(path, gambar=None, prefix='gambar', rel='', ocr='auto', figur='svg', kotak=None):
    rsrc = PDFResourceManager()
    dev = PDFPageAggregator(rsrc, laparams=None)
    interp = PDFPageInterpreter(rsrc, dev)
    out = []
    nimg = 0
    with open(path, 'rb') as fh:
        pages = []
        for page in PDFPage.get_pages(fh):
            interp.process_page(page)
            pages.append((page, dev.get_result()))
        furniture_lines = running_lines(pages)
        for pno, (page, layout) in enumerate(pages):
            chars, rects, figs = [], [], []

            def walk(o, in_fig=False):
                for x in o:
                    if isinstance(x, LTChar):
                        chars.append(x)
                    elif isinstance(x, (LTRect, LTLine, LTCurve)):
                        rects.append(x)
                    elif isinstance(x, LTImage):
                        figs.append(x)
                    elif isinstance(x, LTFigure):
                        imgs_before = len(figs)
                        walk(x, True)
                        if len(figs) == imgs_before and (x.x1 - x.x0) > 30 and (x.y1 - x.y0) > 30:
                            figs.append(x)  # a vector drawing
            walk(layout)
            every_char = list(chars)  # for the SVG copies: text around a picture is erased there
            # running heads and feet (the same line in the top or bottom margin of many pages)
            chars = [c for c in chars if (pno, band_key(c, page)) not in furniture_lines]
            if pno:
                out.append('\f')
            # a scanned page (no text layer, a picture covering most of the page): OCR with tesseract
            if ocr != 'off' and sum(1 for c in chars if c.get_text().strip()) < 20:
                px0, py0, px1, py1 = page.mediabox
                big = [f for f in figs if (f.x1 - f.x0) * (f.y1 - f.y0) > 0.3 * (px1 - px0) * (py1 - py0)]
                if big or (ocr == 'on' and not chars):
                    got = ocr_page(path, pno)
                    if got is not None:
                        out.append('[[OCR]]')
                        # the scan itself, for the reviewer to compare with
                        name = f'{prefix}-halaman-{pno + 1}.png'
                        if gambar and save_figure(path, pno, Box(px0, py0, px1, py1), page, gambar, name, dpi=110, pad=0):
                            out.append(f'[[HALAMAN:{rel + "/" if rel else ""}{name}]]')
                        out.extend(got)
                        continue
            if not chars and not figs:
                continue
            # the running text's font decides whether Computer Modern glyphs are math
            fonts = {}
            for c in chars:
                if c.get_text().isalpha() and len(c.get_text()) == 1:
                    fonts[c.fontname] = fonts.get(c.fontname, 0) + 1
            if fonts:
                TEXT_FONT['name'] = max(fonts, key=fonts.get)
            # page furniture: boxes and pictures in the top or bottom margin (page numbers in a
            # frame, logos, rules under a running head) are not part of any problem
            px0, py0, px1, py1 = page.mediabox
            ph = py1 - py0
            margin = lambda o: o.y0 > py1 - 0.08 * ph or o.y1 < py0 + 0.1 * ph
            # a frame around the page number is not part of the picture just above it
            rects = [r for r in rects if not margin(r)]
            # vector drawings: clusters of lines, curves and boxes; their labels go with the picture
            drawings = find_drawings(rects)
            inside = lambda o, d: o.x0 >= d[0] - 2 and o.x1 <= d[2] + 2 and o.y0 >= d[1] - 2 and o.y1 <= d[3] + 2
            # a frame around text (a Word text box) is not a picture: pictures have only a few labels
            drawings = [d for d in drawings if sum(1 for c in chars if c.get_text().strip() and inside(c, d)) <= 30]
            furniture = [d for d in drawings if margin(Box(*d))]
            if furniture:
                drawings = [d for d in drawings if d not in furniture]
                rects = [r for r in rects if not any(inside(r, d) for d in furniture)]
                chars = [c for c in chars if not any(inside(c, d) for d in furniture)]
            figs = [f for f in figs if not margin(f)]
            if drawings:
                tsizes = [round(c.size, 1) for c in chars if c.get_text().strip()]
                drawings = grow_labels(drawings, chars, statistics.mode(tsizes) if tsizes else 12)
                for d in drawings:
                    b = Box(*d)
                    # what the picture is made of, to redraw it as TikZ
                    b.prims = [r for r in rects if inside(r, d)]
                    b.labels = [c for c in chars if inside(c, d)]
                    figs.append(b)
                rects = [r for r in rects if not any(inside(r, d) for d in drawings)]
                chars = [c for c in chars if not any(inside(c, d) for d in drawings)]
            sizes = [round(c.size, 1) for c in chars if c.get_text().strip()]
            body = statistics.mode(sizes) if sizes else 12
            lines = build_lines(chars, rects, body)
            rows = [(b, line_text(items, body)) for b, items in lines]
            # pictures as markers at their place
            for f in figs:
                if (f.x1 - f.x0) < 25 or (f.y1 - f.y0) < 25:
                    continue
                nimg += 1
                name = f'{prefix}-{nimg}.png'
                # pictures often stand beside the first lines of their problem: place the marker after them
                at = max(f.y1 - 1.5 * body, (f.y0 + f.y1) / 2) - 0.01
                saved = False
                if gambar and figur == 'svg':
                    # the picture exactly as drawn in the PDF; PNG only when that fails
                    pad = 6
                    near = [c for c in every_char if c.get_text().strip()
                            and c.x1 > f.x0 - pad and c.x0 < f.x1 + pad and c.y1 > f.y0 - pad and c.y0 < f.y1 + pad
                            and not (c.x0 >= f.x0 - 1 and c.x1 <= f.x1 + 1 and c.y0 >= f.y0 - 1 and c.y1 <= f.y1 + 1)]
                    if save_svg(path, pno, f, gambar, name[:-4] + '.svg', pad, near):
                        name, saved = name[:-4] + '.svg', True
                if gambar and not saved:
                    saved = save_figure(path, pno, f, page, gambar, name, dpi=300)
                if kotak is not None and saved:
                    # where the picture is (PDF points, origin bottom left), for a redraw from its image
                    kotak[f'{rel + "/" if rel else ""}{name}'] = {'halaman': pno + 1, 'kotak': [round(f.x0, 1), round(f.y0, 1), round(f.x1, 1), round(f.y1, 1)],
                                                                   'lebar': round(float(page.mediabox[2]) - float(page.mediabox[0]), 1), 'tinggi': round(float(page.mediabox[3]) - float(page.mediabox[1]), 1)}
                tikz = figur == 'tikz' and getattr(f, 'prims', None)
                code = to_tikz(f, body, f'{rel + "/" if rel else ""}{name}' if saved else '') if tikz else None
                if code:
                    # a vector drawing becomes TikZ (one line, base64), the PNG stays for comparison
                    rows.append((at, '[[TIKZ:' + base64.b64encode(code.encode()).decode() + ']]'))
                elif saved:
                    rows.append((at, f'[[GAMBAR:{rel + "/" if rel else ""}{name}]]'))
                else:
                    rows.append((at, '[[GAMBAR]]'))
            rows.sort(key=lambda r: -r[0])
            # a problem number set a little lower than its first line ("25." beside a picture)
            for i in range(1, len(rows)):
                if re.fullmatch(r'\d{1,2}[.)]', rows[i][1] or '') and rows[i - 1][0] - rows[i][0] < 0.9 * body and not re.match(r'\d{1,2}[.)]', rows[i - 1][1]):
                    rows[i - 1], rows[i] = (rows[i - 1][0], rows[i][1] + ' ' + rows[i - 1][1]), (rows[i][0], '')
            prev = None
            for b, txt in rows:
                if not txt:
                    continue
                if prev is not None and prev - b > 2.2 * body:
                    out.append('')
                out.append(txt)
                prev = b
            out.append('')
    return '\n'.join(out)


class Box:
    def __init__(self, x0, y0, x1, y1):
        self.x0, self.y0, self.x1, self.y1 = x0, y0, x1, y1


def find_drawings(prims):
    """Bounding boxes [x0, y0, x1, y1] of vector pictures among lines, curves and boxes.
    Fraction bars and radical overlines (a few thin horizontal rules of different lengths)
    are not pictures; many parallel rules of one length, boxes, slanted lines and curves are."""
    items = [p for p in prims if (p.x1 - p.x0) > 0.5 or (p.y1 - p.y0) > 0.5]
    clusters = []
    for p in items:
        box = [p.x0, p.y0, p.x1, p.y1]
        members = [p]
        merged = True
        while merged:
            merged = False
            for c in clusters:
                b = c[0]
                if b[0] - 12 <= box[2] and box[0] <= b[2] + 12 and b[1] - 12 <= box[3] and box[1] <= b[3] + 12:
                    box = [min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3])]
                    members += c[1]
                    clusters.remove(c)
                    merged = True
                    break
        clusters.append((box, members))
    out = []
    for box, members in clusters:
        if box[2] - box[0] < 30 or box[3] - box[1] < 30:
            continue
        thin = [m for m in members if (m.y1 - m.y0) < 1.6]
        other = [m for m in members if (m.y1 - m.y0) >= 1.6]
        widths = [m.x1 - m.x0 for m in thin] or [1]
        parallel = len(thin) >= 5 and max(widths) / max(min(widths), 1) < 1.3
        if len(other) >= 2 or parallel:
            out.append(box)
    return out


def save_figure(path, pno, f, page, outdir, name, dpi=200, pad=4):
    """Crop the figure's area from the page at 200 dpi (pdftoppm), so vector drawings work too."""
    import os
    import subprocess
    x0, y0, x1, y1 = page.mediabox
    h = y1 - y0
    s = dpi / 72
    X, Y = int((f.x0 - pad - x0) * s), int((h - (f.y1 + pad - y0)) * s)
    W, H = int((f.x1 - f.x0 + 2 * pad) * s), int((f.y1 - f.y0 + 2 * pad) * s)
    os.makedirs(outdir, exist_ok=True)
    base = os.path.join(outdir, name[:-4])
    try:
        subprocess.run(['pdftoppm', '-png', '-r', str(dpi), '-f', str(pno + 1), '-l', str(pno + 1), '-x', str(max(X, 0)), '-y', str(max(Y, 0)),
                        '-W', str(W), '-H', str(H), '-singlefile', path, base], check=True, capture_output=True)
        return True
    except Exception as e:
        print(f'pdf2tex: picture on page {pno + 1}: {e}', file=sys.stderr)
        return False


def save_svg(path, pno, f, outdir, name, pad=6, erase=()):
    """Copy the figure's area out of the PDF as SVG: the page is cropped with pypdf and drawn by
    pdftocairo, so lines, curves, text labels and embedded images stay exactly as in the PDF.
    Glyphs of `erase` (text of the lines around the picture that the crop cuts into) are
    removed, and glyph definitions nothing uses are dropped. False when pypdf or pdftocairo
    is missing."""
    import os
    import subprocess
    import tempfile
    try:
        from pypdf import PdfReader, PdfWriter
        from pypdf.generic import RectangleObject
    except ImportError:
        return False
    try:
        r = PdfReader(path)
        pg = r.pages[pno]
        box = RectangleObject([f.x0 - pad, f.y0 - pad, f.x1 + pad, f.y1 + pad])
        pg.mediabox = box
        pg.cropbox = box
        w = PdfWriter()
        w.add_page(pg)
        os.makedirs(outdir, exist_ok=True)
        with tempfile.TemporaryDirectory() as tmp:
            one = os.path.join(tmp, 'crop.pdf')
            with open(one, 'wb') as fh:
                w.write(fh)
            out = os.path.join(tmp, 'crop.svg')
            subprocess.run(['pdftocairo', '-svg', one, out], check=True, capture_output=True)
            svg = open(out, encoding='utf8').read()
        bx0, by1 = f.x0 - pad, f.y1 + pad
        boxes = [(c.x0 - bx0 - 1.5, by1 - c.y1 - 1, c.x1 - bx0 + 1, by1 - c.y0 + 1) for c in erase]

        def keep(m):
            x, y = float(m.group(2)), float(m.group(3))
            return '' if any(a <= x <= c and b <= y <= d for a, b, c, d in boxes) else m.group(0)
        if boxes:
            svg = re.sub(r'<use xlink:href="#(glyph-[\w-]+)" x="([-\d.]+)" y="([-\d.]+)"/>\n?', keep, svg)
        svg = prune_svg(svg)
        if len(svg) > 900_000:  # a big photo: a PNG is smaller
            return False
        with open(os.path.join(outdir, name), 'w', encoding='utf8') as fh:
            fh.write(svg)
        return True
    except Exception as e:
        print(f'pdf2tex: picture on page {pno + 1} (svg): {e}', file=sys.stderr)
        return False


def prune_svg(svg):
    """Drop glyph definitions no <use> refers to, and the XML declaration."""
    used = set(re.findall(r'xlink:href="#(glyph-[\w-]+)"', svg))
    svg = re.sub(r'<g id="(glyph-[\w-]+)">.*?</g>\n?', lambda m: m.group(0) if m.group(1) in used else '', svg, flags=re.S)
    return re.sub(r'^<\?xml[^>]*>\s*', '', svg)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('pdf')
    ap.add_argument('--gambar', help='folder for the pictures (PNG)')
    ap.add_argument('--prefix', default='gambar')
    ap.add_argument('--rel', default='', help='path written in the markers, relative to the image folder of the site')
    ap.add_argument('--ocr', default='auto', choices=['auto', 'on', 'off'], help='read scanned pages with tesseract (auto: pages without text)')
    ap.add_argument('--figur', default='svg', choices=['svg', 'tikz', 'png'], help='pictures: exact SVG copy (default), TikZ redraw, or 300 dpi PNG')
    ap.add_argument('--no-tikz', action='store_true', help='(old option) same as --figur png')
    ap.add_argument('--kotak', help='write the page and box of every saved picture to this JSON file')
    a = ap.parse_args()
    boxes = {} if a.kotak else None
    sys.stdout.write(convert(a.pdf, a.gambar, a.prefix, a.rel, a.ocr, 'png' if a.no_tikz else a.figur, boxes))
    if a.kotak:
        import json
        with open(a.kotak, 'w', encoding='utf8') as fh:
            json.dump(boxes, fh)
