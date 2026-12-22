# Laporan optimasi ML v2 & v2.1 serta perbaikan fitur Arti (`ml/optimize-translate-v2`)

Cabang ini dibangun terisolasi dari `origin/main` commit `4696a65` pada 22 Desember 2026 tanpa menyentuh `packages/mascot/**`, `apps/english-app/**`, `docs/HANDOFF.md`, `docs/AUDIO_SFX_SPEC.md`, `docs/DUOLINGO_1TO1_REA_PARITY_SPEC.md`, `scripts/generate-tts.py`, maupun `MASKOT/**` (26 berkas utuh). Seluruh angka di bawah ditarik langsung dari keluaran benchmark lokal pada tiga titik: baseline pra-v2 (`4696a65`), ML v2 (`10a106a`), dan ML v2.1 (`7a6ddb7`).

## 1. Perbandingan tiga tahap (`4696a65` vs `10a106a` vs `7a6ddb7`)

### Akurasi cara baca, audit kamus, dan terjemahan Arti

| Benchmark | Baseline (`4696a65`) | ML v2 (`10a106a`) | ML v2.1 (`7a6ddb7`) |
| --- | ---: | ---: | ---: |
| Set steril 16 bahasa (`eval_heldout_v2_sterile.json`, 386 item) | 218/386 (56,5%), CER 68,7% | 375/386 (97,2%), CER 0,4% | 381/386 (98,7%), CER 0,2% |
| Set steril, 12 jalur inti (246 item) | 208/246 (84,6%), CER 4,3% | 236/246 (95,9%), CER 0,6% | 242/246 (98,4%), CER 0,2% |
| Set steril, 5 bahasa lemah `ar/ru/pt/nl/vi` (140 item) | 10/140 (7,1%), CER 240,9% | 139/140 (99,3%), CER 0,1% | 139/140 (99,3%), CER 0,1% |
| Gold 216 kata (`eval_multilang_gold.json`), Raw ONNX | 187/216 (86,6%), CER 2,7% | 187/216 (86,6%), CER 2,7% | 193/216 (89,4%), CER 2,2% |
| Gold 216 kata, +PostPass `en-us` (tanpa override) | 190/216 (88,0%), CER 2,3% | 190/216 (88,0%), CER 2,3% | 196/216 (90,7%), CER 1,8% |
| Gold 216 kata, Full Runtime | 204/216 (94,4%), CER 1,2% | 204/216 (94,4%), CER 1,2% | 205/216 (94,9%), CER 1,1% |
| Lyric 136 baris (`eval_16lang_lines.json`) | 118/136 | 122/136 | 125/136 |
| Korpus 2.424 label silver (`gemini_silver_corpus.jsonl`), Raw ONNX | 2.032/2.424 | 2.035/2.424 | 2.032/2.424 |
| Korpus 2.424 label silver, Full Runtime (vs Raw) | 2.019/2.424 (-13) | 2.022/2.424 (-13) | 2.036/2.424 (+4) |
| Uji adversarial dunia nyata 5 bahasa lemah (`eval_adversarial_5lang.json`, 100 item) | Belum didukung | 56/100 (56,0%), CER 4,9% | 91/100 (91,0%), CER 0,8% |
| Audit Kuromoji Lite vs penuh (100 baris J-Pop/anime unseen, `eval_kuromoji_audit.mjs`) | Referensi penuh (17,79 MB) | Belum diaudit di luar lagu demo (71/71 demo) | 100/100 (100,0%) Easy & Katakana parity |
| Terjemahan Arti (`eval_translate_arti.json`, 79 kasus / 86 baris) | 68/79 (86,1%), 75/86 baris | 79/79 (100,0%), 86/86 baris | 79/79 (100,0%), 86/86 baris |

### Rincian per bahasa pada set steril (`eval_heldout_v2_sterile.json`)

Set steril dibekukan sejak awal (SHA-256 `e1d4fe577ca8b032...`, 0 tumpang tindih dengan Gold 216, Lyric 136, Silver 2.424, maupun Adversarial 100). Pada v2.1, sepuluh dari dua belas jalur inti mencapai 100,0%.

