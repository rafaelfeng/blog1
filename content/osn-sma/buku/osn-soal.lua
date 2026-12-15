-- osn-soal.lua
-- Mengumpulkan petunjuk dan solusi Latihan Soal lalu mencetaknya di akhir buku
-- (gaya EGMO: nomor petunjuk diacak agar pembaca tidak "mengintip" petunjuk soal tetangga).
--
-- Versi 4: setiap soal mempunyai tingkat kesulitan 1 (Dasar), 2 (Menengah), 3 (Lanjut).
-- Petunjuk dinomori per tingkat: tingkat 1 memakai nomor 1..N1, tingkat 2 memakai
-- N1+1..N1+N2, dan seterusnya, masing-masing diacak di dalam bloknya. Bab Petunjuk
-- dicetak dalam tiga bagian sesuai tingkat.

osn = osn or {}
osn.hints = {}      -- {num=..., text=..., lv=...}
osn.sols = {}       -- urutan soal: {label=, nomor=, bab=, judul=, lv=, parts={...}}
osn.cur = nil
osn.nh = {0, 0, 0}
osn.nsoal = 0
osn.nkosong = 0
osn.nlv = {0, 0, 0}

-- Permutasi deterministik 1..n (Fisher-Yates dengan LCG sederhana, seed tetap),
-- sehingga edisi guru dan edisi siswa memakai nomor petunjuk yang sama.
local function buat_perm(n, seed)
  local p = {}
  for i = 1, n do p[i] = i end
  local s = seed
  for i = n, 2, -1 do
    s = (s * 1103515245 + 12345) % 2147483648
    local j = (s % i) + 1
    p[i], p[j] = p[j], p[i]
  end
  return p
end

-- Pra-pindai: baca inti.tex dan semua file bab untuk menghitung banyak petunjuk
-- per tingkat SEBELUM dokumen diproses. Dengan ini nomor petunjuk sudah benar
-- sejak kompilasi pertama, dan tetap sama walaupun hanya sebagian bab yang
-- dicetak (\includeonly). osn.awalbab[nama] = banyak petunjuk {n1,n2,n3}
-- sebelum bab itu, sehingga penomoran bab yang dicetak sama dengan buku penuh.
osn.awalbab = {}
local function baca(nama)
  local f = io.open(nama, "r")
  if not f then
    local p = kpse.find_file(nama)
    if p then f = io.open(p, "r") end
  end
  if not f then return nil end
  local t = f:read("*a")
  f:close()
  return t
end
local function buang_komentar(t)
  t = t:gsub("\\%%", "\1PERSEN1")
  t = t:gsub("%%[^\n]*", "")
  return (t:gsub("\1PERSEN1", "\\%%"))
end
function osn.pindai(inti)
  local teks = baca(inti)
  if not teks then return nil end
  teks = buang_komentar(teks)
  local hit = {0, 0, 0}
  local jml = {0, 0, 0}
  local jmlu = 0
  local nbab = 0
  local ada = false
  for nama in teks:gmatch("\\bab%s*{([^}]+)}") do
    ada = true
    nbab = nbab + 1
    osn.awalbab[nama] = {hit[1], hit[2], hit[3]}
    local isi = baca("bab/" .. nama .. ".tex")
    if isi then
      isi = buang_komentar(isi)
      local lat = isi:match("\\begin{latihan}(.-)\\end{latihan}")
      if lat then
        local lv = 1
        for baris in (lat .. "\n"):gmatch("([^\n]*)\n") do
          local l, j = baris:match("^%s*\\item%[(%d)(%a?)%]")
          if l then
            lv = tonumber(l)
            if lv >= 1 and lv <= 3 then jml[lv] = jml[lv] + 1 end
            if j == "u" and lv == 2 then jmlu = jmlu + 1 end
          end
          for _ in baris:gmatch("\\petunjuk%s*{") do
            if lv >= 1 and lv <= 3 then hit[lv] = hit[lv] + 1 end
          end
        end
      end
    end
  end
  if not ada then return nil end
  osn.jml = jml
  osn.jmlu = jmlu
  osn.nbab = nbab
  return hit[1] .. "," .. hit[2] .. "," .. hit[3]
end

-- Banyak soal latihan hasil pra-pindai (k = 0: semua, 1..3: per tingkat),
-- dicetak dengan pemisah ribuan titik, misalnya 1.029.
function osn.cetakjumlah(k)
  local j = osn.jml or {0, 0, 0}
  local n = (k == 0) and (j[1] + j[2] + j[3]) or (j[k] or 0)
  local s = tostring(n):reverse():gsub("(%d%d%d)", "%1."):reverse():gsub("^%.", "")
  tex.sprint(s)
end

-- Banyak soal Menengah bertanda uraian (\item[2u]) hasil pra-pindai.
function osn.cetakuraian()
  tex.sprint(tostring(osn.jmlu or 0))
end

