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

The fourth version (26 December 2026) added packages and prices for friends. Run `supabase/bayar.sql` again after it, so that
the bill of a group is right.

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
For everybody, also without an account: `kursus/index.html` (list) and `kursus/kelas.html?k=` (syllabus, tutor, next sessions, price, enrollment).
Around a quiz: `susun` (write, or read a `.tex` file, see docs/import-tex.md), `tugas` (do), `periksa` (mark); also `rapor` (report) and `bantuan` (messages to the manager).

## Open and closed parts

Open without a login: the list of classes (`kursus/index.html`), the page of one class (`kursus/kelas.html?k=`) and the
classes on the front page and in the pop-up, with schedule, tutors and prices. `kursus_daftar` and `kursus_info` are the only
functions of the courses that a visitor may call. They hold no private class, no draft, no meeting link, no fee and no pupil;
`supabase/uji-kursus.sql` checks that. This is so since the version of `kursus.sql` of 26 December 2026 with
`situs.nomor_wa`; until it is run, visitors are asked to log in first.

Everything else in `kursus/` is for accounts. The gate (`scripts/lib/gerbang.js`, `khusus: 'anggota'` in `layout`) hides each
page before it is drawn and asks the server on every visit who is logged in; visitors go to the login page and come back after it.
The site is made of files, so the empty frame of a page can be fetched by its address. It holds general text only.

## The window for enrollment

Every *Daftar* button opens the same window (`ikut()` in `src/assets/js/kursus.js`); `kelas.html?k=<class>&daftar=1` opens it
from a link (`2`, `3`: with friends).

- Package and number of friends, the total, the bank account, the WhatsApp number, the day and the photo of the transfer.
- The WhatsApp number is required, on the server too (9 to 15 digits), and is saved in the account.
- Registration and proof arrive in one step (`kursus_ikut` with `bayar`), or neither does. *Aku transfer nanti* sends the
  registration alone; the proof follows from `kursus/saya.html` or by WhatsApp. A free class asks for no payment.
- A visitor sees the choices and the total, then makes an account or logs in, and comes back to the same window with the same choice.

## Applying as a tutor

`jadi-pengajar.html` explains the work to visitors and asks for an account first. With an account the form has five
groups: class and reason, background and experience, what they bring, time and contact, introduction for pupils. Only the
introduction is ever shown to pupils. After sending, the page becomes a green waiting room, apart from the blue room of
pupils: where the application stands, the answers, a button to change them. A bar on the other pages leads back to it.

Managers read it in the console under *Permintaan*, *Baca lamaran*. Opening it tells the applicant that it was read.
*Terima* and *Tolak* send a notice behind the bell; the note of *Tolak* is shown to the applicant, who can improve the
answers and send them again. The choices of the form stand in `scripts/lib/lamaran-templates.js` and again in
`situs.rapi_lamaran`; a test compares them. Applications from before stay readable.

## Who does what

| | Pupil | Parent | Tutor | Manager |
| --- | --- | --- | --- | --- |
| Enrollment | asks for a place, uploads the proof ([pembayaran.md](pembayaran.md)) or sends it by WhatsApp | | | checks the transfer, accepts, notes the payment |
| Syllabus | reads it, sees where the class is | sees the current chapter | writes chapters, ticks them off | copies a class with syllabus and quizzes |
| Sessions | calendar, meeting link, `.ics`; says "cannot come" | calendar; says it for the child | plans them, also weekly; cancels with a reason | calendar of all classes, overdue logbooks |
| Logbook | reads it, ticks off homework, rates the session | reads it with the note for the child | summary, homework, recording, attendance, private note about a pupil | reads the ratings |
| Questions | asks, also only to the tutor; answers classmates | | answers, closes, deletes | the same |
| Quizzes | timer, photos for essays, result, graph | results | writes, shows, marks, reminds, copies; mark book as CSV | |
| Invoices | sees them, sends a photo of the transfer | the same for the child | | sends to a class at once, checks the proof, CSV |
| Reports | reads, prints | reads, prints | writes per period; numbers are counted | |
| Help | question, problem, private class | question | asks for a substitute | answers, assigns the substitute |
| Teaching | | | free hours, profile, sessions and fee per month | marks fees as paid, CSV |

## Tools

Run `supabase/alat-kursus.sql` once in the SQL Editor, after `kursus.sql`. Without it the pages work and hide what
is marked with a star here.

| Tool | Where | What it does |
| --- | --- | --- |
| Logbook window | *Sesi dan jurnal*, *Jurnal* in the dashboard | preparation, journal and attendance, material and recording, and messages with the manager*. A draft stays in the browser until it is saved |
| Google Drive folder* | *Materi* → *Folder Drive* | one folder for recordings, notes and sheets. Nothing is uploaded to the site: tutors add links, the site shows a preview |
| Approval* | *Materi*, *Tugas* | what a tutor shares, and each quiz with a time limit, waits for a manager. "Perlu diperbaiki" comes back with a remark. A manager can switch this off per class in the window of the Drive folder |
| Table of tasks | *Tugas dan kuis* of a tutor | state, dates, who has handed in, statistics per question, printing on paper, reminder, copy |
| Figures of a tutor* | dashboard and *Honor* | logbooks on time, material on time, attendance, six months of sessions |
| Timed simulation | *Tugas* → *Simulasi* | a quiz that starts with 90 minutes |

A folder in Drive must be shared as "anyone with the link" (or with the accounts of the pupils), otherwise pupils see
a request for access. The site cannot check this.

