# DugonginAja Handoff

## Repo State
- Wave 1 checkpoint commit: `b33e17e` (`fix(ui): polish animations, prevent karaoke lyric reflow, fix cross-tab artwork and mobile layout (Wave 1)`).
- Working tree holds Wave 2 changes ready for review (not pushed).
- Guardrails verified: `design/`, `MASKOT/`, and `MAKARA/` untouched; `AppShell` and `TopBar` do not call `useKaraokeTime()`; `src/lib/**` and `src/workers/**` have zero React/Next.js imports; zero `transition-all` and zero UI `ease-linear`; no "Sesuaikan Intro" button; `SpotifyIcon` keeps `viewBox="0 0 168 168"` and `shrink-0`; `/teks` stays Helvetica; `ipa_to_indo.onnx` untouched and verified for 6-language -> `id` accuracy.

## XERJ Note
- Memory writes to namespace `dugonginaja` remain blocked by XERJ disk flood-stage watermark (`~23Gi` free / `95%` used on data volume). Do not force writes to XERJ; use `docs/HANDOFF.md` as tactical memory fallback until disk space is freed.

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

## Roadmap Pengembangan Terkunci
1. **Wave 3 — Mode Plesetan / Soramimi Universal:** 100% offline di Web Worker untuk semua bahasa yang tersedia (`id`, `en`, `ko`, `ja`, dll.) dua arah (mis. "ayam sayur" -> "I am say our") menggunakan IPA eSpeak + kamus kata kompak lazy-load + Beam Search fonem + tombol variasi.
2. **Upgrade Terjemahan Kontekstual — Integrasi Gemini API (`GEMINI_API_KEY`):** Diparkir sementara atas permintaan user; akan menyambungkan Gemini API ke abstraksi `src/lib/translate/provider.ts` untuk terjemahan lirik yang lebih natural/puitis (dengan fallback otomatis ke translate gratis jika key kosong/limit).
3. **Tes Perangkat Asli (iPhone Safari iOS) & Fase 4 Monorepo.**

## Verification Status
- `node scripts/verify-wave2.mjs`: exit 0 (ID -> KO/JA/EN/Romaji via real eSpeak-NG voice `id`, 6-language -> ID artifact/IPA non-regression, sanitizer/LRC/JSON3/XML/VTT/ASR-gate/description-heuristic/NetEase cleaner, translation LRU cache/fallback/outage/mismatch-retry/Gemini-slot).
- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0 (15/15 static pages including `/api/translate`).
- Headless Chrome CDP QA (`1440x900` & `390x844`, Light & Dark):
  - `/api/translate` live check: returned `google-gtx` (`["Halo dunia","Terima kasih"]`) and `cache` hit (`cachedCount: 2`) on second call; invalid payload returned `400`.
  - `/teks`: Helvetica computed font verified; real browser WASM+ONNX EN -> ID returned `Gimi e sayn trit yu beder`; ID -> KO/JA/EN matched expected scripts with zero Latin leak for KO/JA; `Tampilkan Arti` defaulted OFF, toggled ON and persisted to `localStorage`; zero horizontal overflow on desktop & mobile.
  - `/karaoke`: `Tempel Lirik Sendiri` visible on home & stage header; plain text paste displayed `Lirik Manual` + `Teks polos · gulir bebas` without fake timestamps or offset controls; synced LRC paste rendered fixed translation slots with zero reflow (`offsetHeight` invariant at `125px` desktop and `131px/107px` mobile across active/idle/past); switching ID -> Hangul inside mobile settings sheet worked end-to-end; zero horizontal overflow; `0` console errors and `0` page errors.
