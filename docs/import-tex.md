# Importing a paper from TeX, and pictures in contests and quizzes

The button **Impor dari TeX** stands in the contest form (Part A and Part B, also in a rented space)
and in the quiz form of a class. Choose a `.tex` file or paste the code. Every problem is shown as
participants will see it, with its pictures. Leave some out, change the kind or the key, then press
*Masukkan soal*. A paper with more than 100 problems asks for the numbers first (`1-25, 30`).

## What is read

- Problems: `\begin{problem}` (also `soal`, `question`), `\item` of a list, `\question` of the exam
  class, headings such as "Soal 1".
- Options: `\choices{..}{..}`, a lettered list, or "(A) ... (B) ..." in the text.
- Key: `Jawaban: ...`, `\kunci{..}`, `\answer{..}`, `\boxed{..}` in the solution, or a section
  "Kunci Jawaban" at the end. Solution: `Pembahasan: ...`, `\sol{..}`, `\begin{solution}`.
- Commands that the file defines itself, and `\tikzset`, `\definecolor` and the like for its pictures.
- Not: files of `\includegraphics`. The window names the problems that need them.

## Pictures

`tikzpicture` and `asy` (also `[asy]...[/asy]`) work in imported and in typed problems. The browser of
the **writer** compiles them; what is saved is the finished SVG. Participants download no compiler.

| | TikZ | Asymptote |
|---|---|---|
| Compiler | TikZJax (`@drgrice1/tikzjax`) | `asymptote-web` 0.3.3, Asymptote 3.15 as WebAssembly |
| Download for the writer, once | about 6 MB | about 9 MB, and TikZJax for its labels |
| Not possible | `tkz-euclide`, `circuitikz`, `forest`, own packages | `patterns`, 3D, own modules |

Labels of Asymptote are set by TikZJax: the compiler leaves a box of the measured size for each label,
and `gambar-tex.js` puts the text there. `olympiad` and `cse5` are not part of Asymptote; the site has
its own files with the usual names (`src/assets/asymptote/`). A name that is missing there gives an error message.

A picture with an error shows the message of the compiler and stops *Terbitkan* (contest) or *Simpan*
(quiz). Contests keep the SVG in the saved HTML. Quizzes keep the LaTeX, with the pictures behind it
in one comment line `%%GAMBAR {...}`, which the form takes off again. The larger limits in
`situs.isi_butir` (`supabase/kursus.sql`) are for very large pictures. With the older SQL those are cut off, and
pupils then see the button *Tampilkan gambar*, which compiles the picture in their browser.

### Fast and small

- The form starts the download of TikZJax when it opens. The service worker keeps the compilers for
  good, so the folder name has their version (`vendor/tikzjax-<version>.<revision>/`).
- `scripts/lib/inti-tikz.js` makes the downloads small: TikZJax 2.5 MB in place of 6.1 MB, Asymptote
  1.5 MB in place of 9 MB. They are cut in parts of 256 KB (`src/assets/unduh/unduh.js`). A part
  that breaks or stalls is asked for again, and the page shows how much is there.
- `PBTikz.gambar()` talks to the worker of TikZJax itself. The original `tikzjax.js` waits for ever,
  without a message, when IndexedDB of the browser does not answer. Only the editor still uses it.
- A picture is first tried with only the TikZ libraries that its code seems to use (`PBTikz.tag(.., true)`),
  after an error with all of them.
- *Simpan* in a quiz waits at most 6 seconds for pictures. Then the quiz is saved without them, and once more
  when they are ready.
- `ringkas()` in `gambar-tex.js` writes a picture as flat elements: real arcs, relative steps of
  0.01pt, neighbors of one style merged. Pictures with clipping or patterns are only cleaned.
- Behind a quiz question the picture is deflated with a fixed dictionary (mark `1`). Never change that
  dictionary; add a new mark. The last 200 pictures also stay in the browser of the writer.

### Pictures from a file

*Tambah gambar* under a text field takes a PNG, JPG or WebP; pasting works too. The browser makes it
at most 1200 pixels wide and about 50 KB. The text gets `\includegraphics{foto-<hash>}` and the picture
travels in the `%%GAMBAR` line. For `\includegraphics{a.png}` in an imported file, the preview has a
button to choose that file. Uploaded pictures need the newest `supabase/kursus.sql`: the older one
cuts the line off, and the form says so after saving.

## Files

| File | Role |
|---|---|
| `scripts/lib/impor-tex.js` | Reads a paper: text in, problems out. Node and browser. |
| `src/assets/js/impor-soal.js`, `impor-soal.css` | The window. |
| `src/assets/js/gambar-tex.js` | LaTeX with pictures to HTML, compiling, storing. |
| `src/assets/asymptote/pekerja.js` | Web Worker around the compiler; `label.asy`, `olympiad.asy`, `cse5.asy`. |
| `src/assets/asymptote/lisensi/` | Licence of Asymptote (LGPL-3.0) and where its source is. |
| `scripts/test/impor-tex.test.js` | Tests. |

A new version of `asymptote-web` has to be tried by hand: it is made by one person, so its version is
fixed, and `pekerja.js` depends on one line of its `plain_Label.asy`.
