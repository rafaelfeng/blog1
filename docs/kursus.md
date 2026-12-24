# Courses

Classes with a schedule, a logbook, materials, quizzes and reports, for pupils, tutors and the
manager. It needs the server (docs/server.md). Until there is a class, `kursus/` says "Segera hadir".

## Switch it on

1. In Supabase, **SQL Editor** → New query: paste all of `supabase/kursus.sql` → **Run**. Run
   `supabase/skema.sql` first if that has not been done. Running it again is safe, and needed after each change of the file.
2. Log in as manager and open the console (the blue bar, *Konsol pengelola*, docs/konsol.md), *Atur kelas*.
3. Tutors make a normal account and send the form on `jadi-pengajar.html` (linked from the front page for visitors only; send the address to people you want to invite). Accept them under *Permintaan*.
4. *Kelas* → *Buat kelas*. As *Draf* only you see it; *Buka pendaftaran* puts it on `kursus/`.

Before step 1 the public page stays as it is, and the pages behind the login say what to run. The second version
(24 December 2026) added syllabus, questions, homework, absence, notices, invoices and parents. Until the file is run
again, the pages work with what the first version gives and the manager reads a line that says so.

The third version (also 24 December 2026) added the drawing of a class, the place at the top of `kursus/` and the text of
the pop-up. Until the file is run again, the pop-up promotes every class that takes pupils, and the part *Tampilan dan
promosi* is missing in *Ubah kelas*.

## The rooms

The course area has its own frame instead of the header and footer of the site: a menu on the left (on a phone a bar
below), a bell with notices, and the way back to the site. Each role has a colour and a menu of its own. Someone with
several roles changes between them at the top of the menu.

| Room | Page | Parts |
| --- | --- | --- |
| Pupil, blue | `kursus/saya.html` | today, calendar, tasks, progress, invoices, parents |
| Tutor, green | `kursus/mengajar.html` | closed to other accounts; today, calendar, classes, fee, free hours and profile |
| Parent, plum | `kursus/keluarga.html` | overview, calendar, marks, invoices, for each child |
| Manager, ink | `kelola-kursus.html` | overview, requests, classes, calendar, pupils, tutors, invoices, fees, messages, announcements |

One class is `kursus/ruang.html?k=`: sessions, syllabus, materials, quizzes, questions, pupils with the mark book, reports.
Open to everyone: `kursus/index.html` (list) and `kursus/kelas.html?k=` (syllabus, tutor, next sessions, price, enrollment).
Around a quiz: `susun` (write, or read a `.tex` file, see docs/import-tex.md), `tugas` (do), `periksa` (mark); also `rapor` (report) and `bantuan` (messages to the manager).

## Who does what

| | Pupil | Parent | Tutor | Manager |
| --- | --- | --- | --- | --- |
| Enrollment | asks for a place, sends the proof by WhatsApp | | | checks the transfer, accepts, notes the payment |
| Syllabus | reads it, sees where the class is | sees the current chapter | writes chapters, ticks them off | copies a class with syllabus and quizzes |
| Sessions | calendar, meeting link, `.ics`; says "cannot come" | calendar; says it for the child | plans them, also weekly; cancels with a reason | calendar of all classes, overdue logbooks |
| Logbook | reads it, ticks off homework, rates the session | reads it with the note for the child | summary, homework, recording, attendance, private note about a pupil | reads the ratings |
| Questions | asks, also only to the tutor; answers classmates | | answers, closes, deletes | the same |
| Quizzes | timer, photos for essays, result, graph | results | writes, shows, marks, reminds, copies; mark book as CSV | |
| Invoices | sees them, sends a photo of the transfer | the same for the child | | sends to a class at once, checks the proof, CSV |
| Reports | reads, prints | reads, prints | writes per period; numbers are counted | |
| Help | question, problem, private class | question | asks for a substitute | answers, assigns the substitute |
| Teaching | | | free hours, profile, sessions and fee per month | marks fees as paid, CSV |

## Promoting a class

In *Kelas* → *Ubah kelas* → *Tampilan dan promosi*, for each class:

