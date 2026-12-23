# Discussion, error reports and email reminders

| | Where | Who |
|---|---|---|
| Discussion under every problem of the bank: comments, replies, likes, formulas between `$` signs, spoiler mark for solutions | problem page | members |
| *Laporkan kesalahan*: a mistake in a problem, answer, solution, picture, translation or source | problem page | members |
| Queue of error reports and reported comments, all comments, blocked members | `kelola-diskusi.html` (from *Kelola situs*) | managers |
| Email reminders for the daily problem and for contests, off until a member switches them on | *Akun* → Pengaturan | members |

## Setup

### 1. Discussion and reports (2 minutes)

In the Supabase **SQL Editor** paste all of [`supabase/diskusi.sql`](../supabase/diskusi.sql) and press
**Run**. It needs `supabase/skema.sql` to have been run before. Running either of them again is safe, in
any order. Until this is done, the discussion stays hidden from members.

### 2. Email reminders (about 15 minutes)

One free [Brevo](https://www.brevo.com) account sends both these reminders and the emails that confirm a new
account. Its free plan sends 300 emails a day.

1. Make the Brevo account and finish its profile. Under **Senders, domains, IPs → Senders** add the address
   that emails should come from, and confirm it with the code that Brevo sends there.
2. Under **SMTP & API → API keys** make a key. On GitHub: repository **Settings → Secrets and variables →
   Actions → Secrets → New repository secret**, name `BREVO_API_KEY`. Never put it in a file or a chat.
3. Next to it, on the tab **Variables**, add the variable `SUREL_PENGIRIM` with the address from step 1.
   The reminders stay off while it is missing.
4. In Brevo under **Settings → Security → Authorized IPs**, keep blocking **deactivated for API keys**.
   GitHub sends from a different address each time, so with blocking on the reminders would be refused.
5. On GitHub: **Actions → Email reminders → Run workflow**. A green run with "No reminders are due" means the
   database answers. Brevo is only contacted once there is an email to send.
6. In `site.yml` under `server` set `pengingat: true`. The account page now offers the reminders. Switch
   them on for your own account and check that the next daily problem arrives.

**Without a domain of your own**, Brevo replaces a Gmail sender by an address of its own
(`…@….t-sender-sib.com`), and more emails end up in spam. With a domain, authenticate it in Brevo under
*Domains* and use an address of that domain in `SUREL_PENGIRIM`.

## How the reminders work

- `.github/workflows/pengingat.yml` runs every hour at minute 40 and starts `scripts/pengingat.js`. GitHub
  may start it late.
- **Daily problem:** once a day after the new problem is online, between 6:00 and 21:00 WIB. On the day a new
  weekly problem starts, it is in the same email.
- **Contests:** every published contest of the site, a day before the start and again in the last two hours.
  A contest of an outside organizer only goes to members who signed up for it.
- `surel_antrian` in the database decides who gets what and writes down every email, so nobody gets one twice.
  Only confirmed email addresses are used. An email that failed is tried three times.
- At most 180 reminders go out in 24 hours, so that at least 120 of the 300 remain for confirming accounts and
  passwords. Contests go first; when more members than that want the daily problem, those who waited longest
  get it. With a paid plan, raise `SUREL_MAKS` in the workflow.
- Every email has a link to `berhenti.html`, which works without login. Opening it changes nothing until the
  button is pressed, because mail programs open links by themselves.
- While the repository is private, each run counts as one minute: about 720 a month.

## Rules of the discussion

- Names appear as "Budi W.", because many members are children. Managers see the full name and email.
- Limits: 8 comments in 10 minutes and 60 a day, 20 reports a day.
- Three reports by different members hide a comment until a manager looks at it. After *Biarkan* or
  *Tampilkan*, new reports no longer hide it.
- *Sembunyikan* can be undone. *Hapus* removes the text for good; its replies stay.
- A blocked member can still use the site, read, and report mistakes in problems, but not write in the discussion.
- When an account is deleted, the text of its comments goes too.
- Someone who reported a mistake sees the status and the manager's answer above the discussion of that problem.

The discussion is only under problems of the bank, not of the paid book.

Files: `supabase/diskusi.sql`, `scripts/lib/diskusi-templates.js`, `src/assets/js/diskusi.js`,
`kelola-diskusi.js`, `pengingat.js`, `src/assets/css/diskusi.css`, `scripts/pengingat.js`,
`scripts/lib/surel.js`. Tests: `scripts/test/pengingat.test.js`.
