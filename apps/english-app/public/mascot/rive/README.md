# Rive Mascot Assets Contract

Drop exported `.riv` files into this directory to upgrade mascots from animated SVG fallback to Rive state machines with zero component rework.

## Target File Names

- `nath.riv`
- `jejes.riv`
- `vanvan.riv`
- `zazam.riv`

## Locked Rig Contract

- Artboard size: `512x512` (shoes aligned at baseline `y=480`)
- State Machine name: `MascotSM`
- Number input `expression`:
  - `0` = `idle`
  - `1` = `listening`
  - `2` = `speaking`
  - `3` = `happy`
  - `4` = `encourage`
  - `5` = `retry`
- Optional Number inputs:
  - `lookX`: `0..100` (default `50`)
  - `lookY`: `0..100` (default `50`)

## Activation

After placing a character's `.riv` file here, set `rivAvailable: true` for that character in `packages/mascot/src/types.ts` under `MASCOT_RIGS`. If a `.riv` file fails to load or `prefers-reduced-motion: reduce` is active, `<Mascot />` falls back automatically to `/mascot/svg/<id>.svg`.
