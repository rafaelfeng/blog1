// Book editor: core.
//
// The editor is a set of PANELS on top of three shared services:
//   Store   - reads and writes files in the GitHub repository (one commit per save)
//   Book    - the book's outline (inti.tex) and chapter files, cached
//   Preview - renders LaTeX the same way as the website (OSNTex + KaTeX)
//
// Add a new tool by creating src/editor/panels/<name>.js that calls
//   Editor.registerPanel({ id, label, scope: 'book' | 'chapter', order, buku, render(el, ctx) })
//   buku: true hides the panel while the repository has no book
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

  // e.izin: the token itself is the problem (expired, or not allowed to write), so trying again
  // is useless until it is replaced
  function apiError(status, message, writing) {
    var e = new Error(message || 'GitHub ' + status);
    e.status = status;
    e.limit = (status === 403 || status === 429) && /rate limit|abuse/i.test(e.message);
    e.izin = status === 401 || (writing && !e.limit && (status === 403 || (status === 404 && /^Not Found$/i.test(e.message))));
    if (status === 401) e.message = 'Token GitHub sudah tidak berlaku.';
    else if (e.izin) e.message = 'Token GitHub ini tidak punya izin menulis ke ' + CONFIG.repo + '.';
    else if (e.limit) e.message = 'GitHub membatasi jumlah permintaan. Tunggu beberapa menit, lalu coba lagi.';
    return e;
  }
  function wait(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  // network drop, GitHub hiccup or a timeout: worth another try
  function passing(e) { return !e.izin && !e.limit && (!e.status || e.status >= 500); }
  function retry(f, left) {
    return f().catch(function (e) {
      if (left > 0 && passing(e)) return wait(700 + Math.random() * 800).then(function () { return retry(f, left - 1); });
      throw e;
    });
  }
  // f(item, index) for every item, at most `n` at the same time; results in order
  function pool(items, n, f) {
    var out = [], next = 0, failed = false;
    function run() {
      if (failed || next >= items.length) return Promise.resolve();
      var i = next++;
      return f(items[i], i).then(function (r) { out[i] = r; return run(); }, function (e) { failed = true; throw e; });
    }
    var lanes = [];
    for (var k = 0; k < Math.min(n, items.length); k++) lanes.push(run());
    return Promise.all(lanes).then(function () { return out; });
  }
  // GitHub writes the files of one request one by one and gives up after about ten seconds,
  // so a large send goes up in parts of this size
  var PART_FILES = 80, PART_CHARS = 250000;
  function parts(files) {
    var out = [], cur = null, size = 0;
    files.forEach(function (f) {
      if (!cur || cur.length >= PART_FILES || size + f.text.length > PART_CHARS) { out.push(cur = []); size = 0; }
      cur.push(f); size += f.text.length;
    });
    return out;
  }

  var writeOk = '';   // the token that was seen to be allowed to write
  var Store = {
    token: function () { return localStorage.getItem(TOKEN_KEY) || ''; },
    setToken: function (t) { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); },
    api: function (path, opts) {
      opts = opts || {};
      // a request that hangs is given up, so that it can be tried again
      var stop = window.AbortController ? new AbortController() : null;
      var timer = stop && setTimeout(function () { stop.abort(); }, 60000);
      function done() { clearTimeout(timer); }
      var p = fetch(opts.graphql ? 'https://api.github.com/graphql' : 'https://api.github.com/repos/' + CONFIG.repo + path, {
        signal: stop ? stop.signal : undefined,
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
          if (!r.ok) throw apiError(r.status, j.message, (opts.method || 'GET') !== 'GET' && !opts.graphql);
          return j;
        });
      });
      p.then(done, done);
      return p;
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
    // every file under a folder: { path: blob sha }. GitHub cuts the list of a very large folder
    // short (about 7 MB); then every subfolder is asked for on its own.
    tree: function (dir) {
      function ask(what, deep) { return retry(function () { return Store.api('/git/trees/' + encodeURIComponent(what) + (deep ? '?recursive=1' : '')); }, 2); }
      function fill(out, at, j) { j.tree.forEach(function (x) { if (x.type === 'blob') out[at + '/' + x.path] = x.sha; }); return out; }
      return ask(CONFIG.branch + ':' + dir, true).then(function (j) {
        if (!j.truncated) return fill({}, dir, j);
        return ask(j.sha || CONFIG.branch + ':' + dir, false).then(function (top) {
          if (top.truncated) return null;   // the caller must not take a missing file for a deleted one
          var out = fill({}, dir, top);
          return pool(top.tree.filter(function (x) { return x.type === 'tree'; }), 6, function (x) {
            return ask(x.sha, true).then(function (sub) { fill(out, dir + '/' + x.path, sub); return !sub.truncated; });
          }).then(function (ok) { return ok.every(Boolean) ? out : null; });
        });
      });
    },
    // sha = the version the edit started from (null for a new file). GitHub refuses
    // the save if someone else changed the file meanwhile.
    write: function (path, text, sha, message) {
      return Store.writing(function () {
        return Store.api('/contents/' + encodeURI(path), {
          method: 'PUT',
          body: { message: message, content: b64encode(text), branch: CONFIG.branch, sha: sha || undefined },
        });
      }).then(function (j) { return { sha: j.content.sha, commit: j.commit }; });
    },
    // several files in ONE commit (Git Data API). files: [{ path, text }, { path, base64 }, { path, delete: true }
    // or { path, sha } (a blob already in the repository, to put a deleted file back)]
    commitFiles: function (files, message) {
      return Store.writing(function () { return commitOnce(files, message); });
    },
    // the text of many files, about 60 per request: { path: text }
    readMany: function (paths) {
      var out = {}, groups = [], seen = 0;
      for (var i = 0; i < paths.length; i += 60) groups.push(paths.slice(i, i + 60));
      var repo = CONFIG.repo.split('/');
      return pool(groups, 3, function (g) {
        var q = 'query($o:String!,$r:String!){repository(owner:$o,name:$r){' + g.map(function (p, k) {
          return 'f' + k + ':object(expression:' + JSON.stringify(CONFIG.branch + ':' + p) + '){... on Blob{text isTruncated}}';
        }).join(' ') + '}}';
        return retry(function () { return Store.api('', { graphql: true, method: 'POST', body: { query: q, variables: { o: repo[0], r: repo[1] } } }); }, 2)
          .then(function (j) { return (j.data && j.data.repository) || {}; }, function () { return {}; })
          .then(function (d) {
            // whatever did not come this way is read one file at a time
            return pool(g, 6, function (p, k) {
              var x = d['f' + k];
              if (x && typeof x.text === 'string' && !x.isTruncated) { out[p] = x.text; return Promise.resolve(); }
              return retry(function () { return Store.read(p); }, 2).then(function (f) { out[p] = f.text; });
            });
          }).then(function () { seen += g.length; if (groups.length > 1) setBusy('Membaca ' + seen + ' dari ' + paths.length + ' soal…'); });
      }).then(function () { return out; });
    },
    // May this token write? Asked once per token, with a tiny blob that no commit uses:
    // reading a public repository works with any token, so reading proves nothing.
    canWrite: function () {
      var t = Store.token();
      if (writeOk === t) return Promise.resolve();
      return retry(function () { return Store.api('/git/blobs', { method: 'POST', body: { content: 'cek izin tulis', encoding: 'utf-8' } }); }, 2)
        .then(function () { writeOk = t; });
    },
    // run a save; if the token is refused, ask for another one here (nothing typed is lost) and go on
    writing: function (save) {
      return Store.canWrite().then(save).catch(function (e) {
        if (!e.izin) throw e;
        writeOk = '';
        return askToken(e).then(function (ok) { if (!ok) throw e; return Store.writing(save); });
      });
    },
    whoami: function () {
      return fetch('https://api.github.com/user', { headers: { Authorization: 'Bearer ' + Store.token() } }).then(function (r) {
        if (!r.ok) { var e = new Error('Token tidak valid'); e.status = r.status; throw e; }
        return r.json();
      });
    },
  };

  // one commit with all files. Large sends: the texts go up first in parts (a few at a time),
  // then one small request puts them in place. If master moved meanwhile (the Masukan Action or
  // another save pushed), only that small request is repeated on top of the new head.
  function commitOnce(files, message) {
    function entry(f, x) { x.path = f.path; x.mode = '100644'; x.type = 'blob'; return x; }
    var texts = files.filter(function (f) { return !f.delete && !f.sha && f.base64 === undefined; });
    var groups = parts(texts), sent = 0, shas = {};
    var big = groups.length > 1;
    var uploads = !big ? Promise.resolve() : pool(groups, 4, function (g) {
      // a tree that no commit uses: GitHub answers with the sha of every file in it
      return retry(function () {
        return Store.api('/git/trees', { method: 'POST', body: { tree: g.map(function (f, k) { return { path: 'f' + k, mode: '100644', type: 'blob', content: f.text }; }) } });
      }, 3).then(function (t) {
        var by = {};
        t.tree.forEach(function (x) { by[x.path] = x.sha; });
        g.forEach(function (f, k) {
          if (!by['f' + k]) throw new Error('GitHub tidak menerima ' + f.path);
          shas[f.path] = by['f' + k];
        });
        sent += g.length;
        setBusy('Mengirim ' + sent + ' dari ' + texts.length + ' berkas…');
      });
    });
    var tree = uploads.then(function () {
      return pool(files, 4, function (f) {
        if (f.delete) return Promise.resolve(entry(f, { sha: null }));
        if (f.sha) return Promise.resolve(entry(f, { sha: f.sha }));
        if (f.base64 === undefined) return Promise.resolve(entry(f, big ? { sha: shas[f.path] } : { content: f.text }));
        return retry(function () { return Store.api('/git/blobs', { method: 'POST', body: { content: f.base64, encoding: 'base64' } }); }, 3)
          .then(function (b) { return entry(f, { sha: b.sha }); });
      });
    });
    var branch = '/heads/' + encodeURIComponent(CONFIG.branch);
    function attempt(left) {
      var head, atRef = false;
      return tree.then(function () { return Store.api('/git/ref' + branch); }).then(function (r) {
        head = r.object.sha;
        return Promise.all([Store.api('/git/commits/' + head), tree]);
      }).then(function (x) {
        return Store.api('/git/trees', { method: 'POST', body: { base_tree: x[0].tree.sha, tree: x[1] } });
      }).then(function (t) {
        return Store.api('/git/commits', { method: 'POST', body: { message: message, tree: t.sha, parents: [head] } });
      }).then(function (c) {
        atRef = true;
        return Store.api('/git/refs' + branch, { method: 'PATCH', body: { sha: c.sha } }).then(function () { return c; });
      }).catch(function (e) {
        // 422 "Update is not a fast forward": someone pushed between our read and our write
        if (left > 0 && ((atRef && e.status === 422) || e.status === 409 || passing(e))) {
          return wait(700 + Math.random() * 800).then(function () { return attempt(left - 1); });
        }
        throw e;
      });
    }
    // the upload has its own retries: when it fails for good, stop there
    return tree.then(function () { return attempt(4); });
  }

  // ---------------------------------------------------------------- token
  function tokenUrl() {
    return 'https://github.com/settings/personal-access-tokens/new?name=Editor+bank+soal&target_name=' + encodeURIComponent(CONFIG.repo.split('/')[0]) + '&expires_in=366&contents=write';
  }
  function tokenSteps() {
    var r = CONFIG.repo.split('/');
    return h('ol', null,
      h('li', null, 'Masuk ke GitHub sebagai ', h('strong', null, r[0]), ' (pemilik repositori), lalu ', h('a', { href: tokenUrl(), target: '_blank', rel: 'noopener' }, 'buka halaman token baru ›')),
      h('li', null, 'Repository access: ', h('strong', null, 'Only select repositories'), ', pilih ', h('strong', null, r[1]), '.'),
      h('li', null, 'Permissions: ', h('strong', null, 'Contents: Read and write'), '.'),
      h('li', null, 'Generate token, salin, lalu tempel di sini.'));
  }
  // ask for a working token on top of the page; resolves true once one can write, false if closed
  var asking = null;
  function askToken(err) {
    if (asking) return asking;
    asking = new Promise(function (resolve) {
      var owner = CONFIG.repo.split('/')[0], why = h('p', null, err.message);
      var note = h('p.preview-error', { role: 'alert' });
      var input = h('input', { type: 'password', placeholder: 'github_pat_…', autocomplete: 'off', 'aria-label': 'Token baru' });
      var ok = h('button.btn', { type: 'submit' }, 'Pakai token ini');
      var box = h('dialog.token-dialog', { 'aria-label': 'Ganti token GitHub' },
        h('h2', null, 'Token tidak bisa menyimpan'), why,
        h('p', null, 'Yang sudah Anda isi tidak hilang. Ganti token, dan penyimpanan dilanjutkan.'), tokenSteps(),
        h('form', { onsubmit: function (e) {
          e.preventDefault();
          var old = Store.token(), t = input.value.trim();
          if (t) Store.setToken(t);
          ok.disabled = true; note.textContent = 'Memeriksa…';
          Store.canWrite().then(function () { close(true); showWho(); }, function (x) {
            if (t) Store.setToken(old);
            ok.disabled = false; note.textContent = x.message;
          });
        } }, input, h('div.actions', null, ok, h('button.btn.btn-ghost', { type: 'button', onclick: function () { close(false); } }, 'Tutup'))),
        note, h('p.muted', null, 'Sudah memperbaiki izin token yang lama di GitHub? Kosongkan isian, lalu tekan tombolnya.'));
      function close(v) { if (!asking) return; asking = null; box.remove(); resolve(v); }
      box.addEventListener('cancel', function (e) { e.preventDefault(); close(false); });
      document.body.appendChild(box);
      if (box.showModal) box.showModal(); else box.setAttribute('open', '');
      input.focus();
      // a fine-grained token only works for repositories of the account that made it
      Store.whoami().then(function (u) {
        if (u.login.toLowerCase() !== owner.toLowerCase()) why.textContent = err.message + ' Token ini dibuat oleh akun ' + u.login + ', sedangkan repositori milik ' + owner + '. Token fine-grained harus dibuat oleh ' + owner + '.';
      }, function () {});
    });
    return asking;
  }
  function showWho() {
    return Store.whoami().then(function (u) { document.getElementById('who').textContent = u.login; });
  }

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
      if (!CONFIG.book) return Promise.resolve({ parts: [] }); // no book in this repository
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
      wrap.setValue = function (v) { ta.value = v || ''; upd(); };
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
    if (CONFIG.book && parts[0] === 'bab' && parts[1]) return { scope: 'chapter', slug: parts[1], panel: parts[2] };
    return { scope: 'book', panel: parts[1] };
  }

  function route() {
    var r = parseHash();
    var main = document.getElementById('main');
    Book.outline().then(function (outline) {
      renderSidebar(outline, r);
      var list = panels.filter(function (p) { return p.scope === r.scope && (CONFIG.book || !p.buku); });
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
    if (!CONFIG.book) {
      panels.filter(function (p) { return p.scope === 'book' && !p.buku; }).forEach(function (p) { side.appendChild(h('a.side-book', { href: '#/book/' + p.id }, p.label)); });
      return;
    }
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
      h('h1', null, 'Editor'),
      h('p', null, 'Editor ini menyimpan perubahan langsung ke repositori GitHub ', h('code', null, CONFIG.repo),
        ' (cabang ', h('code', null, CONFIG.branch), '). Setelah disimpan, situs dibangun ulang otomatis.'),
      h('p', null, 'Masukkan GitHub personal access token (fine-grained). Token hanya disimpan di browser ini.'),
      tokenSteps(),
      msg ? h('p.preview-error', null, msg) : null,
      h('form', { onsubmit: function (e) {
        e.preventDefault();
        Store.setToken(input.value.trim());
        start();
      } }, input, h('button.btn', { type: 'submit' }, 'Masuk'))));
  }

  function start() {
    if (!Store.token()) return showLogin();
    Store.whoami().then(function (u) {
      document.getElementById('who').textContent = u.login;
      document.getElementById('logout').hidden = false;
      window.addEventListener('hashchange', route);
      route();
      // say it now, not after a long paste
      Store.canWrite().catch(function (e) { if (e.izin) askToken(e); });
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
