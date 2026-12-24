// Bots: which pages a search engine may list, and robots.txt. Explained in docs/bot.md.
// robots.txt is a request that polite bots follow; it does not stop a bot that ignores it.
'use strict';

// May read the public pages: two search engines, and the previews of a link shared in a chat.
const CARI = ['Googlebot', 'Bingbot'];
const PRATINJAU = ['facebookexternalhit', 'WhatsApp', 'TelegramBot', 'Twitterbot'];

// The rule for "*" already refuses every other bot. These are named as well, because some are only
// a switch (Google-Extended) or follow the rules of Googlebot when they are not named (Applebot).
const DITOLAK = [
  // AI: training, AI search, assistants that open pages
  'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'anthropic-ai',
  'Google-Extended', 'GoogleOther', 'Google-CloudVertexBot', 'Google-NotebookLM', 'Applebot', 'Applebot-Extended',
  'Amazonbot', 'meta-externalagent', 'meta-externalfetcher', 'FacebookBot', 'PerplexityBot', 'Perplexity-User',
  'MistralAI-User', 'DeepSeekBot', 'Bytespider', 'TikTokSpider', 'PetalBot', 'CCBot', 'cohere-ai', 'AI2Bot',
  'DuckAssistBot', 'YouBot', 'Diffbot', 'FirecrawlAgent', 'TavilyBot', 'ExaBot', 'Timpibot', 'omgili', 'ImagesiftBot',
  'img2dataset', 'Scrapy',
  // collectors of links and pages
  'AhrefsBot', 'SemrushBot', 'MJ12bot', 'DotBot', 'DataForSeoBot', 'BLEXBot', 'HTTrack', 'ia_archiver',
];

// Parts of pages and data files: they have no <head> for a robots tag. "*" at the start, so that the
// same file also works from the root of github.io, where the site is in a folder.
const BERKAS = ['/*soal.html$', '/*.json$', '/*.enc$', '/*/kelas/', '/kelas/'];

// Without this entry in site.yml the public pages stay in search engines.
const config = (site) => ({ cari: !(site.bot && site.bot.mesin_pencari === false) });

// Open pages; everything else is closed, so a new page stays out of search engines until it is added here.
const UMUM = [
  /^index\.html$/, /^(buku|beli)(-[^/]+)?\.html$/, /^(daftar|sewa|kelas-olimpiade)\.html$/,
  /^koleksi\//, /^soal-harian\//, /^rencana\//, /^kontes\/index\.html$/,
  /^bank\/(?!.*(cetak|print|soal)\.html$)/,
];

// books: with parts[].chapters[]. A chapter that must be bought stays closed; its book page is open.
function halamanUmum(rel, books = []) {
  if (UMUM.some((r) => r.test(rel))) return true;
  const [buku, bab, ...sisa] = rel.split('/');
  const b = books.find((x) => x.slug === buku);
  if (!b) return false;
  if (bab === 'index.html') return true;
  const c = b.parts.flatMap((p) => p.chapters).find((x) => x.slug === bab);
  return !!c && !c.paid && sisa[sisa.length - 1] !== 'print.html';
}

const TAG = /<meta name="robots" content="[^"]*">/;
const TERTUTUP = '<meta name="robots" content="noindex, nofollow, noarchive, noai, noimageai">';
function tandai(html, rel, { cari, books }) {
  return cari && halamanUmum(rel, books) ? html : html.replace(TAG, TERTUTUP);
}

// Search engines are let in also with cari false: they must be able to read "noindex" on the page.
function robotsTxt() {
  const agen = (l) => l.map((a) => `User-agent: ${a}`).join('\n');
  return `# Bots may not read or copy this site. Search engines may list the public pages only.
# Bot tidak boleh membaca atau menyalin situs ini.

${agen([...CARI, ...PRATINJAU])}
${BERKAS.map((b) => `Disallow: ${b}`).join('\n')}

${agen(DITOLAK)}
Disallow: /

User-agent: *
Disallow: /
`;
}

module.exports = { config, halamanUmum, tandai, robotsTxt, CARI, DITOLAK };
