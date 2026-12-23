# Courses

Classes with a schedule, a logbook, materials, quizzes and reports, for pupils, tutors and the
manager. It needs the server (docs/server.md). Until there is a class, `kursus/` says "Segera hadir".

## Switch it on

1. In Supabase, **SQL Editor** → New query: paste all of `supabase/kursus.sql` → **Run**. Run
   `supabase/skema.sql` first if that has not been done. Running it again is safe, and needed after each change of the file.
2. Log in as manager and open `kelola-kursus.html` (the blue bar, *Kursus*).
3. Tutors make a normal account and send the form on `kursus/mengajar.html`. Accept them in the tab *Permintaan*.
4. Tab *Kelas* → *Buat kelas*. As *Draf* only you see it; *Buka pendaftaran* puts it on `kursus/`.

Before step 1 the public page stays as it is, and the pages behind the login say what to run.

## Who does what

| | Pupil | Tutor | Manager |
| --- | --- | --- | --- |
| Enrollment | asks for a place, transfers, sends the proof by WhatsApp | | checks the transfer, accepts, sets the last paid day |
| Sessions | calendar, meeting link, `.ics` file | plans them, also weekly; cancels with a reason | sees overdue logbooks |
| Logbook | reads it, with a private note | summary, homework, recording, attendance | |
| Materials | PDF, picture, link, set from the problem bank | adds them to a session or the class | |
| Quizzes | works with a timer, photos for essays, result | writes, shows, marks, copies to another class | |
| Reports | reads, prints | writes per period; numbers are counted | |
| Help | question, problem, private class | asks for a substitute | answers, assigns the substitute |
| Teaching | | free hours, profile, sessions and fee per month | marks fees as paid, CSV |

Pages: `kursus/index.html` (list), `saya` (pupil), `mengajar` (tutor), `ruang?k=` (one class), `susun`
(write a quiz), `tugas` (do a quiz), `periksa` (mark), `rapor` (report), `bantuan` (tickets), and
`kelola-kursus.html`.

## Rules that are easy to forget

- The site moves no money. Prices and fees are numbers the manager types; transfers are done by hand.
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
local Postgres only: `supabase/uji-kursus.sql`. Pages: `scripts/lib/kursus-ruang-templates.js`; scripts
`src/assets/js/kursus*.js` and `kelola-kursus*.js`, all on `kursus-alat.js`; looks `src/assets/css/kursus.css`.
Texts written by tutors go through `KontesAlat.html` or text nodes, never `innerHTML`.
`rapor.html` is the only normal page that may be printed (`boleh-cetak`).