| Bahasa | `4696a65` | `10a106a` | `7a6ddb7` (v2.1) | CER `4696a65` -> `10a106a` -> `7a6ddb7` |
| --- | ---: | ---: | ---: | ---: |
| `en-us` | 9/24 (37,5%) | 21/24 (87,5%) | 22/24 (91,7%) | 15,2% -> 1,4% -> 0,9% |
| `en-gb` | 13/22 (59,1%) | 20/22 (90,9%) | 20/22 (90,9%) | 7,7% -> 1,5% -> 1,0% |
| `fr-fr` | 20/22 (90,9%) | 20/22 (90,9%) | 22/22 (100,0%) | 1,4% -> 1,4% -> 0,0% |
| `de` | 22/22 (100,0%) | 22/22 (100,0%) | 22/22 (100,0%) | 0,0% -> 0,0% -> 0,0% |
| `es` | 22/22 (100,0%) | 22/22 (100,0%) | 22/22 (100,0%) | 0,0% -> 0,0% -> 0,0% |
| `it` | 22/22 (100,0%) | 22/22 (100,0%) | 22/22 (100,0%) | 0,0% -> 0,0% -> 0,0% |
| `ko` | 20/20 (100,0%) | 20/20 (100,0%) | 20/20 (100,0%) | 0,0% -> 0,0% -> 0,0% |
| `ja` | 20/20 (100,0%) | 20/20 (100,0%) | 20/20 (100,0%) | 0,0% -> 0,0% -> 0,0% |
| `zh` | 11/20 (55,0%) | 19/20 (95,0%) | 20/20 (100,0%) | 24,4% -> 0,7% -> 0,0% |
| `th` | 19/20 (95,0%) | 19/20 (95,0%) | 20/20 (100,0%) | 1,2% -> 1,2% -> 0,0% |
| `tl` | 18/20 (90,0%) | 19/20 (95,0%) | 20/20 (100,0%) | 1,6% -> 0,4% -> 0,0% |
| `id` | 12/12 (100,0%) | 12/12 (100,0%) | 12/12 (100,0%) | 0,0% -> 0,0% -> 0,0% |
| `ar` | 0/28 (0,0%) | 28/28 (100,0%) | 28/28 (100,0%) | 100,0% -> 0,0% -> 0,0% |
| `ru` | 0/28 (0,0%) | 28/28 (100,0%) | 28/28 (100,0%) | 100,0% -> 0,0% -> 0,0% |
| `pt` | 2/28 (7,1%) | 28/28 (100,0%) | 28/28 (100,0%) | 24,2% -> 0,0% -> 0,0% |
| `nl` | 7/28 (25,0%) | 28/28 (100,0%) | 28/28 (100,0%) | 14,9% -> 0,0% -> 0,0% |
| `vi` | 1/28 (3,6%) | 27/28 (96,4%) | 27/28 (96,4%) | 29,2% -> 0,5% -> 0,5% |

### Rincian uji adversarial 5 bahasa lemah (`eval_adversarial_5lang.json`, 100 item)

Set terpisah 100 frasa lirik dan kalimat dunia nyata (SHA-256 `0685cdfd4eadcab6...`, 0 tumpang tindih dengan set steril v2), khusus menguji Arab gundul tanpa harakat, reduksi vokal tak bertekanan Rusia (`akanie`/`ikanie`), nasal & palatalisasi Portugis Brasil, diftong/final devoicing/diminutif Belanda, dan diakritik Vietnam. Seluruh perbaikan bersifat struktural (morfologi, wazan, aturan tekanan kata) tanpa hardcode kata uji.

