# NexStep

A project by Rafael Feng.

A practice website and web editor built on the book **Kompilasi Modul Pelatihan OSN
Matematika SMA**. The book's LaTeX source in `content/osn-sma/buku/` is the single source
of truth:

- The **website** reads every `bab/*.tex` and shows the whole book online: for each chapter a
  **Materi** page (theory, theorems, proofs, worked examples, figures) and the **Latihan Soal**
  with stars, hints revealed one at a time, and solutions only for teachers. Each chapter and
  each problem has a print / save-as-PDF page in the look of the book.
- The **book PDFs** (edisi siswa and edisi guru) are compiled with LuaLaTeX by GitHub Actions
  on every change.
- The **web editor** (`/editor/`) edits the book on GitHub without writing LaTeX by hand:
  text is edited like a document, formulas in a formula editor, figures in a drawing tool,
  and chapters, problems and materials are reordered by drag and drop. It still writes normal
  LaTeX, so the book builds exactly as before. Every save is a commit (full history in git) and
  rebuilds the site and both PDFs.

**Printing.** The "Cetak / PDF" pages cut the problems (and hints, and for teachers the
solutions) into A4 pages and turn every page into an image with a watermark: the name typed in
the toolbar (teachers: their login), the date and time, and a print ID that is new for every
print. The printed PDF contains no text that can be selected or copied. Printing any other
page with Ctrl+P only prints a note pointing to these buttons. (Screenshots and photos are of
course still possible; the watermark is what identifies a leaked copy.)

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
3. **Editor access:** make a fine-grained personal access token at
   <https://github.com/settings/personal-access-tokens/new>, signed in as the account that
   **owns** this repository (a fine-grained token of any other account can read but not save),
   with access to this repository only and the permission **Contents: Read and write**. The
   editor checks this when it opens and asks for another token when it cannot save. Paste it in `/editor/`. The token stays in that browser only.

After a push, Actions → "Build and deploy" publishes the site in about a minute. The book PDFs are compiled separately by "Book PDFs" (about 10 minutes), only when `content/osn-sma/buku/` changes; it publishes them with a new deploy when done.

## Using the editor

Open `https://<user>.github.io/<repo>/editor/`.

| Tab | What it does |
|---|---|
| Struktur buku | Drag chapters to reorder them or move them to another part, rename or add parts, add a chapter (creates `bab/<slug>.tex` from a skeleton), take a chapter out of the book. Writes `inti.tex`. |
| Materi | The chapter's theory as blocks: headings, paragraphs, theorems/definitions/properties, proofs, contoh with penyelesaian, strategy and note boxes, figures. Click to edit, drag ⠿ to reorder, + to add. |
| Latihan Soal | The chapter's problems. Edit level, uraian, source, label, statement, hints, answer, solution and alternative solutions. Add, delete, drag to reorder (numbers follow). |
| Sumber bab | The whole chapter file as raw LaTeX. |
| Berkas lain | Raw edit of other book files (`gaya.tex`, `depan.tex`, `lampiran.tex`, ...). |
| Situs & PDF | Links to the latest PDFs, the commit history and the last builds. |

**Editing text.** Every text field opens in *Visual* mode: type normally, use the toolbar for
bold, italic, lists, formulas (∑ Rumus), figures (◺ Gambar) and raw LaTeX. Click a formula to
change it in the formula editor (MathLive: `/` makes a fraction, `^` a power, `sqrt` a root,
the ⌨ button opens a symbol keyboard). Parts that have no visual editor yet (tables, `\ref`,
special commands) show as small grey chips: click one to edit its code. Switch a field to
*LaTeX* at any time; the choice is remembered. Only the fields you change are rewritten.

**Figures.** ◺ Gambar opens a drawing tool for points, segments, circles, polygons and text,
in the book's colors. It writes TikZ, and keeps the drawing in a `% fig:` comment so it can be
reopened in the tool later. Existing hand-written TikZ opens as code with the picture from the
last build as preview.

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
Shared helpers: `Editor.h` (DOM), `Editor.Preview.field` (visual LaTeX field, see `visual.js`),
`Editor.Figures.edit` (figure tool), `Editor.sortable` (drag and drop),
`Editor.renderField` (form fields from a schema, see `FIELDS` in `panels/latihan.js`),
`Editor.toast`, `Editor.Store` (GitHub API). New fields for latihan problems go in
`scripts/lib/osnparse.js` (`ITEM_CMDS`, `parseItem`, `serializeItem`); new kinds of material
blocks go in `parseMateri` / `serializeBlock` there, and in `panels/materi.js`.

