# The console of the managers

`konsol.html` is the workplace of the managers, apart from the site: its own frame, menu and search. The older
pages (`kelola.html`, `kelola-kontes.html`, `kelola-sewa.html`, `kelola-diskusi.html`, `kelola-kursus.html`) stand
in the same frame. All of them stay closed until the server has said that the account is a manager.

## Turning it on

1. In Supabase, **SQL Editor** → New query: paste all of `supabase/konsol.sql` → **Run**. `skema.sql` and
   `kursus.sql` come first. Running it again is safe and keeps the rules that were set.
2. Run it again after a new version of `diskusi.sql` or `kursus.sql` that adds tables, so the change record covers them.
3. Optional: `supabase/alat-kursus.sql` adds approvals and the messages beside a logbook. Without it these parts
   say so or stay away.

Until step 1 the console shows which file to run, and the older pages work as before.

## What it shows

| Part | Contents |
| --- | --- |
| Ringkasan | what waits for a decision, today's sessions, main figures, last changes |
| Ketepatan pengajar | per tutor and per session: start, material, logbook, recording; reminders, CSV |
| Jurnal sesi | read, approve, or send back with a note; approve many at once; CSV |
| Persetujuan materi | materials and simulations of tutors before pupils see them |
| Materi dan rekaman | the Google Drive folders of the classes and every shared link |
| Statistik | money, classes, tutors, contests, members, for 3 to 24 months; CSV |
| Catatan perubahan | what a manager changed, with the old and the new value, kept for 400 days |
| Aturan ketepatan | the limits below |

## What counts as on time

| | Measured | Limit at the start |
| --- | --- | --- |
| Mulai sesi | the tutor presses **Mulai sesi** on `kursus/mengajar.html`, from 30 minutes before until the end | 5 minutes after the start |
| Materi | the first material of the session, also while it waits for approval | the start |
| Jurnal | the logbook is saved | 24 hours after the end |
| Rekaman | the link of the recording is in the logbook | 48 hours after the end |

The limits are changed in the console and count for all sessions, also past ones. The share counts only what was
due. Cancelled sessions do not count, and neither do starts from before `konsol.sql` was run, because nobody could
press the button then. A manager can note a start for a tutor who forgot; the table then says so.

When a tutor changes a logbook that was reviewed, it waits for a review again. A reminder goes to the bell of the
tutor, at most once in 6 hours per session; a WhatsApp link stands next to it. Nothing is sent by email.

Files are not stored here: materials and recordings are links to Google Drive. The console marks links elsewhere.

Income is the invoices marked as paid and the books that were activated. Costs other than the fees of tutors are
not known to the site.

## Files

`scripts/lib/konsol-bingkai.js` (frame and menu), `scripts/lib/konsol-templates.js`, `src/assets/css/konsol.css`,
`src/assets/js/konsol-rangka.js` (menu, search), `konsol-hitung.js` (the rule of on time, no DOM),
`konsol-grafik.js` (charts), `konsol-pantau.js`, `konsol-jurnal.js`, `konsol-statistik.js`, `konsol.js`, and for tutors
`kursus-masuk.js`. A new page for managers takes `bingkai: bingkai({ site, judul })` and the class `kn`.

Access test, on an empty local Postgres only: `supabase/uji-konsol.sql`. Every function that begins with
`kelola_konsol` calls `situs.wajib_pengelola()`; the tables cannot be read from outside.
