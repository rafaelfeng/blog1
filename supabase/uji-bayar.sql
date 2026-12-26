-- Test of the payments (docs/pembayaran.md). Never run it on the real project. It needs an empty local
-- Postgres 15 or newer:
--   createdb uji && psql -d uji -v ON_ERROR_STOP=1 -f supabase/uji-bayar.sql
-- It loads the files twice and ends with "SEMUA LULUS", or stops at the first thing that is wrong.
\set QUIET on
set client_min_messages = warning;
set check_function_bodies = off; -- some helpers name tables of bayar.sql, which is loaded later
do $$ declare r text; begin
  foreach r in array array['anon', 'authenticated', 'service_role'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
end $$;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, encrypted_password text, raw_user_meta_data jsonb, updated_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('uji.siapa', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated;
\ir skema.sql
\ir kursus.sql
\ir konsol.sql
create schema uji;
grant usage on schema uji to anon, authenticated;
create function uji.id(e text) returns uuid language sql security definer as $$ select id from auth.users where email = e || '@uji' $$;
create function uji.jadi(e text) returns void language sql security definer as $$ select set_config('uji.siapa', coalesce(uji.id(e)::text, ''), false) $$;
-- runs a statement as a member ('' = a visitor) and expects this error ('' = it must work, '*' = any error)
create function uji.coba(e text, harap text, perintah text) returns void language plpgsql as $$
declare g text := '';
begin
  perform uji.jadi(e);
  begin
    execute case when e = '' then 'set local role anon' else 'set local role authenticated' end;
    execute perintah;
  exception when others then g := sqlerrm;
  end;
  reset role;
  if g <> harap and not (harap = '*' and g <> '') then raise exception E'GAGAL sebagai "%": %\n  harus: "%"\n  ternyata: "%"', e, perintah, harap, g; end if;
end $$;
create function uji.nilai(e text, perintah text) returns text language plpgsql as $$
declare t text;
begin
  perform uji.jadi(e); execute case when e = '' then 'set local role anon' else 'set local role authenticated' end; execute perintah into t; reset role; return t;
end $$;
create function uji.sama(a text, b text, ket text) returns void language plpgsql as $$ begin if a is distinct from b then raise exception 'GAGAL %: "%" harus "%"', ket, a, b; end if; end $$;
-- the text of an answer must not hold a word
create function uji.tanpa(a text, kata text, ket text) returns void language plpgsql as $$ begin if a is null or position(kata in a) > 0 then raise exception 'GAGAL %: "%" ada di %', ket, kata, a; end if; end $$;
grant execute on all functions in schema uji to anon, authenticated;

insert into auth.users (email, raw_user_meta_data) select e || '@uji', jsonb_build_object('nama', initcap(e) || ' Uji', 'wa', '08129999' || length(e), 'sekolah', 'SMA ' || e)
  from unnest(array['brian', 'guru', 'guru2', 'cadangan', 'ani', 'budi', 'orang']) e;
insert into situs.pengelola values (uji.id('brian'));


create function uji.j(t text) returns text language sql as $$ select translate(encode('\xffd8ff'::bytea || convert_to(repeat(t, 300), 'UTF8'), 'base64'), E'\n', '') $$;
create function uji.kini() returns text language sql security definer as $$ select situs.hari_ini()::text $$;
create function uji.p(isi jsonb) returns text language sql as $$ select quote_literal((jsonb_build_object('tanggal', uji.kini(), 'jumlah', 300000, 'data', uji.j('x')) || isi)::text) || '::jsonb' $$;
create function uji.b(j text) returns bigint language sql security definer as $$ select max(no) from situs.pembayaran where jenis = j $$;
create function uji.ada(j text) returns text language sql security definer as $$ select b.status || ' ' || b.cara || ' ' || b.jumlah from situs.pembayaran b where b.jenis = j order by no desc limit 1 $$;
create function uji.tagihan(e text) returns text language sql security definer as $$ select t.no::text from situs.kursus_tagihan t where t.id = uji.id(e) order by no desc limit 1 $$;
create function uji.pesanan(e text) returns text language sql security definer as $$ select t.no::text from situs.pesanan t where t.id = uji.id(e) order by no desc limit 1 $$;
create function uji.urut(e text) returns text language sql security definer as $$ select urut::text from situs.kursus_murid where id = uji.id(e) $$;
grant execute on all functions in schema uji to anon, authenticated;

-- ---- payments from before bayar.sql: one paid invoice, one with a proof that waits, one paid order
insert into situs.buku values ('osn-sma', 'Modul OSN', '{"1": 200000, "2": 125000}');
insert into situs.pengaturan values ('sewa', '[{"kode":"kecil","harga":0,"kontes":1,"peserta":50,"hari":30,"foto":40}]');
insert into situs.kursus (slug, nama, status, harga, satuan) values ('aljabar', 'Aljabar', 'buka', 300000, 'bulan');
insert into situs.kursus_murid (kursus, id, status) values ('aljabar', uji.id('ani'), 'aktif');
insert into situs.kursus_tagihan (kursus, id, judul, jumlah, status, lunas) values ('aljabar', uji.id('ani'), 'November', 300000, 'lunas', now() - interval '30 days');
insert into situs.kursus_tagihan (kursus, id, judul, jumlah) values ('aljabar', uji.id('ani'), 'Desember', 300000);
select uji.coba('ani', '', format('select public.kursus_bukti(%s, %L)', uji.tagihan('ani'), uji.j('a')));
insert into situs.pesanan (id, kelas, harga, status, diproses) values (uji.id('budi'), 2, 125000, 'aktif', now());
\ir bayar.sql
\ir skema.sql
\ir kursus.sql
\ir bayar.sql
select uji.sama((select string_agg(jenis || ' ' || status || ' ' || cara, ', ' order by jenis, status) from situs.pembayaran), 'buku diterima lama, tagihan diterima lama, tagihan menunggu unggah', 'pembayaran lama tercatat satu kali');

-- ---- who may do what
select uji.coba('ani', '*', 'select * from situs.pembayaran');
select uji.coba('ani', '*', 'select * from situs.pembayaran_foto');
select uji.coba('', '*', f) from unnest(array['select public.bayar_saya()', 'select public.bayar_kirim(''{}'')', 'select public.bayar_foto(9001)', 'select public.kelola_bayar()']) f;
select uji.coba('ani', 'bukan pengelola', f) from unnest(array['select public.kelola_bayar()', 'select public.kelola_bayar_tunggu()', 'select public.kelola_bayar_putus(9001, ''{}'')', 'select public.kelola_bayar_catat(''{}'')', 'select public.kelola_bayar_rapikan()']) f;
-- the old proof is still readable for its owner and a manager, for nobody else
select uji.coba(e, '', format('select public.bayar_foto(%s)', uji.b('tagihan'))) from unnest(array['ani', 'brian']) e;
select uji.coba(e, 'tidak ada', format('select public.bayar_foto(%s)', uji.b('tagihan'))) from unnest(array['budi', 'guru']) e;

-- ---- an invoice: the new proof takes the place of the old one, is refused, sent again, accepted
select uji.coba('budi', 'tidak ada', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'))) || ')');
select uji.coba('ani', 'jumlah', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'), 'jumlah', x)) || ')') from unnest(array['0', '-5', 'abc', '99999999999']) x;
select uji.coba('ani', 'tanggal', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'), 'tanggal', x)) || ')') from unnest(array['2099-01-01', '2001-01-01', 'x', null]) x;
select uji.coba('ani', 'berkas', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'), 'data', x)) || ')') from unnest(array['', '!!', 'QUJD', null]) x;
select uji.coba('ani', 'terlalu besar', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'), 'data', repeat('A', 420001))) || ')');
select uji.coba('ani', '', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'), 'pesan', 'dari rekening ibu')) || ')');
select uji.sama((select count(*)::text from situs.pembayaran where status = 'menunggu'), '1', 'satu bukti yang menunggu');
select uji.sama((select count(*)::text from situs.kursus_berkas), '0', 'foto lama dihapus');
select uji.sama(uji.nilai('ani', format('select public.bayar_foto(%s)', uji.b('tagihan'))), uji.j('x'), 'foto baru');
select uji.sama(uji.nilai('brian', 'select public.kelola_bayar_tunggu()'), '1', 'jumlah yang menunggu');
select uji.coba('brian', 'isi', format('select public.kelola_bayar_putus(%s, ''{"status":"ditolak"}'')', uji.b('tagihan')));
select uji.coba('brian', '', format('select public.kelola_bayar_putus(%s, ''{"status":"ditolak","catatan":"Tidak terbaca"}'')', uji.b('tagihan')));
select uji.sama((select status || catatan from situs.kursus_tagihan where no = uji.tagihan('ani')::bigint), 'belumTidak terbaca', 'tagihan terbuka lagi');
select uji.sama((select count(*)::text from situs.pembayaran where jenis = 'tagihan'), '2', 'penolakan tidak menambah catatan');
select uji.sama(uji.nilai('ani', $$select public.bayar_saya() -> 'terbuka' -> 0 ->> 'catatan'$$), 'Tidak terbaca', 'alasan terbaca murid');
select uji.coba('brian', 'sudah diputus', format('select public.kelola_bayar_putus(%s, ''{"status":"diterima"}'')', uji.b('tagihan')));
select uji.coba('ani', '', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'))) || ')');
select uji.coba('brian', '', format('select public.kelola_bayar_putus(%s, ''{"status":"diterima"}'')', uji.b('tagihan')));
select uji.sama((select status from situs.kursus_tagihan where no = uji.tagihan('ani')::bigint), 'lunas', 'tagihan lunas');
select uji.sama((select string_agg(status, ',' order by no) from situs.pembayaran where jenis = 'tagihan'), 'diterima,ditolak,diterima', 'catatan tagihan');
select uji.coba('ani', 'tidak ada', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'))) || ')');
-- a mistake is taken back, then confirmed by WhatsApp: only with a note
select uji.coba('brian', '', format('select public.kelola_bayar_putus(%s, ''{"status":"batal","catatan":"Salah orang"}'')', uji.b('tagihan')));
select uji.sama((select status from situs.kursus_tagihan where no = uji.tagihan('ani')::bigint), 'belum', 'tagihan terbuka setelah dibatalkan');
select uji.coba('brian', 'catatan', 'select public.kelola_bayar_catat(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'), 'data', '')) || ')');
select uji.coba('brian', '', 'select public.kelola_bayar_catat(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'), 'data', '', 'catatan', 'WA dari ibu Ani')) || ')');
select uji.sama(uji.ada('tagihan'), 'diterima wa 300000', 'konfirmasi WhatsApp');
select uji.sama((select status from situs.kursus_tagihan where no = uji.tagihan('ani')::bigint), 'lunas', 'lunas lewat WhatsApp');

