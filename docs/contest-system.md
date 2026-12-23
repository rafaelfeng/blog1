# Online contests

`/kontes/` lists the contests, each contest has its own page, and participants work in a timed
contest room. This file explains how to add a contest, what is safe on the static site, and what
needs a server.

## What works today, without a server

| | Now |
|---|---|
| Contest list (running, upcoming, finished) and contest page with rules | yes |
| Timed room: personal timer, answers saved while typing, automatic hand-in | yes |
| Automatic score, medals, solutions | yes, computed in the participant's browser |
| Login required for a contest (`perlu_akun`) | yes, with the existing accounts |
| Scoreboard | yes, from a list that the organizer types in (`papan`) |
| **Collecting answers from all participants** | **no** |
| **Live or automatic scoreboard** | **no** |
| Participants registering themselves, password reset by email | no |
| Uploading photos of essay solutions, marking by graders | no |
| A clock and answer key that a participant cannot tamper with | no |

So the site is ready for **practice contests**. An official contest with ranks or prizes needs the
server described below.

## Adding a contest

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

### What is published when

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
| `scripts/lib/kontes.js` | Rules: status, deadline, scoring, ranking, medals. Shared by build and browser. |
| `scripts/lib/kontes-muat.js` | Reads and checks the contest files, decides what may be published. |
| `scripts/lib/kontes-templates.js` | The three pages. |
| `src/assets/js/kontes.js` | Behaviour. All participant data goes through `Simpanan`. |
| `scripts/test/kontes.test.js` | Tests. |

## The server version

`Simpanan` in `src/assets/js/kontes.js` is the only part that knows where attempts live. A server
version offers the same promises and the pages stay as they are:

| Method | Server does |
|---|---|
| `ambil(k)` | Returns the caller's attempt, or null. |
| `mulai(k)` | Checks the time, creates the attempt once, sets `batas` from the server clock. |
| `simpan(k, jawab)` | Refuses after `batas` or after hand-in; otherwise stores the answers. |
| `kumpul(k)` | Sets the hand-in time once. |

Then add: problems fetched only by someone with a started attempt, scoring on the server, and a
scoreboard query. Practice contests can keep using the browser version.

### Data model

This is a design, not yet built or tested.

| Table | Main columns | Who may read and write |
|---|---|---|
| `peserta` | user id, username, name, school, province, grade | own row; others see username, school, province |
| `kontes` | slug, name, kind, start, end, results time, duration, medal cutoffs, results released | everyone reads; organizers write |
| `soal` | contest, number, kind, statement, weights | after own attempt has started, or after the end |
| `kunci` | problem, answer, solution, marking scheme | organizers; everyone once results are released |
| `ikut` | participant + contest (unique), started, deadline, handed in | own row; written only by server functions |
| `jawaban` | attempt + problem (unique), answer, time | own rows; written only by server functions |
| `berkas` | attempt + problem, page number, file | own files until the deadline; graders of that problem |
| `koreksi` | answer or file set, grader, mark, comment | that grader and organizers |
| `peran` | user, role (organizer, grader of problem X) | organizers |

The two rules that matter most: the answer key is a separate table that participants can never read
during a contest, and time is always checked with the server's clock.

### Choice of server

Recommended: keep this site where it is and add **Supabase** (Postgres database, login by email,
file storage, called from the browser). It gives the missing parts without a machine to maintain, and
nothing already built has to move. The alternative is one application for everything (for example
Next.js or Rails on a hosting plan): more freedom, but the whole site has to be rebuilt and hosted.

Existing book accounts (`content/akun/`) are separate from contest accounts at first: they unlock
encrypted book content and are made by hand, while contest participants register themselves.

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
| Part B essays: scanned pages, two or more graders, final mark | needs the server (`berkas`, `koreksi`) |
| Gold, silver and bronze by score cutoffs; ties share a rank | `medali`, same ranking |
| Results hidden until the organizers release them | `hasil` |
| Results table by province, PDF, certificates by email | needs the server |
| Roles: organizer, problem admin, marking manager, grader | `peran` |
| Login by username or email, lock after repeated failures, return to the requested page | return to the page works; the rest needs the server |
| One layout for every page: fixed bar on top, same footer | `layout()` in `scripts/lib/templates.js` |