**Pupils and the tools of tutors.** The page of a class is one page for both, so the scripts of the tutor
(`kursus-guru-*.js`) are named only inside `<template data-skrip-guru>` and are loaded after the server has said that
the reader teaches this class. That keeps the tools out of the page of a pupil; what protects the data are the
checks in the SQL functions. A test keeps the names out of the rest of the page.

**`simulasi/`** is open to everybody: a real paper or a mix of problems, with a clock, an answer sheet, scratch paper, larger text and
a result per topic. Problems without an answer key are marked by the pupil next to the solution, and the result says how many
those are. A running simulation is kept in the browser; results go to the account of a member* (at most 200).
`alat-ujian.js` (`PBUjian`) holds the exam tools; quizzes of a class and the contest room use the same ones,
but quizzes have no scratch paper (`coretan: false`).

The box "Pengawasan" of a quiz (leaving the page, copying, another order, one device) is explained in docs/jaga-ujian.md.

## Promoting a class

In *Kelas* → *Ubah kelas* → *Tampilan dan promosi*, for each class:

| Field | What it does |
| --- | --- |
| Drawing | one of six; *Otomatis* takes one that fits the name |
| *Tampilkan besar di bagian atas halaman Kelas* | the big card at the top of `kursus/`, up to four classes in turn. Without a choice the first open class is there |
| *Promosikan di pop-up* | on by default; off keeps the class in the list only |
| *Kalimat promosi* | the sentence in the pop-up and in the big card; empty takes the start of the description |
| *Pop-up sampai* | the last day of the pop-up (WIB) |

A test class that takes pupils and is in the list is promoted too: leave it as *Draf*, or switch the pop-up off.
*Lihat pop-up* in the row of a class shows it at once, whatever the rules below say (`index.html?promo=<class>`).

Visitors see the class too. While no class is open they get a general card that leads to `kelas-olimpiade.html`; the rules below hold
for it too.

The pop-up is a card in the corner (on a phone at the bottom). It does not lock the page or take the focus.

- One class at a time that takes pupils and has a place. The level that the reader chose comes first, then the order of `kursus/`.
- After 30 seconds on the first page of a new reader, after 8 seconds on later pages, and at most once a week.
- A class that was closed stays away for 30 days; *Jangan tampilkan lagi* stops all of them for a year. This is kept in the browser (`pb.promo`).
- Only on the front page, the collection, the list of the bank, training plans, the contest list and similar pages. Never
  on a problem, a paper, in a contest, at login, in the course area, on pages for managers, and never for tutors, markers,
  organizers and managers.

## Packages and friends

Fields in *Ubah kelas*, since the version of 26 December 2026:

| Field | What it does |
| --- | --- |
| *Yang didapat* | what is in the price, one per line; first on the page of the class |
| *Harga daftar bersama teman* | the total for two, three, four or five who enroll together; empty = no such price |
| *Nama bersama untuk pilihan paket* | classes with the same text are packages of one camp: a switch on their pages, one card in the turning sheet of the front page |

`supabase/camp.sql` makes the two packages of the camp as drafts. Fill in the schedule, then set the status to *Buka pendaftaran*. Each
package is a class of its own, with its own sessions and pupils.

- One member makes the group, gets one bill with the total, and a code (also as a link) for the friends. The friends need
  accounts of their own and pay nothing.
- The total is fixed when the group is made; a new price counts for later groups.
- Accepting the payment lets the whole group in. Friends who are late come straight in with the code, also after the class
  has stopped taking pupils; their places stay reserved.
- When the one who made the group cancels or is refused before that, the friends are refused too and read why. They can enroll again.
- A class without a schedule or a first day says "Jadwal menyusul".

## Rules that are easy to forget

- The site moves no money. Prices, invoices and fees are numbers the manager types; transfers are done by hand.
- An invoice with *Kelas terbuka sampai* moves the last day of the pupil when it is marked as paid. It never shortens it.
- A parent is connected by a code that the pupil makes; it works once, for three days. Either side can end it. A
  parent does not see questions, answers in quizzes, the private notes of tutors, or the meeting link.
- Classmates see each other as "Budi W." A private question is read by its writer, the tutors of the class and the managers, not by a substitute.
- What a pupil writes with a rating is read by managers only. A tutor sees just the average on the dashboard, once there are
  five ratings from three pupils.
- Notices appear behind the bell on the site; nothing is sent by email or WhatsApp. They are kept for 120 days.
- The fee of a session is fixed when its logbook is filled in. A new fee of the class counts from then on.
- A pupil whose last paid day is over keeps the reports, but the class is closed until the manager extends it.
- A session that is cancelled, planned again, moved or removed is told to the pupils, their parents, the tutors and the
  substitute; a substitute who is no longer needed hears it too. A new deadline of a quiz is told to the pupils.
- Whoever opens a class room without access reads why: waiting, not accepted, stopped, paid time over, or not in the class.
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
Tools: `supabase/alat-kursus.sql` with the access test `supabase/uji-alat-kursus.sql`; `kursus-guru-sesi.js` and `kursus-guru-tab.js` (`KursusGuru`).
Looks: `src/assets/css/ruang-kelas.css` (frame, ruler, rooms; classes `rk-`) over `kursus.css`; `ruang-alat.css` (dashboards, logbook window, tables, public pages; `ra-`).
The script of a room needs a part for each entry of its menu; a test checks it.
Texts written by tutors and pupils go through `KontesAlat.html` or text nodes, never `innerHTML`.
`rapor.html` is the only normal page that may be printed (`boleh-cetak`).
