# Name, logo and colors

| What | Where |
| --- | --- |
| Name, small line under it, claim, slogan in the footer, idea on the front page | `title`, `subtitle`, `klaim`, `tagline`, `filosofi` at the top of `site.yml` |
| Logo: header, footer, browser tab | `src/assets/img/logo.svg` |
| Logo on a phone's home screen (PNG, 180 × 180) | `src/assets/img/logo-180.png` |
| Logo in the templates for teaching material | run `python3 templates/buat/buat.py` after changing `logo.svg` (`templates/README.md`) |
| Picture of a shared link (1200 × 630) | `src/assets/img/kartu.png` |
| Logo on certificates | `TURUN` and `NAIK` in `src/assets/js/sertifikat.js` |
| Large logo on the cover of printed papers | `sampul()` in `scripts/lib/cetak-templates.js` |
| Colors | the tokens in `body.situs { ... }` in `src/assets/css/site.css` |

The book titles are separate: `cover` in `site.yml` and the `book.yml` of each book.

After a new name, also change the sender name in Brevo and the mail texts in Supabase
(`docs/server.md`, part D): those live outside this repository.

## The idea behind the look

**NexStep**: a proof goes from one premise to the next, and so does learning. Write it in one word with a
capital N and S. The brand line is *Setiap langkah ada alasannya*.

The logo is the graphs of two functions that cross. Together they are the *x* of formulas; the rising
yellow curve is the next step. Thick lines, straight ends, no outlines, shadows or gradients inside it.
In the name the x is the bold math x of TeX, blue on light and yellow on dark (`namaMerek()` in
`scripts/lib/kerangka.js`); the other letters are Plus Jakarta Sans. The front page shows the logo once more
as a figure of a paper, with axes and the letters of TeX (`GRAFIK` in `scripts/lib/platform-templates.js`).
In running text the name is plain: NexStep.

**The archive.** The site presents itself as the first and largest web archive of olympiad mathematics in
Indonesia. The sentence is written once, `klaim` in `site.yml`, and shows as the headline of the front page,
in the footer, in search results and on shared links; without it the old headline comes back. It is a claim
of the owner, so keep proof of it (a dated comparison with other sites). Numbers beside it (problems, papers,
competitions, years) are always counted from the bank while building; never write them by hand.

The site looks like the exercise book of someone who trains for an olympiad: squared paper, ballpoint
blue (`--biru`) for everything you can press, highlighter yellow (`--kuning`) for what deserves
attention, white sheets for the problems. Yellow is never used for text on white.

The print pages look like an olympiad paper: problems in the letters of the formulas (KaTeX Main),
headings in Plus Jakarta Sans, blue only for the numbers and one line, so they also print well in
black and white. Markup: `scripts/lib/cetak-templates.js`; look: `src/assets/css/print-page.css`;
pages: `src/assets/js/print-image.js`. The book's own PDFs stay gray.

Letters: Plus Jakarta Sans by Tokotype (open license, `src/assets/font/`). A new font file needs a new
file name, because browsers keep fonts for a year.

## Header and footer per level

A page holds the parts for visitors, members and pupils; `src/assets/js/peran-awal.js` sets the level on
`<html>` before the first drawing and `src/assets/css/kerangka.css` hides the rest, so nothing jumps
while the login loads. The parts of tutors, correctors, organizers and managers are **not in the page**:
`assets/js/alat-kerja.js` holds them, and a page asks for that file only when the account in this
browser has such a job.

| Level | Header | Footer |
| --- | --- | --- |
| Visitor | *Kelas* first (to `kelas-olimpiade.html`), Koleksi, Latihan, Kontes, Buku; *Masuk*, *Daftar gratis* | invitation to the classes |
| Member | *Dasbor*, then the menu *Kelas* (to `kursus/`); menu with initials: account, bookmarks, contests, *Keluar* | on with the dashboard |
| Book owner | the same, *Buku saya* with the way back to reading and the PDF; yellow ring | book links without the offer to buy |
| Pupil of a class | the same as a member; *Kelasku* in the account menu | |
| Tutor | extra dark bar: *Mengajar* with the number of waiting logbooks and quizzes | column *Alat kerja* |
| Corrector | extra dark bar: *Koreksi uraian* with the number of waiting sheets | column *Alat kerja* |
| Organizer | extra bar: their space, its contests, the plans | column *Alat kerja* |
| Manager | extra bar: orders and members, courses, contests, discussion, tenants, editor, with waiting numbers | column *Alat kerja* |

