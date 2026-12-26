# Online contests

`/kontes/` lists the contests, each contest has its own page, and participants work in a timed
contest room. This file explains how to add a contest and how both kinds work.

## The pages of the section

| Page | What it shows |
|---|---|
| `kontes/index.html` (*Jadwal*) | The contest that matters now with a clock, coming contests, practice, the last three finished ones |
| `kontes/lalu.html` (*Sebelumnya*) | All finished contests; filter by level and year, search by name; members see their score and rank |
| `kontes/peringkat.html` (*Peringkat*) | The season table of a year, for members |
| `kontes/saya.html` (*Kontesku*) | A member's own contests: average, best rank, medals, scores over time, certificates |
| a contest page | Before and during: rules, schedule, signing up. After the results: tabs for own result, problems with solutions, scoreboard, statistics and information. `#papan` and `#statistik` can be shared as links |

*Peringkat* and *Kontesku* are only built with the server on.

**Season points.** Every official contest of the site gives `100 x score / highest possible score`, never
below 0, one decimal. The points of one calendar year (WIB) are added up. Contests of other organizers,
disqualified participants and archived contests do not count, so *Arsipkan* also takes the points of
that contest out of the table. The first 100 members are shown, and everyone always sees their own row.

**Level** (`jenjang`: SD, SMP, SMA or empty) is a filter for the lists. It does not stop anyone from
joining; a contest without a level shows up under every level.

**Doing a contest again.** After the results a contest can be done once more as practice, with the same
time limit. The answers stay in the browser, the score is compared with the real participants, and the
scoreboard and the season do not change.

**Tools in the room.** Scratch paper per problem, larger text, hiding the clock and full screen come from
`alat-ujian.js` and are the same in `simulasi/`; the quizzes of a class have them without scratch paper. Scratches stay on the device
and are not handed in. *Periksa perangkatmu* on a contest page (`kontes-siap.js`) tests storage, login,
connection and the clock of the device before the start.

After a change of `supabase/skema.sql` run it again in the Supabase SQL Editor. Until then the season
table says that it is being prepared, and the button for doing a contest again stays hidden.

## The usual way: make it on the site

A site manager opens *Kelola*, then *Kelola kontes* (`kelola-kontes.html`). Nothing goes through
GitHub, so the problems of a coming contest stay secret although the repository is public.

1. **Buat kontes** is a form in six steps: information, schedule (WIB), Part A (short answers), Part B
   (essays), marking and medals, review. Problems are typed in LaTeX with a preview, or a
   whole `.tex` file is read with *Impor dari TeX*. Pictures are TikZ or Asymptote (docs/import-tex.md). Under each answer the page shows how it was understood. What is typed stays in the
   browser until it is saved, also after closing the page. *Duplikat* starts from an older contest.
2. **Simpan draf** keeps it for managers only. **Terbitkan** puts it in the list of contests at once,
   without a deploy. The problems stay closed until a participant starts.
3. **Korektor** (optional): give members, by the email of their account, all essays or some problems.
4. **During the contest** the dashboard refreshes every 15 seconds: who has started, who is connected,
   answers per problem. From here a manager sends announcements, answers questions, gives one person or
   everyone more time, opens a room again after a wrong click, or disqualifies someone with a reason.
5. Participants photograph their essays and send them from the contest room, or during the extra
   minutes after handing in (default 10). At most 6 photos for a problem, made small in the browser.
6. **Koreksi uraian**: one sheet after another, without names. Keys 0 to 7 give the mark, Enter saves
   and opens the next sheet.
7. **Jawaban** lists the answers that were given to each short-answer problem. *Terima* accepts one more
   answer as correct; all scores follow.
8. **Hasil**: set the medal limits with a preview of the number of medals, then **Umumkan hasil**. Score,
   solutions, scoreboard and certificates appear at the results time, or at once when that has passed. A
   contest without essays needs no announcement. *Unduh nilai (CSV)* opens in Excel or Google Sheets.

After someone has started, texts, answers, marks and times can be corrected, but problems cannot be
added or removed. Photos are in the database (350 MB together, of the 500 MB of the free plan).
*Hapus foto* on an old contest makes room; the marks stay. *Arsipkan* hides a contest from the public
lists and the season table, *Hapus* removes it with all its results and asks for its name first.
Corrected times also reach those who are working, except whoever got extra time. The results never come out
before the last deadline (and the minutes for photos): extra time moves the results time back by itself. Once
the results are out nobody can get extra time, because the answers can be read then.

