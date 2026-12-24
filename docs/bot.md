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
them can still open every page that opens without an account, and `protect_content` does not stop it either.

## robots.txt on github.io

Bots read `robots.txt` only at the root of an address. While the site is at
`rafaelfeng.github.io/blog1/`, its own copy is **not read**. Until it has a root address, put the same file in
the root: on the account `rafaelfeng` make a public repository named `rafaelfeng.github.io` and add the
built `robots.txt` to it. On Cloudflare Pages, or with a domain of its own, nothing extra is needed.
The robots tags work at every address.

## What does stop bots

1. **A private repository** (`docs/server.md`, part C). While it is public, all sources can be read on GitHub.
2. **An own domain on Cloudflare**, with Bot Fight Mode and "Block AI bots" switched on (free plan). Then
   switch off GitHub Pages: its address does not pass through Cloudflare, so bots could go around it.
3. **An account before the content is sent.** The limit for visitors (`tamu_menit`) works in the browser, so it
   does not stop a bot: the statements are in the page. Solutions and paid chapters are encrypted already.
4. **CAPTCHA at sign-up** (Supabase with Cloudflare Turnstile), against accounts made by bots. The sign-up,
   login and password pages must send its token first; that is not built yet.
