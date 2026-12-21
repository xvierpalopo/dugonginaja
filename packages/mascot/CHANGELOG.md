# Changelog @dugongin/mascot

Versi di sini adalah tahap maskot, bukan versi npm paket.

## v1.1 (2026-12-21) Tahap 1: hardening dan polesan visual

Perbaikan dari Visual QA v1.0 (1 blocker, 4 polish).

- Pose dan loop dipisah ke dua `<g>` bersarang. `normalizeRigSvg` membungkus 10 layer (`Hair_Back`, `Torso`, `Arm_L/R`, `Forearm_L/R`, `Hand_Mitten_L/R`, `Head_Group`, `Mouth`) menjadi `<g data-rig-pose="X"><g data-rig="X">`. Pose (`rotate`/`translate`/`scale` + transisi, termasuk `lookX`/`lookY`) ada di wrapper luar, keyframe `transform` di layer dalam. Sebelumnya Chrome membuang pose saat paint bila keduanya ada di satu elemen: lengan `happy` tidak terangkat, gestur `speaking` turun, kepala `listening` tidak miring. Kedua lapis memakai pivot `transform-box: view-box` yang sama, jadi rotasi bertumpuk tetap pada satu sendi.
- Kedip memakai kelopak, bukan `scaleY(0.08)`. Tiap mata mendapat `<rect>` sewarna `Face_Base` (dibaca dari SVG tiap karakter) yang turun di dalam clip sclera, dan garis bulu mata ikut di tepinya. Clip kelopak adalah sclera yang diperbesar 1 unit per sisi agar fringe anti-alias putih tidak tersisa saat mata tertutup. Iris dan pupil tidak lagi gepeng. Batas sclera dihitung dari ekstrem Bezier path (`M/L/C/Z` absolut); bila format path lain, kelopak dilewati dan clip pupil tetap jalan.
- `Ground_Shadow` di tema gelap (`[data-theme="dark"]` pada `<html>`, dipakai kedua app) menjadi bayangan hitam 42% opacity, bukan pil `#E6E8EC`. File SVG tidak diubah.
- Rambut gelap `jejes`, `vanvan`, `zazam` di tema gelap mendapat rim tipis 0.5px dan halo 4px beropasitas rendah lewat `filter` pada `<svg>`. Warna rambut tetap. Tema terang tidak terpengaruh. `RigSvg` kini menulis `data-character`.
- Sudut lengan: `encourage` bahu -124° (dari -132°), siku -4° (dari -10°), lambaian 14° ke -12° (dari 12° ke -22°), sehingga tangan tetap di luar telinga dan poni di puncak lambaian. Siku `speaking` -18° (dari -26°) dengan gestur -8° (dari -12°), siku `happy` ±16° (dari ±24°). Urutan DOM `Arm_R` sebelum `Head_Group` tidak berubah.
- Transisi lengan memakai `--mr-pose-limb` (520ms, overshoot kecil). `happy` ke `idle` kini turun dari -118° dengan overshoot sekitar 1°, bukan 11°.
- Test: 26 (dari 17), termasuk wrapper pose/loop, kelopak `Face_Base` di clip yang diperbesar, dan fallback path non-standar.

## v1.0 (2026-12-21) Tahap 1: inline SVG articulated rig

- `normalizeSvg.ts`: setiap `id` menjadi `data-rig`. Id yang benar-benar dirujuk diberi token scope lalu diganti prefix per instance dari `useId()`. Sanitasi `script`/`style`/`foreignObject`/`on*`/href eksternal. Wrapper `Body` (shadow tetap di tanah) dan clip pupil dari salinan `Sclera`.
- `useRigSvg.ts` (fetch same-origin, satu kali per URL), `RigSvg.tsx`, dan `pivots.ts` dengan pivot sendi per karakter yang diukur dari bbox layer.
- 6 ekspresi, kedip otomatis, `lookX`/`lookY`, jeda saat di luar layar, dan `prefers-reduced-motion` (pose statis, tanpa loop).
- 17 unit test (`node --test packages/mascot/test/`).
- Visual QA AGY: 8 fondasi lulus (scoping ID, shadow Y=0, sendi tanpa celah, clip pupil, lag `Hair_Back`, ciri 4 karakter, reduced motion, 0 error console/hidrasi). Sisa 1 blocker (pose hilang saat animasi di Chrome) dan 4 polish, semuanya diperbaiki di v1.1.

## v0.3 (2026-12-20) Integrasi dasar Next.js

- Kontrak `types.ts`: 6 ekspresi, state machine `MascotSM`, `rivAvailable: false` untuk keempat karakter.
- Fallback `<img>` dan `RiveMascotCanvas.tsx` yang di-lazy-load, sehingga `.riv` yang belum ada tidak memicu 404.

## v0.2 (2026-12-20) Aset master terkunci

- Sumber: `design/maskot-lineup-v2.figcraft` dan `MASKOT/svg/`, dideploy ke `apps/english-app/public/mascot/svg/`.
- 4 karakter kanonik: `nath` (menggantikan `grivin`), `jejes`, `vanvan`, `zazam`.
- Jaket kuning `#FDCB00`, emblem Makara vektor utuh, 53 sampai 55 rig ID ditambah `Pelvis` dan sendi yang saling tumpang, tanpa `clip1`.

## v0.1 Draft awal

- Eksplorasi 4 karakter di `design/maskot.figcraft`, masih memakai slug `grivin`.

## v2.0 (roadmap, opsional)

- Upgrade ke `.riv` dengan state machine `MascotSM` lewat Rive CLI yang dipasang saat dibutuhkan, satu skrip verify-render lokal, lalu polesan akhir di Rive Editor. Aktif per karakter dengan `rivAvailable: true`.