-- ---- the old button "Tandai lunas" is written down too, and once
select uji.coba('brian', '', format($$select public.kelola_kursus_tagih('aljabar', '{"judul":"Januari","jumlah":250000,"murid":["%s"]}')$$, uji.id('ani')));
select uji.coba('brian', '', format($$select public.kelola_kursus_tagihan(%s, '{"status":"lunas"}')$$, uji.tagihan('ani')));
select uji.coba('brian', '', format($$select public.kelola_kursus_tagihan(%s, '{"status":"lunas"}')$$, uji.tagihan('ani')));
select uji.sama((select count(*) || string_agg(status || cara, '') from situs.pembayaran where jenis = 'tagihan' and rujuk = uji.tagihan('ani')), '1diterimawa', 'tombol lama tercatat');

-- ---- a book: opens when the proof is accepted; the other page follows as well
select uji.coba('budi', '', 'select public.pesan_kelas(1)');
select uji.coba('budi', '', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'buku', 'rujuk', uji.pesanan('budi'), 'jumlah', 199000)) || ')');
select uji.sama((select harga::text from situs.pembayaran where no = uji.b('buku')), '200000', 'harga dari server');
select uji.coba('brian', '', format('select public.kelola_bayar_putus(%s, ''{"status":"diterima"}'')', uji.b('buku')));
select uji.sama((select kelas::text from situs.keanggotaan where id = uji.id('budi')), '1', 'buku terbuka');
select uji.sama((select count(*)::text from situs.pembayaran where jenis = 'buku'), '2', 'satu catatan per pesanan');
select uji.sama((select count(*)::text from situs.kursus_kabar where id = uji.id('budi') and judul like 'Pembayaran diterima%'), '1', 'pembeli dikabari');
select uji.coba('orang', '', 'select public.pesan_kelas(2)');
select uji.coba('orang', '', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'buku', 'rujuk', uji.pesanan('orang'), 'jumlah', 125000)) || ')');
select uji.coba('brian', '', format('select public.kelola_kelas(%L, 2)', uji.id('orang')));
select uji.sama(uji.ada('buku'), 'diterima unggah 125000', 'Aktifkan di halaman pesanan menerima buktinya');

