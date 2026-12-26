# Bots

What the site does, in `scripts/lib/bot.js`:

- **`robots.txt`** refuses every bot except Google, Bing and the link previews of WhatsApp, Telegram,
  Facebook and X. Known AI bots and page collectors are named one by one as well.
- **A robots tag on every page.** Only the pages listed in `UMUM`, the book's front page and its free
  chapters may appear in a search engine. Everything else says `noindex`: accounts, manager's pages,
  course rooms, forum, contest rooms and rankings, print pages, paid chapters. A new page is closed
  until it is added to the list.
- **`bot: mesin_pencari`** in `site.yml`: `false` puts `noindex` on every page. Google and Bing are still
  let in by `robots.txt` then, because they must open a page to see that tag.

## What this does not do

Both are requests. Google, Bing and the large AI companies say that they follow them. A bot that ignores
them can still open every page that opens without an account. That is why the problems are encrypted, see below.

## robots.txt on github.io

Bots read `robots.txt` only at the root of an address. While the site is at
`rafaelfeng.github.io/blog1/`, its own copy is **not read**. Until it has a root address, put the same file in
the root: on the account `rafaelfeng` make a public repository named `rafaelfeng.github.io` and add the
built `robots.txt` to it. On Cloudflare Pages, or with a domain of its own, nothing extra is needed.
The robots tags work at every address.

## The problems are published encrypted

The pages hold titles, topics and sources of the problems, but not their text. Statement, translation, hints,
answer hash and solution are encrypted, every problem with keys of its own (`scripts/lib/soal-kunci.js`).
The browser (`src/assets/js/soal.js`) asks the database for the keys of the problems it shows. The function
`soal_buka` in `supabase/penjaga.sql` gives them, so many a day. The same holds for the practice contests in
`content/kontes/`, the simulations and the free weeks of Langkah demi Langkah. Official contests and the
quizzes of classes were never in the pages: the database gives them only to a member whose time has started.

So `wget`, `curl` or a copy of the whole site gets no problems. The exceptions are open on purpose: the daily and
weekly problem, and one example on `rencana/`. The search list has only the words of a problem in alphabetical order.

**Setup:** run all of `supabase/penjaga.sql` in the SQL Editor (after `skema.sql` and `kursus.sql`) **before** this
version is deployed. Without it the deploy stops with a message and the old site stays.
Test on an empty local database: `supabase/uji-penjaga.sql`.

| Limit in `site.yml`, `jatah` | | |
|---|---|---|
| `tamu` | 20 | different problems a day for a visitor, counted per internet connection; no solutions |
| `tamu_semua` | 4000 | all visitors together, in case somebody uses many connections |
| `anggota` | 300 | a member, a day |
| `anggota_bulan` | 3000 | a member, in 30 days |
| `pengajar` | 2000 | an active tutor, a day |

Managers have no limit. Opening the same problem again on that day is free. A school shares one connection, so
its pupils need accounts. The address of a visitor is not stored, only a hash that changes every day.
Who opens most: `select * from situs.pembuka_terbanyak(7);` in the SQL Editor.

**Programs are refused** (`public.penjaga`, before every call of the database): whoever says that they are curl,
wget, Python, a headless browser or a known AI bot gets 403. A program can pretend to be a browser; then the
limits above still hold. Off: `alter role authenticator reset pgrst.db_pre_request; notify pgrst, 'reload config';`

## What nothing can prevent

What a person can read on a screen can be copied: by hand, by screenshot, or by a program that controls a real
browser with a real account, up to the limits. What was downloaded before this version stays out there.

## What the owner has to do

1. **Make the repository private** (`docs/server.md`, part C). While it is public, the sources of all problems,
   answers and solutions can be downloaded from GitHub with one command, and nothing on this page helps.
   On a free GitHub account the published site goes offline when the repository becomes private: get GitHub Pro
   first, and check Settings → Pages afterwards.
2. **Slow down new accounts.** Every account has its own limit, so accounts must not be free to make by the
   hundred: turn on *Confirm email* (`docs/server.md`, part D). A CAPTCHA at sign-up is not built.
3. **An own domain behind Cloudflare** (free plan). The site has about 45,000 files and Cloudflare Pages
   allows 20,000, so GitHub Pages stays and Cloudflare stands in front of it:
   1. Add the domain to Cloudflare and use its name servers.
   2. DNS: `CNAME` for `www` to `rafaelfeng.github.io`, first *DNS only* (grey cloud).
   3. GitHub → Settings → Pages → Custom domain: the domain; wait for the certificate, tick *Enforce HTTPS*. The github.io address
      then redirects to the domain.
   4. Switch the cloud to orange (*Proxied*); SSL/TLS mode **Full (strict)**.
   5. Security → Settings: **Bot Fight Mode** on, **Block AI bots** on for all pages.
   6. Security → Security rules → Custom rule, action **Block** (menu names may differ):
      `(http.user_agent eq "") or (lower(http.user_agent) contains "curl") or (lower(http.user_agent) contains "wget") or (lower(http.user_agent) contains "python") or (lower(http.user_agent) contains "scrapy") or (lower(http.user_agent) contains "go-http") or (lower(http.user_agent) contains "headless")`
   7. The one rate limiting rule of the free plan: path starts with `/bank/`, 60 requests in 10 seconds from one
      address, action **Block**.
   8. Put the address in `site.yml` (`url`) and in Supabase (Authentication → URL Configuration).

   The deploy reads the files of earlier deploys from github.io, which then redirects to the domain; look at the log of the first deploy after
   this change, because Bot Fight Mode may stop it.