## Problem database (bank soal)

`/bank/` is a database of olympiad problems from any competition, separate from the book.
One file per problem in `content/bank/soal/`, each with its source, author, attribution and
license on record (shown on the problem page). Problems are classified automatically by topic,
difficulty (1-10), country, competition, year, type and language from the rules in
`content/bank/taksonomi.yml` and `content/bank/kompetisi.yml`; an editor's choice in the
*Bank soal* tab of the editor overrides any field. Visitors filter by all of these. Only
problems with `status: terbit` are published. Format, bulk import (`scripts/bank.js`) and
rules: [`content/bank/README.md`](content/bank/README.md).

**Intake.** The editor's *Masukan* tab takes TeX, PDF or plain text from any competition with
one source sheet (attribution and license required), splits it into problems, rewrites them in
the house style (`scripts/lib/intake.js`) and saves them as drafts to review. TeX and text are
converted in the browser; PDFs by the *Masukan* GitHub Action (`pdftotext`). A reviewer
compares each draft with its original text and presses *Terbitkan*. Nothing is downloaded from
other sites.

### Daily and weekly problem

`.github/workflows/harian.yml` runs every day at 09:00 WIB (02:00 UTC). It picks a random published
problem of the database for the day (levels 1 to 6) and, on the first run of each week, a harder one
for the week (levels 5 to 10), stores the choice in `content/bank/harian.yml` and rebuilds the site.
A problem comes back only after every other suitable problem has been used. The page is
`/soal-harian/`, with the archive, and the front page links to it. To choose a problem yourself, add
or change a line in `content/bank/harian.yml`. Locally: `node scripts/harian.js --cek`.

## Online contests

`/kontes/` holds timed contests, one file each in `content/kontes/`. Practice contests work on the
static site; official contests use the server. How to add a contest and how it works: [`docs/contest-system.md`](docs/contest-system.md).

## Mock exams

`/simulasi/` gives the real papers of the problem bank, or a mix of problems, with a clock, an answer sheet and a
result per topic. It is built from the bank by itself; [`docs/kursus.md`](docs/kursus.md), "Tools", describes it.

## Members, official contests, Cloudflare Pages

With a Supabase project in `site.yml` (`server`), visitors sign up themselves, see the solutions of the
problem bank, join official contests and order the book from their account. Setup, step by step, and
limits: [`docs/server.md`](docs/server.md). The section below describes the older way without a server.

## Paid book classes (manual verification)

The book is sold in two lifetime classes (`site.yml` → `jual`): **Kelas 2** (students: materials,
problems, hints, student PDF) and **Kelas 1** (teachers: everything, plus answers, solutions and
the teacher PDF). Chapters in `jual.gratis` stay open as samples. The site stays fully static:

1. The buyer fills in the form on `/beli.html`. It opens WhatsApp to the number in `site.yml` with
   their details filled in; they attach the transfer proof (BCA account in `site.yml`).
2. You check the transfer, then open the editor, tab **Pembeli**, and add the buyer. The editor
   makes a password, stores the buyer in `content/akun/pembeli.yml` (salt and a PBKDF2 key, never
   the password) and gives you a WhatsApp message with the login to send back.
3. The next build publishes the account. After logging in, the buyer reads the book on the site;
   downloaded PDFs are stamped on every page with their name, school, email and account ID.

How it is protected: the paid parts are encrypted at build time with two keys (K2 for Kelas 2
content, K1 for solutions). Each account gets the keys of its class, wrapped with its password
(`scripts/lib/akun.js`, `src/assets/js/akun.js`). The TEACHERS secret still works and gives Kelas 1.
Set the optional secrets `CONTENT_KEY` and `CONTENT_KEY_2` (32 random bytes, base64 each:
`openssl rand -base64 32`) so readers stay logged in across deploys.

Limits: `content/akun/pembeli.yml` holds buyers' personal data, and the book source holds
everything, so **the repository must be private**. The watermark is added in the reader's
browser: it discourages sharing but cannot stop a determined person. A buyer who is removed
(`aktif: false`) cannot log in again, but a browser that is already logged in keeps working
until the keys change (change `CONTENT_KEY_2` to force everyone to log in again).

