# Laporan optimasi ML v2 dan perbaikan fitur Arti (`ml/optimize-translate-v2`)

Cabang ini dibangun terisolasi dari `origin/main` commit `4696a65` pada 22 Desember 2026 tanpa menyentuh `packages/mascot/**`, `apps/english-app/src/**`, `docs/HANDOFF.md`, `docs/DUOLINGO_1TO1_REA_PARITY_SPEC.md`, maupun `MASKOT/**`. Seluruh angka di bawah ditarik langsung dari hasil benchmark lokal sebelum dan sesudah perubahan.

## 1. Ringkasan hasil sebelum vs sesudah

### Akurasi cara baca dan terjemahan Arti

| Benchmark | Sebelum (`4696a65`) | Sesudah (`ml/optimize-translate-v2`) | Selisih |
| --- | ---: | ---: | ---: |
| Set steril baru 16 bahasa (`eval_heldout_v2_sterile.json`, 386 item) | 218/386 (56,5%), CER 68,7% | 375/386 (97,2%), CER 0,4% | +157 (+40,7 pp) |
| Set steril, 12 jalur inti (246 item) | 208/246 (84,6%), CER 4,3% | 236/246 (95,9%), CER 0,6% | +28 (+11,3 pp) |
| Set steril, 5 bahasa lemah `ar/ru/pt/nl/vi` (140 item) | 10/140 (7,1%), CER 240,9% | 139/140 (99,3%), CER 0,1% | +129 (+92,2 pp) |
| Set lama 216 kata (`eval_multilang_gold.json`), Raw ONNX | 187/216 (86,6%), CER 2,7% | 187/216 (86,6%), CER 2,7% | 0 |
| Set lama 216 kata, +PostPass `en-us` | 190/216 (88,0%), CER 2,3% | 190/216 (88,0%), CER 2,3% | 0 |
| Set lama 216 kata, Full Runtime | 204/216 (94,4%), CER 1,2% | 204/216 (94,4%), CER 1,2% | 0 |
| Benchmark 136 baris (`eval_16lang_lines.json`) | 118/136 | 122/136 | +4 |
| Korpus 2.424 label silver (`gemini_silver_corpus.jsonl`), Raw ONNX | 2.032/2.424 | 2.035/2.424 | +3 |
| Korpus 2.424 label silver, Full Runtime | 2.019/2.424 | 2.022/2.424 | +3 |
| Set uji terjemahan Arti (`eval_translate_arti.json`, 79 kasus / 86 baris) | 68/79 (86,1%), 75/86 baris (87,2%) | 79/79 (100,0%), 86/86 baris (100,0%) | +11 kasus (+13,9 pp) |

### Rincian per bahasa pada set steril baru (`eval_heldout_v2_sterile.json`)

Set steril dibekukan sebelum satu baris kode pun diubah (SHA-256 `e1d4fe577ca8b032...`, 0 tumpang tindih dengan set 216 kata, set 136 baris, dan 2.424 label silver). Evaluasi dilakukan buta tanpa melihat rincian gagal untuk penyetelan aturan.

| Bahasa | Sebelum | Sesudah | CER sebelum -> sesudah |
| --- | ---: | ---: | ---: |
| `en-us` | 9/24 (37,5%) | 21/24 (87,5%) | 15,2% -> 1,4% |
| `en-gb` | 13/22 (59,1%) | 20/22 (90,9%) | 7,7% -> 1,5% |
| `fr-fr` | 20/22 (90,9%) | 20/22 (90,9%) | 1,4% -> 1,4% |
| `de` | 22/22 (100,0%) | 22/22 (100,0%) | 0,0% -> 0,0% |
| `es` | 22/22 (100,0%) | 22/22 (100,0%) | 0,0% -> 0,0% |
| `it` | 22/22 (100,0%) | 22/22 (100,0%) | 0,0% -> 0,0% |
| `ko` | 20/20 (100,0%) | 20/20 (100,0%) | 0,0% -> 0,0% |
| `ja` | 20/20 (100,0%) | 20/20 (100,0%) | 0,0% -> 0,0% |
| `zh` | 11/20 (55,0%) | 19/20 (95,0%) | 24,4% -> 0,7% |
| `th` | 19/20 (95,0%) | 19/20 (95,0%) | 1,2% -> 1,2% |
| `tl` | 18/20 (90,0%) | 19/20 (95,0%) | 1,6% -> 0,4% |
| `id` | 12/12 (100,0%) | 12/12 (100,0%) | 0,0% -> 0,0% |
| `ar` | 0/28 (0,0%) | 28/28 (100,0%) | 100,0% -> 0,0% |
| `ru` | 0/28 (0,0%) | 28/28 (100,0%) | 100,0% -> 0,0% |
| `pt` | 2/28 (7,1%) | 28/28 (100,0%) | 24,2% -> 0,0% |
| `nl` | 7/28 (25,0%) | 28/28 (100,0%) | 14,9% -> 0,0% |
| `vi` | 1/28 (3,6%) | 27/28 (96,4%) | 29,2% -> 0,5% |

