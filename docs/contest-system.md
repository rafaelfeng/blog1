# Online contests

`/kontes/` lists the contests, each contest has its own page, and participants work in a timed
contest room. This file explains how to add a contest and how both kinds work.

## The usual way: make it on the site

A site manager opens *Kelola*, then *Kelola kontes* (`kelola-kontes.html`). Nothing goes through
GitHub, so the problems of a coming contest stay secret although the repository is public.

1. **Buat kontes**: name, times (WIB), working time, Part A (short answers) and Part B (essays), typed
   in LaTeX with a preview. Many problems can be pasted at once (`\item` or `\begin{problem}`, with
   lines `Jawaban: ...` and `Pembahasan: ...`). Pictures only as TikZ.
2. **Simpan draf** keeps it for managers only. **Terbitkan** puts it in the list of contests at once,
   without a deploy. The problems stay closed until a participant starts.
3. Participants photograph their essays and send them from the contest room, or during the extra
   minutes after handing in (default 10). At most 6 photos for a problem, made small in the browser.
4. **Nilai uraian**: one sheet after another, without names, with a mark and an optional note.
5. **Umumkan hasil**: score, solutions and scoreboard appear at the results time, or at once when that
   has passed. A contest without essays needs no announcement.

After someone has started, texts, answers, marks and times can be corrected, but problems cannot be
added or removed. Photos are in the database (350 MB together, of the 500 MB of the free plan).
*Hapus foto* on an old contest makes room; the marks stay.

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
| `src/assets/js/kelola-kontes.js` | The manager's page: form, marking, announcing. |
| `kontes/ikut/` (`ikutPage`) | One page and one room for all contests made on the site, `?k=<slug>`. |
| `scripts/lib/kontes.js` | Rules: status, deadline, scoring, ranking, medals. Shared by build and browser. |
| `scripts/lib/kontes-muat.js` | Reads and checks the contest files, decides what may be published. |
| `scripts/lib/kontes-templates.js` | The three pages. |
| `src/assets/js/kontes.js` | Behaviour. All participant data goes through `Simpanan`. |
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