-- ---- a registration: into the class, with one paid invoice
select uji.coba(e, '', $$select public.kursus_ikut('aljabar')$$) from unnest(array['budi', 'orang']) e;
select uji.coba(e, '', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'daftar', 'rujuk', uji.urut(e))) || ')') from unnest(array['budi']) e;
select uji.coba('brian', '', format('select public.kelola_bayar_putus(%s, ''{"status":"diterima","sampai":"2099-01-31"}'')', uji.b('daftar')));
select uji.sama((select status || sampai from situs.kursus_murid where id = uji.id('budi')), 'aktif2099-01-31', 'murid masuk kelas');
select uji.sama((select count(*) || max(status) from situs.kursus_tagihan where id = uji.id('budi')), '1lunas', 'tagihan pendaftaran lunas');
select uji.sama((select count(*)::text from situs.pembayaran where id = uji.id('budi') and jenis in ('daftar', 'tagihan')), '1', 'tidak tercatat dua kali');
select uji.coba('orang', '', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'daftar', 'rujuk', uji.urut('orang'))) || ')');
select uji.coba('brian', '', format($$select public.kelola_kursus_murid('aljabar', '{"id":"%s","status":"aktif","bayar":300000}')$$, uji.id('orang')));
select uji.sama(uji.ada('daftar'), 'diterima unggah 300000', 'Terima di halaman permintaan menerima buktinya');
select uji.sama((select count(*)::text from situs.pembayaran where id = uji.id('orang') and jenis = 'tagihan'), '0', 'tidak tercatat dua kali lewat halaman permintaan');

