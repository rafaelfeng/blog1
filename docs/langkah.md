# Langkah demi Langkah

The 12-week plans in `rencana/` as guided sessions, and the feature for premium members. A session
shows one thing at a time: the key idea of the week, six problems, then a summary. The answer is checked on
the page, and the steps of a problem open one by one, each with the reason for it.

## Who gets in

| Weeks | Open to |
| --- | --- |
| Week 1 of SD, SMP and SMA | everyone, visitors too (within the time limit for visitors) |
| Weeks 2 to 12 | pupils of a class that is not over, members of any book, tutors and managers |

`site.yml` decides:

```yaml
langkah:
  nama: Langkah demi Langkah   # name on the pages
  gratis: 1                    # number of free weeks per level
  untuk: [kelas, buku]         # remove one to close that way in
```

`nama` and `gratis` count from the next publish. `untuk` is sent to the server with the publish.

## Set up once

Run all of `supabase/langkah.sql` in the SQL Editor, after `skema.sql` and `kursus.sql`. It adds two functions
and no tables, and can be run again. Until then week 1 works and the other weeks say that they are being
prepared.

Check: a visitor's `POST /rest/v1/rpc/langkah_akses` answers `42501` when it has been run, `PGRST202` when not.

`supabase/uji-langkah.sql` tests it. Run that only on an empty local database, never on the live server.

## Writing steps

The problems of each week are in `content/bank/rencana.yml`. Their steps are in `content/bank/langkah.yml`:

```yaml
osn-p-sd-2015-provinsi-35:
  jawab: '29'
  langkah:
    - ['What to do.', 'Why this is the right move.']
```

`jawab` is optional and replaces the answer key of the bank for the check in a session. A problem without steps still
works: it says so and offers the solution of the bank where there is one. Weeks 1 to 4 of each level have steps
(72 of 216 problems); weeks 5 to 12 have none yet. The pages count this themselves.

## How it is locked

Every week is a file in `rencana/isi/`. The locked ones are encrypted (AES-GCM) with a key that is derived from the
main key, in `scripts/lib/langkah.js` and in the database alike. The database gives it only to those who may.

Limits: week titles and problem ids are public, because the dashboard needs them and the problems are in the open bank.
Someone who once had the key can keep it, as with the book. When a class or membership ends, the pages close the weeks
at the next check with the server.