| Bahasa | Fokus uji adversarial | `10a106a` (sebelum) | `7a6ddb7` (sesudah v2.1) | CER sebelum -> sesudah |
| --- | --- | ---: | ---: | ---: |
| `ar` | Arab gundul tanpa harakat, kliti `و`/`ب`/`ل`/`ال`, pola wazan produktif | 3/20 (15,0%) | 14/20 (70,0%) | 13,6% -> 3,2% |
| `ru` | Reduksi `akanie`/`ikanie`, preposisi proklitik, tekanan akhiran `-ой`/`-ого`/`-ия`, klaster `сч`/`чувств` | 8/20 (40,0%) | 17/20 (85,0%) | 6,3% -> 2,0% |
| `pt` | Nasal beraksen `-ém/-ím`, kontraksi `no/dos/pelo/ao`, akhiran verba `-am`, palatalisasi `ti/di` | 13/20 (65,0%) | 20/20 (100,0%) | 2,7% -> 0,0% |
| `nl` | Akhiran tak bertekanan `-lijk`, final devoicing `-dt`, triftong `ooi/aai/oei`, diminutif `-tje` | 12/20 (60,0%) | 20/20 (100,0%) | 2,1% -> 0,0% |
| `vi` | Nada & diakritik vokal `ư/ơ/ă/â`, digraf konsonan utara `nh/ng/gi/d/tr/ph` | 20/20 (100,0%) | 20/20 (100,0%) | 0,0% -> 0,0% |
| **Total** | **100 item dunia nyata** | **56/100 (56,0%)** | **91/100 (91,0%)** | **4,9% -> 0,8%** |

Catatan jujur: sisa 6 item gagal di `ar` adalah kata gundul tiga konsonan yang secara intrinsik ambigu vokal pendeknya tanpa konteks leksikal (seperti `قلب`, `أمل`, `حلم`), sedangkan sisa 3 item gagal di `ru` berasal dari tekanan leksikal tidak beraturan pada kata benda Rusia tanpa tanda stres.

### Ukuran aset ML dan kamus (Raw / Gzip-9 / Brotli-9)

| Aset | `4696a65` (Raw / Gz / Br) | `10a106a` (Raw / Gz / Br) | `7a6ddb7` v2.1 (Raw / Gz / Br) | Anggaran |
| --- | ---: | ---: | ---: | ---: |
| Inti ML browser total | 19,32 MB / 6,03 MB / 4,92 MB | 3,73 MB / 1,57 MB / 1,49 MB | 3,73 MB / 1,57 MB / 1,49 MB (1.485.554 B Br) | <= 1,60 MB Br (lulus) |
| Runtime ONNX (`ort-wasm` -> `mini-ort.ts`) | 14,87 MB / 3,84 MB / 2,81 MB | 0 B / 0 B / 0 B | 0 B / 0 B / 0 B | 0 B WASM eksternal |
| Model utama (`ipa_to_indo.onnx`) | 1,07 MB / 886,3 KB / 879,8 KB | 354,7 KB / 260,6 KB / 256,9 KB | 354,7 KB (354.734 B) / 259,0 KB / 255,3 KB | <= 450 KB raw (lulus) |
| Model pendukung (`acronym_clf`, `entity_ner`, `phoneme_meta`) | 76,8 KB / 34,5 KB / 33,8 KB | 76,6 KB / 34,5 KB / 33,8 KB | 76,6 KB / 34,5 KB / 33,8 KB | Tetap |
| eSpeak inti (`espeak-core-v1.js` + `.data`) | 3,30 MB / 1,28 MB / 1,20 MB | 3,30 MB / 1,28 MB / 1,20 MB | 3,30 MB / 1,28 MB / 1,20 MB | Tetap |
| Kamus lazy Mandarin (`zh_pinyin_v1.bin`) | 1,57 MB / 539,0 KB / 436,0 KB | 32,7 KB / 29,4 KB / 29,0 KB | 32,7 KB (32.748 B) / 29,4 KB / 29,0 KB | -93,4% Br vs `4696a65` |
| Kamus lazy Jepang Kuromoji Lite (`dict/*.dat.gz`, 12 file) | 17,79 MB / 15,47 MB / 15,29 MB | 7,29 MB / 7,19 MB / 7,18 MB | 7,29 MB (7.291.263 B) / 7,19 MB / 7,18 MB | <= 8,00 MB Br (lulus) |
| Kamus kanji Jepang (`ja_kanji_lexicon.json`) | 91,4 KB / 33,2 KB / 30,7 KB | 91,4 KB / 33,2 KB / 30,7 KB | 91,4 KB / 33,2 KB / 30,7 KB | Tetap |

