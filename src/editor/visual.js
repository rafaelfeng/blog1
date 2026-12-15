// Visual editing of LaTeX fragments: text you edit like a document, formulas in a
// formula editor (MathLive), figures in the figure tool, and anything else kept as
// a small "LaTeX" chip that is written back exactly as it was.
//
//   var f = Editor.Visual.field('Soal', latexText, { rows: 6 });
//   f.getValue()   -> LaTeX (the original text, unchanged, if the user did not edit)
//
// What becomes editable text: paragraphs, \textbf, \emph/\textit, \underline, line
// breaks, simple itemize/enumerate lists, escaped characters (\% \& ...), \ldots.
// Math: $..$, \(..\), \[..\], $$..$$ and display environments (align*, equation, ...).
// Pictures: tikzpicture (also inside center/figure). Everything else is a chip.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;

  // ------------------------------------------------------------------ helpers
  function esc(s) { return OSNTex.escapeHtml(s); }

  function readGroup(src, i, open, close) {
    open = open || '{'; close = close || '}';
    var depth = 0;
    for (var j = i; j < src.length; j++) {
      var c = src[j];
      if (c === '\\') { j++; continue; }
      if (c === open) depth++;
      else if (c === close && --depth === 0) return j + 1;
    }
    return -1;
  }

  function envEnd(src, i, env) {
    var re = new RegExp('\\\\(begin|end)\\{' + env.replace(/\*/g, '\\*') + '\\}', 'g');
    re.lastIndex = i;
    var depth = 0, m;
    while ((m = re.exec(src))) {
      depth += m[1] === 'begin' ? 1 : -1;
      if (depth === 0) return m.index + m[0].length;
    }
    return -1;
  }

  var DISPLAY_MATH = /^(align\*?|equation\*?|gather\*?|multline\*?|eqnarray\*?|displaymath)$/;
  var LIST_ENV = /^(itemize|enumerate)$/;
  var FIG_ENV = /^(tikzpicture|center|figure)$/;
  var ESCAPES = { '%': '%', '&': '&', '$': '$', '#': '#', '_': '_', '{': '{', '}': '}' };
  var SYMBOLS = { dots: '…' }; // \ldots stays a chip, so both spellings round-trip
  var FORMAT = { textbf: 'b', emph: 'i', textit: 'i', underline: 'u' };

  // ------------------------------------------------------------------ chips
  function mathChip(open, inner, close, display) {
    var el = h(display ? 'div.vm-chip.vm-math.vm-display' : 'span.vm-chip.vm-math', { contenteditable: 'false', title: 'Klik untuk mengubah rumus' });
    el.dataset.open = open; el.dataset.close = close; el.dataset.inner = inner;
    drawMath(el);
    return el;
  }
  function drawMath(el) {
    var display = el.classList.contains('vm-display');
    var inner = el.dataset.inner;
    var env = /^\\begin\{([^}]*)\}/.exec(el.dataset.open);
    var tex = env ? '\\begin{' + (/align|eqnarray/.test(env[1]) ? 'aligned' : /gather/.test(env[1]) ? 'gathered' : 'aligned') + '}' + inner + '\\end{' + (/gather/.test(env[1]) ? 'gathered' : 'aligned') + '}' : inner;
    if (env && /equation|displaymath|multline/.test(env[1])) tex = inner;
    try {
      el.innerHTML = OSNTex.renderMath(OSNTex.stripComments(tex), display, { warn: function () {} });
    } catch (e) { el.textContent = inner; }
    if (!inner.trim()) el.innerHTML = '<span class="vm-empty">rumus</span>';
  }

  function rawChip(tex, block) {
    var el = h(block ? 'div.vm-chip.vm-raw.vm-block' : 'span.vm-chip.vm-raw', { contenteditable: 'false', title: 'Kode LaTeX. Klik untuk mengubah.' });
    el.dataset.tex = tex;
    drawRaw(el);
    return el;
  }
  function drawRaw(el) {
    var tex = el.dataset.tex;
    var m = /^\\(label|labelsoal|index|ref|eqref|cite)\{([^}]*)\}$/.exec(tex.trim());
    if (m) { el.innerHTML = '<span class="vm-tag">' + esc(m[1] === 'ref' || m[1] === 'eqref' ? '→ ' + m[2] : m[1] + ': ' + m[2]) + '</span>'; return; }
    if (/^%/.test(tex)) { el.innerHTML = '<span class="vm-tag vm-comment">' + esc(tex.trim()) + '</span>'; return; }
    var html = '';
    try {
      var ctx = { warn: function () {}, tikz: function () { return '[gambar]'; }, image: function (f) { return '[gambar ' + esc(f) + ']'; }, ref: function (k) { return '→ ' + esc(k); } };
      html = el.classList.contains('vm-block') ? OSNTex.renderBlocks(OSNTex.stripComments(tex), ctx) : OSNTex.renderInline(OSNTex.stripComments(tex), ctx);
    } catch (e) { html = ''; }
    var plain = html.replace(/<[^>]*>/g, '').trim();
    el.innerHTML = plain ? html : '<code>' + esc(tex.length > 60 ? tex.slice(0, 57) + '…' : tex) + '</code>';
  }

  function figChip(tex) {
    var el = h('div.vm-chip.vm-fig', { contenteditable: 'false', title: 'Gambar. Klik untuk mengubah.' });
    el.dataset.tex = tex;
    drawFig(el);
    return el;
  }
  function drawFig(el) {
    el.innerHTML = '<div class="vm-fig-ph">Gambar</div>';
    E.Figures.preview(el.dataset.tex).then(function (svg) { if (svg) el.innerHTML = svg; });
  }

  // ------------------------------------------------------------------ LaTeX -> DOM

  // paragraphs: split on blank lines at depth 0
  function splitParagraphs(src) {
    var out = [], depth = 0, env = 0, last = 0;
    for (var i = 0; i < src.length; i++) {
      var c = src[i];
      if (c === '\\') {
        var m = /^\\(begin|end)\{/.exec(src.slice(i, i + 8));
        if (m) env += m[1] === 'begin' ? 1 : -1;
        i++; continue;
      }
      if (c === '%') { var nl = src.indexOf('\n', i); i = nl < 0 ? src.length : nl - 1; continue; }
      if (c === '{') depth++;
      else if (c === '}') depth--;
      else if (c === '\n' && depth <= 0 && env <= 0) {
        var bl = /^\n[ \t]*\n\s*/.exec(src.slice(i));
        if (bl) { out.push(src.slice(last, i)); last = i + bl[0].length; i = last - 1; }
      }
    }
    out.push(src.slice(last));
    return out.filter(function (p) { return p.trim(); });
  }

  function toDom(src) {
    var frag = document.createDocumentFragment();
    splitParagraphs(src || '').forEach(function (para) {
      parseInline(para.trim(), h('p'), frag);
    });
    if (!frag.childNodes.length) frag.appendChild(h('p', null, h('br')));
    return frag;
  }

  // Parses inline content into `into`. Block things (lists, display math, figures,
  // block environments) close the current paragraph and go straight into `blocks`.
  function parseInline(src, into, blocks) {
    var cur = into;
    var text = '';
    function flush() {
      if (text) { cur.appendChild(document.createTextNode(text.replace(/[ \t\r\n]+/g, ' '))); text = ''; }
    }
    // block things stay inside their paragraph, so the paragraph structure (and the
    // spacing in the PDF) is kept exactly; only blank lines separate paragraphs
    function block(el) { flush(); cur.appendChild(el); }
    var i = 0;
    while (i < src.length) {
      var c = src[i];
      if (c === '%') {
        var nl = src.indexOf('\n', i);
        var end = nl < 0 ? src.length : nl + 1;
        flush(); cur.appendChild(rawChip(src.slice(i, end), false)); i = end; continue;
      }
      if (c === '~') { text += '\u202f'; i++; continue; } // a tie; typed spaces can be U+00A0, so a different character
      if (c === '$') {
        var dbl = src[i + 1] === '$';
        var close = dbl ? src.indexOf('$$', i + 2) : findDollar(src, i + 1);
        if (close < 0) { text += c; i++; continue; }
        var inner = src.slice(i + (dbl ? 2 : 1), close);
        if (dbl) block(mathChip('$$', inner, '$$', true));
        else { flush(); cur.appendChild(mathChip('$', inner, '$', false)); }
        i = close + (dbl ? 2 : 1); continue;
      }
      if (c === '\\') {
        var nx = src[i + 1];
        if (nx === '[' || nx === '(') {
          var cl = src.indexOf(nx === '[' ? '\\]' : '\\)', i + 2);
          if (cl > 0) {
            var mc = mathChip('\\' + nx, src.slice(i + 2, cl), nx === '[' ? '\\]' : '\\)', nx === '[');
            if (nx === '[') block(mc); else { flush(); cur.appendChild(mc); }
            i = cl + 2; continue;
          }
        }
        if (nx === '\\') { flush(); cur.appendChild(h('br')); i += 2; while (/[ \t]/.test(src[i] || '')) i++; if (src[i] === '\n') i++; continue; }
        if (ESCAPES[nx] !== undefined) { text += ESCAPES[nx]; i += 2; continue; }
        var m = /^\\([a-zA-Z]+)(\*?)/.exec(src.slice(i));
        if (!m) { flush(); cur.appendChild(rawChip(src.slice(i, i + 2), false)); i += 2; continue; }
        var name = m[1];
        var j = i + m[0].length;
        if (name === 'begin') {
          var em = /^\{([^}]*)\}/.exec(src.slice(j));
          var env = em ? em[1] : '';
          var ee = envEnd(src, i, env);
          if (ee < 0) { text += src.slice(i); break; }
          var code = src.slice(i, ee);
          var body = src.slice(j + em[0].length, ee - ('\\end{' + env + '}').length);
          if (DISPLAY_MATH.test(env)) block(mathChip('\\begin{' + env + '}', body, '\\end{' + env + '}', true));
          else if (LIST_ENV.test(env) && !/^\s*\[/.test(body) && !/\\begin\{(itemize|enumerate)\}|\\item\s*\[/.test(body)) block(listToDom(env, body));
          else if (FIG_ENV.test(env) && /\\begin\{tikzpicture\}|\\includegraphics/.test(code)) block(figChip(code));
          else block(rawChip(code, true));
          i = ee; continue;
        }
        if (SYMBOLS[name] && !m[2]) {
          text += SYMBOLS[name];
          i = j;
          if (src.slice(i, i + 2) === '{}') i += 2;
          continue;
        }
        if (FORMAT[name] && src[j] === '{') {
          var ge = readGroup(src, j);
          if (ge > 0) {
            flush();
            var el = h(FORMAT[name]);
            if (name === 'textit') el.dataset.cmd = 'textit';
            parseInline(src.slice(j + 1, ge - 1), el, null);
            cur.appendChild(el);
            i = ge; continue;
          }
        }
        // any other command: keep it (with its arguments) as a chip
        var k = j;
        for (;;) {
          if (src[k] === '[' || src[k] === '{') {
            var g = readGroup(src, k, src[k], src[k] === '[' ? ']' : '}');
            if (g < 0) break;
            k = g;
          } else break;
        }
        flush(); cur.appendChild(rawChip(src.slice(i, k), false)); i = k; continue;
      }
      if (c === '{') {
        var gg = readGroup(src, i);
        if (gg > 0) { flush(); cur.appendChild(rawChip(src.slice(i, gg), false)); i = gg; continue; }
      }
      text += c; i++;
    }
    flush();
    if (blocks && blocks !== into && cur.childNodes.length) blocks.appendChild(cur);
  }

  function findDollar(src, i) {
    for (var j = i; j < src.length; j++) {
      if (src[j] === '\\') { j++; continue; }
      if (src[j] === '$') return j;
    }
    return -1;
  }

  function listToDom(env, body) {
    var list = h(env === 'itemize' ? 'ul' : 'ol');
    body.split(/\\item\b/).slice(1).forEach(function (it) {
      var li = h('li');
      parseInline(it.trim(), li, null);
      if (!li.childNodes.length) li.appendChild(h('br'));
      list.appendChild(li);
    });
    return list;
  }

  // ------------------------------------------------------------------ DOM -> LaTeX
  function fromDom(root) {
    var paras = [];
    var inlineRun = '';
    function endRun() { if (inlineRun.trim()) paras.push(inlineRun.trim()); inlineRun = ''; }
    Array.prototype.forEach.call(root.childNodes, function (n) {
      if (n.nodeType === 3) { inlineRun += escText(n.nodeValue); return; }
      if (n.nodeType !== 1) return;
      var tag = n.tagName;
      if (tag === 'P' || tag === 'DIV' && !n.classList.contains('vm-chip')) { endRun(); var t = inline(n).trim(); if (t) paras.push(t); return; }
      if (tag === 'UL' || tag === 'OL') { endRun(); paras.push(listToTex(n)); return; }
      if (n.classList.contains('vm-chip') && /^(DIV)$/.test(tag)) { endRun(); paras.push(chipTex(n).trim()); return; }
      inlineRun += inline1(n);
    });
    endRun();
    return paras.join('\n\n').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n');
  }

  function listToTex(n) {
    var env = n.tagName === 'UL' ? 'itemize' : 'enumerate';
    var items = Array.prototype.filter.call(n.childNodes, function (c) { return c.tagName === 'LI'; })
      .map(function (li) { return '    \\item ' + inline(li).trim(); });
    return '\\begin{' + env + '}\n' + items.join('\n') + '\n\\end{' + env + '}';
  }

  function chipTex(n) {
    if (n.classList.contains('vm-math')) return n.dataset.open + n.dataset.inner + n.dataset.close;
    return n.dataset.tex;
  }

  function inline(el) {
    var out = '';
    Array.prototype.forEach.call(el.childNodes, function (n) { out += inline1(n); });
    return out;
  }

  function inline1(n) {
    if (n.nodeType === 3) return escText(n.nodeValue, n);
    if (n.nodeType !== 1) return '';
    if (n.classList.contains('vm-chip')) {
      var t = chipTex(n);
      return n.tagName === 'DIV' ? '\n' + t.trim() + '\n' : t;
    }
    switch (n.tagName) {
      case 'BR': return n.nextSibling ? '\\\\\n' : '';
      case 'B': case 'STRONG': return wrap('textbf', n);
      case 'I': case 'EM': return wrap(n.dataset.cmd || 'emph', n);
      case 'U': return wrap('underline', n);
      case 'UL': case 'OL': return '\n' + listToTex(n) + '\n';
      case 'DIV': case 'P': return '\n\n' + inline(n) + '\n\n';
      default: return inline(n);
    }
  }
  function wrap(cmd, n) { var s = inline(n); return s ? '\\' + cmd + '{' + s + '}' : ''; }

  function escText(s, node) {
    var out = s.replace(/\\/g, '\\textbackslash{}')
      .replace(/([%&$#_{}])/g, '\\$1')
      .replace(/~/g, '\\textasciitilde{}')
      .replace(/\^/g, '\\^{}')
      .replace(/\u00a0/g, ' ').replace(/\u202f/g, '~')
      .replace(/\u200b/g, '');
    out = out.replace(/…(?=[A-Za-z])/g, '\\dots{}').replace(/…/g, '\\dots');
    // \dots at the very end, followed by a letter in the next node
    if (/\\dots$/.test(out) && node && node.nextSibling && /^[A-Za-z]/.test(node.nextSibling.textContent || '')) out += '{}';
    return out;
  }

  // ------------------------------------------------------------------ MathLive (lazy)
  var mathlive = null;
  function loadMathLive() {
    if (mathlive) return mathlive;
    mathlive = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = '../assets/mathlive/mathlive.min.js';
      s.onload = function () {
        try {
          window.MathfieldElement.fontsDirectory = '../assets/mathlive/fonts';
          window.MathfieldElement.soundsDirectory = null;
        } catch (e) {}
        resolve(true);
      };
      s.onerror = function () { resolve(false); };
      document.head.appendChild(s);
    });
    return mathlive;
  }

  // ------------------------------------------------------------------ dialogs
  function dialog(title, body, actions) {
    var dlg = h('dialog.vm-dialog');
    var form = h('div.vm-dialog-inner', null, h('h3', null, title), body, h('div.actions.vm-dialog-actions', null, actions));
    dlg.appendChild(form);
    document.body.appendChild(dlg);
    dlg.addEventListener('close', function () { dlg.remove(); });
    dlg.showModal();
    return dlg;
  }

  // Edit a formula. multi-line environments (align*) edit as code with preview.
  function editMath(chip, onDone) {
    var inner = chip.dataset.inner;
    var multi = /\\\\|&/.test(inner);
    var ta = h('textarea.tex', { rows: multi ? 6 : 3, spellcheck: 'false' });
    ta.value = inner;
    var pv = h('div.preview');
    var upd = function () {
      chip.dataset.inner = ta.value; drawMath(chip); pv.innerHTML = chip.innerHTML;
    };
    var mfBox = h('div.vm-mf-box', null, h('p.muted', null, 'Memuat editor rumus…'));
    var codeWrap = h('details.vm-code' + (multi ? '' : ''), multi ? { open: true } : null, h('summary', null, 'Kode LaTeX'), ta);
    var displaySel = h('select', null,
      h('option', { value: 'inline', selected: !chip.classList.contains('vm-display') }, 'Di dalam kalimat'),
      h('option', { value: 'display', selected: chip.classList.contains('vm-display') }, 'Baris sendiri (tengah)'));
    var tableBtn = E.Structures && E.Structures.find(inner, ['table']) ? h('button.vm-tb', { onclick: function (ev) {
      ev.preventDefault();
      E.Structures.edit(ta.value, { kinds: ['table'], math: true }).then(function (out) { if (out && !out.code) { ta.value = out; upd(); if (mf) mf.value = out; } });
    } }, '▦ Ubah sebagai tabel') : null;
    var body = h('div', null, multi ? h('p.muted', null, 'Rumus beberapa baris: ubah kodenya, pratinjau di bawah.') : mfBox, tableBtn, codeWrap, h('div.vm-math-preview', null, pv),
      multi ? null : h('label.field.inline', null, h('span.field-label', null, 'Letak'), displaySel));
    var original = { inner: inner, open: chip.dataset.open, close: chip.dataset.close, display: chip.classList.contains('vm-display') };
    var dlg = dialog('Rumus', body, [
      h('button.btn.btn-danger', { onclick: function () { dlg.close(); chip.remove(); onDone(true); } }, 'Hapus rumus'),
      h('span.grow'),
      h('button.btn.btn-ghost', { onclick: function () {
        chip.dataset.inner = original.inner; chip.dataset.open = original.open; chip.dataset.close = original.close; drawMath(chip); dlg.close(); onDone(false);
      } }, 'Batal'),
      h('button.btn', { onclick: function () {
        if (!multi) {
          var disp = displaySel.value === 'display';
          if (disp !== original.display) {
            var repl = mathChip(disp ? '\\[' : '$', chip.dataset.inner, disp ? '\\]' : '$', disp);
            chip.replaceWith(repl); chip = repl;
          }
        }
        if (!chip.dataset.inner.trim()) chip.remove();
        dlg.close(); onDone(true);
      } }, 'Selesai'),
    ]);
    ta.addEventListener('input', function () { upd(); if (mf && mf.value !== ta.value) mf.value = ta.value; });
    upd();
    var mf = null;
    if (!multi) {
      loadMathLive().then(function (ok) {
        mfBox.innerHTML = '';
        if (!ok || !window.MathfieldElement) { mfBox.appendChild(h('p.muted', null, 'Editor rumus tidak bisa dimuat; ubah lewat kode LaTeX di bawah.')); codeWrap.open = true; return; }
        mf = new window.MathfieldElement();
        mf.value = ta.value;
        mf.className = 'vm-mf';
        mf.addEventListener('input', function () { ta.value = mf.value; upd(); });
        mfBox.appendChild(mf);
        mfBox.appendChild(h('p.muted.small', null, 'Ketik seperti biasa: / untuk pecahan, ^ untuk pangkat, _ untuk indeks, sqrt untuk akar, alpha untuk α. Tombol keyboard ⌨ membuka simbol.'));
        setTimeout(function () { mf.focus(); }, 50);
      });
    }
  }

  function editRaw(chip, onDone, asCode) {
    // tables and lists open in a visual editor first
    if (!asCode && E.Structures && E.Structures.find(chip.dataset.tex)) {
      E.Structures.edit(chip.dataset.tex).then(function (out) {
        if (out && out.code) return editRaw(chip, onDone, true);
        if (out == null) return onDone(false);
        chip.dataset.tex = out; drawRaw(chip); onDone(true);
      });
      return;
    }
    var ta = h('textarea.tex', { rows: Math.min(18, Math.max(4, chip.dataset.tex.split('\n').length + 1)), spellcheck: 'false' });
    ta.value = chip.dataset.tex;
    var pv = h('div.preview');
    var upd = function () { pv.innerHTML = E.Preview.html(ta.value); };
    ta.addEventListener('input', E.debounce(upd, 200));
    upd();
    var dlg = dialog('Kode LaTeX', h('div', null, h('p.muted', null, 'Bagian ini belum punya editor visual, jadi diubah sebagai kode.'), ta, pv), [
      h('button.btn.btn-danger', { onclick: function () { dlg.close(); chip.remove(); onDone(true); } }, 'Hapus'),
      h('span.grow'),
      h('button.btn.btn-ghost', { onclick: function () { dlg.close(); onDone(false); } }, 'Batal'),
      h('button.btn', { onclick: function () { chip.dataset.tex = ta.value; drawRaw(chip); dlg.close(); onDone(true); } }, 'Selesai'),
    ]);
  }

  function editFig(chip, onDone) {
    E.Figures.edit(chip.dataset.tex).then(function (res) {
      if (!res) return onDone(false);
      if (res.remove) { chip.remove(); return onDone(true); }
      chip.dataset.tex = res.tex; drawFig(chip); onDone(true);
    });
  }

  // ------------------------------------------------------------------ the field
  function field(label, value, opts) {
    opts = opts || {};
    var original = value || '';
    var changed = false;
    var mode = opts.mode || localStorage.getItem('pb.editor.mode') || 'visual';

    var area = h('div.vm-area', { contenteditable: 'true', spellcheck: 'true' });
    area.style.minHeight = (opts.rows || 3) * 1.6 + 'em';
    var ta = h('textarea.tex', { rows: opts.rows || 4, spellcheck: 'false' });
    var pv = h('div.preview');

    function markChanged() { changed = true; wrapEl.classList.add('vm-changed'); }
    area.addEventListener('input', markChanged);
    ta.addEventListener('input', function () { markChanged(); updPreview(); });
    var updPreview = E.debounce(function () { pv.innerHTML = E.Preview.html(ta.value); }, 250);

    area.addEventListener('click', function (ev) {
      var chip = ev.target.closest && ev.target.closest('.vm-chip');
      if (!chip || !area.contains(chip)) return;
      ev.preventDefault();
      var done = function (didChange) { if (didChange) markChanged(); };
      if (chip.classList.contains('vm-math')) editMath(chip, done);
      else if (chip.classList.contains('vm-fig')) editFig(chip, done);
      else editRaw(chip, done);
    });
    // paste as plain text (no styling from other sites)
    area.addEventListener('paste', function (ev) {
      ev.preventDefault();
      var t = (ev.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, t);
    });

    function insertNode(node) {
      area.focus();
      var sel = window.getSelection();
      if (!sel.rangeCount || !area.contains(sel.anchorNode)) {
        var last = area.lastElementChild || area;
        last.appendChild(node);
      } else {
        var r = sel.getRangeAt(0);
        r.deleteContents();
        r.insertNode(node);
        r.setStartAfter(node); r.collapse(true);
        sel.removeAllRanges(); sel.addRange(r);
      }
      markChanged();
      return node;
    }
    function cmd(name, arg) { return function (ev) { ev.preventDefault(); area.focus(); document.execCommand(name, false, arg); markChanged(); }; }

    var toolbar = h('div.vm-toolbar', null,
      h('button.vm-tb', { title: 'Tebal', onmousedown: cmd('bold') }, h('b', null, 'B')),
      h('button.vm-tb', { title: 'Miring', onmousedown: cmd('italic') }, h('i', null, 'I')),
      h('button.vm-tb', { title: 'Garis bawah', onmousedown: cmd('underline') }, h('u', null, 'U')),
      h('span.vm-sep'),
      h('button.vm-tb', { title: 'Daftar berpoin', onmousedown: cmd('insertUnorderedList') }, '• Daftar'),
      h('button.vm-tb', { title: 'Daftar bernomor', onmousedown: cmd('insertOrderedList') }, '1. Daftar'),
      h('span.vm-sep'),
      h('button.vm-tb', { title: 'Sisipkan rumus di dalam kalimat', onmousedown: function (ev) {
        ev.preventDefault(); var c = insertNode(mathChip('$', '', '$', false)); editMath(c, function (d) { if (d) markChanged(); });
      } }, '∑ Rumus'),
      h('button.vm-tb', { title: 'Sisipkan rumus di baris sendiri', onmousedown: function (ev) {
        ev.preventDefault(); var c = insertNode(mathChip('\\[', '', '\\]', true)); editMath(c, function (d) { if (d) markChanged(); });
      } }, '∑ Rumus baris'),
      h('button.vm-tb', { title: 'Sisipkan gambar (alat gambar TikZ)', onmousedown: function (ev) {
        ev.preventDefault();
        E.Figures.edit(null).then(function (res) { if (res && res.tex) { insertNode(figChip(res.tex)); } });
      } }, '◺ Gambar'),
      h('button.vm-tb', { title: 'Sisipkan kode LaTeX', onmousedown: function (ev) {
        ev.preventDefault(); var c = insertNode(rawChip('\\', false)); c.dataset.tex = ''; editRaw(c, function (d) { if (d) markChanged(); if (!c.dataset.tex) c.remove(); });
      } }, '{ } LaTeX'),
      h('span.grow'),
      h('span.vm-mode', null,
        h('button.vm-tb' + (mode === 'visual' ? '.active' : ''), { onmousedown: function (ev) { ev.preventDefault(); setMode('visual'); } }, 'Visual'),
        h('button.vm-tb' + (mode === 'latex' ? '.active' : ''), { onmousedown: function (ev) { ev.preventDefault(); setMode('latex'); } }, 'LaTeX')));

    var wrapEl = h('div.field.vm-field', null, h('span.field-label', null, label), toolbar, area, ta, pv);

    function current() { return mode === 'latex' ? ta.value : (changed ? fromDom(area) : original); }

    function setMode(m) {
      var val = current();
      mode = m;
      localStorage.setItem('pb.editor.mode', m);
      Array.prototype.forEach.call(toolbar.querySelectorAll('.vm-mode .vm-tb'), function (b) { b.classList.toggle('active', b.textContent.toLowerCase() === (m === 'latex' ? 'latex' : 'visual')); });
      Array.prototype.forEach.call(toolbar.querySelectorAll('.vm-tb'), function (b) { if (!b.closest('.vm-mode')) b.disabled = m === 'latex'; });
      if (m === 'latex') { ta.value = val; area.hidden = true; ta.hidden = false; pv.hidden = false; updPreview(); }
      else { area.innerHTML = ''; area.appendChild(toDom(val)); area.hidden = false; ta.hidden = true; pv.hidden = true; if (val !== original) changed = true; }
    }

    ta.value = original;
    area.appendChild(toDom(original));
    setMode(mode);
    changed = false;
    wrapEl.classList.remove('vm-changed');

    wrapEl.getValue = current;
    wrapEl.setValue = function (v) { original = v || ''; changed = false; setMode(mode); changed = false; };
    return wrapEl;
  }

  E.Visual = { field: field, toDom: toDom, fromDom: fromDom, loadMathLive: loadMathLive };
})();
