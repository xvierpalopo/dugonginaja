# Changelog @dugongin/mascot

Versi di sini adalah tahap maskot, bukan versi npm paket.

## v1.10 (2026-12-23) Tiga joget kemenangan baru

Spec: `docs/MOTION_SPEC_V1_8.md`.

- `nath`, `jejes`, dan `zazam` punya koreografi sendiri dari video masing-masing (`engine/choreography.ts`). `vanvan` dan `dugong` tidak berubah.
- `Clip.anchored`: ketukan 0 joget jatuh di ketukan 0 lagu. `Clip.armsFront`: lengan digambar di depan muka selama joget.
- Tempo baru: `nath` 130, `jejes` 128, `zazam` 117,45.
- `scripts/filmstrip.mjs --sheets=dance` menampilkan seluruh putaran, delapan ketukan per baris.

## v1.9 (2026-12-22) Joget Brasil dan pose hati

Spec: `docs/MOTION_SPEC_V1_9.md`.

- `victory-dance` ditulis ulang dari rekaman acuan: lengan bawah menyilang dada bergantian, kaki di sisi yang sama ikut, 16 ketukan.
- Pose hati pindah dari joget ke ketukan pada maskot dan saat diam di jalur belajar (`Gesture`, `heartGesture`).
- `scripts/filmstrip.mjs`: baris `tap: heart` dan `second tap`.

## v1.8 (2026-12-22) Joget kemenangan

Spec: `docs/MOTION_SPEC_V1_8.md`.

- Status `victory-dance` dan `victory-sway`, dengan tempo lagu tiap tokoh (`./tempo`) dan prop `beatAt`.
- Lutut yang benar-benar menekuk: celana melengkung mengikuti turunnya pinggul, telapak tetap menapak.
- Kaki bebas terangkat saat pinggul pindah ke kaki lain.
- `FX_Heart`: hati di antara dua tangan atau sirip.
- Kalimat baru `triumph` untuk peti emas, naik liga, dan komitmen.
- `scripts/filmstrip.mjs --sheets=dance`: satu lembar, setengah ketukan per kotak.

## v1.7 (2026-12-22) Lengan lentur dan bank dialog

Spec: `docs/MOTION_SPEC_V1_7.md`, `docs/CHARACTER_VOICE_BIBLE.md`.

- Satu lengan jaket yang melengkung di siku menggantikan dua kapsul kaku.
- Batas sudut bahu, siku, dan pergelangan. Siku santai menekuk 6° sampai 14°.
- Pose berpikir memakai lengan kiri, jadi logo tidak tertutup.
- `DIALOGUE` dan `sayLine`: kalimat lima tokoh untuk sembilan momen, dipakai kedua aplikasi.
- `scripts/filmstrip.mjs`: lembar kontak semua pose dan opsi `--sheets-only`.
- Tes lama yang disesuaikan: sudut lengan bawah dibaca dari tangan, karena layer `Forearm_*` tidak ada lagi di rig yang berjalan.

## v1.6 (2026-12-22) Mulut ekspresif dan lip-sync

Spec: `docs/MOTION_SPEC_V1_6.md`.

- 13 bentuk mulut per tokoh. Baru: `Wow_O`, `Focus_Press`, `Smirk`, dan `Oops` untuk manusia. Bentuk lama digambar ulang lebih besar.
- `assets/dugong.svg`: bibir bawah dan enam bentuk mulut baru.
- Rahang memantul saat bentuk berganti; janggut `zazam` ikut turun.
- `LipSync` dan prop `lipSync`: mulut mengikuti suara, tempo pelan, dan balon ucapan.
- `Clip.mutter`: gumaman kecil selama kegiatan di jalur belajar.

## v1.5 (2026-12-22) Kegiatan di jalur belajar dan reaksi ketuk

Spec: `docs/MOTION_SPEC_V1_5.md`.