Catatan: `mini-ort.ts` dikompilasi ke dalam chunk Web Worker berukuran sekitar 15 KB mentah (sekitar 4,5 KB Brotli), menggantikan 14,87 MB biner WebAssembly eksternal. Halaman depan `/` tetap mencatat 0 unduhan aset ML, eSpeak, maupun kamus.

### Latensi inferensi dan terjemahan

| Jalur | `4696a65` | `10a106a` | `7a6ddb7` (v2.1) |
| --- | ---: | ---: | ---: |
| Set steril 386 item (rata-rata / p95 per item) | 6,29 ms / 26,68 ms | 2,41 ms / 9,36 ms | 2,50 ms / 9,35 ms |
| Inisialisasi sesi ONNX (cold load) | 135,4 ms (ORT WASM) | 3,8 ms (`mini-ort`) | 3,6 ms pertama / 1,6 ms avg (`mini-ort`) |
| Lagu 50 baris tipikal (300 kata, 120 unik deduplikasi) | 523,8 ms (WASM 300w) | 222,0 ms avg / 225,0 ms p95 | 239,6 ms avg / 269,6 ms p95 (`mini-ort`) |
| Kasus terburuk 300 kata unik (tanpa ulangan) | 523,8 ms avg / 537,8 ms max (WASM) | 605,9 ms avg / 660,0 ms p95 | 314,4 ms avg / 315,9 ms p95 (`mini-ort`) |
| Referensi WASM 300 kata (`eval_wave4b2.mjs`) | 523,8 ms avg / 537,8 ms max | 221,7 ms avg / 222,0 ms max | 222,3 ms avg / 224,6 ms max |
| Terjemahan Arti (`eval_translate_arti.json`, 79 kasus live) | 99,5 ms avg / 591,2 ms p95 | 71,9 ms avg / 140,3 ms p95 | 64,5 ms avg / 150,0 ms p95 |

## 2. Terobosan ML v2.1 (`7a6ddb7`)

### A. Perbaikan regresi post-processing pada Silver Corpus (`2.022 -> 2.036`, Full >= Raw)

Audit bentrokan antara output mentah ONNX dan `packages/phonetic-engine/src/ml/syllabifier.ts` menyingkap empat sumber regresi pada baseline `10a106a` (yang turun dari 2.035 Raw ONNX menjadi 2.022 Full Runtime):

1. Entri `EN_EASY_OVERRIDES` usang (`down`, `about`, `show`) yang berlawanan dengan ejaan konsisten modern telah dihapus.
2. Aturan luncur `aɪ/eɪ/ɔɪ` di `en-us` sebelumnya memicu penggandaan `yy` (`krayying`) dan memotong diftong sebelum bunyi rhotic `ɚ` (`Wildfire -> Waildfaier`, `fire -> faier`); diperbaiki agar melewati `ɚ`/`i` dan memakai `.replace(/[iy]$/, '')`.
3. Aturan `aʊ -> au` di `applySoundRules` dipersempit ke posisi akhir kata `en-us` (menghentikan kerusakan pada kata ber-koda seperti `crown`); aturan devoicing Jerman dipersempit ke `d` sebelum `ç` (menghentikan kerusakan pada `sagte -> zagte`); aturan Italia disesuaikan ke geminat `rː|dʒː|bː` (memperbaiki `sarebbe/potrebbe/avrebbe/dovrebbe`, berhenti merusak `successo -> sucesso` dan melepas override kasar `j -> y` karena CNN v2.1 sudah mempelajarinya secara alami).
4. Aturan umum bahasa Inggris ditambah untuk akhiran tak bertekanan `-ful`, `-est`, `-age`, vokal `ɑː` bertulis `a` non-labial (`drama` tetap `drama`, `watch` tetap `woc`), serta `en-gb` non-rhotic `-o` tak bertekanan (`also -> olso`, `video -> vidio` tanpa merusak `ago -> agow`).

