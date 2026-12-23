# Discussion, forum, error reports and email reminders

| | Where | Who |
|---|---|---|
| Forum with two panes: topics on the left, the open topic on the right. New topics, tags, search, bookmarks, unread marks | `forum/index.html` (*Diskusi* in the menu) | members |
| The topic of one problem of the bank, the same posts as in the forum | under the problem, and in the forum | members |
| Pin, lock, hide or delete a topic | forum, *Kelola topik* above the open topic | managers |
| *Laporkan kesalahan*: a mistake in a problem, answer, solution, picture, translation or source | problem page | members |
| Queue of error reports and reported comments, all comments, blocked members | `kelola-diskusi.html` (from *Kelola situs*) | managers |
| Email reminders for the daily problem and for contests, off until a member switches them on | *Akun* → Pengaturan | members |

## Setup

### 1. Discussion and reports (2 minutes)

In the Supabase **SQL Editor** paste all of [`supabase/diskusi.sql`](../supabase/diskusi.sql) and press
**Run**. It needs `supabase/skema.sql` to have been run before. Running either of them again is safe, in
any order. Then do the same with [`supabase/forum.sql`](../supabase/forum.sql), which turns the discussion into
the forum. It only adds to the other two, keeps the comments that are there, and can be run again too. Until
both are done, the discussion stays hidden from members.

The forum knows the titles and tags of the problems from the database. Every deploy sends them
(`bank_soal` in `scripts/lib/server.js`), so a new problem can be discussed after the deploy that publishes it.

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

## How the forum works

- Every problem of the bank has one topic. It appears in the list with the first post, takes its title and
  tags (level, field, contest, topic) from the bank, and shows the problem above the posts. Members start other
  topics with *Topik baru*, with up to five tags of their own.
- Posts are numbered #1, #2, … within a topic. A number is never given twice, so a quote or a link to a post
  stays right after another post is deleted.
- **Writing:** formulas between `$` signs (or `$$` for a line of their own), with a preview. The buttons put in
  common formulas, and *Rumus* opens a field to write one without code. `[petunjuk]…[/petunjuk]` and
  `[solusi]…[/solusi]` stay closed until the reader opens them. Lines that start with `> ` are a quote.
- The avatar is drawn from a number that belongs to the account. Members upload no pictures.
- An edited post shows how often and when, with the reason if the writer gave one.
- When the first post of a member's topic is hidden, the whole topic is. A topic disappears when all its
  posts are deleted.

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
- Limits: 8 posts in 10 minutes and 60 a day, 5 new topics a day, 20 reports a day.
- Three reports by different members hide a comment until a manager looks at it. After *Biarkan* or
  *Tampilkan*, new reports no longer hide it.
- *Sembunyikan* can be undone. *Hapus* removes the text for good; its replies stay.
- A blocked member can still use the site, read, and report mistakes in problems, but not write in the discussion.
- When an account is deleted, the text of its comments goes too.
- Someone who reported a mistake sees the status and the manager's answer above the discussion of that problem.

The discussion is only under problems of the bank, not of the paid book.

Files: `supabase/diskusi.sql`, `supabase/forum.sql`, `scripts/lib/diskusi-templates.js`, `forum-templates.js`;
in `src/assets/js/`: `tulisan.js` (text of members, shared parts), `utas.js` (open topic and editor), `forum.js`,
`diskusi.js` (problem page), `kelola-diskusi.js`, `pengingat.js`; `src/assets/css/diskusi.css`, `forum.css`;
`scripts/pengingat.js`, `scripts/lib/surel.js`. Tests: `scripts/test/pengingat.test.js`, `forum.test.js`.