Somebody with several jobs gets the links of all. Corrector, organizer and the numbers come from the
server after login and then every 20 minutes (`src/assets/js/peran.js`); a new job shows on the next
page. This decides only what is shown: the database checks what someone may do.

A new menu entry for everybody goes in `scripts/lib/kerangka.js`, with a class such as `u-masuk` for who
sees it. One for people who work here goes in `scripts/lib/alat-kerja.js`; a test keeps such words out
of the pages of pupils. Somebody who knows the address can still download that file or the bare frame of
a tutor's page. It holds menu names only: the data comes from the server, which checks the account.

## Kursus

`kursus/index.html` dibuat dari `kursus` di `site.yml`. Selama `kelas` kosong, halaman itu menulis "Segera hadir". Isi satu kelas dan kartunya muncul; `aktif: false` menyembunyikan halaman dan menunya. Dengan server, kelas dibuat di `kelola-kursus.html` dan menggantikan daftar ini; lihat `docs/kursus.md`.

Halaman kursus punya kerangka sendiri, tanpa header dan footer situs: satu warna per peran (murid biru, pengajar hijau, orang tua ungu tua, pengelola tinta), huruf judul Gabarito, dan penggaris kuning sebagai jadwal sepekan dan ukuran kemajuan. Gayanya di `src/assets/css/ruang-kelas.css` dengan awalan `rk-`. Warna yang harus tetap di latar gelap ditulis lewat `--rk-tinta` dan `--rk-putih`.

Setiap kelas punya gambar geometri sendiri di atas satu warna, digambar oleh `src/assets/js/kelas-kartu.js`, dan sisa tempat ditunjukkan dengan penggaris. Kartu, halaman kelas, dan pop-up promosi memakai gambar yang sama. Warnanya ditulis lewat `--kl-putih`, `--kl-tinta`, dan `--kl-kuning`.

Dasbor, jendela jurnal, dan halaman terbuka kursus memakai `src/assets/css/ruang-alat.css` (`ra-`): gradasi dari warna peran atau warna kelas, kisi tipis di bidang gelap, dan bayangan yang jatuh ke bawah. Warna tetapnya `--kt-putih`, `--kt-kuning` (kontes) dan `--sm-putih` (simulasi).

## The order of the front page

Decided by the owner on 2026-12-26: (1) the first and largest archive of Indonesian olympiad problems, (2) people
taking a class, which is the main goal, (3) contests, free as a rule. So the page opens with the claim and the
search; beside it one sheet turns through classes and contests; then why a class, one band for the contests, and
the lists of the archive. A new part needs a reason to be there: the page should get shorter, not longer.

**The turning sheet** (`sorotan()` in `scripts/lib/platform-templates.js`, `src/assets/js/sorotan.js`, `sr-` in
`depan.css`). It fills itself, nobody has to edit it:

- contests that run or start within 60 days, up to three, for everybody (`kontes_daftar`); no practice contests;
- for members up to two classes that take pupils and have the promotion switched on (`kelola-kursus.html`), with their
  fee; visitors get the general card, because they never receive data of a class;
- the level in focus comes first. Without a class or a contest the general card of the page stays.

It turns every 7 seconds, waits under the mouse, stops for good once somebody chooses a card, has a pause button, and
does not turn for readers who ask for less motion. The pop-up (`promo.js`) stays away from the front page.

**Voice.** Write as somebody who sits next to the pupil: "kamu" and "kami", short sentences, what happens rather than
what a feature is called. Say openly who does not need a class. An error says what to do next and does not joke.

