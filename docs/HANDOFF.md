# DugonginAja Handoff

## Repo State
- Base HEAD before Wave 1: `7f7190c` (Phase 3B complete).
- Working tree holds Wave 1 changes ready for review (not pushed, not committed).
- Guardrails verified: `design/`, `MASKOT/`, and `MAKARA/` untouched; `AppShell` and `TopBar` do not call `useKaraokeTime()`; `src/lib/**` and `src/workers/**` have zero React/Next.js imports; no "Sesuaikan Intro" button; `SpotifyIcon` keeps `viewBox="0 0 168 168"` and `shrink-0`; dark mode particles avoid `#000000` at `z-0 pointer-events-none`; `/teks` stays Helvetica; G2P/phonetics/translate untouched for Wave 2.

## XERJ Note
- Memory writes to namespace `dugonginaja` were rejected by XERJ due to disk flood-stage watermark (`22.9gb` free, `95%` used at `/Users/evanskano/xerj-data`). Re-store once disk space is freed.

## Wave 1 Summary
- **Animations & easing**: Wrapped root in `<MotionConfig reducedMotion="user">` in `src/components/providers/AppProviders.tsx`. Added `prefers-reduced-motion: reduce` guards for `waveDance`, `dugongFadeIn`, `button:not(:disabled)`, and `.ocean-pill-btn` in `src/app/globals.css` (kept scroll-driven `dugongReveal` as `linear`). Replaced width-animated progress bars in `GlobalBottomPlayer` and `StatusNotices` with GPU `scaleX` and `origin-left`. Removed all `transition-all`, `transition: 'all ...'`, and UI `linear` transitions, replacing them with explicit properties and `cubic-bezier` curves matching `src/lib/motion.ts`. Wrapped all `animate-spin` and `animate-pulse` classes with `motion-safe:`.
- **Karaoke anti-reflow & scroll**: Locked `font-size`, `font-weight`, `line-height`, padding, and width identically across idle, active, and past lyric states in `KaraokeView` and `KaraokeWordSpan`. Active line highlight uses compositor `scale-[1.035]` only (`offsetHeight` and line count verified constant across single-line desktop and two-line mobile cards). Tightened vertical spacing and mask fade, and removed `max-md:opacity-0` hiding so 3 lines before and 3 lines after the active line remain visible on both `1440x900` and `390x844`. Added Smart Manual Scroll Override (`wheel`, `touchmove` > 6px, scrollbar `pointerdown`, non-programmatic `scroll`) with floating `"Ikuti lirik aktif"` pill button.
- **Cross-tab artwork bug root causes**:
  1. Simultaneous duplicate Framer Motion `layoutId="track-artwork-*"` mounted in both `GlobalBottomPlayer` and `KaraokeView` inside `LayoutGroup id="dugongin-app"`, hijacking/flickering thumbnails during route switches.
  2. Missing `key`, tiered `onError` fallback, and post-hydration `naturalWidth === 0` handling on `<img>` tags in `KaraokeView`, `SpotifyLibrarySection`, and `TopBar`; consolidated into `src/components/ArtworkImage.tsx` with synchronous source-key reset and double-increment guard.
  3. `usePersistentKaraokePlayer` left stale `prev.artworkUrl` on `handleLoadYouTube` and `advanceYtCandidate`, dropped `demo.artworkUrl` on `handleLoadDemo`, and omitted YouTube thumbnails on `restoredHistory`.
- **Layout & stacking**: Separated `MobileBottomNav` inner `h-16` grid from bottom safe-area inset (`h-[calc(4rem+env(safe-area-inset-bottom,0px))]`) and matched `GlobalBottomPlayer`, `TeksView`, `KaraokeView`, and `TeleprompterView` safe-area offsets. Added viewport clamping (`max-w-[calc(100vw-24px)]` and mobile `inset-x-3` on `TeksView`) to popovers. Standardized z-index ladder: `YouTubeMiniPlayer` `z-[35]`, `TopBar` `z-40`, `GlobalBottomPlayer` `z-[42]`, `MobileBottomNav` `z-[44]`, Stage header `z-[45]`, modals/sheets/stage popovers `z-50`, `StatusNotices` and `ForeignHintPopover` `z-[60]`.

## Verification
- `npx tsc --noEmit`: exit 0.
- `npm run build`: exit 0 (14/14 static pages).
- Real headless Chrome CDP QA (`1440x900` & `390x844`, Light & Dark, plus `320x740` popover check and `prefers-reduced-motion: reduce`): zero horizontal overflow on all routes, zero broken images across rapid SPA switching, `reflowZero: true` on desktop 1-line and mobile 2-line cards, 3 lines before & after visible on both desktop and mobile, manual scroll override pauses and resumes cleanly, `MobileBottomNav` outer/inner height `64px`, `TeksView` popover fits cleanly at `320px` and `390px`, Helvetica computed font verified.

## Next Step (Wave 2)
- G2P, phonetics, and translation improvements (untouched in Wave 1).