- Prop `activity`: `nath` bersenandung, `jejes` fokus, `vanvan` santai, `zazam` membaca, `dugong` berenang.
- Prop `poke`: reaksi empat fase 1,1 detik yang menumpang di atas state apa pun, ditutup kedip ganda.
- Layer baru yang disisipkan saat rig dimuat: `Prop_Book` dan `FX_Bubble_1..3`. File SVG tidak berubah.
- QA: 171 unit test (133 lama, 38 baru). `rivAvailable` tetap `false`.

## v1.4 (2026-12-22) Empat fase, `streak`, dan lirikan yang mengikuti tombol

Spec: `docs/MOTION_SPEC_V1_4.md`.

- `retry` ditulis ulang: ancang-ancang, angkat, tahan sekitar 500 ms, turun. State baru `streak` di index 8; delapan index lama tetap.
- `Clip.enter`: ancang-ancang singkat saat masuk ke `listening`, `thinking`, dan `encourage`.
- Kacamata dan poni menyusul kepala lewat pegas. Ayunan tangan aktif mulai 96 px.
- `useFocusGaze` dan prop `sizeLg`.
- QA: 133 unit test (124 lama, 9 baru). `rivAvailable` tetap `false`.

## v1.3 (2026-12-22) Karakter `dugong`, kepribadian per maskot, dan balon ucapan

Spec: `docs/MOTION_SPEC_V1_3.md` dan `docs/LANDING_CHOREOGRAPHY_SPEC.md`.

- Karakter kelima, `dugong`: SVG 512×512 dengan sirip, ekor, moncong, dan delapan ekspresi. Rig ini memakai `kind: 'aquatic'` (`src/rig/engine/aquatic.ts`): melayang dan berayun, tanpa solver tapak.
- `src/rig/engine/profiles.ts`: satu `MotionProfile` per karakter berisi tempo, fase, waktu reaksi, kedip, lirikan, pegas, dan klip sendiri. Tempo antarkarakter tidak berbanding bulat dan fase awalnya memakai rasio emas, jadi maskot yang tampil bersama tidak bergerak serempak.
- `QuirkScheduler`: gerakan khas yang muncul sesekali saat idle, misalnya `beat` (`nath`), `scan` (`jejes`), `glint` (`vanvan`), `ponder` (`zazam`), dan `tail-swish` (`dugong`). Bisa dimatikan lewat prop `quirks={false}`, dan mati saat `prefers-reduced-motion`.
- State baru `thinking` dan `oops` untuk kelima karakter. Enam index lama tidak berubah.
- English App: balon ucapan, dugong sebagai pendamping, demo pelajaran di ponsel landing, ikon flat berwarna, dan logo dugong.
- QA: 124 unit test (97 lama, 27 baru). `rivAvailable` tetap `false` untuk kelima karakter.

## v1.2.1 (2026-12-21) Polish pasca Visual QA v1.2

- `LandingPhoneStage.tsx`: naikkan prop `size` Vanvan hero di `/` dari `92` ke `96` px agar masuk LOD M (60 Hz) dan rim/halo rambut gelap aktif. Threshold LOD engine tidak diubah.
- `LandingPhoneStage.tsx`: tunda pembacaan `useReducedMotion()` sampai setelah mount (`mounted` state via `useEffect`) agar SSR dan render klien pertama identik (fix error hidrasi React `#418` di `/` saat `prefers-reduced-motion: reduce`), sambil tetap mematuhi `prefers-reduced-motion: reduce` setelah mount.
- `MascotRig.module.css`: aktifkan rim tipis tunggal ringan (`0.75px`, tanpa blur 4 px) di tema gelap untuk `jejes`, `vanvan`, dan `zazam` pada `data-lod="S"` (72–92 px) agar rambut gelap tidak menyatu dengan latar gelap.
- `LandingPhoneStage.tsx` dan `ProfileView.tsx`: maskot yang memulai pose `happy` otomatis turun ke `idle` setelah 3,2 detik (2 siklus lompatan), tidak berjalan saat `prefers-reduced-motion: reduce`, dan membersihkan timer saat unmount. Default klip `happy` di `packages/mascot/src/rig/engine/` tidak diubah.