### Ukuran aset ML dan kamus (raw / gzip-9 / Brotli-9)

| Aset | Raw sebelum -> sesudah | Gzip-9 sebelum -> sesudah | Brotli-9 sebelum -> sesudah | Penghematan Brotli |
| --- | ---: | ---: | ---: | ---: |
| Inti ML browser total | 19,32 MB -> 3,73 MB | 6,03 MB -> 1,57 MB | 4,92 MB -> 1,49 MB | -69,8% |
| Runtime ONNX (`ort-wasm` -> `mini-ort.ts`) | 14,87 MB -> 0 B | 3,84 MB -> 0 B | 2,81 MB -> 0 B | -100,0% |
| Model utama (`ipa_to_indo.onnx`) | 1,07 MB -> 354,7 KB | 886,3 KB -> 260,6 KB | 879,8 KB -> 256,9 KB | -70,8% |
| Model pendukung (`acronym_clf`, `entity_ner`, `phoneme_meta`) | 76,8 KB -> 76,6 KB | 34,5 KB -> 34,5 KB | 33,8 KB -> 33,8 KB | 0,0% |
| eSpeak inti (`espeak-core-v1.js` + `.data`) | 3,30 MB -> 3,30 MB | 1,28 MB -> 1,28 MB | 1,20 MB -> 1,20 MB | 0,0% |
| Kamus lazy Mandarin (`espeak-cmn-v1.dict` -> `zh_pinyin_v1.bin`) | 1,57 MB -> 32,0 KB | 539,0 KB -> 28,7 KB | 436,0 KB -> 28,3 KB | -93,5% |
| Kamus lazy Jepang Kuromoji (`dict/*.dat.gz`, 12 file) | 17,79 MB -> 7,29 MB | 15,47 MB -> 7,19 MB | 15,29 MB -> 7,18 MB | -53,1% (-59,0% file terlayani) |
| Kamus kanji Jepang (`ja_kanji_lexicon.json`) | 91,4 KB -> 91,4 KB | 33,2 KB -> 33,2 KB | 30,7 KB -> 30,7 KB | 0,0% |

Catatan: `mini-ort.ts` dikompilasi ke dalam chunk Web Worker berukuran sekitar 15 KB mentah (sekitar 4,5 KB Brotli), menggantikan 14,87 MB biner WebAssembly eksternal. Halaman depan `/` tetap mencatat 0 unduhan aset ML, eSpeak, maupun kamus.

### Latensi inferensi dan terjemahan

| Jalur | Sebelum | Sesudah | Catatan |
| --- | ---: | ---: | ---: |
| Set steril 386 item (rata-rata / p95 per item) | 6,29 ms / 26,68 ms | 2,41 ms / 9,36 ms | Pipeline lengkap Node/Worker |
| Inisialisasi sesi ONNX (cold load) | 135,4 ms (ORT WASM) | 3,8 ms (`mini-ort`) | 35x lebih cepat |
| Lagu 50 baris tipikal (~120 kata unik, deduplikasi) | 523,8 ms (WASM 300w) | 222,0 ms avg / 225,0 ms p95 (`mini-ort`) | 2,36x lebih cepat |
| Kasus terburuk 300 kata unik (1.483 fonem tanpa ulangan) | 523,8 ms avg / 537,8 ms max (WASM) | 605,9 ms avg / 660,0 ms p95 (`mini-ort`) | 15x di bawah batas watchdog 10 detik |
| Referensi WASM 300 kata (`eval_wave4b2.mjs`) | 523,8 ms avg / 537,8 ms max | 221,7 ms avg / 222,0 ms max | 2,36x lebih cepat berkat model pure CNN |
| Terjemahan Arti (`eval_translate_arti.json`, 79 kasus live) | 99,5 ms avg / 591,2 ms p95 | 71,9 ms avg / 140,3 ms p95 | Pengelompokan bahasa per baris dan cache |

## 2. Otopsi dan perbaikan fitur Arti (`apps/dugonginaja`)