-- ---- parents pay for a child
insert into situs.kursus_wali (wali, anak) values (uji.id('cadangan'), uji.id('ani'));
select uji.coba('brian', '', format($$select public.kelola_kursus_tagih('aljabar', '{"judul":"Februari","jumlah":300000,"murid":["%s"]}')$$, uji.id('ani')));
select uji.sama(uji.nilai('cadangan', $$select public.bayar_saya() -> 'terbuka' -> 0 ->> 'anak'$$), 'true', 'tagihan anak');
select uji.coba('cadangan', '', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'tagihan', 'rujuk', uji.tagihan('ani'))) || ')');
select uji.sama((select id = uji.id('ani') and pengirim = uji.id('cadangan') from situs.pembayaran where no = uji.b('tagihan'))::text, 'true', 'untuk anak, dikirim orang tua');
select uji.coba('ani', '', format('select public.bayar_foto(%s)', uji.b('tagihan')));

-- ---- a space, a contest and something else
select uji.coba('guru', '', $$select public.sewa_ajukan('{"nama":"Klub Uji","slug":"klub-uji","wa":"08123456789","paket":"kecil"}')$$);
select uji.coba('guru', '', 'select public.bayar_kirim(' || uji.p('{"jenis":"sewa","rujuk":"klub-uji"}') || ')');
select uji.coba('budi', 'tidak ada', 'select public.bayar_kirim(' || uji.p('{"jenis":"sewa","rujuk":"klub-uji"}') || ')');
select uji.coba('brian', '', format('select public.kelola_bayar_putus(%s, ''{"status":"diterima"}'')', uji.b('sewa')));
-- paid once: no second proof until the period is given and ends again
select uji.coba('guru', 'tidak ada', 'select public.bayar_kirim(' || uji.p('{"jenis":"sewa","rujuk":"klub-uji"}') || ')');
select uji.sama((select status from situs.lembaga where slug = 'klub-uji'), 'menunggu', 'ruang disetujui di halaman penyewa');
select uji.coba('guru', 'judul', 'select public.bayar_kirim(' || uji.p('{"jenis":"kontes","judul":" "}') || ')');
select uji.coba('guru', '', 'select public.bayar_kirim(' || uji.p('{"jenis":"kontes","judul":"Januari 2027","rujuk":"palsu"}') || ')');
select uji.sama((select judul || rujuk from situs.pembayaran where no = uji.b('kontes')), 'Kontes Januari 2027', 'nama kontes');
select uji.coba('guru', '*', 'select public.bayar_kirim(' || uji.p('{"jenis":"palsu","rujuk":"x"}') || ')');
select uji.coba('brian', 'email tidak ada', 'select public.kelola_bayar_catat(' || uji.p('{"jenis":"lain","judul":"Donasi","surel":"x@uji","catatan":"lewat WA"}') || ')');
select uji.coba('brian', '', 'select public.kelola_bayar_catat(' || uji.p('{"jenis":"lain","judul":"Donasi","surel":"GURU@uji","catatan":"lewat WA"}') || ')');
select uji.sama(uji.ada('lain'), 'diterima wa 300000', 'catatan bebas');
-- at most 20 a day from one account
select uji.coba('guru2', '', 'select public.bayar_kirim(' || uji.p(jsonb_build_object('jenis', 'lain', 'judul', 'Uji ' || n)) || ')') from generate_series(1, 20) n;
select uji.coba('guru2', 'maksimal', 'select public.bayar_kirim(' || uji.p('{"jenis":"lain","judul":"Uji 21"}') || ')');

