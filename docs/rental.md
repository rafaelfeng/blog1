# Renting the site to other organizers

A school, club or committee asks for a space, you approve it with one button, and they run their own
contests here under their own name, logo and color. Payment is arranged by WhatsApp; there is no
payment gateway.

| Page | For | What |
|---|---|---|
| `sewa.html` | everyone | What they get, the plans, the request form (needs a free account) |
| `kelola-sewa.html` | you | Requests with **Setujui** and **Tolak**, every space with its limits and use |
| `penyelenggara.html` | the organizer | Their space: use of the plan, contests, look, team |
| `sewa-kontes.html` | the organizer | The same contest manager as yours, for their space only |
| `kontes/oleh/?o=<address>` | everyone | The organizer's public page with their contests |

## Switching it on

1. Run all of `supabase/skema.sql` in the Supabase SQL Editor ([server.md](server.md), step A2).
2. Set the prices and limits of the plans in `site.yml` under `sewa`. `harga: 0` shows "Tanya harga".
   The deploy sends the plans to the database. `sewa: { aktif: false }` hides all these pages.

## Daily use

- **A request.** *Kelola* → *Lihat penyewa*. Check the payment, press **Setujui**. The space opens at
  once with the limits of its plan, counted from that moment.
- **Renewal.** *Atur* → choose a plan → **Mulai masa sewa baru**. The new period is added after the
  running one, and the count of contests starts at zero.
- **Special terms.** *Atur* also changes the limits and the last day of one space, its name, and
  whether its contests are in the site's own list (normally they are only on the organizer's page).
- **Stopping.** **Hentikan** closes the space for its team, hides its page and lets nobody start.
  Participants who are working can finish, and nothing is deleted.

## Limits

Enforced by the database, whatever page or program sends the request:

- contests made in one period (one that nobody started gives its place back when it is deleted);
- participants of one contest, counting those who signed up before the start;
- room for photos of essay answers. All organizers and you share the 350 MB of the free Supabase
  plan. For several organizers with essays at the same time, take the Pro plan;
- no new contest after the last day, and no contest that ends after it. Marking and announcing the
  results stay possible.

## Walls between organizers

- `situs.kontes.lembaga` says whose contest it is. Every function for managers asks
  `situs.boleh_kelola(contest)`, which is true for a site manager, or for the team of the space that
  the contest belongs to. All tables have row-level security without any policy, so the browser cannot
  read one directly; the functions are the only way in.
- Correctors are added per contest and see only that contest.
- An organizer sees name, school and province of the participants of their own contests. **Email and
  WhatsApp are left out**, because participants gave those to this site. Only site managers get them.
- The name on certificates and contest pages comes from the space, not from the form of a contest.
  Only a site manager can change it after the approval.
- Problems are HTML that the organizer's browser sends, so `src/assets/js/aman.js` removes everything
  that could run or load something before a page shows it. **Every new page that shows a contest
  problem must use `PBAman.isi(element, html)` and never `innerHTML`.**

`supabase/uji-sewa.sql` tests all of this on an empty local Postgres (how: at the top of the file).

## Code

`scripts/lib/sewa-templates.js` (pages, plans), `src/assets/js/sewa.js` (behaviour), `sewa-rpc.js` (points
the contest manager at one space), `merek.js` (look on contest pages), `src/assets/css/sewa.css`, and the
section "organizers who rent the site" in `supabase/skema.sql`.