### Correctors

A corrector opens `koreksi.html` (there is a button on their account page) and sees, for each contest, a
status: *Menunggu* (the contest is still open), *Belum mulai*, *Sedang mengoreksi*, *Selesai*. They see only
the sheets of their problems, as "Peserta 1, 2, ...", never names, short answers or manager pages. They
cannot take part in that contest, and cannot change marks after the results are announced. Two people
marking at the same time get different sheets. The database checks all of this, not only the page.

### Certificates

With *Sertifikat* on in the form, every participant who handed in gets one after the results: name, school,
contest, medal or participation, score, rank, dates and a code. `sertifikat.html?kode=...` makes the PDF in
the browser, and anyone can check a code or the QR on that page. It reads the current results, so a
corrected mark also corrects the certificate, and someone disqualified has none.

Step "Pengawasan" of the form decides how strictly participants are watched: docs/jaga-ujian.md.

## Practice and official contests

| | `latihan` | `resmi` with the server on ([`server.md`](server.md)) |
|---|---|---|
| Timed room, answers saved while typing, automatic hand-in | yes | yes, by the server's clock |
| Where the answers are | the participant's browser | the database; any device continues the same attempt |
| Problems and key | in the page | never in a page; the server gives problems after the participant starts, the key after `hasil` |
| Score, medals | computed in the browser | computed by the server |
| Scoreboard | typed in (`papan`) | automatic after `hasil`, for logged-in members |
| Who can join | everyone, or accounts (`perlu_akun`) | every member; signing up is automatic |

Without a server, `jenis: resmi` still works in the older way: answers stay in the browser and the
problems are published by the first deploy after `mulai`.
Essays can be sent and marked in every `resmi` contest with the server on.

## Adding a contest as a file

For practice contests, and for official ones once the repository is private.

Create `content/kontes/<name>.yml` (small letters, digits, hyphens). The next deploy publishes it.

```yaml
nama: "Kontes Bulanan Januari 2027"
deskripsi: One line under the title.
jenis: resmi                          # latihan or resmi, see below
jenjang: SMA                          # optional: SD, SMP or SMA
mulai: "2027-01-10T09:00+07:00"       # the time zone is required
selesai: "2027-01-10T21:00+07:00"
hasil: "2027-01-12T09:00+07:00"       # optional, default: selesai
durasi: 120                           # minutes per participant; leave out for no personal timer
perlu_akun: true                      # optional: only for logged-in accounts
aturan: [An extra rule., Another one.]
medali: { emas: 18, perak: 14, perunggu: 10 }   # lowest score of each medal
soal:
  - isi: Tentukan nilai $1 + 1$.
    jawaban: "2"
    nilai: { benar: 4, salah: -1, kosong: 0 }   # default 1, 0, 0
    pembahasan: Jelas.
  - bank: osn-sma-2004-provinsi-3     # a published problem of the bank, by id
    jawaban: "12"                     # needed when the bank has no answer for it
  - jenis: uraian                     # essay: done on paper, not in the automatic score
    isi: Buktikan ...
    nilai: 7
papan:                                # typed in after the contest
  - { nama: Peserta A, sekolah: SMA 1, nilai: 18 }
```

A mistake in the file stops the build with the reason, also on pull requests (`npm run check`).
Answers are compared by value: `3/4`, `0.75` and `\frac34` are the same.

### What is published when (contests without the server)

Everything on a static page can be read by anyone who opens its source. The build therefore leaves
out what must stay secret at that moment:

| Moment | `latihan` | `resmi` |
|---|---|---|
| before `mulai` | no problems | no problems |
| `mulai` to `hasil` | everything | problems only |
| after `hasil` | everything | key, solutions, scoreboard |

This depends on a deploy **after** each moment. The daily problem starts one at about 09:00 WIB every
day (GitHub can start it late), which is enough for a practice contest. When the exact time matters,
run *Build and deploy* by hand on GitHub (Actions) right after `mulai` and `hasil`. Pages that are already open look for the new version every minute.

Limits that remain:

- **The repository is public, so the contest file is too.** Until it is private, do not commit the
  problems or answers of an official contest before the contest.
- Someone can read the problems of a running contest in the page source without starting the timer.
- The attempt is kept in the participant's browser. Another device does not see it, and a skilled
  participant can change the clock or the saved answers.

