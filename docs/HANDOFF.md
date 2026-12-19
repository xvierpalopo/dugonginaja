# DugonginAja Handoff

## Repo State
- Wave 1 checkpoint commit: `b33e17e` (`fix(ui): polish animations, prevent karaoke lyric reflow, fix cross-tab artwork and mobile layout (Wave 1)`).
- Wave 2 checkpoint commit: `58653a1` (`feat(phonetics,lyrics,translate): enable ID multi-script phonetics, 5-tier lyric waterfall, and optional translations (Wave 2)`).
- Working tree holds Wave 3A changes ready for review (not pushed).
- Guardrails verified: `design/`, `MASKOT/`, and `MAKARA/` untouched; `AppShell` and `TopBar` do not call `useKaraokeTime()`; `src/lib/**` and `src/workers/**` have zero React/Next.js imports; zero `transition-all` and zero UI `ease-linear`; no "Sesuaikan Intro" button; `SpotifyIcon` keeps `viewBox="0 0 168 168"` and `shrink-0`; `/teks` stays Helvetica; `ipa_to_indo.onnx` untouched.

## XERJ Note
- Memory writes to namespace `dugonginaja` remain blocked by XERJ disk flood-stage watermark (`~23Gi` free / `95%` used on data volume). Do not force writes to XERJ; use `docs/HANDOFF.md` as tactical memory fallback until disk space is freed.

## Wave 3A Summary
- **Spotify multi-device OAuth PKCE & transparent smart audio routing**:
  - Added pure module `src/lib/spotify-capability.ts` (0 React/Next.js) with `detectIsDesktopBrowser`, `detectEmeSupport`, `resolveSpotifyCapability`, `isSpotifyDevModeError`, `classifySpotifyAuthError`, and shared `SPOTIFY_PRE_LOGIN_NOTES`.
  - Modes resolved explicitly: `spotify-premium-desktop` (Web Playback SDK on desktop with automatic fallback to YouTube on EME absence or runtime failure), `spotify-free` (library + recommendations active, audio routed via YouTube), `spotify-mobile` (iOS/Android/iPadOS including Premium, library + recommendations active, audio routed via YouTube), and `guest-youtube` (full karaoke without login).
  - Hardened `src/lib/spotify-auth.ts`: dual `sessionStorage` + `localStorage` PKCE payload with 10-minute TTL and immediate cleanup (resilient across mobile tab switches), origin-consistent `redirect_uri`, fixed `401` retry bug to force-refresh token, proactive refresh leeway (2 min) plus background timer in `useSpotifySession.ts`, clean sign-out clearing PKCE + recs cache, and clean HTTP `403` Development Mode allowlist classification (`dev-mode-forbidden`) without leaving broken half-sessions.
  - Guarded `/auth/spotify/callback` against React StrictMode double execution and rendered friendly Indonesian beta allowlist guidance with a direct "Lanjut Karaoke via YouTube" CTA.
  - Added `src/components/SpotifyCapabilityBadge.tsx` (`SpotifyCapabilityBadge` + `SpotifyPreLoginNotes`) wired into `WelcomeView`, `TopBar`, `SpotifyLibrarySection`, `HomeRecommendations`, and `KaraokeView`. Renamed `GlobalBottomPlayer` active Spotify badge to `Spotify Premium`.
  - **Extended Quota Mode note**: Spotify Development Mode limits login to allowlisted accounts (up to 25). To open Spotify login to the general public, submit the app for Extended Quota Mode in Spotify Developer Dashboard.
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

## Roadmap Pengembangan Terkunci
1. **Wave 3B — Mode Plesetan / Soramimi Universal:** 100% offline di Web Worker untuk semua bahasa yang tersedia (`id`, `en`, `ko`, `ja`, dll.) dua arah (mis. "ayam sayur" -> "I am say our") menggunakan IPA eSpeak + kamus kata kompak lazy-load + Beam Search fonem + tombol variasi.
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
