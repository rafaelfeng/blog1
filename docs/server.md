# Members, official contests and hosting: setup

The pages stay static. A free Supabase project adds accounts, book membership and official
contests; Cloudflare Pages can serve the pages. **Until `server.url` in `site.yml` is filled in,
nothing changes for visitors**, so this can be merged first and switched on later.

| | Visitor | Member (free) | Book member |
|---|---|---|---|
| Lists of contests, daily problem | yes | yes | yes |
| Problems of the bank ([`bot.md`](bot.md)) | 20 a day, 10 minutes | 300 a day | 300 a day |
| Solutions of the bank | no | yes | yes |
| Official contests | no | yes | yes |
| Book | sample chapter | sample chapter | Kelas 2, or Kelas 1 with solutions |

## A. Supabase (about 15 minutes)

1. Make an account and a new project at <https://supabase.com/dashboard>. Region: Singapore. Plan: Free.
2. **SQL Editor** → New query: paste all of [`supabase/skema.sql`](../supabase/skema.sql) → **Run**.
   After a later change to that file, run it again; it never deletes data.
3. **Authentication → Sign In / Providers → Email**: set the minimum password length to 8. Leave
   **Confirm email** off until part D is done: Supabase's own mail service sends only 2 emails an hour,
   and only to your own team, so with it on and no mail service nobody could sign up.
4. **Authentication → URL Configuration**: Site URL = the address of the site; Redirect URLs = the
   same address followed by `/**`.
5. **Settings → API Keys** has two keys:
   - *publishable* (`sb_publishable_…`) goes into `site.yml`, with the project address:
     ```yaml
     server:
       url: "https://xxxx.supabase.co"
       kunci: "sb_publishable_..."
     ```
   - *secret* (`sb_secret_…`) goes **only** into GitHub: repository Settings → Secrets and variables →
     Actions → New repository secret, name `SUPABASE_SECRET_KEY`. Never put it in a file or a chat.
     Add this secret **before** changing `site.yml`.
6. When the deploy is done, sign up on the site with your own email. Then in the SQL Editor run
   `select situs.jadikan_pengelola('your@email');`. The page *Akun* now has a button to the
   manager's page (`kelola.html`).

   The pages for managers (`kelola*.html`) stay closed for everyone else (`scripts/lib/gerbang.js`):
   visitors go to the login, other accounts see only that the page is for managers. A new page of
   this kind needs `pengelola: true` in its `layout({...})`, and each of its functions in the
   database begins with `perform situs.wajib_pengelola();`. To take the right away again:
   `delete from situs.pengelola where id = (select id from auth.users where email = 'their@email');`

The content keys now come from the database. The secrets `CONTENT_KEY` and `CONTENT_KEY_2` are no
longer used. `TEACHERS` and the older buyers keep working with their user names.

## B. Cloudflare Pages (about 10 minutes)

1. Make an account at <https://dash.cloudflare.com>. Copy the **Account ID** (Workers & Pages, right side).
2. My Profile → API Tokens → Create Token → Custom token: Account, *Cloudflare Pages*, *Edit*.
3. Add both as repository secrets on GitHub: `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
4. Run *Build and deploy*. The address is in the log (`https://bank-soal-olimpiade.pages.dev`, or a
   similar one if that name is taken; choose another name with the repository variable
   `CLOUDFLARE_PROJECT`).
5. Put the new address in Supabase (A4) and in `site.yml` as `url: https://…`, which the QR codes on
   printed sheets use. A domain of your own: Pages project → Custom domains.

GitHub Pages keeps publishing as well, so both can be compared. The free plan allows 20,000 files,
each up to 25 MiB; the deploy prints the count and warns from 18,000.

## C. Make the repository private

While it is public, anyone can read the solutions, the book source and the files of coming contests on
GitHub, whatever the site does. Do this **before** the first official contest. GitHub Pages from a
private repository needs GitHub Pro (part of the student benefits); Cloudflare Pages does not.

## D. Email: confirming new accounts and "forgot password"

The site asks Supabase whether **Confirm email** is on and changes by itself: with it off an account
works at once and the password page points to WhatsApp; with it on, a new member gets an email and the
account opens after the link or the code in it, and "Lupa kata sandi" sends a link. Nothing in
`site.yml` has to change. Do the steps in this order, so that signing up works all the time:

