// Book editor: core.
//
// The editor is a set of PANELS on top of three shared services:
//   Store   - reads and writes files in the GitHub repository (one commit per save)
//   Book    - the book's outline (inti.tex) and chapter files, cached
//   Preview - renders LaTeX the same way as the website (OSNTex + KaTeX)
//
// Add a new tool by creating src/editor/panels/<name>.js that calls
//   Editor.registerPanel({ id, label, scope: 'book' | 'chapter', order, render(el, ctx) })
// and adding a <script> tag for it in index.html. Nothing else needs to change.
(function () {
  'use strict';

  var CONFIG = null;           // from editor-config.json (written by the build from site.yml)
  var TOKEN_KEY = 'pb.editor.token';
  var panels = [];

  // ---------------------------------------------------------------- tiny DOM helper
  // h('button.btn', { onclick: f }, 'Simpan')
  function h(tag, attrs) {
    var m = /^(\w+)((?:[.#][\w-]+)*)$/.exec(tag);
    var el = document.createElement(m[1]);
    (m[2].match(/[.#][\w-]+/g) || []).forEach(function (t) {
      if (t[0] === '.') el.classList.add(t.slice(1)); else el.id = t.slice(1);
    });
    var kids = Array.prototype.slice.call(arguments, 2);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    kids.flat(Infinity).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
    });
    return el;
  }

  function toast(msg, kind) {
    var t = h('div.toast' + (kind ? '.' + kind : ''), null, msg);
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('out'); }, kind === 'error' ? 7000 : 3500);
    setTimeout(function () { t.remove(); }, kind === 'error' ? 7600 : 4100);
  }

  // ---------------------------------------------------------------- Store (GitHub)
  function b64encode(str) { return btoa(unescape(encodeURIComponent(str))); }
  function b64decode(b64) { return decodeURIComponent(escape(atob(b64.replace(/\n/g, '')))); }

  var Store = {
    token: function () { return localStorage.getItem(TOKEN_KEY) || ''; },
    setToken: function (t) { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); },
    api: function (path, opts) {
      opts = opts || {};
      return fetch('https://api.github.com/repos/' + CONFIG.repo + path, {
        method: opts.method || 'GET',
        headers: {
          Authorization: 'Bearer ' + Store.token(),
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
        },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
        cache: 'no-store',
      }).then(function (r) {
        if (r.status === 204) return null;
        return r.json().then(function (j) {
          if (!r.ok) { var err = new Error(j.message || ('GitHub ' + r.status)); err.status = r.status; throw err; }
          return j;
        });
      });
    },
    // { text, sha }
    read: function (path) {
      return Store.api('/contents/' + encodeURI(path) + '?ref=' + encodeURIComponent(CONFIG.branch)).then(function (j) {
        return { text: b64decode(j.content), sha: j.sha };
      });
    },
    list: function (path) {
      return Store.api('/contents/' + encodeURI(path) + '?ref=' + encodeURIComponent(CONFIG.branch));
    },
    // every file under a folder, in one request: { path: blob sha }
    tree: function (dir) {
      return Store.api('/git/trees/' + encodeURIComponent(CONFIG.branch + ':' + dir) + '?recursive=1').then(function (j) {
        var out = {};
        j.tree.forEach(function (x) { if (x.type === 'blob') out[dir + '/' + x.path] = x.sha; });
        if (j.truncated) out = null;   // too large to list: the caller must not take a missing file for a deleted one
        return out;
      });
    },
    // sha = the version the edit started from (null for a new file). GitHub refuses
    // the save if someone else changed the file meanwhile.
    write: function (path, text, sha, message) {
      return Store.api('/contents/' + encodeURI(path), {
        method: 'PUT',
        body: { message: message, content: b64encode(text), branch: CONFIG.branch, sha: sha || undefined },
      }).then(function (j) { return { sha: j.content.sha, commit: j.commit }; });
    },
    // several files in ONE commit (Git Data API). files: [{ path, text }, { path, base64 }, { path, delete: true }
    // or { path, sha } (a blob already in the repository, to put a deleted file back)]
    commitFiles: function (files, message) {
      // Text goes straight into the tree (one request for any number of files); only binary
      // files (PDF) need a blob first. If master moved meanwhile (the Masukan Action or another
      // save pushed), the same changes are put on top of the new head and tried again.
      var ref = '/git/ref/heads/' + encodeURIComponent(CONFIG.branch);
      var blobs = Promise.all(files.map(function (f) {
        if (f.delete) return { path: f.path, mode: '100644', type: 'blob', sha: null };
        if (f.sha) return { path: f.path, mode: '100644', type: 'blob', sha: f.sha };
        if (f.base64 === undefined) return { path: f.path, mode: '100644', type: 'blob', content: f.text };
        return Store.api('/git/blobs', { method: 'POST', body: { content: f.base64, encoding: 'base64' } })
          .then(function (b) { return { path: f.path, mode: '100644', type: 'blob', sha: b.sha }; });
      }));
      function attempt(left) {
        var head, atRef = false;
        return Store.api(ref).then(function (r) {
          head = r.object.sha;
          return Promise.all([Store.api('/git/commits/' + head), blobs]);
        }).then(function (x) {
          return Store.api('/git/trees', { method: 'POST', body: { base_tree: x[0].tree.sha, tree: x[1] } });
        }).then(function (t) {
          return Store.api('/git/commits', { method: 'POST', body: { message: message, tree: t.sha, parents: [head] } });
        }).then(function (c) {
          atRef = true;
          return Store.api('/git/refs/heads/' + encodeURIComponent(CONFIG.branch), { method: 'PATCH', body: { sha: c.sha } }).then(function () { return c; });
        }).catch(function (e) {
          // 422 "Update is not a fast forward": someone pushed between our read and our write;
          // no status: the network dropped; 5xx: GitHub hiccup
          if (left > 0 && ((atRef && e.status === 422) || e.status === 409 || !e.status || e.status >= 500)) {
            return new Promise(function (ok) { setTimeout(ok, 700 + Math.random() * 800); }).then(function () { return attempt(left - 1); });
          }
          throw e;
        });
      }
      return attempt(4);
    },
    whoami: function () {
      return fetch('https://api.github.com/user', { headers: { Authorization: 'Bearer ' + Store.token() } }).then(function (r) {
        if (!r.ok) throw new Error('Token tidak valid');
        return r.json();
      });
    },
  };

  // ---------------------------------------------------------------- Book (cached files)
  var cache = {};   // path -> { text, sha }
  var Book = {
    root: function () { return 'content/' + CONFIG.book + '/' + (CONFIG.source || 'buku') + '/'; },
    path: function (rel) { return Book.root() + rel; },
    file: function (rel, fresh) {
      var p = Book.path(rel);
      if (cache[p] && !fresh) return Promise.resolve(cache[p]);
      return Store.read(p).then(function (f) { cache[p] = f; return f; });
    },
    // save with conflict check; returns the new { text, sha }
    save: function (rel, text, message) {
      var p = Book.path(rel);
      var old = cache[p];
      if (old && old.text === text) { toast('Tidak ada perubahan.'); return Promise.resolve(old); }
      setBusy('Menyimpan ' + rel + '…');
      return Store.write(p, text, old && old.sha, message).then(function (res) {
        cache[p] = { text: text, sha: res.sha };
        setBusy(null);
        toast('Tersimpan. Situs dan PDF dibangun ulang otomatis dalam beberapa menit.', 'ok');
        Editor.emit('saved', { path: rel, commit: res.commit });
        return cache[p];
      }, function (e) {
        setBusy(null);
        if (e.status === 409 || /does not match/.test(e.message)) {
          toast('Berkas ini baru saja diubah orang lain. Muat ulang halaman, lalu ulangi perubahan Anda.', 'error');
        } else toast('Gagal menyimpan: ' + e.message, 'error');
        throw e;
      });
    },
    outline: function (fresh) {
      return Book.file('inti.tex', fresh).then(function (f) { return OSNParse.parseOutline(f.text); });
    },
    chapter: function (slug, fresh) { return Book.file('bab/' + slug + '.tex', fresh); },
    forget: function (rel) { delete cache[Book.path(rel)]; },
  };

  // ---------------------------------------------------------------- Preview
  // the site's TikZ preamble (colours, helpers) for pictures drawn in the browser
  var tikzPre = '';
  if (window.PBTikz) PBTikz.preamble().then(function (t) { tikzPre = t; });
  var Preview = {
    // render a LaTeX fragment to HTML like the site does
    html: function (src) {
      var ctx = {
        warn: function () {},
        tikz: function (code) {
          // the real picture, compiled in the browser by TikZJax (cached per picture)
          if (window.PBTikz && PBTikz.supported(code)) {
            PBTikz.load().catch(function () {});
            return '<div class="tikz-browser" title="Digambar di peramban; situs memakai LaTeX saat dibangun ulang">' + PBTikz.tag(code, tikzPre) + '</div>';
          }
          // else a live sketch of the picture (Editor.TikzLive); LaTeX draws the final one on rebuild
          var TL = Editor.TikzLive, m = /\\begin\{tikzpicture\}[\s\S]*\\end\{tikzpicture\}/.exec(code || '');
          if (TL && m) {
            try {
              var sc = TL.parse(m[0]);
              if (sc.shapes.length) return '<div class="tl-preview" title="Sketsa langsung; gambar akhir dibuat LaTeX saat situs dibangun ulang">' + TL.render(sc, { px: 36 }).outerHTML + '</div>';
            } catch (e) {}
          }
          return '<div class="tikz-ph">Gambar TikZ: tampil di situs setelah dibangun ulang</div>';
        },
        // the picture as the site serves it (content-assets); a name only until the site is rebuilt
        image: function (f) {
          var e = OSNTex.escapeHtml(f);
          if (!/^masuk\//.test(f)) return '<div class="tikz-ph">Gambar: ' + e + '</div>';
          return '<figure class="img-figure"><img src="../content-assets/bank/gambar/' + e + (/\.[a-z]{3,4}$/i.test(f) ? '' : '.png') + '" alt="" style="max-width:100%" onload="if (/\\.svg$/i.test(this.src)) this.style.width = Math.round(this.naturalWidth * 1.6) + \'px\'" onerror="this.parentNode.outerHTML=\'<div class=&quot;tikz-ph&quot;>Gambar: ' + e.replace(/'/g, '') + '</div>\'"></figure>';
        },
        ref: function (k) { return '<span class="ref-ph">[' + OSNTex.escapeHtml(k) + ']</span>'; },
      };
      try { return OSNTex.renderBlocks(OSNTex.stripComments(src || ''), ctx); }
      catch (e) { return '<p class="preview-error">' + OSNTex.escapeHtml(e.message) + '</p>'; }
    },
    // a LaTeX field: the visual editor (visual.js) when loaded, else a textarea with a live preview
    field: function (label, value, opts) {
      opts = opts || {};
      if (Editor.Visual && !opts.raw) return Editor.Visual.field(label, value, opts);
      var pv = h('div.preview');
      var ta = h('textarea.tex', { rows: opts.rows || 4, spellcheck: 'false', placeholder: opts.placeholder || '' });
      ta.value = value || '';
      var upd = function () { pv.innerHTML = Preview.html(ta.value); };
      ta.addEventListener('input', debounce(upd, 250));
      upd();
      var wrap = h('label.field', null, h('span.field-label', null, label), ta, opts.noPreview ? null : pv);
      wrap.getValue = function () { return ta.value; };
      return wrap;
    },
  };

  // ---------------------------------------------------------------- drag and drop
  // sortable(list, '.row', function (from, to) {...}): rows of `list` can be dragged by
  // their handle ([data-drag]) or anywhere if they have none; `to` is the new index.
  function sortable(list, selector, onMove) {
    var dragging = null;
    function rows() { return Array.prototype.filter.call(list.children, function (c) { return c.matches(selector); }); }
    function clear() { rows().forEach(function (r) { r.classList.remove('drop-before', 'drop-after', 'dragging'); }); }
    rows().forEach(function (row) {
      var handle = row.querySelector('[data-drag]') || row;
      handle.setAttribute('draggable', 'true');
      handle.addEventListener('dragstart', function (e) {
        dragging = row; row.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', ''); } catch (x) {}
        if (handle !== row && e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(row, 20, 20);
      });
      handle.addEventListener('dragend', function () { dragging = null; clear(); });
      row.addEventListener('dragover', function (e) {
        if (!dragging || dragging === row) return;
        e.preventDefault();
        var r = row.getBoundingClientRect();
        var after = e.clientY > r.top + r.height / 2;
        clear(); dragging.classList.add('dragging');
        row.classList.add(after ? 'drop-after' : 'drop-before');
      });
      row.addEventListener('drop', function (e) {
        if (!dragging || dragging === row) return;
        e.preventDefault();
        var all = rows();
        var from = all.indexOf(dragging), at = all.indexOf(row);
        var after = row.classList.contains('drop-after');
        var to = at + (after ? 1 : 0);
        if (to > from) to--;
        clear(); dragging = null;
        if (to !== from) onMove(from, to);
      });
    });
  }

  function debounce(f, ms) { var t; return function () { clearTimeout(t); t = setTimeout(f, ms); }; }

  // ---------------------------------------------------------------- busy indicator
  function setBusy(msg) {
    var b = document.getElementById('busy');
    if (!b) return;
    b.textContent = msg || '';
    b.hidden = !msg;
  }

  // ---------------------------------------------------------------- events
  var listeners = {};

  // ---------------------------------------------------------------- shell + routing
  // #/book/<panelId>            book-wide tools (structure, files)
  // #/bab/<slug>/<panelId>      chapter tools (latihan, contoh, source)
  var Editor = {
    h: h, append: function (el) { for (var i = 1; i < arguments.length; i++) if (arguments[i]) el.appendChild(arguments[i]); return el; }, toast: toast, Store: Store, Book: Book, Preview: Preview, debounce: debounce, setBusy: setBusy, sortable: sortable,
    config: function () { return CONFIG; },
    registerPanel: function (p) { panels.push(p); panels.sort(function (a, b) { return (a.order || 0) - (b.order || 0); }); },
    on: function (ev, f) { (listeners[ev] = listeners[ev] || []).push(f); },
    emit: function (ev, data) { (listeners[ev] || []).forEach(function (f) { f(data); }); },
    go: function (hash) { location.hash = hash; },
    refresh: function () { route(); },
  };
  window.Editor = Editor;

  function parseHash() {
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    if (parts[0] === 'bab' && parts[1]) return { scope: 'chapter', slug: parts[1], panel: parts[2] };
    return { scope: 'book', panel: parts[1] };
  }

  function route() {
    var r = parseHash();
    var main = document.getElementById('main');
    Book.outline().then(function (outline) {
      renderSidebar(outline, r);
      var list = panels.filter(function (p) { return p.scope === r.scope; });
      var panel = list.filter(function (p) { return p.id === r.panel; })[0] || list[0];
      var tabs = h('nav.tabs', null, list.map(function (p) {
        return h('a' + (p === panel ? '.active' : ''), { href: r.scope === 'chapter' ? '#/bab/' + r.slug + '/' + p.id : '#/book/' + p.id }, p.label);
      }));
      main.innerHTML = '';
      main.appendChild(tabs);
      var body = h('div.panel');
      main.appendChild(body);
      var ctx = { outline: outline, slug: r.slug, route: r };
      Promise.resolve(panel.render(body, ctx)).catch(function (e) {
        body.appendChild(h('p.preview-error', null, 'Gagal memuat: ' + e.message));
      });
    }, function (e) {
      main.innerHTML = '';
      main.appendChild(h('p.preview-error', null, 'Tidak bisa membaca inti.tex dari GitHub: ' + e.message));
    });
  }

  function renderSidebar(outline, r) {
    var side = document.getElementById('side');
    side.innerHTML = '';
    side.appendChild(h('a.side-book' + (r.scope === 'book' ? '.active' : ''), { href: '#/book' }, 'Struktur buku'));
    var n = 0;
    outline.parts.forEach(function (p, pi) {
      side.appendChild(h('div.side-part', null, 'Bagian ' + (pi + 1) + (p.title ? ': ' + p.title : '')));
      p.babs.forEach(function (slug) {
        n++;
        side.appendChild(h('a.side-bab' + (r.slug === slug ? '.active' : ''), { href: '#/bab/' + slug + (r.panel && r.scope === 'chapter' ? '/' + r.panel : '') },
          h('span.side-num', null, String(n)), slug));
      });
    });
  }

  // ---------------------------------------------------------------- start
  function showLogin(msg) {
    var main = document.getElementById('main');
    document.getElementById('side').innerHTML = '';
    main.innerHTML = '';
    var input = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off' });
    main.appendChild(h('section.login', null,
      h('h1', null, 'Editor Buku'),
      h('p', null, 'Editor ini menyimpan perubahan langsung ke repositori GitHub ', h('code', null, CONFIG.repo),
        ' (cabang ', h('code', null, CONFIG.branch), '). Setelah disimpan, situs dan PDF buku dibangun ulang otomatis.'),
      h('p', null, 'Masukkan GitHub personal access token (fine-grained) dengan izin ', h('strong', null, 'Contents: Read and write'),
        ' untuk repositori itu. Token hanya disimpan di browser ini.'),
      msg ? h('p.preview-error', null, msg) : null,
      h('form', { onsubmit: function (e) {
        e.preventDefault();
        Store.setToken(input.value.trim());
        start();
      } }, input, h('button.btn', { type: 'submit' }, 'Masuk')),
      h('p.muted', null, h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'Buat token baru di GitHub ›'))));
  }

  function start() {
    if (!Store.token()) return showLogin();
    Store.whoami().then(function (u) {
      document.getElementById('who').textContent = u.login;
      document.getElementById('logout').hidden = false;
      window.addEventListener('hashchange', route);
      route();
    }, function () { Store.setToken(''); showLogin('Token tidak diterima GitHub. Coba lagi.'); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    document.getElementById('logout').addEventListener('click', function () { Store.setToken(''); location.reload(); });
    fetch('config.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (c) {
      CONFIG = c;
      document.getElementById('repo').textContent = c.repo + ' · ' + c.branch;
      start();
    });
  });

  // leave-page guard for unsaved edits
  window.addEventListener('beforeunload', function (e) {
    if (document.querySelector('.dirty')) { e.preventDefault(); e.returnValue = ''; }
  });
})();
