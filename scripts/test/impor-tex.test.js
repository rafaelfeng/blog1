// "Impor dari TeX" (docs/import-tex.md): reading a paper, keeping finished pictures with a text, and
// what the picture compilers need from their packages.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Impor = require('../lib/impor-tex');
const Tex = require('../lib/tex');
const Tikz = require('../lib/tikzjax');
const Inti = require('../lib/inti-tikz');
const akar = path.join(__dirname, '..', '..');
const baca = (f) => fs.readFileSync(path.join(akar, f), 'utf8');

test('a paper becomes problems with options, keys, solutions and pictures', () => {
  const { soal, catatan } = Impor.baca(String.raw`\documentclass{article}\newcommand{\R}{\mathbb{R}}
\begin{document}\begin{enumerate}
\item Tinggi segitiga adalah
\begin{asy}
size(3cm); draw((0,0)--(1,1)); // 100% kaki
\end{asy}
\textbf{(A)} $2$ \qquad \textbf{(B)} $\frac{12}{5}$ \qquad \textbf{(C)} $3$ \qquad \textbf{(D)} $4$

Jawaban: B

Pembahasan: Luasnya $6$.
\item Luas daerah yang diarsir? \begin{tikzpicture}\draw (0,0)--(1,1);\end{tikzpicture}
Jawaban: $2$
\item Buktikan untuk $x\in\R$.
\end{enumerate}\end{document}`);
  assert.equal(soal.length, 3);
  assert.deepEqual(soal[0].opsi, ['$2$', '$\\frac{12}{5}$', '$3$', '$4$']);
  assert.equal(soal[0].jawaban, 'B');
  assert.equal(soal[0].bahas, 'Luasnya $6$.');
  assert.match(soal[0].isi, /\/\/ 100% kaki/, 'a % inside Asymptote is not a comment');
  assert.equal(soal[1].jawaban, '2');
  assert.match(soal[1].isi, /\\begin\{tikzpicture\}/);
  assert.equal(soal[2].isi, 'Buktikan untuk $x\\in\\mathbb{R}$.');
  assert.match(catatan.join(' '), /2 gambar/);
});

test('conditions of a problem are not taken for options, two lettered options are', () => {
  const satu = Impor.baca(String.raw`\begin{problem}Fungsi $f$ memenuhi \begin{enumerate}[(a)]\item $f(1)=1$;\item $f(2)=2$;\end{enumerate} Tentukan $f(3)$.\end{problem}`).soal;
  assert.deepEqual(satu[0].opsi, []);
  const dua = Impor.baca(String.raw`\begin{problem}Mana? \begin{enumerate}[(A)]\item satu\item dua\end{enumerate}\end{problem}`).soal;
  assert.deepEqual(dua[0].opsi, ['satu', 'dua']);
});

// gambar-tex.js without a browser: only what works on text
function gambar() {
  const window = { OSNTex: Tex }, document = { currentScript: null };
  vm.runInNewContext(baca('src/assets/js/gambar-tex.js'), { window, document, Promise, setTimeout, clearTimeout });
  return window.PBGambar;
}
test('finished pictures travel behind the text and are taken off again', () => {
  const G = gambar(), kode = '\\begin{asy}draw((0,0)--(1,1));\\end{asy}', teks = `Lihat.\n\n${kode}\n\nSelesai.`;
  assert.match(G.render(teks), /<script type="text\/asymptote"/);
  const x = G.kemas(teks);
  assert.equal(x, teks, 'without a finished picture nothing is added');
  const H = gambar(), kunci = H.kunci('asy', 'draw((0,0)--(1,1));'), simpan = `${teks}\n%%GAMBAR ${JSON.stringify({ [kunci]: '<svg id="g"></svg>' })}`;
  assert.equal(H.buka(simpan), teks);
  assert.match(H.render(simpan), /<svg id="g"><\/svg>/);
  assert.equal(H.kemas(teks), simpan);
  // cut off by a database with the older limit
  assert.equal(H.buka(simpan.slice(0, -5)), teks);
  assert.equal(H.buka(`${teks}\n%%GAM`), teks);
});
test('options of \\choices are no buttons, which aman.js would remove', () => {
  const h = gambar().render('\\choices{$1$}{$2$}');
  assert.doesNotMatch(h, /<button/);
  assert.equal(h.match(/<span class="choice">/g).length, 2);
});

test('TikZ: hatches are defined inside the drawing, extra libraries only when used', () => {
  assert.match(Tikz.tag('\\draw[pattern=dots] (0,0) circle(1);', ''), /pgf@sys@svg@make@defs/);
  assert.doesNotMatch(Tikz.tag('\\draw (0,0) circle(1);', ''), /make@defs|pathmorphing/);
  assert.match(Tikz.tag('\\draw[decorate,decoration=snake] (0,0)--(1,1);', ''), /decorations\.pathmorphing/);
});

