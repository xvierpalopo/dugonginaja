# DugonginAja Handoff

## Mulai dari sini

Kondisi per 25 Desember 2026. Bagian ini yang berlaku kalau isinya berbeda dengan catatan lama di bawah.

**Tujuan.** Demo langsung untuk hackathon dan portofolio, di ponsel 390×844 dan desktop. Kelancaran alur demo didahulukan di atas jumlah materi.

**Status.** Tiga wave selesai di `main`: `f35afee`, `89dcc20`, dan `2917f3d`. Saat catatan ini ditulis, ketiganya belum di-push (`origin/main` masih di `0249855`), jadi situs Vercel belum punya Pelajaran dari Lagu. Cek dengan `git status -sb`.

### Langkah berikutnya

1. Push `main` setelah pemilik repo memintanya.
2. Setelah Vercel selesai, buka `/lagu/ko-blueming` dan `/licenses.txt`. Lalu coba tautan bolak-balik: **Nyanyikan di DugonginAja** di akhir pelajaran, dan **Belajar** di panggung karaoke.
3. Uji di ponsel fisik: video mulai sendiri atau butuh satu ketukan, mikrofon, dan suara rekaman. Di iPhone, periksa juga layar “Tangkap katanya”.
4. Pasang batas biaya di akun Google pemilik `GEMINI_API_KEY`.
5. Minta penutur asli Korea dan Jepang memeriksa 12 kalimat di `apps/english-app/src/data/song-lessons.ts`.
6. Latih demo tiga menit dari `README.md` dengan stopwatch. Urutannya sudah lolos uji otomatis, tetapi waktunya masih perkiraan.

### Menjalankan dan memeriksa

| Perintah | Hasil terakhir |
| --- | --- |
| `npm run dev` dan `npm run dev:english` | Port 3000 dan 3001, saling terhubung |
| `npm test` | 657 lulus, 0 gagal |
| `npm run typecheck` | exit 0 |
| `npm run verify:all` | exit 0 |
| `npm run build` dan `npm run build:english` | exit 0 |

Setelah `verify:all` terakhir ada perubahan kecil di hitung mundur karaoke. Semua bagiannya diulang sesudah itu, kecuali `verify-espeak-core.mjs`, yang tidak menyentuh kode tersebut.

Build produksi menautkan kedua aplikasi ke alamat Vercel. Untuk demo build produksi di komputer sendiri, isi `NEXT_PUBLIC_DUGONGINAJA_URL` dan `NEXT_PUBLIC_ENGLISH_APP_URL` sebelum build. Contohnya ada di `.env.example`.

### Keputusan yang sudah dibuat

- Kode memakai GPL-3.0, disetujui pemilik repo pada 25 Desember 2026. Karakter, logo, dan rekaman suara tidak termasuk (`THIRD_PARTY_NOTICES.md`).
- Sistem hati dihapus. Jawaban salah tidak menghentikan pelajaran.
- XP hanya dari soal. Video selalu terlihat, minimal 200×200 px, dan tidak pernah mengunci kuis.
- Pelajaran dari Lagu tidak memuat lirik. Kalimat latihannya ditulis sendiri.
- Data belajar tetap di perangkat. Login dan sinkronisasi belum dikerjakan.

### Aturan kerja

- Jangan membaca, mengubah, memindahkan, atau menghapus isi `design/`, `MASKOT/`, `MAKARA/`, dan `packages/mascot/`. Cukup impor `<Mascot />`.
- Jangan membaca atau mencetak `apps/dugonginaja/.env.local` dan `GEMINI_API_KEY`.
- `packages/phonetic-engine` tidak boleh mengimpor React, Next.js, Framer Motion, atau modul Node. `AppShell` dan `TopBar` tidak boleh memanggil `useKaraokeTime()`.
- Tanpa `transition-all` dan `ease-linear`. Bar progres memakai `scaleX`, dan kartu lirik tidak boleh berubah ukuran.
- `eval_multilang_gold.json` hanya untuk evaluasi. Jangan dipakai melatih atau mengisi kamus.
- Satu commit per wave dengan `git add <path>`. Jangan pakai `git add -A` atau `git add .`, dan jangan push tanpa diminta.

### Batas yang diketahui

- Penolakan 429 di `/api/translate` hanya diuji lewat `tests/rate-limit.test.mjs`, supaya kuota Gemini tidak terpakai.
- Arti untuk lagu yang belum pernah diterjemahkan butuh beberapa detik. Dalam satu pengukuran, baris pertama muncul setelah 3,6 detik.
- `글자` hanya dinyanyikan sekali, di detik ke-9 Blueming. Kalau terlewat saat demo, mundurkan videonya.
- Izin suara `edge-tts` dan karakter untuk pemakaian di luar demo belum dipastikan.
- Menu “Contoh lagu” di karaoke memakai lirik yang tersimpan di `apps/dugonginaja/src/lib/lyrics/samples.ts`, termasuk Yoru ni Kakeru. Izinnya belum ada. Pilihannya: hapus contohnya, atau ganti dengan lirik buatan sendiri.

Rincian wave ini ada di bagian “Demo hackathon, 25 Desember 2026”. Angka model ada di `docs/AI_EVOLUTION.md` dan `docs/ML_OPTIMIZATION_V2_REPORT.md`.

## Repo State (arsip, sampai 22 Desember 2026)
- Wave 1 checkpoint commit: `b33e17e`.
- Wave 2 checkpoint commit: `58653a1`.
- Wave 3A checkpoint commit: `4635a4f`.
- Wave 3B checkpoint commit: `d8aae03`.
- Wave 4A checkpoint commit: `a6c42f3`.
- Wave 4B-1 checkpoint commit: `248e81a`.
- Gemini 3.5 Flash Lite switch commit: `ad980fd`.
- Wave 4B-2 checkpoint commit: `e65da8d`.
- Wave 4C checkpoint commit: `24c7894` (INT8 promotion + `en-us` orthography-aware post-pass), diikuti patch `72a201e` pembatasan `EN_EASY_OVERRIDES` serta regex `^bere$`/`^neve$` ke `en-us` saja (`72a201e` sudah di-push dan up to date di `origin/main`).
- Phase 4A checkpoint commit: `ae0a31f` (parameterized asset URLs, cache, worker config, and pure language profiles).
- Phase 4B-1 (monorepo activation via `npm workspaces` + 3 shared packages): completed locally on `main` (not pushed).
- Phase 4B-2 (`apps/english-app` CEFR A1–A2 PWA scaffold): completed locally on `main` (not pushed).
- Fase 6 (22 Desember 2026, commit `093a717` sampai `5a8e791`): nama DugonginBahasa, bacaan 204/216, jembatan untuk semua bahasa, gerak maskot v1.4, layar tunggu. Rincian di `docs/PHASE_6_FEEL_ACCURACY_REBRAND_SPEC.md`.
- Guardrails verified: `design/`, `MASKOT/`, `MAKARA/`, dan `ml-training/` tidak disentuh; `.env.local` tidak dibaca/disalin/dipindahkan; `packages/mascot/` diperlakukan read-only; `packages/phonetic-engine/src` 100% bebas impor `react`, `react-dom`, `next`, `framer-motion`, dan `node:*`; `apps/dugonginaja/src/lib` dan `src/workers` bebas impor React/Next.js; zero `soramimi` precache di `apps/dugonginaja/public/sw.js` maupun `apps/english-app/public/sw.js`; tidak ada penambahan kata `eval_multilang_gold.json` ke `EN_EASY_OVERRIDES`.
- Note on pre-existing tracked file: `design/logo.jpeg` sudah ter-track di Git sebelum sesi ini dan dibiarkan utuh karena `design/` tidak boleh disentuh.

## Phase 4B-2 English App Summary (`apps/english-app`)
- Perintah dev/build dari root:
  - DugonginAja (port `3000`): `npm run dev:dugong` dan `npm run build:dugong`
  - DugonginBahasa (port `3001`): `npm run dev:english` dan `npm run build:english`
  - Typecheck seluruh workspace (3 package + 2 app): `npm run typecheck`