## Kelas di depan

Kelas ada di depan di seluruh situs: menu *Kelas*, lembar berputar dan bagian kelas di halaman depan, footer, dan garis penggaris `ajakKelas()` (`scripts/lib/kerangka.js`) di koleksi, soal harian, dan rencana latihan. Aturannya:

- Pengunjung tanpa akun tidak pernah menerima data kelas, juga tidak kabar bahwa belum ada kelas. Tautan mereka (`u-tamu`) menuju `kelas-olimpiade.html`, yang hanya berisi hal yang berlaku untuk setiap kelas. Tautan anggota (`u-masuk`) menuju `kursus/`.
- `data-lalu-ke="kursus/index.html"` pada tautan *Daftar gratis* membawa pembaca ke daftar kelas setelah mendaftar.
- Anggota melihat sampai tiga kelas di halaman depan (`src/assets/js/kelas-depan.js`): kelasnya sendiri dulu, lalu yang masih menerima murid.
- Contoh di halaman terbuka dibuat-buat dan diberi keterangan begitu. Jangan menulis nama kelas, harga, pengajar, atau jumlah murid di sana.

## Gerak

Semua gerak ada di `src/assets/js/gerak.js` dan `src/assets/css/gerak.css`. Aturannya: hanya `transform`, `opacity`, dan `clip-path` (halaman tidak bergeser), tiap bagian bergerak satu kali (kecuali lembar berputar di halaman depan, yang punya tombol jeda), dan semuanya diam bagi pembaca yang meminta gerak dikurangi. Angka dengan `data-naik` menghitung naik sampai angka yang tertulis di halaman.

## Light and shading

`src/assets/css/rona.css`, for every page of the site except print pages and the course area. One lamp,
top left: a glow behind the head of a page, a slope of light and a soft shadow on cards, buttons lit from
above, a light in the corner of dark blocks. A new card joins by adding its class to the list there.

- Only gradients and plain shadows. No filters, no `backdrop-filter`, no fixed backgrounds, no pictures.
- Strengths are the tokens `--cahaya-1`, `--cahaya-2`, `--lereng`, `--angkat`, `--angkat-2`, set per look.
  "Polos" stays plain on purpose.
- A white veil has an opacity below .5, otherwise `scripts/lib/tema.js` turns it dark in the dark looks.

## Error screens

`src/assets/js/galat.js` draws every message that takes the place of a page: `hilang` (404), `putus` (no
connection), `rusak`, `waktu` (time for visitors is used up), `kunci` (no access). Call
`PBGalat.layar({ jenis, judul, isi, aksi })`; it works on print pages too, which load no site styles. Say
what happened and what to do next, and give one button for it.

`404.html` and `galat.html` (`scripts/lib/galat-templates.js`) are made from the same drawing and need no
other file, because GitHub Pages serves the first at any depth and the service worker the second without a
connection. The second is the only page that the service worker keeps.

## Looks and level focus

The button with two sliders in the header opens the panel "Tampilan" (`tampilan()` in `scripts/lib/kerangka.js`). Choices stay in the browser (`pb.rupa`, `pb.fokus`) and are put on `<html>` before the first drawing by `src/assets/js/fokus-awal.js`.

- **Looks**: squared paper (default), plain, cream, night, blackboard. Their tokens are in `src/assets/css/tema.css`. Every other color in the stylesheets is translated while building by `scripts/lib/tema.js`, so new CSS works in the dark looks by itself. Use the tokens where you can, and set a letter color and its background in the same rule. Print pages never get a look.
- **Level focus**: SD, SMP, SMA or all. It follows the grade in the account and moves up every July; the reader can choose another in the panel or on the dashboard. The grade is stored in `peran` ("Siswa SMP kelas 8, 2026/27"), so the database did not change. In a page script: `window.PBFokus.get().j`, and the event `pb-fokus` after a change.
- **Licence**: `lisensi` in the problem files is an internal note. It is optional and is not shown anywhere on the site or in the editor. Under a problem stands one line with its source.