1. **A mail service.** [Brevo](https://www.brevo.com) is free for 300 emails a day and needs no card and
   no domain of your own. Make an account, add and verify the address that sends (Senders). Without a
   domain, Brevo puts an address of its own in place of a `gmail.com` sender. Then open *SMTP & API* and
   make an SMTP key.
2. **Supabase → Authentication → Emails → SMTP Settings**: enable custom SMTP.
   Sender email: the verified address; sender name: NexStep; host `smtp-relay.brevo.com`;
   port `587`; username: the SMTP login shown by Brevo; password: the SMTP key. The key belongs only
   here, never in a file or a chat.
3. **Authentication → Emails → Templates**: paste [`supabase/email/konfirmasi.html`](../supabase/email/konfirmasi.html)
   into *Confirm sign up* (subject: Aktifkan akunmu) and [`supabase/email/sandi.html`](../supabase/email/sandi.html)
   into *Reset password* (subject: Buat kata sandi baru). Supabase's own templates work too, but some mail
   programs open links to check them, which uses up a link of that kind before the member sees it.
4. **Authentication → URL Configuration**: Redirect URLs must contain the address of the site followed
   by `/**` (step A4), otherwise the links open the front page.
5. **Authentication → Sign In / Providers → Email**: turn **Confirm email** on.
6. Test: sign up in a private window with another address of yours. If no email comes, turn *Confirm
   email* off again (signing up works at once) and look at Authentication → Logs.

Supabase starts with 30 emails an hour for custom SMTP; Authentication → Rate Limits raises it, for
example on the day of a contest. **Existing accounts keep working**: Supabase marked them as confirmed
when they were made. Their addresses were never checked, though.

Discussion under problems, error reports and email reminders: [`diskusi.md`](diskusi.md).

## More than one book

Every folder in `content/` with a `book.yml` is a book with its own price, keys, orders and
memberships. With a second book, `buku.html` and `beli.html` become lists, each book gets
`buku-<folder>.html` and `beli-<folder>.html`, and the account page shows all of them. In `book.yml`:

```yaml
title: Kompilasi Modul OSN Matematika SMP
order: 2                       # place in the lists
cover: { title: ..., subtitle: ..., year: 2027 }
sampul: sampul.jpg             # cover picture, next to book.yml
harga: { 1: 200000, 2: 125000 }   # without it: the price in site.yml
gratis: [first-chapter]        # chapters open to everybody
jual: false                    # only for a book that is free as a whole
```

The database must have the version of `supabase/skema.sql` from this change or later (step A2);
otherwise the build stops with a message. The folder `osn-sma` stays the "first" book: accounts and
orders from before there were several books belong to it, so do not rename it. A buyer in
`content/akun/pembeli.yml` can get another book with `buku: <folder>`.

A manager of the site can open every book without a membership.

## Daily use

- **Book orders.** A member picks a class on `beli.html`; the order appears on the manager's page and
  they upload the transfer proof on `bayar.html` (WhatsApp still works). Check the transfer on
  `kelola-bayar.html` and press **Terima**: the book opens in their account. All kinds of payments and
  the database file they need (`supabase/bayar.sql`): [`pembayaran.md`](pembayaran.md). A membership can also get an end date there.
- **Contests.** Made on `kelola-kontes.html`, see [`contest-system.md`](contest-system.md). Or one file in `content/kontes/` with `jenis: resmi`, see
  [`contest-system.md`](contest-system.md). Start, end and results follow the database's clock; no
  deploy is needed at those moments. The scores can be downloaded as CSV on the manager's page.
- **Settings** in `site.yml`: `tamu_menit` (minutes for visitors, 0 = no limit), `kelas_anggota_baru`
  (what every new member gets of the book: 0, 2 or 1).

- **Other organizers.** Requests and limits of organizers who rent the site: [`rental.md`](rental.md).

## Courses

Classes, tutors, quizzes and reports need one more file in the SQL Editor, `supabase/kursus.sql`:
docs/kursus.md.

The console of the managers (on-time checks, logbook review, statistics) needs `supabase/konsol.sql` after it:
[konsol.md](konsol.md).

## Dashboard, training plans and bookmarks

`belajar.html` (days in a row, results per topic, next problems), `rencana/` (12-week plans) and
`simpanan.html` (bookmarks, notes, own print set) are for every member.

- **After an update of `supabase/skema.sql`** run the whole file again in the SQL Editor. It only adds
  what is missing. Until then these pages work, but keep everything on the member's device and say so;
  it is sent to the account once the functions `belajar_*` exist.
- **The plans** are in `content/bank/rencana.yml`: a theme, a hint and problem ids for each week. A
  problem that is deleted or not published is left out, with a warning during the build.
- **Langkah demi Langkah.** The plans are the premium feature of the site: week 1 is open to everyone,
  the others to pupils and book members. This needs `supabase/langkah.sql`, see [langkah.md](langkah.md).
- **Weak topics** come from the member's own answer under each problem (alone, with help, could not):
  at least 3 rated problems, less than 60% done alone. The rules are in
  `src/assets/js/belajar-hitung.js`.
- **Who sees it:** only the member. A manager's page does not show notes or results. (The owner of the
  database can read every table in the Supabase dashboard.)
