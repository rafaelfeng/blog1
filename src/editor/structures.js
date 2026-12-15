// Visual editors for LaTeX structures: tables (tabular, array, matrices, cases)
// and lists (enumerate, itemize).
//
//   Editor.Structures.find(tex)  -> { kind, start, end } of the first editable structure, or null
//   Editor.Structures.edit(tex, opts) -> Promise<new tex | null>
//
// Only the structure itself is rewritten; text around it (\begin{center}, ...)
// stays as it was. If nothing is changed, the original text comes back exactly.
(function () {
  'use strict';
  var E = window.Editor, h = E.h;
  var TABLE_ENVS = ['tabular', 'array', 'matrix', 'pmatrix', 'bmatrix', 'vmatrix', 'Vmatrix', 'cases', 'aligned'];
  var LIST_ENVS = ['enumerate', 'itemize'];
  var CODE = { code: true }; // the user chose to edit the LaTeX code instead

  // ------------------------------------------------------------------ helpers
  function matchBrace(s, i) {
    var d = 0;
    for (var j = i; j < s.length; j++) {
      if (s[j] === '\\') { j++; continue; }
      if (s[j] === '{') d++;
      else if (s[j] === '}' && --d === 0) return j;
    }
    return -1;
  }
  // the \end that closes the \begin{env} at i (nesting aware)
  function envEnd(s, env, i) {
    var re = new RegExp('\\\\(begin|end)\\{' + env.replace('*', '\\*') + '\\}', 'g'), d = 0, m;
    re.lastIndex = i;
    while ((m = re.exec(s))) {
      if (m[1] === 'begin') d++;
      else if (--d === 0) return m.index + m[0].length;
    }
    return -1;
  }
  function splitTop(s, sep) {
    var out = [], d = 0, last = 0, i = 0;
    while (i < s.length) {
      var c = s[i];
      if (c === '\\') {
        if (sep === '\\\\' && s[i + 1] === '\\' && d === 0) { out.push(s.slice(last, i)); i += 2; last = i; continue; }
        // skip \begin{..}..\end{..} blocks as a whole
        var mb = /^\\begin\{([a-zA-Z*]+)\}/.exec(s.slice(i));
        if (mb) { var ee = envEnd(s, mb[1], i); if (ee > 0) { i = ee; continue; } }
        i += 2; continue;
      }
      if (c === '{') d++;
      else if (c === '}') d--;
      else if (c === sep && d === 0) { out.push(s.slice(last, i)); last = i + 1; }
      i++;
    }
    out.push(s.slice(last));
    return out;
  }

  function find(tex, kinds) {
    var re = /\\begin\{([a-zA-Z]+\*?)\}/g, m;
    while ((m = re.exec(tex))) {
      var env = m[1];
      var kind = TABLE_ENVS.indexOf(env) >= 0 ? 'table' : LIST_ENVS.indexOf(env) >= 0 ? 'list' : null;
      if (!kind || (kinds && kinds.indexOf(kind) < 0)) continue;
      var end = envEnd(tex, env, m.index);
      if (end < 0) continue;
      return { kind: kind, env: env, start: m.index, end: end };
    }
    return null;
  }

  // ------------------------------------------------------------------ tables
  function parseTable(src, env) {
    var head = '\\begin{' + env + '}', i = head.length, spec = null, opt = '';
    var rest = src.slice(i);
    var mo = /^\s*\[[^\]]*\]/.exec(rest);
    if (mo && (env === 'tabular' || env === 'array')) { opt = mo[0]; i += mo[0].length; }
    if (env === 'tabular' || env === 'array') {
      var j = i; while (/\s/.test(src[j])) j++;
      if (src[j] === '{') { var k = matchBrace(src, j); spec = src.slice(j + 1, k); i = k + 1; }
    }
    var body = src.slice(i, src.length - ('\\end{' + env + '}').length);
    var indent = (/\n([ \t]*)\S/.exec(body) || [, '  '])[1];
    var rawRows = splitTop(body, '\\\\');
    var rows = [];
    rawRows.forEach(function (r, n) {
      var extra = '';
      var mx = /^\s*\[[^\]]*\]/.exec(r); // \\[2pt]
      if (mx && n > 0) { rows[rows.length - 1].after = mx[0].trim(); r = r.slice(mx[0].length); }
      var pre = '';
      for (;;) {
        var mh = /^\s*(\\hline|\\cline\{[^}]*\}|\\midrule|\\toprule|\\bottomrule)/.exec(r);
        if (!mh) break;
        pre += (pre ? ' ' : '') + mh[1]; r = r.slice(mh[0].length);
      }
      if (n === rawRows.length - 1 && !r.trim()) { rows.trailing = pre; rows.finalBreak = true; return; }
      rows.push({ pre: pre, cells: splitTop(r, '&').map(function (c) { return c.trim(); }), after: extra });
    });
    var ncol = rows.reduce(function (a, r) { return Math.max(a, r.cells.length); }, 0);
    rows.forEach(function (r) { while (r.cells.length < ncol) r.cells.push(''); });
    var cols = null;
    if (spec != null && /^[lcr|\s]*$/.test(spec)) {
      var bars = [], al = [], cur = '';
      spec.replace(/\s/g, '').split('').forEach(function (c) { if (c === '|') cur += '|'; else { bars.push(cur); cur = ''; al.push(c); } });
      bars.push(cur);
      cols = { align: al, bars: bars };
      while (cols.align.length < ncol) { cols.align.push('c'); cols.bars.push(''); }
    }
    return { env: env, opt: opt, spec: spec, cols: cols, rows: rows, trailing: rows.trailing || '', finalBreak: !!rows.finalBreak, indent: indent };
  }
  function specOf(t) {
    if (!t.cols) return t.spec;
    var s = '';
    t.cols.align.forEach(function (a, i) { s += (t.cols.bars[i] || '') + a; });
    return s + (t.cols.bars[t.cols.align.length] || '');
  }
  function writeTable(t) {
    var L = ['\\begin{' + t.env + '}' + t.opt + (t.spec != null ? '{' + specOf(t) + '}' : '')];
    t.rows.forEach(function (r, n) {
      var last = n === t.rows.length - 1;
      L.push(t.indent + (r.pre ? r.pre + ' ' : '') + r.cells.join(' & ') + (last && !t.finalBreak && !t.trailing && !r.after ? '' : ' \\\\' + (r.after || '')));
    });
    if (t.trailing) L.push(t.indent + t.trailing);
    L.push('\\end{' + t.env + '}');
    return L.join('\n');
  }

  function preview(tex, math) {
    try {
      if (math) return OSNTex.renderMath(tex, true, { warn: function () {} });
      return OSNTex.renderBlocks(tex, { warn: function () {}, counters: {}, image: function () { return ''; }, ref: function (k) { return k; } });
    } catch (e) { return '<p class="preview-error">' + OSNTex.escapeHtml(e.message) + '</p>'; }
  }

  function tableDialog(src, env, math) {
    return new Promise(function (resolve) {
      var t = parseTable(src, env);
      var original = JSON.stringify(t);
      var grid = h('div.st-grid'), pv = h('div.st-preview');
      var hlineSel = h('select', { onchange: function () { setHlines(hlineSel.value); } }, [
        h('option', { value: '' }, 'biarkan'), h('option', { value: 'all' }, 'semua baris'), h('option', { value: 'frame' }, 'atas, judul, bawah'), h('option', { value: 'none' }, 'tidak ada')]);
      var vlineSel = h('select', { onchange: function () { setVlines(vlineSel.value); } }, [
        h('option', { value: '' }, 'biarkan'), h('option', { value: 'all' }, 'semua kolom'), h('option', { value: 'outer' }, 'pinggir saja'), h('option', { value: 'none' }, 'tidak ada')]);
      function setHlines(v) {
        if (!v) return;
        t.rows.forEach(function (r, n) { r.pre = v === 'all' || (v === 'frame' && n <= 1) ? '\\hline' : ''; });
        t.trailing = v === 'none' ? '' : '\\hline';
        draw();
      }
      function setVlines(v) {
        if (!v || !t.cols) return;
        var n = t.cols.align.length;
        t.cols.bars = t.cols.bars.map(function (_, i) { return v === 'all' || (v === 'outer' && (i === 0 || i === n)) ? '|' : ''; });
        draw();
      }
      function draw() {
        grid.innerHTML = '';
        var ncol = t.rows.length ? t.rows[0].cells.length : 0;
        var tbl = h('table.st-table');
        if (t.cols) {
          tbl.appendChild(h('tr.st-colctl', null, [h('td')].concat(t.cols.align.slice(0, ncol).map(function (a, c) {
            var sel = h('select', { title: 'Rata kolom', onchange: function () { t.cols.align[c] = sel.value; update(); } },
              [['l', 'kiri'], ['c', 'tengah'], ['r', 'kanan']].map(function (o) { return h('option', { value: o[0], selected: a === o[0] }, o[1]); }));
            return h('td', null, sel, h('button.vm-tb', { title: 'Hapus kolom', onclick: function (ev) { ev.preventDefault(); delCol(c); } }, '✕'));
          }))));
        } else if (t.spec != null) {
          var specIn = h('input.st-spec', { value: t.spec, title: 'Format kolom LaTeX', oninput: function () { t.spec = specIn.value; update(); } });
          tbl.appendChild(h('tr.st-colctl', null, h('td'), h('td', { colspan: ncol }, h('span.muted', null, 'Format kolom: '), specIn)));
        }
        t.rows.forEach(function (r, n) {
          var tr = h('tr', { class: r.pre ? 'st-hl' : '' });
          tr.appendChild(h('td.st-rowctl', null,
            h('button.vm-tb', { title: 'Garis di atas baris ini', class: r.pre ? 'active' : '', onclick: function (ev) { ev.preventDefault(); r.pre = r.pre ? '' : '\\hline'; draw(); } }, '‾'),
            h('button.vm-tb', { title: 'Hapus baris', onclick: function (ev) { ev.preventDefault(); t.rows.splice(n, 1); draw(); } }, '✕')));
          r.cells.forEach(function (c, k) {
            var inp = h('input.st-cell', { value: c, spellcheck: 'false', oninput: function () { r.cells[k] = inp.value; update(); } });
            inp.addEventListener('keydown', function (ev) {
              if (ev.key === 'Enter') { ev.preventDefault(); var nx = grid.querySelectorAll('tr:not(.st-colctl)')[n + 1]; if (nx) nx.querySelectorAll('.st-cell')[k].focus(); else { addRow(n); } }
            });
            tr.appendChild(h('td', { class: t.cols ? 'al-' + t.cols.align[k] : '' }, inp));
          });
          tbl.appendChild(tr);
        });
        grid.appendChild(tbl);
        update();
      }
      function addRow(after) {
        var ncol = t.rows.length ? t.rows[0].cells.length : 1;
        var r = { pre: '', cells: [], after: '' }; for (var k = 0; k < ncol; k++) r.cells.push('');
        t.rows.splice(after + 1, 0, r); draw();
        var rows = grid.querySelectorAll('tr:not(.st-colctl)'); if (rows[after + 1]) rows[after + 1].querySelector('.st-cell').focus();
      }
      function addCol() {
        t.rows.forEach(function (r) { r.cells.push(''); });
        if (t.cols) { t.cols.align.push('c'); t.cols.bars.push(t.cols.bars[t.cols.bars.length - 1] || ''); }
        draw();
      }
      function delCol(c) {
        t.rows.forEach(function (r) { r.cells.splice(c, 1); });
        if (t.cols) { t.cols.align.splice(c, 1); t.cols.bars.splice(c + 1, 1); }
        draw();
      }
      function update() { pv.innerHTML = preview(writeTable(t), math); }

      var dlg = h('dialog.vm-dialog.st-dialog');
      E.append(dlg, h('div.vm-dialog-inner', null,
        h('h3', null, math ? 'Tabel di dalam rumus (' + env + ')' : 'Tabel'),
        h('p.muted', null, 'Isi tiap sel boleh memakai $...$' + (math ? ' (di sini sudah di dalam rumus, jadi tanpa $).' : '.') + ' Enter pindah ke baris berikutnya.'),
        h('div.fig-opts', null,
          h('button.vm-tb', { onclick: function (ev) { ev.preventDefault(); addRow(t.rows.length - 1); } }, '＋ Baris'),
          h('button.vm-tb', { onclick: function (ev) { ev.preventDefault(); addCol(); } }, '＋ Kolom'),
          env === 'tabular' || env === 'array' ? h('label.field.inline', null, h('span.field-label', null, 'Garis mendatar'), hlineSel) : null,
          t.cols ? h('label.field.inline', null, h('span.field-label', null, 'Garis tegak'), vlineSel) : null),
        grid,
        h('h4', null, 'Pratinjau'), pv,
        h('div.actions.vm-dialog-actions', null,
          h('button.btn.btn-ghost', { onclick: function () { dlg.close(); resolve(CODE); } }, 'Ubah sebagai kode'),
          h('span.grow'),
          h('button.btn.btn-ghost', { onclick: function () { dlg.close(); resolve(null); } }, 'Batal'),
          h('button.btn', { onclick: function () { dlg.close(); resolve(JSON.stringify(t) === original ? null : writeTable(t)); } }, 'Selesai'))));
      document.body.appendChild(dlg);
      dlg.addEventListener('close', function () { dlg.remove(); });
      dlg.addEventListener('cancel', function () { resolve(null); });
      dlg.showModal();
      draw();
    });
  }

  // ------------------------------------------------------------------ lists
  var LABELS = [
    ['', 'bawaan'], ['(\\alph*)', '(a), (b), (c)'], ['\\alph*)', 'a), b), c)'], ['(\\roman*)', '(i), (ii), (iii)'],
    ['\\arabic*.', '1., 2., 3.'], ['(\\arabic*)', '(1), (2), (3)'], ['\\Alph*.', 'A., B., C.'],
  ];
  function parseList(src, env) {
    var i = ('\\begin{' + env + '}').length, opt = '';
    var mo = /^\s*\[[^\]]*\]/.exec(src.slice(i));
    if (mo) { opt = mo[0].trim(); i += mo[0].length; }
    var body = src.slice(i, src.length - ('\\end{' + env + '}').length);
    var indent = (/\n([ \t]*)\\item/.exec(body) || [, '  '])[1];
    // split at top-level \item (nested lists stay inside their item)
    var items = [], d = 0, last = -1, k = 0, lead = '';
    while (k < body.length) {
      if (body[k] === '\\') {
        var mb = /^\\(begin|end)\{(enumerate|itemize)\}/.exec(body.slice(k));
        if (mb) { d += mb[1] === 'begin' ? 1 : -1; k += mb[0].length; continue; }
        if (d === 0 && /^\\item\b/.test(body.slice(k))) {
          if (last < 0) lead = body.slice(0, k); else items.push(body.slice(last, k));
          last = k; k += 5; continue;
        }
        k += 2; continue;
      }
      k++;
    }
    if (last >= 0) items.push(body.slice(last));
    items = items.map(function (it) {
      var m = /^\\item\s*(\[[^\]]*\])?\s*/.exec(it);
      return { label: m && m[1] ? m[1] : '', text: it.slice(m ? m[0].length : 0).replace(/\s+$/, '') };
    });
    var label = (/label\s*=\s*([^,\]]+)/.exec(opt) || [])[1] || '';
    return { env: env, opt: opt, label: label.trim(), items: items, indent: indent, lead: lead.trim() };
  }
  function writeList(l) {
    var opt = l.opt;
    if (l.env === 'enumerate') {
      var others = l.opt.replace(/^\[|\]$/g, '').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^label\s*=/.test(x); });
      if (l.label) others.unshift('label=' + l.label);
      opt = others.length ? '[' + others.join(', ') + ']' : '';
    }
    var L = ['\\begin{' + l.env + '}' + opt];
    if (l.lead) L.push(l.indent + l.lead);
    l.items.forEach(function (it) { L.push(l.indent + '\\item' + (it.label ? it.label : '') + ' ' + it.text.replace(/\n/g, '\n' + l.indent + '  ')); });
    L.push('\\end{' + l.env + '}');
    return L.join('\n');
  }
  function listDialog(src, env) {
    return new Promise(function (resolve) {
      var l = parseList(src, env);
      // item text is edited without the extra indent writeList adds
      l.items.forEach(function (it) { it.text = it.text.replace(new RegExp('\\n' + l.indent + '  ', 'g'), '\n'); });
      var original = JSON.stringify(l);
      var listEl = h('div.st-items'), pv = h('div.st-preview');
      var labelSel = h('select', { onchange: function () { l.label = labelSel.value; update(); } }, LABELS.map(function (o) { return h('option', { value: o[0], selected: l.label === o[0] }, o[1]); }));
      if (l.label && !LABELS.some(function (o) { return o[0] === l.label; })) labelSel.appendChild(h('option', { value: l.label, selected: true }, l.label));
      var typeSel = h('select', { onchange: function () { l.env = typeSel.value; draw(); } }, [h('option', { value: 'enumerate', selected: l.env === 'enumerate' }, 'Bernomor'), h('option', { value: 'itemize', selected: l.env === 'itemize' }, 'Butir (•)')]);
      function draw() {
        listEl.innerHTML = '';
        labelSel.disabled = l.env !== 'enumerate';
        l.items.forEach(function (it, n) {
          var ta = h('textarea.tex.st-item', { rows: Math.min(8, Math.max(2, it.text.split('\n').length + 1)), spellcheck: 'false', oninput: function () { it.text = ta.value; update(); } });
          ta.value = it.text;
          listEl.appendChild(h('div.st-itemrow', null,
            h('span.st-no', null, String(n + 1)),
            ta,
            h('div.st-itembtn', null,
              h('button.vm-tb', { title: 'Naik', disabled: n === 0, onclick: function (ev) { ev.preventDefault(); l.items.splice(n - 1, 0, l.items.splice(n, 1)[0]); draw(); } }, '↑'),
              h('button.vm-tb', { title: 'Turun', disabled: n === l.items.length - 1, onclick: function (ev) { ev.preventDefault(); l.items.splice(n + 1, 0, l.items.splice(n, 1)[0]); draw(); } }, '↓'),
              h('button.vm-tb', { title: 'Hapus butir', onclick: function (ev) { ev.preventDefault(); l.items.splice(n, 1); draw(); } }, '✕'))));
        });
        update();
      }
      function update() { pv.innerHTML = preview(writeList(l), false); }
      var dlg = h('dialog.vm-dialog.st-dialog');
      E.append(dlg, h('div.vm-dialog-inner', null,
        h('h3', null, 'Daftar'),
        h('div.fig-opts', null,
          h('label.field.inline', null, h('span.field-label', null, 'Jenis'), typeSel),
          h('label.field.inline', null, h('span.field-label', null, 'Penomoran'), labelSel),
          h('button.vm-tb', { onclick: function (ev) { ev.preventDefault(); l.items.push({ label: '', text: '' }); draw(); var all = listEl.querySelectorAll('textarea'); all[all.length - 1].focus(); } }, '＋ Butir')),
        listEl,
        h('h4', null, 'Pratinjau'), pv,
        h('div.actions.vm-dialog-actions', null,
          h('button.btn.btn-ghost', { onclick: function () { dlg.close(); resolve(CODE); } }, 'Ubah sebagai kode'),
          h('span.grow'),
          h('button.btn.btn-ghost', { onclick: function () { dlg.close(); resolve(null); } }, 'Batal'),
          h('button.btn', { onclick: function () { dlg.close(); resolve(JSON.stringify(l) === original ? null : writeList(l)); } }, 'Selesai'))));
      document.body.appendChild(dlg);
      dlg.addEventListener('close', function () { dlg.remove(); });
      dlg.addEventListener('cancel', function () { resolve(null); });
      dlg.showModal();
      draw();
    });
  }

  // ------------------------------------------------------------------ entry
  function edit(tex, opts) {
    opts = opts || {};
    var f = find(tex, opts.kinds);
    if (!f) return Promise.resolve(null);
    var src = tex.slice(f.start, f.end);
    var p = f.kind === 'table' ? tableDialog(src, f.env, !!opts.math || f.env !== 'tabular') : listDialog(src, f.env);
    return p.then(function (out) { return out == null || out === CODE ? out : tex.slice(0, f.start) + out + tex.slice(f.end); });
  }

  E.Structures = { find: find, edit: edit, parseTable: parseTable, writeTable: writeTable, parseList: parseList, writeList: writeList };
})();