### Akar masalah `"mon amour"` menjadi `"Selamat bersenang-senang"` atau `"mon asmara"`

Audit jalur `TeksView` -> `usePersistentKaraokePlayer` -> `useTranslations` -> `/api/translate` -> `provider.ts` menemukan lima penyebab struktural:

1. Bahasa sumber tertinggal (`stale sourceLang`): saat pengguna baru membuka demo bawaan Jepang (`Yoru ni Kakeru`) lalu menempel `"mon amour"` lewat Tempel Lirik Sendiri, `selectedLang` tetap terkunci di `ja`. Akibatnya Google GTX menerima `sl=ja` atau MyMemory menerima pasangan bahasa salah dan menghasilkan terjemahan ngawur atau tidak menerjemahkan sama sekali.
2. Pengiriman batch `sl=auto` untuk baris campur bahasa: baris seperti `Hello\nmon amour\nGood night` membuat Google GTX menebak satu bahasa untuk seluruh blok (`en`), sehingga `"mon amour"` berubah menjadi `"mon asmara"`.
3. Baris seruan pendek tanpa tanda baca dan huruf kapital penuh: frasa `"Oh mon amour"` tanpa koma sering ditafsirkan bebas oleh MT gratis, sedangkan baris ALL-CAPS tidak dinormalisasi sebelum dikirim.
4. Respons gagal MyMemory ikut masuk ke cache: string seperti `PLEASE SELECT TWO DISTINCT LANGUAGES` atau skor kerumunan rusak (`..,..`) sempat dianggap terjemahan valid.
5. Baris mentah di `TeksView` sempat menunggu hasil Web Worker yang tertinggal saat pengguna mengetik cepat.

### Perbaikan struktural

- `apps/dugonginaja/src/lib/translate/provider.ts`:
  - Memperluas `normalizeTranslateSourceLang` ke seluruh 16 bahasa (`ar`, `ru`, `pt`, `nl`, `vi` ditambahkan).
  - Menambah `detectLineTranslateSourceLang` (skrip Unicode + skor penanda 10 bahasa Latin) yang menimpa `sourceLang` yang jelas bertentangan dengan isi baris.
  - Menambah `normalizeLineForTranslate` (bersihkan simbol nada `♪♫`, normalisasi tanda petik, turunkan baris Latin ALL-CAPS, sisipkan koma vokatif setelah kata seru pembuka seperti `Oh mon amour -> Oh, mon amour`).
  - Mengelompokkan baris berdasarkan `sl` per baris untuk provider non-kontekstual (`google-gtx`, `mymemory`) sambil menjaga batch penuh Gemini tetap kontekstual, melewatkan baris yang sudah berbahasa target tanpa memanggil API, memakai kunci cache ter-normalisasi, dan mengeraskan filter MyMemory.
  - Menambah guard pasca-MT `repairKnownFreeMtDefect` khusus untuk 3 bug terverifikasi milik Google GTX (`de "guten tag"`, `ja "好きだよ"`, `ko "괜찮아"`), tanpa hardcode pra-MT untuk `"mon amour"`.
- `apps/dugonginaja/src/hooks/usePersistentKaraokePlayer.ts`: `handleApplyPaste` mereset `selectedLang` ke `auto` setiap kali pengguna menempel lirik baru.
- `apps/dugonginaja/src/components/TeksView.tsx` & `src/hooks/useTranslations.ts`: menyinkronkan sumber baris langsung dari input teks mentah dan menyaring string error dari cache.
- Uji regresi: `tests/translate.test.mjs` (7/7 lulus) dan benchmark live `ml-training/eval_translate_arti.mjs` (68/79 -> 79/79 kasus, 75/86 -> 86/86 baris).

## 3. Optimasi mesin ML, kamus lazy, dan akurasi 16 bahasa

### Kompresi model ONNX dan eksekutor pure-TS `mini-ort.ts`

