# Versi 0.3: verification of the external review (v0.2)

Base: sumber-latex.tar.gz + versi-0.1.zip + versi-0.2.zip. This zip holds only changed files:
23 chapter files, `cara-pakai.tex` (star table) and `gaya.tex` (`\versibuku` = 0.3).
A private test build (3 lualatex passes) gave no errors and no undefined references.
The 4 overfull boxes were already in v0.2.
Totals: 1047 latihan (6 new ★ in Bab 19 and 21). Item numbers below are **v0.2 numbers**, with the new number in brackets where it changed.

## 1. Mathematical errors: all four confirmed and fixed
- **1.26** CONFIRMED. The book used 2s, but the correct value is s + 1/s. The new key is ((k²+4)²+16k²)/(4k(k²+4)).
  This was checked numerically and against 1.18 (k = 3 gives 313/156). The solution now points to 1.18.
- **Sifat Keterbagian (m)** CONFIRMED: changed to a | bⁿ. Also fixed the stray "x, y" in (h), and "n | 0" now says n ≠ 0.
- **Menelaus** CONFIRMED: X, Y, Z now lie on BC, CA, AB, which matches the ratio and the figure.
  Added a Catatan with the signed version (= −1). The author's proof and wording are unchanged.
- **8.10** CONFIRMED. Part one now holds for all reals. Part two now assumes a, b, c, d > 0, with counterexample (−1, 1, 1, 2).
  The equality cases are now stated separately: (1/3, 2/3, 1, 4/3) for part one and (1, 1, 1, 1) for part two.

## 2. Techniques used but not taught
- **Ceva trigonometri: the review is WRONG.** It is already in Bab 21 as Akibat "Ceva Trigonometri", with a proof (just before §Menelaus). No change.
- **Vieta jumping**: new §15.6 in Bab 15, with a Strategi box and a worked Contoh (x²+y²+1 = kxy gives k = 3).
  10.30 (IMO 1988) moved there [15.42]. 10.32 (OSK 2023) also moved there, re-tagged ★★ isian [15.24], with a "Catatan untuk OSK".
  The Bab 10 hints now point to the new section.
- **Generating functions + roots-of-unity filter**: new §22.6 (theorem with proof, the m = 2 case, a worked Contoh answer 176, brute-force checked).
  22.24 now cites it. Prerequisite: complex numbers / De Moivre, which the book only uses in hints (see proposals).
- **Quadratic residues**: new §13.3.1 Residu Kuadrat (table mod 3–13, Uji Diskriminan with proof, Contoh). 13.14 now cites it and has a second hint.
- **AM-GM proof** (Bab 7): "diserahkan kepada pembaca" is replaced by Cauchy forward-backward induction, in the author's iff-array style.
- **Point F** (Bab 7 geometric proof): now defined as the foot of the perpendicular from D to AO. AF = AD²/AO is now justified by similarity.
  The ordering AF ≤ AD ≤ OE ≤ DE is now justified by hypotenuses.
- 7.40 would have become a trivial corollary, so it now asks for a proof without AM-GM (induction) and then derives AM-GM from it.

## 3. Contoh and Materi
- Bab 1: intro register rewritten, the ABC proof uses k instead of a, D < 0 is mentioned, and x₁.₂ is now x₁,₂.
  "Pemfaktoran Simetris" is now "Identitas Aljabar Penting" (the wrong paragraph is gone), and "Pemfaktoran Khusus" got a new intro line.
- xyz Contoh: CONFIRMED that there is no real triple. The data is now 3, 9, 15 (real example (2,2,−1), xyz = −4). A remark warns about inconsistent data.
- "ciamik": full casework added (signs, the (2,2) exclusion, the check that 6×3 works).
- AIME 1987: now subtracts 30x²+10 directly to get (3x²+1)(y²−10) = 507, without fractions.
- HKIMO 2003: motivation line added.
- Bab 7 duplicate a²+b²+c² ≥ ab+bc+ca: CONFIRMED. It is replaced by "min x + 1/x²", where naive AM-GM fails first and splitting works. The n! Contoh now explains the pairing.
- Bab 10 intro paragraph is now a "Catatan (untuk pembaca lanjut)" box.
- Bab 16 Fakta Dasar (5): now says "segi-n konveks".
- 12.13: the commented-out \koment is removed.

## 4. Solutions
- **20.30** CONFIRMED gap. The angle step is rewritten with directed angles, defined inline, so it no longer depends on where G lies.
- **25.20** CONFIRMED: the negation step is now spelled out.
- **7.51** PARTLY: the figure is meaningful (each segment is one of the means). The solution now reads the figure (Pythagoras, similarity), then finishes algebraically. The statement now describes the construction.

## 5. Stars and hints
- 50 ★ proof items are now tagged ★ + pen ("Dasar (uraian)", `\item[1u]`). A new row was added to the table in cara-pakai.tex. They sort after the ★ isian items, so numbers inside ★ blocks changed.
  (Found 54 ★ proof items, not 55.)
- Moved to ★★ uraian: 7.15 [7.35], 7.16 [7.36], 7.20 [7.37], 25.9 [25.10]. 1.8 moved to ★★ isian [1.13].
- New ★ isian: 3 in Bab 21 (Ceva ratio, Menelaus ×2) and 3 in Bab 19 (Power of a Point ×2, cyclic quad). All were verified by coordinates.
- Spoiler hints rewritten: 4.59 (the ladder is reordered), 21.12 [21.15], 9.10, 13.28, 13.34, 15.36 [15.37] (one 234-character hint split into two lighter ones).

## Already fine or not changed
- 8.11 (QM-AM) stays: in Bab 8 it is a Cauchy-Schwarz exercise, a different proof.
- The review's numerical claims about the other answer keys were not re-checked one by one, except those listed above.

## Left for Brian to decide (proposals, not done)
1. **Hint ladder for ~400 ★★/★★★ items with one hint.** Recommend a dedicated pass, chapter by chapter, adding a lighter first hint (about 2 chapters per session).
2. **Reorder combinatorics 23 → 24 → 22, with PIE in one chapter.** Recommend yes: keep PIE in Bab 24 and make Bab 23's PIE a forward pointer. This renumbers three chapters, so do it on its own.
3. **Prerequisite leaks** (mod used before Bab 13; complex numbers used in Bab 6/22 hints and the new §22.6). Recommend a one-page "Kongruensi singkat" box at the end of Bab 10, plus a "Prasyarat" line under each chapter title.
4. **New OSN toolkit chapters/sections** (LTE, Pell, Schur/Hölder/tangent line/SOS, homothety/spiral similarity, directed angles, Catalan). Recommend starting with LTE (Bab 13), directed angles + homothety (Bab 19/20) and Schur (Bab 8), since OSN uses these most.
5. **Sources**: trace the 138 "Olimpiade.org" items and the 523 unsourced items, and add 2–3 past OSN problems per chapter. Recommend doing the OSN additions first (OSN 2013/2023 sources are already in hand). Tracing needs AoPS access, which the proxy blocks.
6. **"Pemanasan" label** for 22.1–22.3 and 23.1–23.4. This is optional. Recommend leaving them as ★.
7. **Thin chapters** (Bab 9, 23, 26 with no uraian, 29): these grow naturally with item 5.
8. **Same "diserahkan" pattern** in Bab 6 (line 21), Bab 12 (line 265) and Bab 23 (general PIE): not changed this round.