test('a lean picture still gets the libraries that change how it looks', () => {
  const libs = (k) => /data-tikz-libraries="([^"]*)"/.exec(Tikz.tag(k, '', true))[1].split(',');
  assert.deepEqual(libs('\\draw (0,0)--(1,1);'), ['']);
  assert.ok(libs('\\draw[<->] (0,0)--(1,1);').includes('arrows.meta'), 'its arrow tips are larger');
  assert.ok(libs('\\draw ($(A)!.5!(B)$) circle(1);').includes('calc'));
  assert.ok(libs('\\pic["$a$",draw]{angle=A--B--C};').includes('quotes'));
});
test('names that a picture sets itself are not replaced by commands of the file', () => {
  const { soal } = Impor.baca(String.raw`\newcommand{\R}{\mathbb{R}}\newcommand{\w}{2.6}
\begin{problem}Di $\R$. \begin{tikzpicture}\def\w{3}\pgfmathsetmacro{\R}{2}\draw (0,0) circle (\R);\draw (0,0)--(\w,0);\end{tikzpicture}\end{problem}`);
  assert.match(soal[0].isi, /mathbb\{R\}/);
  assert.match(soal[0].isi, /\\def\\w\{3\}\\pgfmathsetmacro\{\\R\}\{2\}\\draw \(0,0\) circle \(\\R\)/);
});
test('GeoGebra colors that are not defined in the copied code are added', () => {
  const t = Tikz.tag('\\draw[color=cqcqcq,fill=ududff] (0,0) circle(1);', '', true);
  assert.match(t, /definecolor\{cqcqcq\}\{HTML\}\{C0C0C0\}/);
  assert.match(t, /definecolor\{ududff\}\{HTML\}\{4D4DFF\}/);
});
test('an uploaded picture travels behind the text; a file name only is replaced once it is chosen', () => {
  const G = gambar(), data = 'data:image/png;base64,iVBORw0KGgo=', teks = 'Lihat \\includegraphics[width=0.5\\textwidth]{foto-abc1}', simpan = `${teks}\n%%GAMBAR ${JSON.stringify({ 'foto-abc1': data })}`;
  assert.equal(G.buka(simpan), teks);
  assert.match(G.render(teks), /<img alt="Gambar soal" src="data:image\/png;base64,iVBORw0KGgo=" style="width:50%">/);
  assert.equal(G.kemas(teks), simpan);
  const H = gambar();
  assert.doesNotMatch(H.render(`${teks}\n%%GAMBAR ${JSON.stringify({ 'foto-abc1': 'data:image/svg+xml,<svg onload=x>' })}`), /<img/);
  assert.equal(G.ganti('\\includegraphics[scale=2]{a b.png} \\includegraphics{c.png}', 'a b.png', 'foto-1'), '\\includegraphics[scale=2]{foto-1} \\includegraphics{c.png}');
});
test('the folders of the picture compilers carry the installed version', () => {
  const v = (n) => JSON.parse(baca(`node_modules/${n}/package.json`)).version;
  for (const f of ['scripts/lib/tikzjax.js', 'src/assets/js/aman.js']) assert.ok(baca(f).includes(`vendor/tikzjax-${v('@drgrice1/tikzjax')}.${Inti.REVISI}/`), f);
  assert.ok(baca('src/assets/asymptote/pekerja.js').includes(`vendor/asymptote-${v('asymptote-web')}.${Inti.REVISI}/`));
});

test('the package asymptote-web is the tested version and has the line that pekerja.js replaces', () => {
  assert.match(JSON.parse(baca('package.json')).dependencies['asymptote-web'], /^\d+\.\d+\.\d+$/, 'no ^: a new version must be tried by hand first');
  const garis = /ganti = '([^']+)'/.exec(baca('src/assets/asymptote/pekerja.js'))[1];
  assert.ok(fs.readFileSync(path.join(akar, 'node_modules/asymptote-web/dist/asy.data')).includes(garis));
});

test('the example of the NexStep class gives its three problems, without the commands for print', () => {
  const r = Impor.baca(baca('templates/tex/contoh-modul.tex'));
  assert.equal(r.soal.length, 3);
  assert.equal(r.soal[0].opsi.length, 5);
  assert.equal(r.soal[0].jawaban, 'C');
  for (const q of r.soal) { assert.ok(q.bahas); assert.doesNotMatch(q.isi, /ruang|petunjuk/); }
});