-- ---- room: photos of old payments go, the records stay
update situs.pembayaran set diputus = now() - interval '400 days' where no = uji.b('buku');
select uji.sama(uji.nilai('brian', 'select public.kelola_bayar_rapikan()'), '1', 'foto lama');
select uji.coba('orang', 'tidak ada', format('select public.bayar_foto(%s)', uji.b('buku')));
select uji.sama(uji.ada('buku'), 'diterima unggah 125000', 'catatannya tetap ada');
select uji.sama((select count(*) > 0 from situs.konsol_jejak where tabel = 'pembayaran')::text, 'true', 'perubahan tercatat di konsol');
-- friends who enroll together: one bill for the one who made the group, places kept, code, end of a group
\ir camp.sql
\ir camp.sql
select uji.sama((select string_agg(status || harga, ',' order by harga) from situs.kursus where seri = 'Camp OSN-K'), 'draf225000,draf400000', 'dua paket sebagai draf');
insert into auth.users (email, raw_user_meta_data) select 'g' || n || '@uji', jsonb_build_object('nama', 'Teman ' || n, 'wa', '0812999900' || n, 'sekolah', 'SMA', 'kelas', 'Siswa SMA kelas 10, 2026/27') from generate_series(1, 6) n;
create function uji.camp(st text, q integer) returns void language sql security definer as $$ update situs.kursus set status = st, kuota = q where seri = 'Camp OSN-K' $$;
create function uji.sandi(e text) returns text language sql security definer as $$ select g.sandi from situs.kursus_grup g join situs.kursus_murid m on m.grup = g.no where m.id = uji.id(e) $$;
create function uji.tagih(e text) returns text language sql security definer as $$ select coalesce(string_agg(judul || '=' || harga, ';'), '') from situs.bayar_terbuka(uji.id(e)) $$;
create function uji.ikut(e text) returns text language sql security definer as $$ select string_agg(status, ',') from situs.kursus_murid where id = uji.id(e) $$;
create function uji.masuk(e text, harap text, p jsonb, k text default 'camp-osn-k-13-sesi') returns void language sql as $$ select uji.coba(e, harap, format('select public.kursus_ikut(%L, %L)', k, p)) $$;
select uji.masuk('g1', 'tutup', '{"orang":3}');
select uji.camp('buka', 0);
select uji.masuk('g1', 'pilihan grup', '{"orang":4}');
select uji.masuk('g1', 'pilihan grup', '{"orang":2}', 'camp-osn-k-6-sesi');
select uji.masuk('g1', '', '{"orang":3}');
select uji.masuk('g1', 'sudah daftar', '{"orang":2}');
select uji.masuk('g2', 'kode grup', '{"sandi":"SALAH123"}');
select uji.masuk('g2', 'kode grup', jsonb_build_object('sandi', uji.sandi('g1')), 'camp-osn-k-6-sesi');
select uji.masuk('g2', '', jsonb_build_object('sandi', lower(uji.sandi('g1'))));
select uji.sama(uji.tagih('g1'), 'Pendaftaran Camp OSN-K 19,5 jam, grup 3 orang=900000', 'satu tagihan untuk grup bertiga');
select uji.sama(uji.tagih('g2'), '', 'teman tidak ditagih');
update situs.kursus set grup = '[{"orang":3,"total":990000}]' where slug = 'camp-osn-k-13-sesi';
select uji.sama(uji.tagih('g1'), 'Pendaftaran Camp OSN-K 19,5 jam, grup 3 orang=900000', 'harga grup tetap');
update situs.kursus set grup = '[{"orang":2,"total":750000},{"orang":3,"total":900000}]' where slug = 'camp-osn-k-13-sesi';
select uji.coba('g1', '', format('select public.bayar_kirim(%L)', jsonb_build_object('jenis', 'daftar', 'rujuk', uji.urut('g1'), 'jumlah', 900000, 'tanggal', situs.hari_ini(), 'data', encode('\xffd8ff'::bytea || decode(repeat('00', 200), 'hex'), 'base64'))));
select uji.camp('buka', 2);
select uji.coba('brian', 'penuh kelas', format('select public.kelola_bayar_putus(%s, %L)', (select no from situs.pembayaran where rujuk = uji.urut('g1') and jenis = 'daftar'), '{"status":"diterima"}'));
select uji.camp('buka', 4);
select uji.coba('brian', '', format('select public.kelola_bayar_putus(%s, %L)', (select no from situs.pembayaran where rujuk = uji.urut('g1') and jenis = 'daftar'), '{"status":"diterima"}'));
select uji.sama(uji.ikut('g1') || uji.ikut('g2'), 'aktifaktif', 'seluruh grup masuk');
select uji.sama((select string_agg(jumlah::text, ',') from situs.kursus_tagihan where id in (uji.id('g1'), uji.id('g2'))), '900000', 'dibayar sekali');
select uji.sama(situs.kursus_terisi('camp-osn-k-13-sesi')::text, '3', 'tempat teman yang belum masuk tetap disimpan');
select uji.masuk('g4', 'penuh kelas', '{"orang":2}');
select uji.camp('jalan', 4);
select uji.masuk('g4', 'tutup', '{}');
select uji.masuk('g3', '', jsonb_build_object('sandi', uji.sandi('g1')));
select uji.sama(uji.ikut('g3'), 'aktif', 'teman yang menyusul langsung masuk');
select uji.sama(situs.kursus_terisi('camp-osn-k-13-sesi')::text, '3', 'tempat tidak dihitung dua kali');
select uji.camp('buka', 0);
select uji.masuk('g4', 'grup penuh', jsonb_build_object('sandi', uji.sandi('g1')));
select uji.masuk('g4', '', '{"orang":2}');
select uji.sama(uji.tagih('g4'), 'Pendaftaran Camp OSN-K 19,5 jam, grup 2 orang=750000', 'tagihan grup berdua');
select uji.masuk('g5', '', jsonb_build_object('sandi', uji.sandi('g4')));
select uji.coba('g4', '', $$select public.kursus_ikut_batal('camp-osn-k-13-sesi')$$);
select uji.sama(uji.ikut('g5'), 'ditolak', 'grup bubar bersama ketuanya');
select uji.masuk('g5', '', '{}');
select uji.sama(uji.tagih('g5'), 'Pendaftaran Camp OSN-K 19,5 jam=400000', 'daftar sendiri setelah grup bubar');
select uji.masuk('g6', '', '{}', 'camp-osn-k-6-sesi');
select uji.sama(uji.tagih('g6'), 'Pendaftaran Camp OSN-K 9 jam=225000', 'tagihan paket pendek');
-- a manager can do the same by hand, and a refused group ends for everybody
select uji.masuk('g4', '', '{"orang":2}');
select uji.coba('brian', '', format($$select public.kelola_kursus_murid('camp-osn-k-13-sesi', '{"id":"%s","status":"ditolak"}')$$, uji.id('g4')));
select uji.sama((select count(*)::text from situs.kursus_grup), '1', 'grup yang ditolak hilang');
select uji.coba('brian', '', $$select public.kelola_kursus_simpan('camp-osn-k-6-sesi', '{"nama":"Camp OSN-K 9 jam","jenis":"intensif","harga":225000,"satuan":"paket","status":"buka","grup":[{"orang":3,"total":600000},{"orang":2,"total":0},{"orang":99,"total":5}]}')$$);
select uji.sama((select grup::text || seri from situs.kursus where slug = 'camp-osn-k-6-sesi'), '[{"orang": 3, "total": 600000}]Camp OSN-K', 'harga grup disaring');
-- registration and proof in one step (the window on the page of the class): both arrive, or neither
insert into auth.users (email, raw_user_meta_data) select 'h' || n || '@uji', jsonb_build_object('nama', 'Langsung ' || n, 'wa', '0812999900' || n, 'sekolah', 'SMA', 'kelas', 'Siswa SMA kelas 10, 2026/27') from generate_series(1, 2) n;
select uji.camp('buka', 0);
create function uji.langsung(e text, harap text, isi jsonb, q integer) returns void language sql as $$ select uji.masuk(e, harap, jsonb_build_object('orang', q, 'wa', '081234567890', 'bayar', jsonb_build_object('tanggal', uji.kini(), 'jumlah', 750000, 'data', uji.j('x')) || isi)) $$;
select uji.langsung('h1', 'berkas', '{"data":"!!"}', 2);
select uji.langsung('h1', 'jumlah', '{"jumlah":0}', 2);
select uji.sama(coalesce(uji.ikut('h1'), '-') || (select count(*) from situs.kursus_grup g where g.ketua = uji.id('h1')), '-0', 'bukti yang salah tidak meninggalkan pendaftaran');
select uji.langsung('h1', '', '{"jenis":"lain","rujuk":"1"}', 2);
select uji.sama((select string_agg(b.jenis || b.judul || b.jumlah || b.harga || b.status || (b.rujuk = m.urut::text), ',') from situs.pembayaran b join situs.kursus_murid m on m.id = b.id where b.id = uji.id('h1')), 'daftarPendaftaran Camp OSN-K 19,5 jam, grup 2 orang750000750000menunggutrue', 'pendaftaran dengan bukti');
select uji.masuk('h2', '', jsonb_build_object('sandi', uji.sandi('h1'), 'bayar', '{}'::jsonb));
select uji.sama((select count(*)::text from situs.pembayaran where id = uji.id('h2')), '0', 'teman tidak membayar');
-- running the file once more changes nothing
create table uji.sebelum as select count(*) n from situs.pembayaran;
\ir bayar.sql
select uji.sama((select count(*)::text from situs.pembayaran), (select n::text from uji.sebelum), 'dijalankan lagi');
\echo SEMUA LULUS