| Field | What it does |
| --- | --- |
| Drawing | one of six; *Otomatis* takes one that fits the name |
| *Tampilkan besar di bagian atas halaman Kursus* | the big card at the top of `kursus/`, up to four classes in turn. Without a choice the first open class is there |
| *Promosikan di pop-up* | on by default; off keeps the class in the list only |
| *Kalimat promosi* | the sentence in the pop-up and in the big card; empty takes the start of the description |
| *Pop-up sampai* | the last day of the pop-up (WIB) |

A test class that takes pupils and is in the list is promoted too: leave it as *Draf*, or switch the pop-up off.
*Lihat pop-up* in the row of a class shows it at once, whatever the rules below say (`index.html?promo=<class>`).

The pop-up is a card in the corner (on a phone at the bottom). It does not lock the page or take the focus.

- One class at a time that takes pupils and has a place. The level that the reader chose comes first, then the order of `kursus/`.
- After 30 seconds on the first page of a new reader, after 8 seconds on later pages, and at most once a week.
- A class that was closed stays away for 30 days; *Jangan tampilkan lagi* stops all of them for a year. This is kept in the browser (`pb.promo`).
- Only on the front page, the collection, the list of the bank, training plans, the contest list and similar pages. Never
  on a problem, a paper, in a contest, at login, in the course area, on pages for managers, and never for tutors, markers,
  organizers and managers.

## Rules that are easy to forget

- The site moves no money. Prices, invoices and fees are numbers the manager types; transfers are done by hand.
- An invoice with *Kelas terbuka sampai* moves the last day of the pupil when it is marked as paid. It never shortens it.
- A parent is connected by a code that the pupil makes; it works once, for three days. Either side can end it. A
  parent does not see questions, answers in quizzes, the private notes of tutors, or the meeting link.
- Classmates see each other as "Budi W." A private question is read by its writer, the tutors and the managers.
- The rating of a session is read by managers only.
- Notices appear behind the bell on the site; nothing is sent by email or WhatsApp. They are kept for 120 days.
- The fee of a session is fixed when its logbook is filled in. A new fee of the class counts from then on.
- A pupil whose last paid day is over keeps the reports, but the class is closed until the manager extends it.
- A substitute sees the class and writes only the one session. A report of a problem is read by managers, not by the tutor.
- After the first pupil starts a quiz, texts, keys, points and the deadline can change (marks follow by
  themselves), but not the number or kind of questions.
- Keys and explanations reach a pupil only when the mark is shared and the deadline is over. A quiz without a
  deadline shows them right after handing in, so an exam needs a deadline.
- Solutions in the problem bank are open to every member. For an exam, write own questions.
- Files: 3 MB each, photos of answers 600 KB, 80 MB together (the free database has 500 MB). Larger
  material goes in as a link.

## For developers

Database: `supabase/kursus.sql`; `situs.peran_kursus` is the one place that decides a role. Access test, on an empty
local Postgres only: `supabase/uji-kursus.sql`. Frame and menus: `scripts/lib/kursus-bingkai.js`, with
`src/assets/js/ruang-awal.js` (role before the first drawing) and `ruang-rangka.js`; pages
`scripts/lib/kursus-ruang-templates.js`; scripts `src/assets/js/kursus*.js` and `kelola-kursus*.js`, all on
`kursus-alat.js` (calls, times, `K.layar` for the parts of a room) and `kursus-papan.js` (week ruler, lists, invoices).
Promotion: `src/assets/js/kelas-kartu.js` (`PBKelas`: drawings, price, places, choice of the class; shared by the course
area and the pop-up), `promo.js`, `src/assets/css/kelas-kartu.css`; `promosi` in `scripts/lib/templates.js` lists the pages.
Looks: `src/assets/css/ruang-kelas.css` (frame, ruler, rooms; classes `rk-`) over `kursus.css`.
The script of a room needs a part for each entry of its menu; a test checks it.
Texts written by tutors and pupils go through `KontesAlat.html` or text nodes, never `innerHTML`.
`rapor.html` is the only normal page that may be printed (`boleh-cetak`).