function osn.cetakbab()
  tex.sprint(tostring(osn.nbab or 0))
end

-- Dipanggil di awal setiap bab: samakan pencacah petunjuk dengan hasil pra-pindai.
function osn.mulaibab(nama)
  local a = osn.awalbab[nama]
  if a then osn.nh = {a[1], a[2], a[3]} end
end

-- total = string "n1,n2,n3" dari pra-pindai (atau dari run sebelumnya, atau "0")
function osn.siapkan(total)
  local pindai = osn.pindai("inti.tex")
  if pindai then total = pindai end
  local t = {}
  for x in string.gmatch(tostring(total or "0"), "%d+") do t[#t + 1] = tonumber(x) end
  osn.N = {}
  osn.off = {}
  osn.perm = {}
  local off = 0
  for lv = 1, 3 do
    local n = t[lv] or 0
    if n < 1 then n = 400 end
    osn.N[lv] = n
    osn.off[lv] = off
    osn.perm[lv] = buat_perm(n, 20240917 + lv)
    off = off + n
  end
end

-- jenis: "" (isian) atau "u" (uraian)
function osn.mulai(label, nomor, bab, judul, lv, jenis)
  lv = tonumber(lv) or 1
  if lv < 1 or lv > 3 then lv = 1 end
  osn.nsoal = osn.nsoal + 1
  osn.nlv[lv] = osn.nlv[lv] + 1
  osn.cur = {label = label, nomor = nomor, bab = bab, judul = judul, lv = lv,
             jenis = jenis or "",
             hints = {}, parts = {}, adasol = false}
end

function osn.petunjuk(teks)
  local c = osn.cur
  if not c then return end
  local lv = c.lv
  osn.nh[lv] = osn.nh[lv] + 1
  local idx = osn.nh[lv]
  if idx > osn.N[lv] then
    -- run pertama: total belum diketahui
    osn.N[lv] = osn.N[lv] * 2
    osn.perm[lv] = buat_perm(osn.N[lv], 20240917 + lv)
  end
  local num = osn.off[lv] + osn.perm[lv][idx]
  table.insert(osn.hints, {num = num, text = teks, lv = lv, soal = c.nomor, label = c.label})
  table.insert(c.hints, num)
end

-- jenis: "sol" (solusi), "alt" (solusi alternatif), "kunci" (jawaban akhir)
function osn.solusi(jenis, teks)
  if not osn.cur then return end
  table.insert(osn.cur.parts, {jenis = jenis, text = teks})
  if jenis ~= "kunci" then osn.cur.adasol = true end
end

function osn.tutup()
  local c = osn.cur
  if not c then return end
  osn.cur = nil
  table.sort(c.hints)
  local h = {}
  for _, v in ipairs(c.hints) do h[#h + 1] = "\\osnnomorpetunjuk{" .. v .. "}" end
  if not c.adasol then osn.nkosong = osn.nkosong + 1 end
  table.insert(osn.sols, c)
  tex.sprint("\\osnpenanda{" .. table.concat(h, ", ") .. "}{" ..
             (c.adasol and "1" or "0") .. "}{" .. c.label .. "}")
end

function osn.totalstring()
  return osn.nh[1] .. "," .. osn.nh[2] .. "," .. osn.nh[3]
end

function osn.cetakpetunjuk()
  table.sort(osn.hints, function(a, b) return a.num < b.num end)
  local lv = 0
  for _, v in ipairs(osn.hints) do
    if v.lv ~= lv then
      lv = v.lv
      local a = osn.off[lv] + 1
      local b = osn.off[lv] + osn.N[lv]
      tex.print("\\osnbagianpetunjuk{" .. lv .. "}{" .. a .. "}{" .. b .. "}")
    end
    tex.print("\\osnbutirpetunjuk{" .. v.num .. "}{" .. v.label .. "}{%")
    tex.print(v.text)
    tex.print("}")
  end
end

function osn.cetaksolusi()
  local bab = nil
  for _, c in ipairs(osn.sols) do
    if c.bab ~= bab then
      bab = c.bab
      tex.print("\\osnbabsolusi{" .. c.bab .. "}{" .. c.judul .. "}")
    end
    tex.print("\\osnmulaisolusi{" .. c.label .. "}{" .. c.nomor .. "}{" ..
              (c.adasol and "1" or "0") .. "}{" .. c.lv .. "}{" .. (c.jenis or "") .. "}")
    -- urutan baku: Jawaban dulu, lalu Penyelesaian, lalu Penyelesaian alternatif
    for _, jenis in ipairs({"kunci", "sol", "alt"}) do
      for _, p in ipairs(c.parts) do
        if p.jenis == jenis then
          tex.print("\\osnbagiansolusi{" .. p.jenis .. "}{%")
          tex.print(p.text)
          tex.print("}")
        end
      end
    end
    tex.print("\\osnakhirsolusi")
  end
end