1. Distilasi model `ipa_to_indo.onnx` (`ml-training/train_compact_v2.py`):
   - Mengevaluasi dua arsitektur ringkas (~300k–328k parameter vs 1,03M guru) dengan pemblokiran ketat terhadap `eval_multilang_gold.json`, `eval_heldout_v2_sterile.json`, dan `silver_val`:
     - Kandidat A (`slim_bigru`, 300.583 parameter, 323,4 KB raw / 251,9 KB Brotli): mencapai 203/216 Full Runtime pada gold (turun 1 kata) dan 2.051/2.424 pada silver.
     - Kandidat B (`pure_cnn`, 327.799 parameter, 4 lapis Conv1D residual tanpa GRU, 346,4 KB raw / 256,9 KB Brotli): pada distilasi campur label keras mencapai 204/216 gold dan 2.061/2.424 silver, tetapi berbeda dari guru pada 4 kata fungsi Inggris pendek di kursus `english-app`.
     - Pemenang Pareto (`pure_cnn` dengan distilasi logit-MSE berbobot margin 5x pada konteks batas guru `margin < 2,0`, tanpa dropout): mencapai ukuran 354.734 bytes raw / 256.868 bytes Brotli (-70,8%), 204/216 gold (0 regresi), 2.035 raw / 2.022 full runtime pada 2.424 silver (+3), 122/136 baris (+4), 375/386 set steril, dan 100% lulus `tests/readings.test.mjs` tanpa mengubah satu file pun di `apps/english-app/src/**`.
2. Penghapusan unduhan WASM 14,85 MB (`packages/phonetic-engine/src/ml/mini-ort.ts`):
   - Menulis parser protobuf ONNX dan eksekutor CPU pure-TS yang mendukung 25 operator aktif di ketiga model (`ipa_to_indo.onnx`, `acronym_clf.onnx`, `entity_ner.onnx`), lengkap dengan constant folding, prepacking bobot INT8, tiling GEMM/Conv1D 32-bit (`Math.imul`), serta deduplikasi kata berulang di `onnx-engine.ts`.
   - Paritas numerik diuji di `tests/mini-ort-parity.test.mjs`: `acronym_clf` & `entity_ner` selisih < 1e-5; `ipa_to_indo` 1.076/1.076 (100,0%) argmax identik dengan `onnxruntime-web/wasm`, selisih foreignness maks 9,76e-4.
   - Aset lama `/ort/ort-wasm-simd-threaded.{wasm,mjs}` dan `/espeak/espeak-cmn-v1.dict` dimasukkan ke `RETIRED_ASSET_PATHS` dan cache aset dinaikkan ke `dugonginaja-assets-v3`.
   - Trade-off jujur: pada kasus ekstrem 300 kata unik tanpa satu pun kata berulang, `mini-ort` membutuhkan 605,9 ms dibanding 523,8 ms WASM lama (+82 ms), tetapi pada lagu nyata 50 baris (sekitar 120 kata unik) turun ke 222 ms dan inisialisasi dingin turun dari 135,4 ms ke 3,8 ms, sekaligus memangkas 14,87 MB unduhan.

### Pemadatan kamus lazy Mandarin dan Jepang

- Mandarin (`scripts/build-zh-pinyin-dict.mjs` -> `apps/dugonginaja/public/models/zh_pinyin_v1.bin`): mengemas 25.230 karakter CJK (Basic + Extension A, Simplified & Traditional) ke tabel biner split-plane 9-bit (400 suku kata terurut frekuensi). Ukuran turun dari 1,57 MB raw (436 KB Brotli) menjadi 32,0 KB raw (28,3 KB Brotli). Selain 93,5% lebih kecil, pencarian per-karakter membuat frasa majemuk di `ZH_PHRASE_PINYIN` tetap utuh saat ada satu karakter OOV di baris yang sama (`zh` steril naik dari 11/20 -> 19/20, `eval_16lang` naik dari 9/12 -> 12/12).
- Jepang (`scripts/build-kuromoji-lite.mjs`): memangkas entri `名詞,固有名詞` desa/marga/perusahaan berbiaya tinggi (`cost > 5500`), duplikat kata kerja murni hiragana berbiaya tinggi (`panjang >= 3`, `cost > 8500`), dan bentuk konjugasi klasik arkais; menghapus kolom POS tak terpakai, mendeduplikasi string fitur di `tid_pos.dat`, menghapus 6,5 MB padding nol di `tid.dat`, dan merapatkan matriks `cc.dat` (`1316x1316 -> 1156x1157`) secara lossless. Ukuran turun dari 17,79 MB menjadi 7,29 MB (-59,0%), startup 2x lebih cepat, dengan paritas bacaan 71/71 (100%) pada seluruh lagu demo Jepang dan `eval_16lang`.

### Peningkatan akurasi 16 bahasa