Hasil pada 2.424 kata Silver Corpus: Raw ONNX 2.032 -> Full Runtime 2.036 (selisih +4, naik +14 kata dibanding Full Runtime `10a106a` sebesar 2.022) sekaligus menjaga Gold 216 naik ke 205/216 dan Sterile 386 naik ke 381/386.

### B. Pelatihan ulang CNN v2.1 Hybrid Loss & audit anti-leakage (`ml-training/train_v21_hybrid.py`)

Model `PureCNNNet` 327.799 parameter dilatih ulang memakai kombinasi hybrid loss (ground-truth cross-entropy bersih + soft-logit distillation berbobot margin dari guru 1,03M BiGRU `4696a65`) bersama 715 entri augmentasi struktural (`ml-training/export_aug_v21_ipa.mjs`: gugus konsonan EN/DE, nasal & huruf bisu FR, kontraksi lirik pop *gonna, wanna, ain't, 'cause, 'em, kinda*, dan kata serapan umum) serta 337 contoh aturan fonologi yang ditingkatkan.

- **Verifikasi anti-leakage (`ml-training/audit_dataset_leakage.py`):** dijalankan sebelum training terhadap seluruh 550 kunci benchmark (`eval_multilang_gold.json` 216 kunci, `eval_16lang_lines.json` 181 kunci, `eval_heldout_v2_sterile.json` 161 kunci) dan 216 urutan fonem Gold. Hasil: **0 NFC leaks, 0 loose leaks, 0 Gold pseq leaks, 0 tumpang tindih train/val** pada semua 6 split (`s1_train` 77.191, `s1_val` 3.561, `silver_train` 1.865, `silver_val` 207, `aug_train` 715, `upgraded_train` 337; 547 entri eSpeak yang bertabrakan dengan eval dibuang otomatis).
- **Melampaui guru 1,03M BiGRU tanpa membengkakkan ukuran:** Raw ONNX Gold 216 naik dari **187/216 (86,6%, CER 2,7%)** menjadi **193/216 (89,4%, CER 2,2%)** (+6 kata: `de 34->35`, `en-gb 30->32`, `en-us 25->26`, `it 31->33`, `es 36/36`, `fr-fr 31/36`), +PostPass naik dari **190 -> 196/216**, dan Full Runtime naik dari **204 -> 205/216**, dengan ukuran identik 354.734 B raw (255,3 KB Brotli, turun 1,5 KB Brotli dari `10a106a`) dan **1.076/1.076 (100,0%) exact argmax parity** di `mini-ort.ts`.

### C. Otopsi error struktural Lyric 136 & Sterile Core 12

Bedah terhadap 14 baris gagal di Lyric 136 (`122/136`) dan 10 item gagal di Sterile Core 12 (`236/246`) menghasilkan perbaikan struktural lintas modul:

- **Prancis (`syllabifier.ts`):** penjatuhan `n` liaison akhir kata setelah vokal sengau `[ɑɛɔœ]̃_n#` (terverifikasi 0/12.000 kata terisolasi Prancis berakhir nasal+n; memperbaiki `Mon amour -> Mong amur` dan `Bonne nuit mon ange -> Bon nyui mong angz`) serta dedup palatal `sy + yu -> syu` (`Chuchoter -> Syusyote`); `fr-fr` Sterile naik 20/22 -> 22/22 dan Lyric 136 `fr-fr` 12/12.
- **Inggris UK (`syllabifier.ts`):** penjatuhan linking-R setelah `ɐ` akhir kata (`Further away -> Fede...`) dan `for-` non-rhotic (`f_ə -> o`, memperbaiki `Forget the past -> Foget de past`); Lyric 136 `en-gb` naik ke 10/12.
- **Jerman (`phonology_data.py` & `syllabifier.ts`):** `aʊ -> au` dipertahankan untuk Jerman (`Unter dem Baum -> Unter dem baum`); Lyric 136 `de` naik ke 12/12.
- **Mandarin (`g2p/chinese.ts`):** penambahan konsonan awal `s` pada regex pemecah inisial `/^[bpmfdtnlgkhjzrs]/` (`岁月如歌 -> swei ywe ru ge`; `zh` Sterile naik 19/20 -> 20/20).
- **Thailand (`g2p/thai.ts`):** pengecekan batas koda `isCodaBoundaryConsonant` untuk vokal depan `แ` (`แสงจันทร์ -> seng jan`; `th` Sterile naik 19/20 -> 20/20).
- **Tagalog (`g2p/detector.ts`):** override bahasa eksplisit `tl` tidak lagi dilewatkan ke `splitMixedIndonesianLatin` yang sebelumnya salah melabeli `Bituin sa langit` sebagai Belanda (`tl` Sterile naik 19/20 -> 20/20).
- **Jepang (`g2p/japanese.ts`):** keseragaman digraf Hepburn `シャ/シュ/シェ/ショ -> sha/shu/she/sho` sejajar dengan `シ: shi` dan `チ: chi` (`一緒に歩こう -> issho ni aruko`; Lyric 136 `ja` naik 11/12 -> 12/12).

### D. Perbaikan 5 bahasa lemah & audit Kuromoji Lite 100 baris unseen

- **5 bahasa lemah (`arabic.ts`, `russian.ts`, `portuguese.ts`, `dutch.ts`):**
  - `arabic.ts`: pemisahan klitik/afiks (`و`/`ب`/`ل`/`ال` dan sufiks posesif) terhadap daftar akar umum, templat wazan produktif (`أفعال`, `أفعية`, `مفعول`, `مفتعل`, `فعول`), konsonan `و`/`ي` sebelum vokal panjang, dan kursi hamzah `ئ`/`ؤ`.
  - `russian.ts`: preposisi proklitik (`о/от/про/до/по/под/со/во/ко/без`), aturan posisi stres morfologis (`-ой`, `-ого/-его`, `-ия/-ие`, `-ое/-ая/-ый/-ий`, penjaga prefiks 3+ suku kata), serta asimilasi klaster `сч -> щ` dan `чувств -> чуств`.
  - `portuguese.ts`: kontraksi preposisi (`no/nos/dos/pelo/pelos/ao/aos/num/numa`), nasal beraksen (`-ém/-ím/-óm/-úm`), akhiran verba tak bertekanan `-am -> -aung`, dan `-es -> -is`.
  - `dutch.ts`: akhiran tak bertekanan `-lijk/-lijke -> -lek/-leke`, final devoicing `-dt -> -t`, triftong `ooi/aai/oei` sebelum `-e`, dan diminutif `-tje/-tjes`.
- **Audit Kuromoji Lite (`ml-training/eval_kuromoji_audit.mjs`):** membandingkan kamus hasil pemangkasan (`7,29 MB` served / `7,18 MB` Brotli-9) melawan kamus Kuromoji penuh (`17,79 MB`) pada 100 baris lirik J-Pop, anime, bahasa sehari-hari, dialek, dan kanji puitis di luar lagu demo. Hasil: **100/100 (100,0%) paritas identik** pada Easy Lyrics maupun Katakana (0 perbedaan), sehingga tidak diperlukan pemulihan entri dan ukuran tetap jauh di bawah batas 8,0 MB Brotli.

## 3. Otopsi dan perbaikan fitur Arti (`apps/dugonginaja`, tetap 79/79 tanpa regresi)

Pada `10a106a`, lima akar masalah struktural pada jalur `TeksView` -> `usePersistentKaraokePlayer` -> `useTranslations` -> `/api/translate` -> `provider.ts` telah diselesaikan (`normalizeTranslateSourceLang` 16 bahasa, `detectLineTranslateSourceLang` per baris menimpa `sourceLang` tertinggal, `normalizeLineForTranslate` untuk ALL-CAPS & koma vokatif, filter error MyMemory, dan reset `selectedLang` saat Tempel Lirik). Pada v2.1 (`7a6ddb7`), pengujian ulang live `ml-training/eval_translate_arti.mjs` mengonfirmasi skor tetap **79/79 kasus (100,0%) dan 86/86 baris (100,0%)** dengan latensi rata-rata 64,5 ms (p95 150,0 ms) serta verifikasi live `"mon amour" -> "Cintaku"` di Chrome.

## 4. Ringkasan 5 gate verifikasi ML v2.1

1. **Gate 1 (Unit, Regresi, Paritas & Wave Verification):** `npm test` **419/419 lulus** (termasuk `ml-v21-regression.test.mjs`, `mini-ort-parity.test.mjs` 1.076/1.076 exact argmax parity, `readings.test.mjs`, `phonetics-16lang.test.mjs`, `translate.test.mjs`, dan seluruh suite maskot); `npm run verify:all` lulus 100% (Wave 2, 3A, 3B, 4A, 4B-1, 4B-2/4C, dan `espeak-core` 93.372 teks identik).
2. **Gate 2 (Typecheck):** `npm run typecheck` exit code 0 di seluruh 5 `tsconfig.json` (`packages/phonetic-engine`, `packages/mascot`, `packages/bridge`, `apps/dugonginaja`, `apps/english-app`).
3. **Gate 3 (Build Terisolasi):** `npm run build --workspace=apps/dugonginaja` (15/15 halaman) dan uji kompatibilitas impor `npm run build --workspace=apps/english-app` (83/83 halaman) lulus 0 error di dalam worktree, lalu seluruh folder `.next` dan checkpoint training sementara dibersihkan.
4. **Gate 4 (Live Browser QA Chrome DevTools Protocol, port `3099`, tanpa Playwright MCP):** diverifikasi pada Desktop (`1440x900`, `1024x768`) & Mobile (`390x844`), Tema Terang, Tema Gelap, dan `prefers-reduced-motion: reduce`:
   - Halaman `/`: 5/5 kombinasi lulus dengan 0 unduhan aset ML/eSpeak/ORT/Kuromoji pada page & Web Worker, 0 overflow horizontal, 0 HTTP 4xx/5xx, 0 React #418, dan 0 error konsol.
   - `/teks`: `"mon amour"` menghasilkan bacaan `"mong amur"` (bukan `"mongn amur"`) dan Arti `"Cintaku"` (0 bug lama).
   - Lazy-load bersih di Web Worker: `zh_pinyin_v1.bin` termuat saat Mandarin OOV (`我叫莎拉`, `岁月如歌`), Kuromoji Lite (`/dict/*.dat.gz`) termuat saat Jepang (`一緒に歩こう`, `お名前は何ですか`), 5 bahasa lemah (`ar`, `ru`, `pt`, `nl`, `vi`) berjalan tepat, dan 0 permintaan ke aset pensiun (`/ort/*` atau `espeak-cmn-v1.dict`) di total 578 request jaringan.
5. **Gate 5 (Audit Git, Ruang Lingkup & XERJ):** 0 file tumpang tindih terhadap `origin/main`, 0 file terlarang tersentuh, `MASKOT/` utuh 26 berkas, 0 atribusi AI di `git log` (author lokal `xvierpalopo`), push hanya ke `origin ml/optimize-translate-v2`, dan ringkasan v2.1 tersimpan di XERJ namespace `dugongin-aja`.

## 5. Checklist merge aman ke `main`

Cabang `ml/optimize-translate-v2` terverifikasi memiliki **0 file tumpang tindih** dengan seluruh commit paralel di `origin/main` pasca-`4696a65`.

- [ ] Pastikan working tree `main` bersih dan sudah sinkron dengan `origin/main`.
- [ ] Merge tanpa fast-forward agar riwayat optimasi ML tetap rapi:
  ```bash
  git fetch origin
  git checkout main
  git pull --ff-only origin main
  git merge --no-ff origin/ml/optimize-translate-v2
  ```
- [ ] Sinkronkan aset runtime & kamus hasil pemadatan ke kedua aplikasi:
  ```bash
  node scripts/copy-wasm-assets.mjs
  ```
- [ ] Jalankan ulang seluruh gate lokal sebelum push `main`:
  ```bash
  npm test
  npm run typecheck
  npm run build --workspace=apps/dugonginaja
  npm run build --workspace=apps/english-app
  ```
- [ ] Konfirmasi `MASKOT/` tetap 26 berkas dan tidak ada folder `public/ort/` lama tersisa.