## v1.2 (2026-12-21) Tahap 2: engine motion inline SVG

Spec: `docs/MOTION_SPEC_V1_2.md` (keputusan 1B, 2A, 3B di §9, hasil di §9.4).

- Engine baru `src/rig/engine/`. Satu `requestAnimationFrame` bersama untuk semua maskot. Tiap driver menulis atribut SVG `transform="matrix(…)"` dengan pivot yang dihitung di JS, hanya bila string berubah. Tidak ada lagi `transform-origin`, keyframe, atau `d` di CSS, dan React tidak re-render per frame. `MascotRig.module.css` turun dari 692 ke 34 baris (dasar + tema gelap).
- 6 klip dari timing sheet `scene.rml` (E1–E7). Lompatan happy penuh 32 unit: crouch, takeoff, kaki terbuka dengan jari kaki miring ±14°, squash saat mendarat, settle.
- Solver tapak: panjang dan sudut kaki dihitung dari pinggul ke titik tapak, dengan squash badan dibatalkan. Sepatu kaku di ruang dunia. Tumit diam di setiap frame menapak.
- Inertialization (spring kritis eksak) untuk setiap pergantian state, termasuk di tengah lompatan. Keluar dari happy saat di udara tetap mendarat dulu: sisa waktu udara dipadatkan ke ≤ 180 ms, lalu blend.
- Overlapping action: follower `Hair_Back` (2,4 Hz), `Hair_Front` (4 Hz), dan pergelangan (3,5 Hz), dengan drag `tanh`. Parallax kepala 2.5D per sub-layer (mata, alis, hidung, mulut, pipi, `Mole_L`, `Chin_Goatee`, `Glasses`, telinga, rambut).
- Perilaku mikro ber-seed: kedip (12% ganda), lirikan, fidget idle, aksen kepala per kata.
- Solo wajah: mulut 7 ekspresi + 6 viseme (A, E, O, rest, M/B/P, F/V) dengan swap instan dan pop 50 ms; mata terbuka/busur happy. Viseme digerakkan generator prosedural. Driver juga menerima track eksternal lewat `RigDriver.speak()`, tetapi belum diekspos lewat `<Mascot>`. Bentuk mengikuti tali busur mulut tiap karakter: `jejes` stroke −14,6°, k 0,763. Semuanya tetap di atas `Chin_Goatee` `zazam` (celah ≥ 3,9 unit).
- `normalizeSvg`:
  - headroom runtime `viewBox="-10 -20 532 532"`; file SVG tetap 512
  - `Shoe_*` keluar dari `Leg_*`
  - `Mole_L` di atas mata
  - `data-box`, `data-lid`, `data-pivot` untuk engine
  - fallback `<img>` diskalakan 512/532 supaya ukurannya sama dengan rig
- Semua binding layer opsional. Rig tanpa kaki, sepatu, panggul, kacamata, mole, goatee, rambut, atau tanpa sendi sama sekali tetap berjalan, sehingga maskot non-humanoid tidak butuh arsitektur baru.
- LOD dari lebar render: < 96 px jalan 30 Hz tanpa sub-layer parallax dan rim tema gelap; lirikan mikro dan drag pergelangan hanya ≥ 160 px. Driver berhenti di luar layar (IntersectionObserver) dan di belakang Rive. `prefers-reduced-motion`: satu tulisan pose statis per perubahan, tanpa rAF.
- QA:
  - unit test: 97 (dari 26), termasuk matriks, spring, inertialization, viseme, Solo, geometri clearance 4 karakter, dan layer yang hilang
  - `scripts/filmstrip.mjs` (Chrome headless lewat CDP + WKWebView): 536 frame + 96 close-up, 0 masalah
  - gerbang 7.5 dengan 5 maskot < 96 px, CPU 4×: tick p95 0,9 ms, frame p95 16,8 ms, 30 Hz
- Dihapus: `scripts/verify-rive.mjs` dan QA Rive sementara `MASKOT/rive/nath-qa/`. `rivAvailable` tetap `false` untuk keempat karakter.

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