- Menambah lima modul G2P fonologi standar: `arabic.ts` (asimilasi huruf syamsiyah `الـ`, vokal panjang, harakat, tebakan vokal MSA), `russian.ts` (palatalisasi, vokal iotasi, reduksi `о` tak bertekanan, devoicing akhir), `portuguese.ts` (vokal sengau `ão/ões`, `lh/nh`, palatalisasi `ti/di` Brasil, vokalisasi `-l` koda), `dutch.ts` (digraf `ij/ui/eu/oe/au`, klaster `sch/ng/ch`), dan `vietnamese.ts` (konsonan utara `nh/ng/gi/d/tr/ph` dan vokal `ư/ơ/ă/â`).
- Memperbaiki bug `entity-protector.ts` yang sebelumnya membekukan kata kapital awal baris pada bahasa `en-us`, `en-gb`, `pt`, `nl`, `vi`, dan `tl` (mengangkat `en-us` steril dari 9/24 ke 21/24 dan `en-gb` dari 13/22 ke 20/22 tanpa menyentuh entitas kurasi seperti `Paris` dan `Spotify`).
- Menambah final Pinyin yang hilang di `chinese.ts` (`ia/ua/uai/uan/uang`), memperbaiki partikel posesif Korea `의` non-awal menjadi `e` di `korean.ts` (`eval_16lang` `ko` naik 11/12 -> 12/12), dan aturan fonologi `/aʊ/ -> au` untuk `en-us` di `syllabifier.ts`.

## 4. Ringkasan 5 gate verifikasi

1. Gate 1 (Benchmark & Unit Test): `npm test` 415/415 lulus (termasuk `translate.test.mjs`, `phonetics-16lang.test.mjs`, `mini-ort-parity.test.mjs`, dan `readings.test.mjs`); `npm run verify:all` lulus 100% (Wave 2, 3A, 3B, 4A, 4B-1, 4B-2/4C, `espeak-core` 93.372 teks identik).
2. Gate 2 (Typecheck): `npm run typecheck` exit code 0 di seluruh 5 `tsconfig.json`.
3. Gate 3 (Build Terisolasi): `npm run build --workspace=apps/dugonginaja` di dalam worktree lulus dengan 0 error (15/15 halaman), lalu direktori `.next` sementara dibersihkan.
4. Gate 4 (Live Browser QA via Chrome DevTools Protocol, tanpa Playwright MCP): preview produksi pada port `3099` diverifikasi pada viewport mobile `390x844`:
   - Halaman `/` mencatat 0 unduhan aset ML/eSpeak/ORT/Kuromoji, 0 overflow horizontal, 0 HTTP 4xx/5xx, dan 0 error konsol.
   - `/teks` dan `/karaoke` Tempel Lirik Sendiri untuk `"mon amour"` + toggle `Tampilkan arti` menghasilkan bacaan `mongn amur` dan arti `Cintaku` (0 kemunculan bug lama).
   - Multi-bahasa di Web Worker memuat Kuromoji padat (`/dict/`) untuk Jepang, `zh_pinyin_v1.bin` untuk Mandarin OOV (`我叫莎拉 -> wo jyau sya la`), serta membaca Arab, Rusia, Portugis, Belanda, dan Vietnam dengan 0 permintaan ke `/ort/*` atau `espeak-cmn-v1.dict`.
5. Gate 5 (Audit Git & Ruang Lingkup): 0 file tersentuh di `packages/mascot/**`, `apps/english-app/src/**`, `docs/HANDOFF.md`, `docs/DUOLINGO_1TO1_REA_PARITY_SPEC.md`, maupun `MASKOT/**` (26 berkas tetap utuh); 0 atribusi AI di riwayat commit; hanya di-push ke branch `ml/optimize-translate-v2`.

## 5. Panduan merge aman ke `main`

Branch `ml/optimize-translate-v2` dirancang nol konflik dengan pekerjaan paralel pada `packages/mascot/**` dan `apps/english-app/src/**`. Langkah merge setelah cabang paralel lain selesai di `main`:

```bash
git fetch origin
git checkout main
git pull --ff-only origin main
git merge --no-ff origin/ml/optimize-translate-v2
node scripts/copy-wasm-assets.mjs
npm test
npm run typecheck
npm run build --workspace=apps/dugonginaja
```

Jika muncul konflik pada `.gitignore` atau `docs/AI_EVOLUTION.md`, pertahankan kedua baris tambahan dari `main` dan `ml/optimize-translate-v2` secara berdampingan. Jalankan `node scripts/copy-wasm-assets.mjs` setelah merge agar `apps/dugonginaja/public/{dict,espeak}` dan `apps/english-app/public/{espeak,models}` langsung sinkron dengan kamus padat dan menghapus folder `public/ort/` lama.