- Aset ringan di `scripts/copy-wasm-assets.mjs` dan `.gitignore`: `apps/english-app/public/` hanya menerima `ort/`, `espeak/`, serta 4 model inti (`ipa_to_indo.onnx`, `acronym_clf.onnx`, `entity_ner.onnx`, `phoneme_meta.json`). `dict/` (Kuromoji 17 MB), `models/soramimi/`, dan `models/ja_kanji_lexicon.json` sengaja dilewati.
- Worker & PWA terisolasi: `src/workers/phonetic.worker.ts` memanggil `registerPhoneticWorker(self)`, `src/lib/phonetic-worker.ts` mengonfigurasi cache bucket `englishapp-assets-v1`, header dedupe `X-EnglishApp-Asset`, dan `legacyIdbName: null`. `public/sw.js` memakai dual-cache `englishapp-assets-v1` + `englishapp-shell-v1` dengan network-first timeout `4000 ms`, `public/manifest.json`, `public/offline.html`, serta ikon PNG lokal (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`).
- Struktur rute `apps/english-app` (token DugonginAja + struktur referensi Duolingo, seluruh slot `<Mascot />` siap plug-in SVG/Rive dari `@dugongin/mascot` tanpa mengubah layout):
  - `/` (`LandingView.tsx`, `LandingPhoneStage.tsx`): landing 2 kolom dengan top bar minimalis, mockup ponsel 2.5D/3D yang berotasi lalu memunculkan 4 slot `<Mascot />` (`nath`, `jejes`, `vanvan`, `zazam`) secara radial (fallback statis untuk `prefers-reduced-motion`), 2 tombol taktil 3D (`Mulai belajar`, `Latihan kalimat`), dan strip fitur horizontal bawah.
  - `/learn` (`LearningPathView.tsx`, `loading.tsx` -> `MascotLoadingScreen.tsx`): shell 3-kolom desktop / bottom tab bar mobile, sticky unit banner + modal `Panduan` (kosakata & perbandingan US vs UK), jalur S-curve node 3D taktil + tooltip `MULAI`/`LANJUT`, peti hadiah akhir unit (+50 XP & +40 Permata lokal), dan 1 slot `<Mascot />` bebas di sisi jalur.
  - `/learn/[lessonId]` (`LessonPlayerView.tsx`): mode fokus penuh tanpa sidebar dengan progress bar GPU `scaleX`, fonetik Web Worker US/UK, audio `1.0x`/`0.75x`, shadowing, kuis arti & susun kata, pencatatan kesalahan ke `mistakes` di `localStorage`, dan pengurangan nyawa lokal lembut.
  - `/practice` (`PracticeView.tsx`, `loading.tsx` -> `MascotLoadingScreen.tsx`): `Latihan hari ini` (Bridge Inbox otomatis dari `parsePracticeLink`, atau kartu hero `Listen & Shadow` inline), `Latihan bebas` split editor dengan `buildKaraokeLink` gratis ke DugonginAja, serta `Koleksimu` (frasa tersimpan dengan tombol hapus `44x44px` & review kesalahan interaktif).
  - `/quests` (`QuestsView.tsx`): banner misi berkarakter, 3 misi harian tersinkron ke `localStorage` (`Kumpulkan 40 XP`, `Selesaikan 1 pelajaran`, `Latih 3 kalimat`) dengan progress bar `scaleX` dan klaim hadiah XP/Permata, plus kartu `Lencana bulanan`.
  - `/shop` (`ShopView.tsx`): promo gratis karaoke DugonginAja (nol paywall), `Isi ulang nyawa`, `Streak Freeze` (maks 2, aktif otomatis saat terlewat 1 hari), dan `Lencana Semangat` memakai Permata hasil belajar.
  - `/profile` (`ProfileView.tsx`, `MascotPickerModal.tsx`): banner avatar `<Mascot />`, alias lokal `localStorage`, statistik 2x2 (streak, XP, pelajaran selesai, aksen favorit), ringkasan koleksi/Streak Freeze, dan modal pilih karakter pendamping.
  - Komponen reusable `MascotLoadingScreen.tsx` tersedia untuk transisi loading WASM/ONNX dengan `<Mascot state="speaking" />`, aksen not/gelombang suara GPU, dan bar `scaleX`.
  - `public/sw.js` memperluas precache `APP_ROUTES` ke `['/', '/learn', '/practice', '/quests', '/shop', '/profile']`.
- Root layout memakai `viewportFit: 'cover'`, theme-color light/dark + anti-flash script `englishapp-theme`, `<MotionConfig reducedMotion="user">`, offline banner, progress bar GPU `scaleX`, tombol recovery engine, serta nol `transition-all` dan nol `ease-linear`.

## Phase 4B-1 Monorepo Summary (`npm workspaces`)
- Root `package.json` mengaktifkan `"workspaces": ["apps/*", "packages/*"]` dengan script `dev:dugong`, `build:dugong`, `typecheck`, `postinstall`, dan `verify:all`. Root tetap menyimpan `docs/`, `ml-training/`, `scripts/`, `.env.example`, `.gitignore`, serta folder lokal terkunci (`design/`, `MASKOT/`, `MAKARA/`).
- `packages/phonetic-engine` (`@dugongin/phonetic-engine`): menampung engine fonetik murni (`asset-url.ts`, `asset-cache.ts`, `asset-progress.ts`, `engine-state.ts`, `language-profiles.ts`, `pipeline.ts`, `worker-client.ts`, `types.ts` bagian engine, `g2p/**`, `ml/**`, `ner/**`, `phonetics/**`, JSON kamus `acronym-dict.json`, `lyric-slang.json`, `protected-entities.json`), plus handler worker murni `registerPhoneticWorker` di `@dugongin/phonetic-engine/worker` (`src/worker.ts`). Tipe eSpeak dideklarasikan langsung di `src/g2p/espeak.ts` agar paket bersih tanpa `.d.ts` ambien eksternal.
- `packages/mascot` (`@dugongin/mascot`): kontrak TypeScript (`MascotId`, `MascotExpression`/`MascotState`, `MascotRigConfig`, `MASCOT_RIGS`, `MascotProps`) + komponen React placeholder ringan (`Mascot`) dengan slot `svgSrc`/`rivSrc`, tanpa `transition-all`, menghormati `prefers-reduced-motion` dan prop `reducedMotion`.
- `packages/bridge` (`@dugongin/bridge`): kontrak deep-link dua arah bebas framework (`buildPracticeLink`, `parsePracticeLink`, `buildKaraokeLink`, `parseKaraokeLink`) dengan validasi protokol aman (`/` non-`//` atau `http:`/`https:`), `sourceLang` (`en-us`/`en-gb`), dan sanitasi panjang/karakter kontrol.
- `apps/dugonginaja`: memindahkan `src/`, `public/`, `next.config.ts`, `postcss.config.mjs`, dan `tsconfig.json`. `next.config.ts` menambahkan `transpilePackages: ['@dugongin/phonetic-engine', '@dugongin/mascot', '@dugongin/bridge']`. Thin worker entry di `apps/dugonginaja/src/workers/phonetic.worker.ts` memanggil `registerPhoneticWorker(self)` dan `apps/dugonginaja/src/lib/phonetic-worker.ts` mempertahankan literal `new Worker(new URL('../workers/phonetic.worker.ts', import.meta.url), { type: 'module' })` agar bundling Next.js 15 tetap stabil. `apps/dugonginaja/src/lib/types.ts` me-re-export `@dugongin/phonetic-engine/types` beserta tipe app-specific.
- `.gitignore` mencakup `.next/`, `out/`, `next-env.d.ts`, `.env*.local`, `tsconfig.tsbuildinfo`, dan `public/{ort,dict,espeak}` baik di root maupun `apps/*/...` (`packages/*/` untuk `tsconfig.tsbuildinfo`). `scripts/copy-wasm-assets.mjs`, `scripts/build-soramimi-lexicons.mjs`, dan seluruh `scripts/verify-wave*.mjs` sudah menunjuk ke `apps/dugonginaja/` & `packages/phonetic-engine/`.
- **Manual follow-ups (wajib dilakukan user):**
  1. Pindahkan `.env.local` dari root ke `apps/dugonginaja/.env.local` agar `next dev` / `next build` membaca `GEMINI_API_KEY` dan `NEXT_PUBLIC_SPOTIFY_CLIENT_ID`.
  2. Ubah Vercel Project Setting -> Root Directory ke `apps/dugonginaja` (atau pastikan build command monorepo menjalankan `npm run build --workspace=apps/dugonginaja` dari root agar `packages/*` ter-resolve).
  3. Perbarui referensi path lama `src/lib/...` di `ml-training/train_ner.py` dan `ml-training/eval_wave4b2.mjs` pada sesi ML berikutnya (tidak disentuh pada Phase 4B-1 karena `ml-training/` terkunci).
  4. Hapus sisa folder lokal non-tracked lama (`public/ort`, `public/espeak`, `public/dict`, `.next`, `next-env.d.ts`, `tsconfig.tsbuildinfo`) di root bila sudah tidak dibutuhkan.
  5. Phase 4B-2 (`apps/english-app`) sudah selesai secara lokal; langkah berikutnya adalah verifikasi end-to-end jembatan DugonginAja <-> DugonginBahasa di perangkat asli dan konfigurasi `NEXT_PUBLIC_DUGONGINAJA_URL` saat deploy.

## XERJ Note
- Namespace proyek: `dugongin-aja` (`http://localhost:9200`), dan penulisannya jalan. Namespace lama `dugonginaja` kosong, jangan dipakai. Kalau XERJ menolak menulis karena disk penuh, catat di berkas ini saja.

## Aturan Pembaruan Kronologi AI
- Setiap wave yang mengubah model ONNX, dataset, kamus, prompt LLM, atau metrik akurasi wajib memperbarui `docs/AI_EVOLUTION.md` bagian 1, 3, dan 4 dengan angka terverifikasi.

## Wave 4C Summary (Closed on main, post-`24c7894` patch)
- `public/models/ipa_to_indo.onnx` dipromosikan ke `int8_dynamic` v2.1.0 (`1.801.947` bytes / `1,718 MiB`, hemat `2.333.489` bytes / `2,225 MiB` atau `56,4%` dari FP32 `4.135.436` bytes). `public/models/phoneme_meta.json` mencatat `quantization: "int8_dynamic"`.
- Guard ukuran di `scripts/verify-wave2.mjs` dan `scripts/verify-wave4b2.mjs` diubah menjadi `1.200.000` sampai `5.000.000` bytes.
- `src/lib/ml/syllabifier.ts` menambah `applyEnUsOrthographyPostPass` (collapse `rr` pada `ɚ_ɹ`, selaraskan `er -> or` saat sumber cocok pola `or`, dan disambiguasi flap `ɾ` ke `t` saat sumber memiliki `t` tanpa `d` intervokalik).
- Patch pasca-`24c7894`: `EN_EASY_OVERRIDES` serta regex rhotic `/^bere$/` dan `/^neve$/` dibatasi ke `lang === 'en-us'` agar tidak menimpa kata British RP `en-gb`.
- Held-out `ml-training/datasets/eval_multilang_gold.json` (216 kata):
  - Raw ONNX INT8: `187/216` (`86,6%` EM, `2,7%` CER); `en-us`: `25/36` (`69,4%`), `en-gb`: `30/36` (`83,3%`).
  - ONNX INT8 + `en-us` post-pass tanpa override: `190/216` (`88,0%` EM, `2,3%` CER); `en-us`: `28/36` (`77,8%`), `en-gb`: `30/36` (`83,3%`).
  - Full Runtime `buildCasualReadingWord`: `192/216` (`88,9%` EM, `2,2%` CER); `en-us`: `30/36` (`83,3%`, CER `3,1%`), `en-gb`: `30/36` (`83,3%`, CER `3,7%`), `de`: `34/36` (`94,4%`), `es`: `36/36` (`100,0%`), `fr-fr`: `31/36` (`86,1%`), `it`: `31/36` (`86,1%`).
- Latensi 300 kata WASM: `513,3 ms` rata-rata (`515,2 ms` maks) pada `eval_wave4b2.mjs`, `516,7 ms` pada `verify-wave4b2.mjs` (watchdog `10.000 ms`).
- Uji regresi 35/35 kata `en-us` umum di luar benchmark plus 3 uji sintetis `ɚ_ɹ` ganda `rr` lolos di `verify-wave4b2.mjs`; `ko`/`ja` retention `15/15`, kebocoran held-out `0`.
- Status smoke test live lokal `/api/translate` (`provider: gemini`, model `gemini-3.5-flash-lite`): sudah lulus.

## Wave 3B Summary (Soramimi / Mode Plesetan Universal)
- **Offline lexicons (`public/models/soramimi/<lang>.json`)**:
  - Built deterministically by `scripts/build-soramimi-lexicons.mjs` from curated wordlists in `scripts/soramimi-wordlists/` plus filtered entries from `public/models/ja_kanji_lexicon.json`.
  - Uses the exact same runtime G2P backends and `normalizeIpaToCorePhonemes` from `src/lib/phonetics/soramimi.ts`: eSpeak-NG WASM (`public/espeak/espeak-ng.data`) for `id`, `en` (`en-us`, covering `en-us`/`en-gb`), `es`, `fr` (`fr-fr`), `de`, `it`; runtime G2P modules for `ko` (`phonemizeKoreanWord`), `ja` (`katakanaToIpa`), `zh` (`chineseWordToIpa`), `th` (`thaiWordToIpa`), and `tl` (`filipinoWordToIpa`).
  - Compact tuple format `[surface, compactPhonemes]` (Latin) and `[surface, compactPhonemes, latinReading]` (non-Latin `ko`, `ja`, `zh`, `th`):
    - `en`: 3,500 words (57.5 KB raw / 21.0 KB gzip)
    - `id`: 3,235 words (58.1 KB raw / 19.1 KB gzip)
    - `ko`: 1,651 words (47.0 KB raw / 19.4 KB gzip, non-Latin)
    - `ja`: 3,200 words (81.6 KB raw / 30.3 KB gzip, non-Latin)
    - `zh`: 1,870 words (44.8 KB raw / 16.1 KB gzip, non-Latin)
    - `th`: 2,004 words (75.3 KB raw / 22.0 KB gzip, non-Latin)
    - `tl`: 2,711 words (50.4 KB raw / 15.9 KB gzip)
    - `es`: 2,272 words (42.4 KB raw / 14.9 KB gzip)
    - `fr`: 3,383 words (62.7 KB raw / 23.1 KB gzip)
    - `de`: 2,520 words (46.6 KB raw / 16.8 KB gzip)
    - `it`: 1,785 words (33.5 KB raw / 11.2 KB gzip)
  - Regenerate anytime with `node scripts/build-soramimi-lexicons.mjs`.
- **Pure Beam Search engine (`src/lib/phonetics/soramimi.ts`)**:
  - 32-symbol 1-char-per-phoneme core articulatory alphabet (`a, E, e, V, i, y, u, o` + 24 consonants), preserving diphthongs (`aɪ -> aj`, `eɪ -> ej`, `aʊ -> aw`, `oʊ -> ow`), French nasal vowels (`ɑ̃ -> aN`, etc.), palatalization, and US English rhotic NURSE vowel (`ɜː -> Vr`).
  - Symmetric articulatory substitution cost matrix: voicing pairs (`p↔b = 0.28`, `t↔d = 0.28`, `k↔g = 0.28`, `s↔z = 0.25`, `f↔v = 0.25`), `l↔r = 0.24`, nasal neighborhood (`m↔n = 0.30`, `n↔ŋ = 0.30`), close vowel groups, and heavy vowel-vs-stop penalty (`2.2`).
  - Banded semi-global K-Best Beam Search (width 12, chunked max 28 phonemes per clause) allowing cross-word boundary matches, adjacent boundary duplicate collapse (`say + your -> sejur`), single-phoneme word penalties, consecutive single-phoneme guard, consecutive repeat-word penalty, opening-phoneme preservation, and diversity ordering returning top 5 unique variations per line in ~2.4–37.8 ms.
  - Lazy-loads `/models/soramimi/<targetLang>.json` through `cachedFetchJson` into Worker memory + single Cache Storage bucket `dugonginaja-assets-v2`. `public/sw.js` does not precache soramimi files, keeping initial page load at 0 soramimi bytes while enabling offline reuse after first activation.
- **Worker & UI integration**:
  - Added `runSoramimiPipeline` in `src/lib/pipeline.ts` (passes `targetScript: 'romaji'` to Stage 1 so Indonesian inputs also synthesize IPA via eSpeak voice `id`, never loads `ipa_to_indo.onnx`), `type: 'soramimi'` handler in `src/workers/phonetic.worker.ts` (reuses 3-stage watchdog and error recovery), and `runSoramimiPipelineViaWorker` in `src/lib/worker-client.ts`.
  - Added `displayMode` (`'reading' | 'soramimi'`, default `'reading'`) and `soramimiTargetLang` (default `'en'`) to `src/components/providers/PreferencesProvider.tsx` (`localStorage`).
  - Added shared hook `src/hooks/useSoramimi.ts` (16-line chunking, debounce, cancellation, `engineEpoch` recovery, instant candidate cycling without re-compute).
  - Wired **Cara Baca | Plesetan** mode switch, 11-language target selector, quick example chips (`"ayam sayur" -> Inggris`, `"aku sayang kamu" -> Korea`, `"aku sayang kamu" -> Jepang`), non-Latin Latin readings, and **"Variasi Lain (1/N)"** button into `/teks` (`TeksView.tsx`, `OutputPane.tsx`, Helvetica preserved) and `/karaoke` (`KaraokeView.tsx`, fixed-metric `minHeight` + `truncate` reading slot keeping 0 reflow across idle/active/past).

## Wave 3A Summary (committed at `4635a4f`)
- **Spotify multi-device OAuth PKCE & transparent smart audio routing**:
  - Added pure module `src/lib/spotify-capability.ts` (0 React/Next.js) with `detectIsDesktopBrowser`, `detectEmeSupport`, `resolveSpotifyCapability`, `isSpotifyDevModeError`, `classifySpotifyAuthError`, and shared `SPOTIFY_PRE_LOGIN_NOTES`.
  - Modes resolved explicitly: `spotify-premium-desktop` (Web Playback SDK on desktop with automatic fallback to YouTube on EME absence or runtime failure), `spotify-free` (library + recommendations active, audio routed via YouTube), `spotify-mobile` (iOS/Android/iPadOS including Premium, library + recommendations active, audio routed via YouTube), and `guest-youtube` (full karaoke without login).
  - Hardened `src/lib/spotify-auth.ts`: dual `sessionStorage` + `localStorage` PKCE payload with 10-minute TTL and immediate cleanup (resilient across mobile tab switches), origin-consistent `redirect_uri`, fixed `401` retry bug to force-refresh token, proactive refresh leeway (2 min) plus background timer in `useSpotifySession.ts`, clean sign-out clearing PKCE + recs cache, and clean HTTP `403` Development Mode allowlist classification (`dev-mode-forbidden`) without leaving broken half-sessions.
  - Guarded `/auth/spotify/callback` against React StrictMode double execution and rendered friendly Indonesian beta allowlist guidance with a direct "Lanjut Karaoke via YouTube" CTA.
  - Added `src/components/SpotifyCapabilityBadge.tsx` (`SpotifyCapabilityBadge` + `SpotifyPreLoginNotes`) wired into `WelcomeView`, `TopBar`, `SpotifyLibrarySection`, `HomeRecommendations`, and `KaraokeView`. Renamed `GlobalBottomPlayer` active Spotify badge to `Spotify Premium`.
  - **Extended Quota Mode note**: Spotify Development Mode limits login to allowlisted accounts (up to 5 since February 2026, and the app owner needs Premium). To open Spotify login to the general public, submit the app for Extended Quota Mode in Spotify Developer Dashboard.
- **Home (`/`) multi-signal recommendation engine**:
  - Added `src/lib/recommendations/catalog.ts` (25 verified tracks with HTTP 200 YouTube thumbnails across K-Pop, J-Pop, Barat, Indo, T-Pop, OPM, and Latin; reused by `KaraokeView` Popular tab) and pure `src/lib/recommendations/engine.ts` (0 React/Next.js).
  - Spotify path uses active non-deprecated endpoints only (`me/top/tracks` short/medium, `me/player/recently-played`, `me/top/artists`, `me/tracks`, and `/v1/search?type=track` for top 2–3 favorite artists) via `Promise.allSettled` with 15-min cache TTL. Never calls `/v1/recommendations`, `/v1/audio-features`, or `/v1/artists/{id}/related-artists`.
  - Pipeline applies strict deduplication (ID/URI + normalized artist/title), recency & affinity scoring, local DugonginAja anti-repeat penalty, multilingual singability boost, and strict artist diversity cap (max 2 per artist per shelf) across 3 shelves: *Pas Buat Kamu Nyanyiin*, *Eksplorasi Mirip Seleramu*, and *Seru Buat Latihan Pelafalan*.
  - Guest / empty-account path rotates deterministically per day (daily seeded PRNG) with local karaoke history across *Pilihan Hari Ini*, *Tantangan Jepang & Korea*, and *Sing-Along Barat & Indo*.
  - Added `src/components/HomeRecommendations.tsx` below the hero in `WelcomeView.tsx` using `ArtworkImage`, concise reason labels, organic motion from `src/lib/motion.ts`, horizontal snap rail on mobile (`390px`), and 3-column grid on desktop (`1440px`). Clicking any card launches karaoke directly.

## Wave 1 Summary (committed at `b33e17e`)
- Wrapped root in `<MotionConfig reducedMotion="user">`, added `prefers-reduced-motion: reduce` guards, replaced width-animated progress bars with GPU `scaleX`, removed all `transition-all` and UI `ease-linear`, wrapped `animate-spin`/`animate-pulse` in `motion-safe:`.
- Locked karaoke lyric card metrics across idle/active/past (`scale-[1.035]` only, zero reflow), kept 3 lines before & after visible on desktop and mobile, added Smart Manual Scroll Override with floating `"Ikuti lirik aktif"` pill.
- Consolidated cross-tab artwork into `src/components/ArtworkImage.tsx`, removed duplicate Framer Motion `layoutId` collisions, fixed stale `artworkUrl` resets in `usePersistentKaraokePlayer`.
- Fixed `MobileBottomNav` safe-area inset math, clamped popovers to viewport, standardized z-index ladder.

## Wave 2 Summary
- **Indonesian multi-script phonetics (`id` -> `ko`, `ja`, `en`, `romaji`)**:
  - Updated `runStage1G2P` in `src/lib/g2p/index.ts` and caller in `src/lib/pipeline.ts` to accept `targetScript`. Bypass for `group.lang === 'id'` now runs only when `targetScript === 'id'` (skipping eSpeak to save CPU when source and target are both Indonesian); any non-`id` target runs `phonemizeWithEspeak` with voice `id` (`public/espeak/espeak-ng.data`). Also ensured `directReadingOverrides` only short-circuits when `targetScript === 'id'`.
  - Polished `src/lib/phonetics/targets/toHangul.ts`: added palatal `ɲ` -> `j` glide (`nyanyi` -> `냐니`, `menyerah` -> `머녜라흐`) and shifted intervocalic `ŋ` onset to previous syllable batchim `ㅇ` (`jangan` -> `장안`, `bunga` -> `붕아`).
  - Polished `src/lib/phonetics/targets/toKatakana.ts`: mapped coda `h`/`ɦ` to `''` instead of falling back to `'ス'` (`terima kasih` -> `テリマカシ`, `menyerah` -> `メニェラ`), mapped Indonesian `ə` to `e`-row (`テリマ`, `セモガ`), and mapped Indonesian coda rhotic `r`/`ɾ`/`ɹ`/`ɻ` to `'ル'` instead of `'ー'` (`sayur` -> `サユル`, `terlalu` -> `テルラル`).
  - Polished `src/lib/phonetics/targets/toEnglishPhonics.ts`: collapsed trailing double `hh` (`menyerah` -> `muh-nyeh-rah`, `kasih` -> `kah-seeh` -> cleaned).
  - Kept `toRomaji.ts` returning clean unaccented Latin for Indonesian and kept `ipa_to_indo.onnx` / `toIndonesian.ts` untouched.
- **5-tier lyrics waterfall & manual paste**:
  - Extracted reusable `fetchYouTubePlayerPayload` and `fetchCaptionTrackAsLrc(payload, 'manual' | 'asr')` in `src/lib/server/youtube-captions.ts`, plus pure exported cue parsers (`parseJson3Captions`, `parseVttOrSrtCaptions`, `parseXmlCaptions`, `formatCueRowsToLrc`) and `extractLyricsFromDescription` heuristic that rejects promo links, credits, hashtags, chapters, and boilerplate prose.
  - Added `src/lib/server/netease-lyrics.ts` for NetEase Cloud Music search + LRC retrieval (helps K-Pop, J-Pop, anime, and newer Asian tracks) with `cleanNetEaseLyrics` metadata stripping.
  - Upgraded `src/app/api/lyrics/resolve/route.ts` to waterfall: (1) LRCLIB exact -> fuzzy synced LRC, (2) YouTube Manual Captions (non-ASR strictly; single InnerTube player payload shared with tiers 4 & 5), (3) NetEase Cloud Music synced LRC, (4) Curated plain backups -> YouTube Description unsynced heuristic, (5) YouTube Auto-Captions (`asr`, `source: 'youtube-asr'`, honest badge) + `lyrics.ovh` emergency fallback. Each tier uses ~3–3.5s bounded timeout; widened `lyricWaitMs()` in `src/lib/mobile.ts` (`14000` mobile / `11500` desktop).
  - Added `LyricSourceId` to `src/lib/types.ts`, tracked `trackMeta.source` in `usePersistentKaraokePlayer.ts`, displayed honest badges in `KaraokeView.tsx` (including `"Dari transkrip otomatis YouTube — mungkin kurang akurat"` for `youtube-asr`), suppressed misleading timers/countdowns/fake timestamps/seek jumps on unsynced plain lyrics, and promoted **"Tempel Lirik Sendiri"** to home search bar, stage header, settings, and fallback card with `"Muat lirik saat ini"` / `"Kosongkan"` helpers.
- **Toggle "Tampilkan Arti (Terjemahan)" (default OFF, free no-API-key)**:
  - Built pure provider abstraction `src/lib/translate/provider.ts` with LRU cache (500 entries), newline-grouped batching, Google Translate `gtx` primary provider, MyMemory fallback provider, and reserved inactive `createGeminiProvider` slot for future `GEMINI_API_KEY` integration without changing UI contracts.
  - Added `POST /api/translate` (`src/app/api/translate/route.ts`) with input validation and graceful `200` `{ fallback: true }` response on upstream outage so UI degrades softly without console error spam.
  - Added `src/hooks/useTranslations.ts` with client LRU caching, abort safety, and offline awareness.
  - Added `showTranslation` (default `false`) and `translationTargetLang` (`'id' | 'en'`, default `'id'`) persisted in `PreferencesProvider.tsx` (`localStorage`).
  - Wired quiet dimmed translation subtext in `OutputPane.tsx` / `TeksView.tsx` and fixed-metric `minHeight` + `truncate` translation slot in `KaraokeView.tsx` (zero reflow across idle/active/past).

## Roadmap Pengembangan Tersisa
1. **Roadmap UI `apps/english-app` (Referensi Duolingo — `referensiduo/deskripsi.md`, detail di `docs/PLAN.md`):**
   - **[Prioritas 1] Landing Page (`/welcome` atau state belum mulai):** Layout 2 kolom + animasi ponsel 3D berputar dan 4 maskot (`Vanvan`, `Grivin`, `Jejes`, `Zazam`) menyembul keluar secara radial dari layar ponsel (wajib fallback `prefers-reduced-motion`), 2 tombol 3D taktil bertumpuk (`MULAI` & sekunder), plus strip bendera aksen/bahasa di bawah.
   - **[Prioritas 1] Layar Loading Maskot:** Komponen transisi loading dengan 1 maskot animasi (idle ceria/bersiul) + status teks kontekstual (mis. inisialisasi Web Worker `phonetic-engine` / WASM & ONNX).
   - **[Prioritas 1] Upgrade Shell 3-Kolom & Learn Path (`/`):** Sidebar navigasi kiri (`LEARN`, `PRACTICE`, `LEADERBOARDS`, `QUESTS`, `SHOP`, `PROFILE`, `MORE`), kolom kanan dengan status strip atas (bendera `US`/`UK`, Streak, Koin/XP, Hearts) + kartu widget (Daily Quests & Jembatan DugonginAja), banner unit dengan tombol `GUIDEBOOK`, jalur S-curve dengan node 3D + peti harta karun + maskot samping jalur, serta modal pengumuman/sinkronisasi.
   - **[Prioritas 2] Upgrade Practice Hub (`/practice`):** Susun ulang jadi 3 bagian: *Today's Review* (Shadowing/Listening US/UK), *Conversation* (latihan dengar/bicara cepat), dan *Your Collections* (Bridge Inbox dari DugonginAja dengan badge angka + Review Kesalahan).
   - **[Prioritas 2] Halaman Quests (`/quests`):** Banner misi harian dengan maskot, 3 target harian berbasis `localStorage` (XP, durasi belajar, combo bonus) dengan progress bar GPU `scaleX` + peti hadiah, dan kartu *Monthly Badges*.
   - **[Prioritas 3] Halaman Profile (`/profile`) & Modal Pilih Maskot:** Banner profil, statistik belajar (Streak, Total XP, Lesson selesai), serta modal pilih/kustomisasi maskot pendamping (`Vanvan`, `Grivin`, `Jejes`, `Zazam`).
   - **[Prioritas 3 — Opsional/Fase Lanjut] Halaman Shop (`/shop`) & Leaderboards (`/leaderboards`):** Toko lokal berbasis koin XP (mis. *Streak Freeze*, tema/stiker maskot) tanpa paywall, serta liga papan peringkat + grid status stiker maskot (lokal dulu sebelum ada backend auth).
2. **Tes Perangkat Asli (iPhone Safari iOS):** Verifikasi real-device OAuth redirect tab switch, audio playback routing, Safe Area, dan performa Web Worker Soramimi di Safari iOS.
3. **Integrasi Gemini API (`GEMINI_API_KEY`):** Sambungkan slot `createGeminiProvider` yang sudah disiapkan di `src/lib/translate/provider.ts` untuk terjemahan lirik kontekstual (dengan fallback otomatis ke provider gratis bila key kosong atau limit).
4. **Extended Quota Mode Spotify:** Ajukan aplikasi di Spotify Developer Dashboard untuk membuka login Spotify ke publik (di luar batas 5 akun Development Mode).
5. **Desain Maskot FigCraft:** Siapkan desain maskot saat aset siap untuk menggantikan slot visual secara rapi tanpa menyentuh `design/`, `MASKOT/`, atau `MAKARA/` sebelum waktunya.
6. **Fase 4 Monorepo:** Konsolidasi paket dan struktur monorepo setelah verifikasi lapangan selesai.

## Fase 5, 22 Desember 2026
- english-app punya 16 bahasa: `en`, `ko`, `ja`, `id` masing-masing 8 pelajaran, 12 lainnya masing-masing 3. Isi di `apps/english-app/src/data/courses/`, progres disimpan per bahasa.
- Aksen US/UK hanya ada di `/settings`.
- Login: hanya Spotify (PKCE). english-app menyimpan progres di perangkat, dengan unduh dan pulihkan cadangan.
- Tes: `npm test` di root. Rincian model ada di `docs/AI_EVOLUTION.md`.
- Lokal: YouTube menolak video musik di `127.0.0.1`, sedangkan Spotify menolak nama `localhost`. Uji lagu di `localhost`, uji login di `127.0.0.1`.
- Belum: pemeriksaan penutur asli untuk bacaan `ar`, `ru`, `pt`, `nl`, `vi`, dan uji di iPhone asli.

## Fase 7, 22 Desember 2026
- Tata letak english-app mengikuti ukuran Duolingo yang diukur langsung. Angka, keputusan, dan hasil uji ada di `docs/DUOLINGO_1TO1_REA_PARITY_SPEC.md`.
- Pelajaran sekarang satu alur tanpa kartu. Urutannya di `apps/english-app/src/lib/lesson-steps.ts`, bagian layarnya di `components/lesson/`.
- Arti per kata ada di `data/glosses.ts`. Kalimat baru tanpa arti kata akan menggagalkan `tests/courses.test.mjs`.
- Teori unit ada di `components/UnitGuide.tsx`.
- Maskot: kegiatan dan reaksi ketuk, `packages/mascot/docs/MOTION_SPEC_V1_5.md`.
- Fase 7B: mulut dan lip-sync, `packages/mascot/docs/MOTION_SPEC_V1_6.md`. Suara di english-app lewat `voiceLips` di `lib/speech.ts`; maskot yang ikut bicara diberi prop `voice`.
- Fase 7C: rel empat blok, liga, dan misi, bagian 10 di spec paritas. Logika liga di `lib/league.ts`, XP selalu lewat `earn` di `lib/progress.ts`.
- Fase 7C: lengan maskot, `packages/mascot/docs/MOTION_SPEC_V1_7.md`. Kalimat maskot ada di `packages/mascot/src/dialogue.ts` dan ikut aturan `CHARACTER_VOICE_BIBLE.md`.
- Fase 7C: suara per tokoh di `lib/character-voice.ts`. `speakText` sekarang meminta tokoh sebagai argumen pertama.
- Liga belum tersambung ke server. Untuk peringkat antarorang perlu akun dan penyimpanan bersama.
- Belum: uji di ponsel fisik, pemeriksaan arti kata oleh penutur asli.

## Fase 7D dan 7E, 22 Desember 2026
- Bunyi: `lib/sound-engine.ts`, tanpa file audio. Daftar bunyi, lima lagu, dan batasannya ada di `docs/AUDIO_SFX_SPEC.md`. Bunyi ketukan diatur satu tempat di `components/victory/SoundHost.tsx`.
- Lagu kemenangan: `lib/victory-music.ts`. Panggil `play` langsung di dalam ketukan, jangan lewat `await` atau effect. Kalau YouTube diam 1,2 detik, nada buatan sendiri yang main.
- Selebrasi: panggil `celebrate` dari `lib/celebration.ts`. Dipakai peti emas, naik liga, dan komitmen.
- Joget dan lutut: `packages/mascot/docs/MOTION_SPEC_V1_8.md`.
- Pilihan belajar: `lib/prefs.ts`, satu kunci penyimpanan, ikut cadangan. Pilihan lama `sound` masih terbaca.
- Target harian sekarang dihitung per pelajaran (`dailyLessons`, 1 sampai 4). Target XP lama diterjemahkan saat dibaca. Id misi `xp-40` sengaja tetap, supaya klaim hari itu tidak hilang.
- Komitmen streak: aturan di `lib/commitment.ts`, XP di `startCommitment` dan `claimCommitment` pada `lib/progress.ts`, layarnya di `components/streak/`.
- Satu Beku Streak menutup satu hari bolos. Hari yang diselamatkan tidak dihitung sebagai hari belajar. Toko menjual sampai 2, hadiah boleh menambah di atas itu.
- Taruhan diambil dari XP bahasa yang sedang dipelajari. XP liga minggu itu tidak dikurangi.
- Belum: uji lagu di iPhone fisik. Pemutar 1×1 px sudah diganti di Fase 7G.

## Fase 7F, 22 Desember 2026
- Dua layar penuh menggantikan sheet: `StreakStatus` (ketuk ikon api) dan `PromiseScreen` (pilih 7, 14, 30, atau 50 hari). Keduanya memakai `FullScreen` dan dibuka lewat `openStreak` dan `openPromise` di `lib/streak-screen.ts`.
- Toggle taruhan hanya ada kalau XP cukup. Tempatnya selalu disisakan, jadi baris lain tidak bergeser.
- Toko punya kartu Tantangan Taruhan XP.
- `dayMarks` di profil mencatat dua minggu terakhir: hari belajar dan hari yang ditutup Beku Streak. Progres lama diisi dari panjang streak, jadi hari beku sebelum fase ini tampil sebagai hari belajar.

## Fase 7G, 22 Desember 2026
Joget: `packages/mascot/docs/MOTION_SPEC_V1_9.md`. Ukuran dan hasil uji: bagian 12 di `docs/DUOLINGO_1TO1_REA_PARITY_SPEC.md`.

- Lagu kemenangan sekarang tampil sebagai video YouTube dan main sekitar 28 detik tanpa suara maskot. Urutannya di bagian 5 `docs/AUDIO_SFX_SPEC.md`.
- Pemutarnya satu untuk seluruh aplikasi, di `components/victory/SoundHost.tsx`. Ia menempel di atas kotak kosong pada `SongCard` lewat `lib/song-slot.ts`. Jangan pindahkan iframe di DOM, karena videonya akan dimuat ulang.
- YouTube menjawab galat 2 kalau diperintah main sebelum videonya terpasang. `VictoryMusic` menunggu status 5 dulu, dan galat 2 tidak dihitung sebagai penolakan.
- Taruhan membayar taruhannya kembali ditambah dua kali hadiah Apresiasi: 250, 600, 1.400, dan 2.300 XP. Liga hanya menghitung kemenangannya.
- Soal bicara selalu punya tombol mikrofon. `lib/speaking-check.ts` memilih penilaian otomatis atau rekam mandiri. Rekaman tinggal di memori halaman dan hilang saat pindah soal.
- Browser yang punya pengenal suara tetapi menolak memakainya (`service-not-allowed`, `network`, tidak menjawab 12 detik) dipindah ke rekam mandiri.
- Pelajaran yang dimuat ulang lanjut di soal yang sama. Datanya di `sessionStorage`, jadi tab baru mulai dari awal.

Bug yang ditemukan dan diperbaiki, masing-masing punya tes di `tests/regressions.test.mjs`, `speaking.test.mjs`, atau `sound.test.mjs`:

| Bug | Perbaikan |
| --- | --- |
| Soal bicara hilang diam-diam di browser tanpa pengenal suara, dan buntu di browser yang menolaknya | Rekam mandiri |
| Mikrofon tetap menyala setelah pindah soal, menutup latihan, atau ganti bahasa; percobaan yang dibatalkan dianggap salah | `reset()` menutup mikrofon dan mengabaikan jawaban terlambat |
| Ketuk ganda pada PERIKSA atau LANJUT melompati umpan balik atau layar selesai | Tombol diam 380 ms setelah berubah arti, 900 ms di layar selesai |
| Satu kata bisa terpilih dua kali di soal susun kalimat | Pilihan ganda ditolak |
| Muat ulang di tengah pelajaran mengulang dari awal | Lanjut di soal yang sama |
| Tombol Back membuka lagi pelajaran yang sudah selesai | `router.replace` |
| Nyawa hanya bisa berkurang atau dibeli | Penuh lagi tiap hari |
| Aplikasi yang terbuka lewat tengah malam memakai misi, streak, dan liga kemarin; peti kemarin merayakan tanpa membayar | `rollDay` tiap 30 detik dan saat aplikasi dibuka lagi |
| Dua tab saling menimpa progres | Tab lain memuat ulang saat ada yang menyimpan |
| “Lewati” di Perlu diulang memberi XP dan permata | `dismissQuizMistake`, tanpa hadiah |
| Taruhan yang kembali ikut dihitung sebagai XP liga | Dikurangkan sebelum masuk liga |
| Jalur belajar menjanjikan XP penuh untuk pelajaran ulangan | `lessonXp`, seperempat |
| Cadangan melewatkan bahasa yang baru punya catatan salah | Ikut disimpan |
| Karaoke dari kalimat tersimpan mencari dengan bahasa Inggris | Memakai bahasa kalimatnya |
| Pesan Toko hilang terlalu cepat kalau dua pembelian berdekatan | Satu timer |
| Hasil liga tidak muncul kalau minggunya berakhir saat halaman terbuka | Halaman mengikuti hasil baru |
| Menyalakan suara lagi tidak memulai nada cadangan | Nada mulai lagi |
| Lagu gagal kalau pemutar baru siap setelah ketukan terakhir | Lagu menyusul begitu siap |

Belum: uji mikrofon dan lagu di ponsel fisik.

## Fase 8A, 22 Desember 2026

Ukuran, batas pengamatan Duolingo, dan hasil uji: bagian 13 di `docs/DUOLINGO_1TO1_REA_PARITY_SPEC.md`. Suara rekaman: bagian 6 di `docs/AUDIO_SFX_SPEC.md`. Login, Supabase, dan sinkronisasi sengaja belum dikerjakan; data tetap di perangkat.

- `uiLocale` (id, en, ja, ko) terpisah dari kursus. Teks tombol di `src/messages/{locale}.json`, dibaca dengan `t('kunci')`. Arti, tips, dan kalimat maskot di `src/messages/content.{en,ja,ko}.json`, dibaca dengan `tr('teks Indonesia')`.
- Kalimat Indonesia adalah kuncinya. Kalau diubah, terjemahannya ikut diubah; `scripts/list-content-texts.mjs en` menampilkan yang belum ada, dan `tests/locale.test.mjs` gagal.
- Cara baca selalu ditulis dengan ejaan Indonesia di `data/courses/`. `lib/reading-script.ts` mengubahnya ke ejaan Inggris, Katakana, atau Hangul.
- Semua id pelajaran lama tetap ada. `tests/fixtures/curriculum-v1.json` menyimpan daftarnya; jangan ganti id yang sudah pernah dirilis.
- Orang yang sudah punya data tidak melihat layar sambutan dan tetap memakai bahasa Indonesia. Kursus Indonesia mereka tersembunyi selama aplikasinya berbahasa Indonesia, datanya tetap utuh.
- Setelah kalimat Inggris atau kalimat maskot berubah, jalankan `python3 scripts/generate-tts.py`. Hanya yang baru yang direkam.
- `useUiLocale` ada di `hooks/`, bukan di `lib/i18n.ts`, karena halaman server juga membaca `lib/i18n.ts`.
- Mikrofon menilai hanya saat selesai, tidak pernah di hasil pertama. Aturannya di `lib/speaking-check.ts`.

Belum:

- Uji mikrofon, rekaman, dan lagu di ponsel fisik.
- Pemeriksaan terjemahan dan kalimat oleh penutur asli. Semua terjemahan Inggris, Jepang, dan Korea serta kalimat 16 kursus ditulis tanpa penutur asli.
- Izin suara `edge-tts` untuk pemakaian komersial.

## Karaoke DugonginAja, 23 Desember 2026

Engine karaoke dari `feat/karaoke-engine` sudah menjadi satu-satunya jalur di pemutar dan panggung.

- `hooks/useKaraokeSync.ts` memegang `KaraokeSyncEngine`. Satu putaran 60 fps membaca jam, lalu membagikan baris aktif (state), detik (10x per detik, hanya untuk bar waktu), dan setiap frame (sorot kata). Komponen lirik tidak boleh memakai `useKaraokeTime`.
- YouTube, file, dan Spotify melapor lewat `reportFrom`. Laporan dari pemutar yang tidak aktif dibuang. Tanpa audio, jam itu sendiri pemutarnya.
- `openSong` di `usePersistentKaraokePlayer.ts` satu-satunya pintu untuk membuka lagu: membatalkan permintaan lama, menghentikan semua pemutar, dan membersihkan sisa lagu sebelumnya. Jalur baru harus lewat sini.
- Urutan lirik dari `/api/lyrics/resolve` jangan disusun ulang di peramban. Server sudah mengukurnya terhadap videonya.
- Video gagal (kode apa pun) pindah ke kandidat berikutnya dari `/api/youtube/resolve`. Kalau sedang offline, tidak ada video yang disalahkan.
- Jawaban resolver yang `partial` (salah satu pencarian gagal) hanya disimpan satu menit. YouTube Music kadang tidak menjawab, dan hasilnya tanpa audio "- Topic".
- UI panggung ada di `components/karaoke/`. Pengaturan: panel di samping lirik mulai 768 px, sheet di ponsel. Lapisan, ukuran teks, dan latar disimpan di `dugongin-karaoke-stage-v1`; geseran per video di `dugongin-karaoke-offsets-v1`.
- Tinggi pemutar bawah diterbitkan sebagai `--dock-h`, tinggi header panggung sebagai `--stage-head-h`. Pakai itu, jangan angka tetap.

| Bug | Perbaikan |
| --- | --- |
| Event pemutar YouTube mati setelah video pertama, jadi auto-fallback hanya sekali | Event tidak lagi terikat ke effect video pertama |
| Ganti lagu sebelum pemutar siap melempar galat | Perintah ditahan sampai `onReady` |
| Lirik lagu lama bisa muncul di lagu baru (tautan, contoh, tempel, riwayat) | `LatestRequest` di semua jalur |
| Fallback mencari lagu Spotify sebelumnya, atau versi live dan cover dari daftar pencarian | Kandidat selalu milik lagu yang sedang di panggung |
| Buffering dianggap jeda | Tetap dianggap main, jamnya ditahan |
| Akun YouTube yang login mulai dari posisi tontonan terakhir | Pemutaran pertama selalu dari awal |
| Ketuk baris di ponsel membuka editor kata, bukan pindah waktu | Kata hanya bisa diketuk di baris aktif |
| Bahasa lagu sebelumnya terbawa ke lagu berikutnya | Kembali ke otomatis |
| Arti dan plesetan lagu lama tampil sesaat di lagu baru | Dicocokkan dengan teks yang tampil |
| "Latih kata ini" tidak membawa baris dan video | Dibawa |
| Pencarian yang masih menunggu menarik pengguna keluar dari panggung | Dibatalkan saat panggung dibuka |
| "Belum ada video" berkedip sebelum pencarian selesai; filter mencari dua kali | Diperbaiki |
| Lirik hilang kalau cara baca gagal dimuat | Lirik asli tetap tampil |
| Lagu Jepang mendapat lirik romaji, versi Inggris, atau subtitle terjemahan Mandarin ("Lemon", "Idol") | Aksara asli didahulukan; bahasa kartu (`lang`) atau bahasa yang didengar YouTube menentukan. Kalau hanya ada romaji, sumber berikutnya ditanya |
| Beranda memunculkan React #418 di produksi (rekomendasi harian dihitung saat build, jam UTC) | Render pertama memakai hari tetap, lalu beralih ke hari pengguna |
| Lagu soundtrack `Judul (From “Film”)` dibaca berjudul nama filmnya, jadi liriknya tidak ketemu | Keterangan film dibuang sebelum judul dibaca |
| Pencarian bebas menaruh cover Jepang (歌ってみた) di urutan teratas sebagai "Video Musik" | Istilah cover Jepang, Korea, dan Mandarin dikenali; kanal berlencana harus disebut di kueri atau judulnya |
| Kartu populer memakai MV berintro atau unggahan penggemar | Semua kartu memakai audio studio "- Topic" |

Tes: `tests/karaoke-engine.test.mjs` dan `tests/karaoke-stage.test.mjs`.

### Lagu baru, tempo 1:1, dan dua ketukan (`938e1d5`)

- Lapis lirik di `lib/server/lyrics-waterfall.ts`: LRCLIB, YouTube Music (InnerTube), subtitle dari pengunggah video, lalu NetEase, QQ Music, dan Kugou bersamaan. Setelah itu teks tanpa waktu dari deskripsi video, Genius, dan Lyrics.ovh. Subtitle otomatis YouTube paling akhir.
- Tiap penyedia selain LRCLIB dibatasi 3 detik, seluruh pencarian 9,5 detik. `circuit-breaker.ts` melewati penyedia yang gagal tiga kali berturut-turut selama 1 menit, atau 15 menit kalau aksesnya ditolak.
- Judul dan artis harus cocok. Nama dalam aksara lain butuh bukti kedua.
- Durasi dianggap sama kalau selisihnya paling banyak 3 detik, atau 1,5% untuk lagu yang panjang, dan temponya 0,98 sampai 1,02. Video yang dipercepat atau diperlambat turun peringkat. Kecepatan putar kembali ke 1,0 untuk setiap lagu baru.
- Waktu dari versi lagu yang berbeda hanya jadi tebakan awal dan tidak pernah ditampilkan sebagai “sinkron”.
- Tap-to-Sync dua titik: ketukan pertama menggeser lirik, ketukan kedua (minimal 3 baris atau 15 detik kemudian) mengunci tempo antara 0,90 dan 1,10. Hasilnya tersimpan per lagu dan bisa direset.
- Lencana sumber pindah ke “Sumber lagu ini” di Pengaturan Karaoke. Panggung hanya menulis pengecualian: subtitle otomatis, atau lirik tanpa waktu.

Belum: Spotify Premium dan ponsel fisik belum diuji. Rilisan Korea yang sangat baru sering belum punya unggahan resmi, jadi yang terpilih unggahan lain dengan durasi sama.

## Joget dan lagu kemenangan, 23 Desember 2026

Dari `feat/victory-dances-v2`. Gerakan: `packages/mascot/docs/MOTION_SPEC_V1_8.md`. Cara mengukur lagu: bagian 4 di `docs/AUDIO_SFX_SPEC.md`.

| Tokoh | Lagu | Tempo | Joget |
| --- | --- | ---: | --- |
| `zazam` | DJ Kasih Tau Mama, Elart Remix | 117,45 | Kepalan, pistol jari, “telepon aku”, kamera |
| `nath` | Body Pata Pata (Thailand Edit), Copacabana | 130 | Langkah Brasil, tiga lambat dua cepat |
| `jejes` | Ai Đưa Em Về (Cukak Remix), TIA & Lê Thiện Hiếu | 128 | Tutup mulut, sapu, silang, buka |

- `vanvan` dan `dugong` tidak berubah.
- Ketukan 0 joget jatuh di drop lagunya. Jam pemutar dibaca tiap detik, dan joget digeser kalau selisihnya lebih dari 45 ms (`follow` di `lib/victory-music.ts`).
- Kalau lagu diganti, ukur ulang `start`, `beat`, dan `bpm` bersama-sama. `bpm` ada di `packages/mascot/src/tempo.ts`.
- `SongCard` memuat video, judul, tokoh, artis, dan tombol 48 px. Videonya minimal 200×200 px (syarat YouTube) dan tidak boleh tertutup apa pun.
- Tes koreografi, kartu, dan lagu ikut `npm test`.

Belum: lagu dan joget di ponsel fisik.

## Demo hackathon, 25 Desember 2026

Tiga wave untuk demo dan portofolio: `f35afee` (perbaikan audit), `89dcc20` (Pelajaran dari Lagu), dan `2917f3d` (keamanan, lisensi, dan README). Urutan demo tiga menit ada di `README.md`.

### Pelajaran dari Lagu

- Rute: `/lagu`, `/lagu/ko-blueming`, `/lagu/ja-lemon`, `/lagu/en-yellow`, dan `/ulangan`. Daftar lagunya di `packages/bridge` (`SONG_LESSONS`), isinya di `apps/english-app/src/data/song-lessons.ts`.
- Kalimatnya ditulis sendiri. Lirik ketiga lagu tidak disimpan; yang ada hanya detik saat tiap kata dinyanyikan (`heard`), diukur dari audio studio di `videoId` itu. Kalau videonya diganti, ukur ulang.
- Pelajaran lagu memakai `LessonPlayer` yang sama lewat `plan`. XP-nya 5 per soal yang terjawab benar. Menonton, melewati, dan menangkap kata tidak memberi XP, dan tombol ke kuis tidak pernah dikunci. Ini syarat YouTube, jadi jangan diubah.
- Layar selesainya tidak memutar lagu kemenangan, karena videonya tidak ditampilkan di sana.
- Jadwal ulangan di `lib/review.ts` (`belajar-ulangan-v1`), ikut dalam cadangan.
- Tautan karaoke yang membawa `videoId` langsung membuka panggung. Sebelumnya `videoId` diabaikan dan yang terbuka hasil pencarian.

### Suara

Kalimat Korea dan Jepang sekarang juga direkam (`ko-kr`, `ja-jp`). Batas ukuran rekaman naik dari 6 MB ke 8 MB, dan yang terpakai 6,62 MB.

### Batas `/api/translate`

- `lib/server/rate-limit.ts`: 30 permintaan per menit dan 300 per jam untuk tiap IP. Permintaan yang seluruhnya sudah ada di cache tidak dihitung.
- `lib/translate/limits.ts`: paling banyak 40 baris dan 12.000 karakter per permintaan. Browser membagi teks dengan angka yang sama.
- Hitungannya ada di memori tiap instance. Batas biaya harus dipasang di akun Google.

### Lisensi

`LICENSE` berisi GPL-3.0 karena eSpeak NG ikut dikirim ke browser. `scripts/copy-wasm-assets.mjs` menulis `public/licenses.txt` untuk kedua aplikasi. Daftar yang tampil di `/tentang` dan di Pengaturan DugonginAja berasal dari `OPEN_SOURCE` di `packages/bridge`.

Yang belum selesai ada di “Langkah berikutnya” di awal berkas.

## Verification Status (arsip Wave 4C)

Ukuran model dan skor di bagian ini milik model lama. Hasil terbaru ada di “Mulai dari sini”.

- `npm run verify:all` (exit 0) mencakup keenam suite berikut:
  - `node scripts/verify-wave2.mjs`: exit 0 (`resolveEspeakVoice` aktif, `en-gb -> en-gb-x-rp` ret=0, `ipa_to_indo.onnx` `1.801.947` bytes).
  - `node scripts/verify-wave3a.mjs`: exit 0.
  - `node scripts/verify-wave3b.mjs`: exit 0 (57 pure files verified zero React/Next.js imports, `public/sw.js` lazy-cache check, articulatory matrix sanity, all 11 lexicons validated).
  - `node scripts/verify-wave4a.mjs`: exit 0 (Gemini auth header, 40-line batching, circuit-breaker 429/403, timeout, key redaction, 24/24 adversarial detector cases across 7 Latin languages, Soramimi frequency ranking).
  - `node scripts/verify-wave4b1.mjs`: exit 0 (`en-gb-x-rp` ret=0, `acronym_clf.onnx` 18.9 KB raw `29/32` runtime `32/32`, `entity_ner.onnx` 16.4 KB raw `29/30` runtime `30/30`, `espeak_ipa_corpus.jsonl` 72.000 entri, promoted INT8 Wave 4C held-out raw `187/216` / `86,6%` EM / `2,7%` CER, harvester `--dry-run` lulus, held-out blocklist 216 kata).
  - `node scripts/verify-wave4b2.mjs`: exit 0 (9/9 checks: 0 React/Next imports, artifact v2.1.0 `int8_dynamic` `1.801.947` bytes, Raw `187/216` `86,6%` EM `2,7%` CER / +`en-us` post-pass `190/216` `88,0%` EM `2,3%` CER / Full Runtime `192/216` `88,9%` EM `2,2%` CER, latency `527,0 ms` untuk 300 kata, `35/35` regresi `en-us` + 3 uji sintetis `ɚ_ɹ`, zero leakage, `ko`/`ja` `15/15`, guard full-runtime `en-gb`: `water->wote`, `better->bete`, `never->neve`, `mother->made`, `brother->brade`).
- Smoke test live lokal `/api/translate` (`provider: gemini`): lulus.
- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0 (15/15 static pages).
- Headless Chrome CDP QA (`1440x900` & `390x844`, Light & Dark against production build):
  - `/teks`: default Cara Baca made `0` requests and cached `0` `/models/soramimi/*` files; computed font stayed `"Helvetica Neue", Helvetica, Arial, sans-serif`; Plesetan ID -> EN returned `"eye am psi or"` -> `"eye am saw your"` on cycle with only `en.json` cached in `dugonginaja-assets-v2`; ID -> KO returned `"아 구 사 양 게 무"` with Latin reading `"a gu sa yang ge mu"`; EN -> ID (`treat you better`) returned `"teliti ubi rel"`; `0` horizontal overflow on desktop & mobile in Light & Dark.
  - `/karaoke`: home & stage default Cara Baca made `0` requests and cached `0` `/models/soramimi/*` files; Plesetan KO rendered `"아이 안 사 열"` -> `"아이 안 사 유"` (`ai an sa yeol`) on cycle with fixed-height reading slot (`20px`) and invariant lyric card height (`124px` across idle/active/past, `0` reflow); `0` horizontal overflow on desktop & mobile in Light & Dark; `0` console errors and `0` page errors.
