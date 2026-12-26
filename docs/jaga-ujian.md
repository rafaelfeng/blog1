# Protection of contests, quizzes and simulations

The organizer of a contest and the tutor of a quiz decide how strictly people are watched while they
work. Everything is off until somebody turns it on. The simulation page has the same rules for
practice; there nobody but the pupil sees the count.

## Where it is set

| What | Where | Report |
| --- | --- | --- |
| Contest | `kelola-kontes.html`, step "Pengawasan" of the form | tab "Pengawasan" of the dashboard |
| Quiz or simulation of a class | `kursus/susun.html`, box "Pengawasan" | `kursus/periksa.html`, tab "Pengawasan" |
| Own simulation | `simulasi/`, "Pakai pengawasan seperti kontes" | the result of the simulation |

Ready levels: Tanpa pengawasan, Ringan (leaving is noted, no copying), Ketat (everything, handed in at
the third time). "Atur sendiri" shows every rule. Participants read the rules before they start.

## The rules

| Name | What happens | Decided by |
| --- | --- | --- |
| `pindah` | Another tab, another app or a closed room for more than 3 seconds is counted. Taking a photo of an answer (up to 3 minutes) is noted but not counted. A closed room counts after 20 seconds. | browser reports, server counts |
| `penuh` | The problems are covered without full screen. Devices without it (iPhone) go on, with a note. | browser |
| `batas` | At this count the answers are handed in. | server |
| `salin` | No copying, pasting, right click, dragging, printing. Moving text within one's own answers works. | browser |
| `acakSoal`, `acakOpsi` | Another order for everyone, always the same for one person. Answers are stored with the original numbers and letters, so marking does not change. Choices that speak about each other ("semua benar") stay. Fixed once somebody has started. | browser |
| `perangkat` | Answers of a second login are refused until the person takes the room over there. | server |
| `tanda` | The name lies faintly over the problems. | browser |

The deadline was already the server's (contest-system.md, kursus.md).

## What it cannot do

It makes cheating harder and easier to see. It cannot see a second phone, a person next to the desk or
a photo of the screen. Somebody who knows how can hold back what the browser reports, or read the
problems without the page; the count, the limit, the refusal of a second login and the deadline stay
with the server. A note is a hint and no proof: a phone call also takes people away. For a contest with
prizes use a proctor or a video call as well.

The report of a contest also lists pairs with the same rare wrong answers (at least 3 problems, each
wrong answer given by at most 4 people). That can be chance.

## Files

- `supabase/jaga-ujian.sql`: settings, notes, functions `ujian_*`. Run it after skema.sql and kursus.sql.
  Without it the pages work as before and the settings say that it is missing. Test: `uji-jaga-ujian.sql`.
- `src/assets/js/jaga-ujian.js`: rules in words, order, what happens in the room.
- `src/assets/js/jaga-atur.js`: settings and report.
- `src/assets/css/ruang-ujian.css`: the look of the room, for contest and quiz.

The settings of a contest are part of its form (`naskah.jaga`); a trigger keeps the clean copy in
`situs.kontes.jaga`. Those of a quiz are saved with `ujian_atur` and go along when a quiz is copied.
"Maafkan" and "Izinkan lanjut" in the report set the count to zero and open an attempt that the limit
had handed in, if there is time left.
