# Bank Soal Olimpiade

A practice website and web editor built on the book **Kompilasi Modul Pelatihan OSN
Matematika SMA**. The book's LaTeX source in `content/osn-sma/buku/` is the single source
of truth:

- The **website** reads every `bab/*.tex` and shows the latihan by chapter, with stars, hints
  revealed one at a time, and solutions only for teachers. Each chapter and each problem has
  a print / save-as-PDF page in the look of the book.
- The **book PDFs** (edisi siswa and edisi guru) are compiled with LuaLaTeX by GitHub Actions
  on every change.
- The **web editor** (`/editor/`) edits the book source directly on GitHub: problems, hints,
  answers, solutions, examples, chapter order, and raw LaTeX. Every save is a commit, so the
  full history is in git, and every save rebuilds the site and both PDFs.

Math is rendered to HTML with KaTeX and TikZ is compiled to SVG at build time, so the pages
contain no LaTeX. Solutions and the teacher PDF are encrypted (AES-256-GCM) and open only
after a teacher logs in. Colors follow palette v7 of `gaya.tex`, in Arial.

> **Important: make this repository private.** The site hides solutions, but the `.tex`
> files in the repository contain them in plain text. While the repository is public,
> anyone can read them on GitHub. GitHub Pages works with private repositories on paid
> plans (GitHub Pro / Team; free for verified teachers through GitHub Education).

## One-time setup on GitHub

1. **Pages:** Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. **Teacher accounts:** Settings → Secrets and variables → Actions → New repository secret
   - `TEACHERS`: JSON with usernames and long passwords, for example
     `{"guru1":"a-long-password-here","guru2":"another-long-password"}`.
   - `CONTENT_KEY` (optional, recommended): 32 random bytes in base64, so teachers stay
     logged in across deploys. Make one with
     `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
   To add or remove a teacher, edit `TEACHERS` and re-run the workflow. To lock everyone
   out, also change `CONTENT_KEY`.
3. **Editor access:** each editor makes a fine-grained personal access token at
   <https://github.com/settings/personal-access-tokens/new> with access to this repository
   only and the permission **Contents: Read and write** (add **Actions: Read** to see build
   status in the editor). Paste it in `/editor/`. The token stays in that browser only.

After a push, Actions → "Build and deploy" takes about 10 minutes (the PDFs take most of it).

## Using the editor

Open `https://<user>.github.io/<repo>/editor/`.

| Tab | What it does |
|---|---|
| Struktur buku | Reorder chapters and parts, move a chapter to another part, rename or add parts, add a chapter (creates `bab/<slug>.tex` from a skeleton), take a chapter out of the book. Writes `inti.tex`. |
| Latihan Soal | List of the chapter's problems. Edit level, uraian, source, label, statement, hints, answer, solution and alternative solutions with live preview. Add, delete, move up/down. Only the edited problem's text changes in the file. |
| Contoh | Edit, add and delete worked examples (`soal` + `\contohS`). |
| Sumber bab | The whole chapter file as raw LaTeX, for theory, theorems and figures. |
| Berkas lain | Raw edit of other book files (`gaya.tex`, `depan.tex`, `lampiran.tex`, ...). |
| Situs & PDF | Links to the latest PDFs, the commit history and the last builds. |

If someone else saved the same file in the meantime, GitHub refuses the save and the editor
asks you to reload, so no change is lost silently. To undo a change, revert its commit on GitHub.

### Adding a new tool to the editor

The editor is plain JavaScript with no build step. A tool is one file:

```js
// src/editor/panels/my-tool.js
Editor.registerPanel({
  id: 'my-tool', label: 'My tool', scope: 'chapter', order: 30, // scope: 'book' or 'chapter'
  render(el, ctx) {               // ctx.slug = chapter, ctx.outline = parsed inti.tex
    return Editor.Book.chapter(ctx.slug).then((f) => {
      // f.text = LaTeX source; OSNParse has parsers for latihan, contoh, outline
      // Editor.Book.save('bab/' + ctx.slug + '.tex', newText, 'commit message')
    });
  },
});
```

Then add `<script src="panels/my-tool.js"></script>` to `src/editor/index.html`.
Shared helpers: `Editor.h` (DOM), `Editor.Preview.field` (LaTeX textarea with preview),
`Editor.renderField` (form fields from a schema, see `FIELDS` in `panels/latihan.js`),
`Editor.toast`, `Editor.Store` (GitHub API). New fields for latihan problems go in
`scripts/lib/osnparse.js` (`ITEM_CMDS`, `parseItem`, `serializeItem`).

## Working locally

You need Node.js 20+ and, for new figures, TeX Live with `dvisvgm`.

```bash
npm install
echo '{"guru1":"a-long-password-here"}' > teachers.local.json   # gitignored
npm run dev        # build into dist/ and serve http://localhost:8080
npm run check      # parse every problem, report LaTeX errors, write nothing
```

Build the book as before: `cd content/osn-sma/buku && sh build.sh`. If `buku-siswa.pdf` and
`buku-guru.pdf` exist there, `npm run build` publishes them too (they are gitignored).

TikZ figures are cached as SVG in `tikz-cache/` (committed), so a machine without LaTeX can
still build the site. A changed figure shows a placeholder until LaTeX builds it.

## How it is built

| Path | Role |
|---|---|
| `content/osn-sma/book.yml` | Book title and description shown on the site |
| `content/osn-sma/buku/` | The book source (LuaLaTeX) |
| `scripts/build.js` | Builds `dist/`: pages, search index, encrypted solutions and PDF |
| `scripts/lib/osnbook.js` | Reads the book: outline, numbering, labels, latihan, hints, solutions |
| `scripts/lib/osnparse.js` | Parser and writer for the book format, shared with the editor |
| `scripts/lib/tex.js` | LaTeX → HTML (KaTeX), shared with the editor preview |
| `scripts/lib/tikz.js` | TikZ → SVG with `latex` + `dvisvgm`; preamble in `latex/tikz-preamble.tex` |
| `scripts/lib/crypto.js` | Encryption of solutions and the teacher PDF |
| `scripts/lib/templates.js` | Page templates (Indonesian UI) |
| `src/assets/` | Site CSS, print CSS and browser JS |
| `src/editor/` | The web editor |
| `.github/workflows/deploy.yml` | PDF build + site build + Pages deploy on every push to `master` |

Security notes: solutions are encrypted with one content key, wrapped for each teacher with
PBKDF2 (310 000 rounds), so use long passwords. Anyone with a teacher login can read all
solutions. Copy protection on the pages only discourages casual copying.

The previous Jekyll blog of this repository is kept, unchanged, in `blog-lama/`.
