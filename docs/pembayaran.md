# Payments

Every payment stands in one record: books, class registrations, class invoices, contest fees, rented
spaces, anything else. The site moves no money. A member transfers to the account in `site.yml` (`jual`)
and uploads a photo of the transfer; a manager compares it with the bank account.

## Switch it on

Run all of `supabase/bayar.sql` in the SQL Editor of Supabase, after `skema.sql` and `kursus.sql`. Running it
again is safe. The first run also writes down what was paid before: paid invoices, active book orders, and
proofs that still wait. When `skema.sql`, `kursus.sql` or `konsol.sql` is run again later, nothing here has to be
repeated.

Check: `POST /rest/v1/rpc/kelola_bayar_tunggu` as a visitor gives 42501. PGRST202 means that it is not run yet.

## For members: `bayar.html`

- *Perlu dibayar* lists book orders, registrations for a class with a price, invoices, and rented spaces that
  wait for approval or end within 30 days. Parents see those of their children.
- *Kirim bukti* asks for the photo, the amount and the day. The same window opens in the room of the pupil and of
  the parent. A new proof takes the place of the one that waits.
- *Kirim bukti lain* is for contest fees and other things; the member types what it is for.
- The window for enrollment on the page of a class takes the proof together with the registration ([kursus.md](kursus.md)).
- WhatsApp stays possible everywhere. The manager then writes the payment down.

## For managers: `kelola-bayar.html`

| | What happens |
| --- | --- |
| *Periksa*, *Terima pembayaran* | the book opens, the pupil gets into the class, the invoice is paid |
| *Periksa*, *Tolak bukti ini* | needs a note; the member reads it and can send another proof |
| *Konfirmasi lewat WhatsApp* | for something without a proof; needs a note (who, when), the photo is optional |
| *Catat pembayaran* | a payment for a contest or something else, by the email of the account |
| *Batalkan* | takes an accepted payment back. An invoice is open again; a book or a class is closed on its own page |

A rented space is only marked as paid here; it is approved or extended on `kelola-sewa.html`.

Orders and registrations that are decided on other pages (*Terima* under Permintaan, a class of a book given on
`kelola.html`) are written down as well, so the list is complete. A payment without a proof says so.

## Room

The browser makes a photo about 120 KB small, the server refuses more than 300 KB. All proofs together may use
40 MB, about 350 or more. After a year the manager can delete the photos of decided payments with one button; the records
stay. One account can send 20 proofs a day.

## Who sees a proof

The member it is for, who sent it, the parents of that member, and managers. Nobody else, also not tutors.

## For developers

`supabase/bayar.sql`: table `situs.pembayaran`, photos apart in `situs.pembayaran_foto`. `situs.bayar_terbuka` is the one place
that says what is still to be paid; a new kind of payment needs a branch there, one in
`situs.bayar_berlaku` (what follows from accepting) and its name in the check of `jenis`. Test on an empty local
Postgres: `supabase/uji-bayar.sql`. Pages: `scripts/lib/bayar-templates.js`, `src/assets/js/bayar.js` (`PBBayar.kirim`, the
window for all pages) and `kelola-bayar.js`. Links: `bayar.html?untuk=buku-1001`, `kelola-bayar.html?catat=buku-1001`
(also `daftar-`, `tagihan-`, `sewa-`).
