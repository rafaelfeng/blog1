# Platform roadmap

> Update, 23 December 2026: steps 1 and 2 are built. Setup: [`server.md`](server.md).

Written 23 December 2026. Prices and limits were read from the providers' pages in the days before.

## Recommendation

**Do not move to a website builder, and do not rebuild the site.** Keep the code, the editor and the
problem files on GitHub. Change two things, in this order:

1. **Soon: move only the hosting** from GitHub Pages to Cloudflare Pages. It is the same site, built the
   same way, and the free plan is large enough. The site sells a book, and GitHub Pages is not meant for that.
2. **When you want official contests or automatic payment: add Supabase** (database, login, file
   storage) next to the static site. For practice contests, as decided now, no server is needed.

A full application (Next.js or similar) becomes worth it only when other organizers rent the contest
system. Even then the problem pages can stay as they are.

## What each goal needs

| Goal | Today | What is missing |
|---|---|---|
| Archive of contest problems with search, levels and topics | works | nothing; a static site is the fastest and cheapest form |
| Automatic translation | ready to try in GitHub Actions | a Gemini key as a repository secret |
| Selling the book | works, checked by hand over WhatsApp | automatic payment needs a small server function |
| Monthly practice contests | works | nothing |
| Official monthly contests with ranks | not possible | shared answers, server clock, self-registration: Supabase |
| Renting out contests to other organizers | not possible | all of the above, plus separate organizers, billing and support |

## Why the hosting should move first

- GitHub's rules say Pages is "not intended for or allowed to be used as a free web-hosting service to
  run your online business", and that it should not be used for sensitive transactions such as sending
  passwords. The site has a shop and a login.
- The repository is still public, so the solutions can be read there as plain text. GitHub Pages from
  a private repository needs a paid GitHub plan. With Cloudflare Pages the repository can be private
  without one. Private repositories have a monthly allowance of Actions minutes, so watch the usage.
- A GitHub Pages site may not be larger than 1 GB; this one is about 290 MB without the book PDFs.
- Cloudflare Pages Free allows 20,000 files per site and 25 MiB per file. The site has about 10,600
  files. The paid plans allow 100,000. **Check first** that each encrypted book PDF is below 25 MiB.

Vercel would work too, but its free plan is only for personal or non-commercial use, so a site with a
shop needs Pro at $20 per developer a month.

## Options compared

| | Monthly cost | Problems, editor, print and book features | Official contests | Work to get there |
|---|---|---|---|---|
| Stay on GitHub Pages | $0 | keep working | no | none, but outside GitHub's rules for a shop |
| **Cloudflare Pages, Supabase later** | **$0, then from $25** | **keep working** | **yes, with Supabase** | **small now, medium later** |
| Next.js + Supabase on Vercel | from $45 | rebuilt or copied over | yes | large |
| Website builder (WordPress, Wix) | varies | editor, TikZ figures and encrypted book must be rebuilt | through plugins | large, with less control |

Supabase Free allows 50,000 users a month, 500 MB of data and 1 GB of files, but pauses after a week
without use and has no backups. A real contest therefore needs Pro, from $25 a month, with daily backups.

## Steps

**1. Hosting (small, and can be undone at any time)**
- Create a Cloudflare account and a Pages project; add its token as a repository secret.
- Let the deploy workflow upload `dist/` to both places and compare them for a few days.
- Buy a domain and point it to Cloudflare. Turn the old address into a redirect, so links and the QR
  codes on printed sheets keep working.
- Make the repository private.

**2. Accounts and official contests (when you decide to start)**
- One Supabase project with the tables designed in `docs/contest-system.md`. The
  contest pages stay the same and only their storage changes.
- Run one small test contest with invited students before the first public one.

**3. Automatic payment (optional)**
- A server function creates the bill, and the payment provider confirms it. Midtrans charges about 0.7%
  for QRIS and Rp4,000 for a bank transfer, so about Rp875 to Rp4,000 on the Rp125,000 class.
- Worth it when checking transfers by hand takes too much time.

**4. Renting out contests**
- First run your own contests for a few months. Then add an organizer to every table, a page per
  organizer, and limits per organizer. This is the point at which to decide on a separate application.

## Permission for contest problems

Many problems are recorded with the licence `CC`. For AMC 8, AIME and AHSME that is very likely wrong:
these belong to the Mathematical Association of America. Publishing or translating them on a site that
also sells something needs permission. Please check this before promoting the collection. Other contests
have their own rules too, so the `lisensi` field should say what was actually agreed.

## Sources

- [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
- [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/)
- [Vercel terms, section 4](https://vercel.com/legal/terms) and [Vercel plans](https://vercel.com/docs/plans/hobby)
- [Supabase pricing](https://supabase.com/pricing)
- Payment fees: a comparison by albatech.id (2026); confirm with the provider before signing up
