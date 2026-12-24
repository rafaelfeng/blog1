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
in one comment line `%%GAMBAR {...}`, which the form takes off again. This needs the larger limits in
`situs.isi_butir` (`supabase/kursus.sql`). With the older SQL large pictures are cut off, and
pupils then see the button *Tampilkan gambar*, which compiles the picture in their browser.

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