## Tools for students

- **Search** (book page, and the box on the front page): ranked search over problems, sections and named theorems. English names and abbreviations also work (gcd, pigeonhole, circle, inequality...), and so do `bab 19 segitiga`, a problem number such as `12.4`, or a contest and year such as `OSP 2019`. Filters for type of result, level and problem type.
- **Answer check**: short-answer (isian) problems whose `\kunci` is one number get an answer box. Answers are compared in exact canonical form, so `3/4`, `0.75` and `\dfrac34` match, and so do `2√3`, `2sqrt(3)` and `\sqrt{12}` (`scripts/lib/answers.js`). Only a hash of the key is published. Small whole-number keys can still be guessed by trying every number, so the check is for practice, not for exams with stakes.
- **Latihan acak dan simulasi** (`latihan.html`): random sets by chapter and level, or a timed mock exam with only auto-checked problems and a score at the end. The link encodes the set, so a teacher can share the same set with a class.
- **Indeks sumber** (`sumber.html`): problems grouped by competition, newest year first.

### Drag-to-edit figures, tables and lists

- **Existing TikZ** opens next to a live view (`src/editor/tikzlive.js`, in the spirit of tikzgebra). Drag a point and only its numbers change in the code. Points written several times with the same numbers move together, and so do labels next to them. Dragging a named `\coordinate` moves everything that uses it. Small squares change a circle's radius. You can also add points, segments, circles and text, or delete a command. Editing the code redraws the view at once. The view is an approximation; the final picture is drawn by LaTeX when the site rebuilds. `\foreach`, `\pic {angle=...}`, scopes and shifts are understood; `plot` and custom macros are listed as "not shown".
- **Tables** (`tabular`, and `array`/matrices/`cases` from the formula dialog) and **lists** (`enumerate`, `itemize`) open in a grid or item editor (`src/editor/structures.js`). You can add or remove rows, columns and items, set column alignment, lines and numbering style, and see a live preview. "Ubah sebagai kode" still opens the LaTeX.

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

TikZ figures are cached as small SVG files (`scripts/lib/svg-kecil.js`) in `tikz-cache/` (committed; a build adds pictures but never removes one), so a machine without LaTeX can
still build the site. A changed figure shows a placeholder until LaTeX builds it.

## How it is built

| Path | Role |
|---|---|
| `content/osn-sma/book.yml` | Book title and description shown on the site; price, free chapters and cover per book: see "More than one book" in `docs/server.md` |
| `content/osn-sma/buku/` | The book source (LuaLaTeX) |
| `scripts/build.js` | Builds `dist/`: pages, search index, encrypted solutions and PDF |
| `scripts/lib/osnbook.js` | Reads the book: outline, numbering, labels, latihan, hints, solutions |
| `scripts/lib/osnparse.js` | Parser and writer for the book format (outline, latihan, materi), shared with the editor |
| `scripts/lib/tex.js` | LaTeX → HTML (KaTeX), shared with the editor preview |
| `scripts/lib/tikz.js` | TikZ → SVG with `latex` + `dvisvgm`; preamble in `latex/tikz-preamble.tex` |
| `scripts/lib/crypto.js` | Encryption of solutions and the teacher PDF |
| `scripts/lib/templates.js` | Page templates (Indonesian UI) |
| `src/assets/` | Site CSS, print CSS and browser JS |
| `src/editor/` | The web editor: `core.js` (GitHub, routing), `visual.js` (visual fields), `figures.js` (figure tool), `panels/` |
| `.github/workflows/deploy.yml` | Site build + Pages deploy on every push to `master` (book PDFs taken from the cache) |
| `.github/workflows/book.yml` | Book PDFs (LuaLaTeX), only when the book changes; then starts a deploy |

Print pages are drawn with [html-to-image](https://github.com/bubkoo/html-to-image) (MIT).
The editor's formula input is [MathLive](https://cortexjs.io/mathlive/) (MIT license), copied
from `node_modules` at build time.

Security notes: solutions are encrypted with one content key, wrapped for each teacher with
PBKDF2 (310 000 rounds), so use long passwords. Anyone with a teacher login can read all
solutions. Copy protection on the pages only discourages casual copying.

The previous Jekyll blog of this repository is kept, unchanged, in `blog-lama/`.
