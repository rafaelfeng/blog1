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
     saving them (with --gambar DIR).

Usage: python3 scripts/pdf2tex.py file.pdf [--gambar DIR] [--prefix NAME] [--rel PATH]
Needs pdfminer.six and fonttools (pip install pdfminer.six fonttools).
"""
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
}
FUNCS = ('sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'max', 'min', 'gcd', 'lcm', 'FPB', 'KPK')


def tex_char(t):
    t = MATHALPHA.get(t, t)
    return SYM.get(t, t)


def is_math_font(name):
    n = name.lower()
    return 'math' in n or 'symbol' in n or 'cmmi' in n or 'cmsy' in n or 'cmex' in n


def math_glyph(ch):
    t = ch.get_text()
    if is_math_font(ch.fontname):
        return True
    o = ord(t[0]) if t else 0
    return 0x1D400 <= o <= 0x1D7FF or t in '√∑∏∫≤≥≠≈±×÷⋯∞∠′'


# ---------------------------------------------------------------- tokens
class Tok:
    """A piece of a line: one glyph or a built structure (fraction, root, script)."""
    __slots__ = ('x0', 'x1', 'y0', 'y1', 'base', 'size', 'tex', 'math', 'raw')

    def __init__(self, x0, x1, y0, y1, base, size, tex, math, raw=''):
        self.x0, self.x1, self.y0, self.y1 = x0, x1, y0, y1
        self.base, self.size, self.tex, self.math, self.raw = base, size, tex, math, raw


def char_tok(c):
    t = c.get_text()
    base = c.matrix[5] if c.upright else c.y0
    math = math_glyph(c)
    return Tok(c.x0, c.x1, c.y0, c.y1, base, c.size, tex_char(t) if math else t.replace('…', '...'), math, t)


def attach_scripts(items, base, size):
    """Merge raised / lowered smaller tokens into the token before them as ^{..} / _{..},
    recursively (a script can have its own script, like 2^{2^{2016}}). A raised and a
    lowered group at the same place inside ( ) is a binomial coefficient."""
    items = sorted(items, key=lambda t: t.x0)

    def shifted(t):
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


def build_lines(chars, rects, body):
    """Group tokens into lines, building fractions, roots and scripts on the way."""
    toks = [char_tok(c) for c in chars]
    used = set()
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
    for t in toks:
        mid = (t.y0 + t.y1) / 2
        best = min(lines, key=lambda L: abs(L[0] + 0.3 * body - mid) if t.size < 0.8 * body else abs(L[0] - t.base))
        best[1].append(t)

    # 3. scripts: small tokens raised or lowered against the line's baseline
    out = []
    for base, items in sorted(lines, key=lambda L: -L[0]):
        out.append((base, attach_scripts(items, base, body)))
    return out


def line_text(items, body):
    """Text of one line, math runs between $...$."""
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
    s = re.sub(r'\$\s*\$', '', s)
    s = re.sub(r'(\S)\$(?=[A-Za-z])', r'\1$ ', s) if False else s
    return re.sub(r'[ \t]+', ' ', s).strip()


def convert(path, gambar=None, prefix='gambar', rel=''):
    rsrc = PDFResourceManager()
    dev = PDFPageAggregator(rsrc, laparams=None)
    interp = PDFPageInterpreter(rsrc, dev)
    out = []
    nimg = 0
    with open(path, 'rb') as fh:
        for pno, page in enumerate(PDFPage.get_pages(fh)):
            interp.process_page(page)
            layout = dev.get_result()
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
            if not chars and not figs:
                continue
            # vector drawings: clusters of lines, curves and boxes; their labels go with the picture
            drawings = find_drawings(rects)
            inside = lambda o, d: o.x0 >= d[0] - 2 and o.x1 <= d[2] + 2 and o.y0 >= d[1] - 2 and o.y1 <= d[3] + 2
            # a frame around text (a Word text box) is not a picture: pictures have only a few labels
            drawings = [d for d in drawings if sum(1 for c in chars if c.get_text().strip() and inside(c, d)) <= 30]
            if drawings:
                rects = [r for r in rects if not any(inside(r, d) for d in drawings)]
                chars = [c for c in chars if not any(inside(c, d) for d in drawings)]
                for d in drawings:
                    figs.append(Box(*d))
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
                if gambar and save_figure(path, pno, f, page, gambar, name):
                    rows.append((at, f'[[GAMBAR:{rel + "/" if rel else ""}{name}]]'))
                else:
                    rows.append((at, '[[GAMBAR]]'))
            rows.sort(key=lambda r: -r[0])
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


def save_figure(path, pno, f, page, outdir, name):
    """Crop the figure's area from the page at 200 dpi (pdftoppm), so vector drawings work too."""
    import os
    import subprocess
    x0, y0, x1, y1 = page.mediabox
    h = y1 - y0
    dpi = 200
    s = dpi / 72
    pad = 4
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


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('pdf')
    ap.add_argument('--gambar', help='folder for the pictures (PNG)')
    ap.add_argument('--prefix', default='gambar')
    ap.add_argument('--rel', default='', help='path written in the markers, relative to the image folder of the site')
    a = ap.parse_args()
    sys.stdout.write(convert(a.pdf, a.gambar, a.prefix, a.rel))