## Code

| File | Role |
|---|---|
| `src/assets/js/kelola-kontes.js` | The manager's page: list, dashboard (`?k=`), form (`?baru`, `?ubah=`). |
| `src/assets/js/koreksi.js` | The corrector's page. |
| `src/assets/js/kontes-alat.js` | Shared by both: dialogs, notices, CSV, and the marking desk. |
| `src/assets/js/sertifikat.js` | Certificate: check, preview, PDF. |
| `src/assets/js/aman.js` | Cleans the HTML of problems, which other people may have written. |
| `kontes/ikut/` (`ikutPage`) | One page and one room for all contests made on the site, `?k=<slug>`. |
| `scripts/lib/kontes.js` | Rules: status, deadline, scoring, ranking, medals. Shared by build and browser. |
| `scripts/lib/kontes-muat.js` | Reads and checks the contest files, decides what may be published. |
| `scripts/lib/kontes-templates.js` | The pages. A `data-*` hook here must not be one of `anggota.js`, `app.js` or `kelas.js`, which run on every page (a test checks this). |
| `src/assets/js/kontes.js` | A contest page and the room. All participant data goes through `Simpanan`. |
| `src/assets/js/alat-ujian.js` | `PBUjian`: exam tools, shared with `simulasi/` and the quizzes of a class. |
| `src/assets/js/kontes-siap.js` | The check of the device before a contest. |
| `src/assets/js/kontes-hasil.js` | After the results: tabs, scoreboard, statistics. |
| `src/assets/js/kontes-daftar.js` | *Jadwal* and *Sebelumnya*. |
| `src/assets/js/kontes-saya.js` | *Peringkat* and *Kontesku*. |
| `scripts/test/kontes.test.js` | Tests. |

## The server version

`src/assets/js/kontes.js` has two stores with the same methods: `Lokal` (this browser) and `Jauh` (the
database functions `kontes_saya`, `kontes_mulai`, `kontes_soal`, `kontes_simpan`, `kontes_kumpul`,
`kontes_hasil` in `supabase/skema.sql`).

- The deploy sends every official contest to the database (`npm run sinkron`). A corrected answer key
  changes all scores at the next deploy. A contest whose file is deleted stays in the database. Do not
  change the order or number of the problems once participants have started.
- `kontes_mulai` fixes the deadline once, from the server's clock. `kontes_simpan` refuses answers after
  it, with 5 seconds for an answer that was already on its way.
- `kontes_denyut` runs every 30 seconds in the room: it brings announcements, answers to questions and
  a changed deadline, and tells the dashboard who is connected.
- Who may do what is decided by `situs.boleh_kelola(slug)`, `situs.boleh_buat_kontes()` and
  `situs.boleh_periksa(slug, no)` in `supabase/skema.sql`.
- Answers that could not be sent are kept in the browser and sent again when the connection is back.
- The browser sends each answer with its exact form (`answers.js`), which the server compares with the key.
  A false form can only cost its sender points.

## What was learned from KTOM

Two source archives were read as a reference: the site in production (Ruby on Rails, PostgreSQL,
**GPL-3.0**) and the start of its successor (Rails, **AGPL-3.0**; so far only its layout and static
pages). Code from them would put those licences on this site, so **nothing was copied**: no code, text,
logo or styling. Only the way a contest is organized was used:

| KTOM | Here |
|---|---|
| Contest with start, end, result and feedback time | `mulai`, `selesai`, `hasil`; no feedback form yet |
| Optional personal timer, set when the participant joins | `durasi` |
| Rules must be accepted before the problems appear | the start button on the contest page |
| Part A short answers with weights for right, wrong, empty | `isian` with `nilai` |
| Part B essays: scanned pages, two or more graders, final mark | photos, one mark by a manager, a note |
| Gold, silver and bronze by score cutoffs; ties share a rank | `medali`, same ranking |
| Results hidden until the organizers release them | `hasil`, and *Umumkan hasil* when there are essays |
| Results table by part and by province, PDF, certificates by email | scoreboard by part, own province, CSV; no PDF or certificates yet |
| Roles: organizer, problem admin, marking manager, grader | one role, site manager |
| Login by username or email, lock after repeated failures, return to the requested page | login by email with the server, return to the requested page; limits on repeated attempts are Supabase's |
| One layout for every page: fixed bar on top, same footer | `layout()` in `scripts/lib/templates.js` |