- Logging out removes bookmarks and notes from the device once they are in the account.
- A change on one device shows on the others when they open one of these pages, and on other pages
  within 10 minutes.

## Limits to know about

- **The time limit for visitors is counted in their browser.** Clearing the browser data starts it
  again, and the statements are in the page source. Solutions and the book are really closed: they are
  encrypted, and only the database hands out the keys.
- Someone who had a key can still open files they saved. To replace a key: `update situs.kunci_isi set
  nilai = encode(sha256(gen_random_uuid()::text::bytea), 'base64') where nama = 'k3';` and deploy.
- **A free Supabase project pauses after 7 days with too little use.** The daily deploy makes a few
  requests and normal visitors do the rest, but this is not guaranteed. If login stops working, open
  the dashboard and press *Resume project*. Nothing is lost, and a deploy fails instead of
  publishing pages that nobody can open.
- The free plan has no backups. Download the scores after each contest. For a big contest, consider
  the Pro plan ($25) for that month.
- Essay problems are done on paper; uploading and marking them is not built yet.

## How it is protected

All tables are in the schema `situs`, which the Data API does not show. The browser can only call the
functions in `public` from `skema.sql`; each one checks the caller. The answer key is in its own table,
returned by one function, and only after the results time. Files: `supabase/skema.sql`,
`scripts/lib/server.js` and `scripts/sinkron.js` (deploy), `src/assets/js/server.js` (session and
calls), `src/assets/js/akun.js` (login, keys), `src/assets/js/anggota.js` (member pages, visitor
limit), `src/assets/js/kontes.js` (contest pages).

## One account per email

An email address belongs to one account, whatever the capitals. `skema.sql` also refuses another way to write the same
mailbox: at Gmail dots and `+words` (`rina.putri@gmail.com`, `rinaputri+2@gmail.com`), at Outlook, Hotmail, iCloud and Proton
`+words`. At other addresses every spelling counts as its own, because there they can be different people. The rule
is `situs.kunci_surel`; it is checked on sign-up and when an address changes.

Accounts from before the rule keep working. If one mailbox has more than one, *Pesanan dan anggota* lists them with what
each holds. Nothing is merged or deleted by itself.

The rule cannot tell whether an address belongs to the person who types it. For that, turn on *Confirm email* (part D).

## After login

`src/assets/js/tujuan.js` chooses the page after signing up, logging in, confirming the email and making
a new password, in this order:

1. The page they wanted: the one that was open when they pressed *Masuk* or *Daftar gratis*, also the front page. The link adds `?next=` with its full address (`PBAkun.sini()`), and
   login, sign-up, the email link and the password link keep it. Only addresses of this site count (`PBAkun.aman()`).
2. The page of the account: manager `konsol.html`; tutor `kursus/mengajar.html`; pupil, also while the enrolment
   waits, `belajar.html` (not the course area); parent `kursus/keluarga.html`; applicant `jadi-pengajar.html` (also for two weeks after
   a "no"); organizer `penyelenggara.html`; corrector `koreksi.html`; old account by user name `akun.html`.
3. A new member without any of these: `mulai.html`, with choices that fit what they filled in. Later logins:
   `belajar.html`, or `kursus/keluarga.html` for someone who signed up as a parent.

`mulai.html` sends everyone of step 2 on, so it can be used as a link to "my page". Logging out leads to the
front page. When a session has ended, private pages go to the login, which says so and leads back; open pages
show a note.
