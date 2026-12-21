# Motion Spec v1.2: rig maskot inline SVG

Status: Tahap 1 (riset, audit, blueprint). Belum ada kode produksi yang diubah.
Tanggal: 2026-12-21. Berlaku untuk `nath`, `jejes`, `vanvan`, `zazam`.

Konvensi di seluruh dokumen:

- Unit = satuan user SVG pada `viewBox 0 0 512 512`. Di layar, 1 unit = `size / 512` px (pada 160 px, 1 unit = 0,31 px).
- Sumbu y ke bawah. Sudut dalam derajat, positif = searah jarum jam (sama dengan SVG dan dengan Rive).
- Waktu dalam ms. Kunci ditulis `ms=nilai`, diikuti kode easing yang berlaku menuju kunci berikutnya. Tanpa kode easing = hold (nilai ditahan sampai kunci berikutnya).
- Kiri/kanan (`_L`/`_R`) mengikuti nama layer di SVG ekspor. `Eye_L`, `Arm_L`, `Leg_L`, `Shoe_L`, `Ear_L` ada di sisi kiri layar. Pengecualian: `Mole_L` (`nath`) ada di kanan layar, di bawah sudut luar `Eye_R`.

## 0. Konteks keputusan

- Publish `.riv` dibatalkan. Rive CLI di akun Free hanya bisa publish dengan watermark splash screen dan butuh login browser. User menolak watermark dan bekerja lewat remote control.
- v1.2 tetap inline SVG di `packages/mascot/`: tanpa watermark, tanpa biaya, bisa dibangun dan diverifikasi penuh dari terminal.
- Target v1.2: gerak setara maskot Duolingo. Kaki dan sepatu ikut hidup, wajah berganti bentuk (bukan di-stretch), transisi bisa dipotong di tengah lompatan tanpa patah.
- `scene.rml` tetap berguna sebagai sumber geometri dan timing yang sudah dikerjakan. Bagian 2.3 dan 6 memindahkan isinya ke dokumen ini, jadi Tahap 2 tidak perlu membuka Rive lagi.

## 1. Referensi terverifikasi

Semua URL di tabel ini dibuka dan dibaca di sesi ini (2026-12-21). Kolom kanan hanya berisi hal yang benar-benar tertulis di halaman, lalu dipetakan ke bagian spec yang memakainya.

| # | Sumber | Teknik yang diambil | Dipakai di |
|---|---|---|---|
| R1 | [Duolingo Blog: Lip syncing lessons](https://blog.duolingo.com/world-character-visemes) | Tiap karakter punya set mulut sendiri (20+ bentuk) sesuai kepribadian. State mulut berjalan bersamaan dengan state pose badan. Timing fonem dari model speech dipetakan ke viseme. Karakter berhenti bicara begitu latihan selesai. Idle berisi anggukan, kedip, alis bergerak. Hasil latihan memicu state reaksi akhir. | 4.1, 6.9, 6.10 |
| R2 | [Rive Blog: Duolingo Video Call, Lily](https://rive.app/blog/duolingo-s-ai-powered-video-call-brings-lily-to-life) | Modular actor: 8 animasi kepala × 8 animasi badan digabung acak, jadi 64 variasi gerak netral dan idle tidak terasa berulang. Kepala dan badan dipisah (nested artboard). Perilaku mendengar: condong ke depan, kepala miring saat memproses, menyipit atau menggeleng saat bingung, alis naik dan mengangguk saat terkesan. Mata yang terlalu lebar terasa aneh, jadi intensitas diturunkan. | 6.3, 6.4, 6.9 |
| R3 | [Rive Blog: Duolingo creative technologists](https://rive.app/blog/creative-technologists-duolingo-s-solution-to-the-designer-to-developer-handoff) | Dokumen spec input untuk engineer. Rig yang lebih sederhana berarti performa lebih baik. | Bentuk dokumen ini, 3.3 |
| R4 | [Rive Docs: Solos](https://rive.app/docs/editor/manipulating-shapes/solos.md) | Solo = grup yang hanya menampilkan satu anak. Anak yang tidak aktif tidak digambar dan tidak di-update, jadi lebih murah daripada animasi opacity. Pergantian instan di tiap key. | 4.1, 4.2, 3.6 |
| R5 | [Rive Docs: Joysticks](https://rive.app/docs/editor/manipulating-shapes/joysticks.md) | Satu handle men-scrub timeline kepala dan mata sekaligus. | 5 |
| R6 | [Rive Docs: States (blend)](https://rive.app/docs/editor/animate-mode/animation-mixing) | Blend paling bersih bila tiap timeline hanya meng-key properti yang dibutuhkan. Ada blend 1D dan Additive. | 3.4, 5 |
| R7 | [Rive Docs: Transitions](https://rive.app/docs/editor/state-machine/transitions.md) | Durasi transisi, Exit Time, pause source, "Allow exit during transition" untuk transisi yang bisa dipotong, Randomize Exit. | 6.10, 6.9 |
| R8 | [Medium: Rive 2 2.5D Avatar with Pointer Tracking](https://medium.com/better-programming/rive-2-2-5d-avatar-with-pointer-tracking-6ea069df2fa) | Napas di layer yang selalu jalan, terpisah dari layer lain. Mata dan kepala punya target terpisah. Saat pointer keluar, mata kembali ke tengah dengan transisi 300 ms. | 5, 6.2 |
| R9 | [Creative Bloq: organic facial animation di Cartoon Animator](https://www.creativebloq.com/how-to/create-organic-facial-animation-in-cartoon-animator) | Head turn palsu di kepala 2D: geser, scale, dan deformasi fitur wajah dari tiga pose kunci (depan, kiri, kanan); fitur di sisi jauh disembunyikan. | 5 |
| R10 | [Wikipedia: Twelve basic principles of animation](https://en.wikipedia.org/wiki/Twelve_basic_principles_of_animation) | Volume tetap saat squash/stretch. Anticipation. Follow-through dan overlapping action. Drag. Moving hold. Arc. Secondary action. | 6.2 |
| R11 | [Wikipedia: Saccade](https://en.wikipedia.org/wiki/Saccade) | Saccade berlangsung 20–200 ms tergantung amplitudo (20–30 ms saat membaca), laten ~200 ms terhadap stimulus tak terduga. | 4.2, 6.9 |
| R12 | [Josh W. Comeau: Spring physics](https://joshwcomeau.com/animation/a-friendly-introduction-to-spring-physics/) | Spring = mass, tension, friction. Spring yang dihitung di JS bisa tersendat bila main thread sibuk. | 3.1, 7.7 |
| R13 | [Maxime Heckel: Physics behind spring animations](https://blog.maximeheckel.com/posts/the-physics-behind-spring-animations/) | Rumus F = −kx − dv. Default Framer Motion: stiffness 100, damping 10, mass 1. | 6.1 |
| R14 | [The Orange Duck: Spring-It-On](https://theorangeduck.com/page/spring-roll-call) | Damper `lerp` per frame bergantung framerate; pakai spring damper eksak dengan parameter half-life atau frequency. Inertialization: saat ganti animasi simpan offset `off_x = (src_x + off_x) − dst_x` beserta kecepatannya, lalu redam offset itu dengan spring. | 3.3, 6.1, 6.10 |
| R15 | [Chrome Developers: Hardware-accelerated animations](https://developer.chrome.com/blog/hardware-accelerated-animations) | Sejak Chromium 89 animasi SVG (CSS `transform`/`opacity`/`filter`) diakselerasi GPU secara default. | 3.1, 7.5 |
| R16 | [web.dev: Web Animations API (Chromium 84)](https://web.dev/blog/web-animations) | Composite mode, replaceable animations, partial keyframes yang mulai dari nilai saat ini untuk retarget. | 3.1 |
| R17 | [CSS-Tricks: Transforms on SVG Elements](https://css-tricks.com/transforms-on-svg-elements/) | Atribut SVG `transform` bekerja di semua browser. `rotate(a x y)` menerima titik pivot langsung, tanpa `transform-origin`. Origin elemen SVG ada di `0 0` kanvas, beda dengan HTML. | 3.6 |
| R18 | [MDN: requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) | rAF berhenti di tab latar. Semua callback dalam satu frame menerima timestamp sama. Wajib hitung progres dari timestamp agar tidak lebih cepat di layar 120 Hz. | 3.5 |
| R19 | [MDN BCD: properti CSS `d`](https://raw.githubusercontent.com/mdn/browser-compat-data/main/css/properties/d.json) | Chrome 52+, Firefox 97+. Safari: "The property parses, but has no effect." | 4.4 |
| R20 | [WebKit 246691](https://bugs.webkit.org/show_bug.cgi?id=246691) dan [WebKit 194903](https://bugs.webkit.org/show_bug.cgi?id=194903) | Rotasi SVG goyah saat konten diperkecil, `transform-origin` SVG rusak saat zoom. Keduanya masih terbuka. Maskot kita selalu dirender lebih kecil dari 512. | 3.6 |

Sumber yang dicoba tapi tidak bisa dibaca, jadi tidak dipakai: `rive.app/blog/animated-avatars` (404), thread Adobe Community (diblokir robots.txt), forum Esoteric Software/Spine (halaman butuh JS), artikel PMC (captcha).

Batas riset:

- Breakdown karakter Duolingo yang terverifikasi hanya Lily (R2) dan chart viseme Oscar (gambar di R1). Talk Duocon tentang animasi karakter tidak ditemukan. Tidak ada data follow-through rambut atau pakaian dari Duolingo.
- Tidak ada sumber terverifikasi yang memberi angka rasio parallax kepala. Rasio di bagian 5 diturunkan dari proyeksi bola (dijelaskan di sana) dan dibatasi ukuran wajah tiap karakter.

Observasi lokal (bukan sumber web):

- `duolingo.mp4` (rekaman layar 84 s, di-ignore git) hampir semuanya navigasi UI. Gerak karakter hanya ada di layar loading pada detik ±14–18 (Duo membaca buku): fade-in ±400–500 ms, badan nyaris diam, mata ke buku, halaman dibalik sebagai secondary action. Tidak ada adegan bicara atau selebrasi, jadi timing bicara dan lompat tidak diambil dari video ini.
- `MASKOT/rive/nath/scene.rml`: hasil eksperimen Tahap 2A yang dipanen di 2.3.

## 2. Audit v1.1 dan aset

### 2.1 Kode rig saat ini

| File | Isi v1.1 | Nasib di v1.2 |
|---|---|---|
| `src/rig/normalizeSvg.ts` | Sanitasi, `id` → `data-rig`, scope id per instance, wrapper `Body`, clip pupil, kelopak `Lid_*`, wrapper pose/loop untuk 10 layer | Dipertahankan kecuali wrapper pose/loop (dihapus). Ditambah: sepatu diangkat keluar dari `Leg_*`, injeksi Solo mulut dan mata (4.1, 4.2) |
| `src/rig/RigSvg.tsx` | Markup inline, variabel CSS pivot dan fase, `IntersectionObserver` | Dipertahankan sebagai host. Variabel CSS diganti driver (3.3). Observer tetap, memanggil `driver.setVisible` |
| `src/rig/MascotRig.module.css` | 692 baris: pose individual-property, transisi, 18 `@keyframes` | Menyusut ke gaya dasar `.rig`, bayangan tema gelap, rim rambut gelap. Semua `transform`, `transition`, `animation`, `transform-origin`, `transform-box` di layer rig dihapus |
| `src/rig/pivots.ts` | 12 pivot per karakter | Ditambah pinggul, tumit, pergelangan, garis tapak, puncak rambut, tepi wajah (2.4) |
| `src/rig/useRigSvg.ts` | Fetch sekali per URL, `useSyncExternalStore` | Tidak berubah |
| `src/Mascot.tsx`, `src/types.ts` | Kontrak publik `MascotProps`, fallback `<img>`, Rive lazy | Kontrak publik tidak berubah |

### 2.2 Akar kekakuan v1.1

1. Loop CSS hilang seketika saat state berganti. `mrHop` ada di layer dalam `Body`; begitu `data-state` bukan `happy`, `transform` kembali ke nol di frame berikutnya. Maskot yang sedang di udara langsung jatuh ke tanah. Hal yang sama terjadi pada `mrCheer*` (±10° lengan) dan `mrShake`.
2. Mulut hanya satu path yang di-`scale`. `mrTalk` meregangkan garis senyum sampai `scaleY 1.9`, jadi ketebalan stroke ikut berubah dan bentuk mulut tidak pernah benar-benar terbuka.
3. Kaki, pergelangan kaki, dan sepatu tidak punya aturan sama sekali. Seluruh tubuh bawah diam kecuali ikut `Body` saat melompat.
4. Overlapping action hanya ada di `Hair_Back` (delay 0,12 s). Siku, pergelangan, dan rambut depan bergerak serempak dengan induknya.
5. Pupil hanya mengikuti `lookX`/`lookY`. Tidak ada lirikan spontan, dan mata `happy` hanya `scaleY 0.8`.

### 2.3 Panen `scene.rml`

Yang dipindahkan ke spec ini:

- 7 bentuk mulut (Solo) dan busur mata ceria, dikonversi dari vertex Rive (`rotation`/`distance`) ke path SVG absolut lalu dibuat relatif terhadap anchor (4.1, 4.2).
- 6 timeline ekspresi, 60 fps, dikonversi ke ms dan derajat (6.3–6.8). Kurva easing 0:60–0:66 menjadi E1–E7 (6.1).
- Kedip: tutup 3 frame, tahan 1, buka 5 (150 ms).
- Look: pupil ±4,5 / −3,5 / +3, kepala x ±2, rotasi ±3°, y −2 / +1,5.
- Pola sendi kaki: kaki men-scale `(L − hipDrop) / L` dan berotasi kecil agar tapak tetap di tempat. Di 6.2 pola ini terbukti bisa diturunkan dari satu rumus, jadi kaki tidak perlu di-key lagi.

Yang dikoreksi:

- Lompatan `happy` dengan apex −34 dan stretch `scaleY 1.05` (pivot tanah 480) memotong rambut keempat karakter. Simulasi kurva asli (`E4` naik, `E3` turun, sampling 0,25 frame) memberi puncak rambut terendah: `nath` −7,0, `jejes` −2,8, `vanvan` −20,6, `zazam` −19,5 unit. Titik kritisnya di ±240 ms (puncak stretch), bukan di apex. Stretch 1.05 saja, tanpa lompat, sudah menaikkan puncak rambut `vanvan` dari y 29 ke 6,5.
- Busur `Eye_R_Happy` `nath` (half-width 11, stroke 4,2) berakhir 0,3 unit dari `Mole_L`. v1.2 memakai half-width 10,5 (celah 0,9 unit).
- Pada stretch/squash, `sx · sy` di `scene.rml` berkisar 0,983–1,013. v1.2 memakai pasangan yang menjaga volume dalam ±0,5% (6.6).

### 2.4 Koordinat keempat SVG

Diukur dari bbox path (ekstrem Bezier eksak, termasuk setengah stroke) di `apps/english-app/public/mascot/svg/*.svg`. Tidak ada `<g>` yang membawa atribut `transform`, jadi driver bebas menulis `transform` di grup.

| Ukuran | nath | jejes | vanvan | zazam |
|---|---|---|---|---|
| Puncak `Hair_Front` / `Hair_Back` (y) | 42 / 42 | 46 / 46 | 29 / 29 | 29,4 / 38 |
| `Face_Base` x (tepi pipi) | 207–305 | 208–304 | 206–306 | 206–306 |
| `Face_Base` bawah (y) | 186 | 188 | 182 | 178 |
| Pivot kepala (`RIG_PIVOTS.head` v1.1) | 256, 178 | 256, 180 | 256, 176 | 256, 172 |
| `Ear_L` / `Ear_R` x | 195,9–214 / 298–316,1 | 196,9–214 / 298–315,1 | 191,9–210 / 302–320,1 | 191,9–210 / 302–320,1 |
| `Pelvis` | 217–295 × 291,5–341 | 220–292 × 296,5–344 | 214–298 × 295,5–347 | 216–296 × 291,5–343 |
| `Leg_Pant_L` / `_R` x, atas | 214–260 / 252–298, 295 | 217–259 / 253–295, 299,5 | 194–259,1 / 252,9–318, 297,1 | 212–256 / 256–300, 294,5 |
| Pivot pinggul L / R (tengah atas `Leg_Pant` + 5) | 237 / 275 @ 300 | 238 / 274 @ 304,5 | 226,6 / 285,4 @ 302,1 | 234 / 278 @ 299,5 |
| `Ankle_L` / `_R` | 227–242 / 270–285 × 419,5–464,5 | 229–243 / 269–283 × 421,5–464,5 | 208–224 / 288–304 × 433,5–468,5 | 222–238 / 274–290 × 433,5–468,5 |
| `Shoe_L` / `_R` x (semua y 451,6–480) | 196–251 / 261–316 | 199–252 / 260–313 | 182–238 / 274–330 | 194–252 / 260–318 |
| Pivot tumit L / R (ujung dalam sepatu ∓ 5, y 478) | 246 / 266 | 247 / 265 | 233 / 279 | 247 / 265 |
| Garis tapak `footPlantY` (atas sepatu + 8,4) | 460 | 460 | 460 | 460 |
| Panjang kaki `L = footPlantY − hipY` | 160 | 155,5 | 157,9 | 160,5 |
| `Torso` | 200–312 × 195–336 | 202–310 × 197–337 | 194–318 × 191–337 | 194–318 × 186–331 |
| Pivot pergelangan L / R (bbox tangan ∓ 1, atas + 6) | 190 / 322 @ 314,3 | 191,7 / 320,3 @ 314,9 | 183,1 / 328,9 @ 312,1 | 184,1 / 327,9 @ 307 |
| Pusat sclera L / R | 231 / 281 @ 129,7 | 231 / 281 @ 131,4 | 230,75 / 281,25 @ 127,3 | 230 / 282 @ 123,3 |
| Lebar × tinggi sclera | 30 × 16,2 | 29 × 17,8 | 25,5 × 16,3 | 27 × 15,6 |
| `Eye_L` x (sclera + bulu mata) | 212,5–246,5 | 212,8–245,8 | 216,8–244 | 215,5–244 |
| `Eyebrow` y | 103,4–112,6 | 105,1–113,3 | 98,8–106,7 | 96,9–104,4 |
| `Nose` x, bawah (y) | 249,4–262,6, 148,6 | 250–262, 150,5 | 249,9–262,1, 146,7 | 249,9–262,1, 142,7 |
| `Mouth` (path asli) | M243 159 C249 167 263 167 269 159, stroke 4 `#C97E63` | M248 162,8 C252,8 168,8 262,8 166,8 267,2 157,8, stroke 3,6 `#C87C64` (senyum miring) | M242,5 156 … 269,5 156, stroke 4 `#C46D4D` | M243 151,5 … 269 151,5, stroke 3,8 `#B06544` |
| `Glasses` | – | – | 198,5–313,5 × 109,2–145,4; lubang lensa L 212,3–246,7 × 113–141,6 | 199–313 × 107–139,5; lubang lensa L 212,2–244,8 × 112,2–134,3 |
| `Mole_L` | 294,4–297,6 × 135,9–139,1 | – | – | – |
| `Chin_Goatee` | – | – | – | 241,7–270,3 × 166,9–178,9 (tepi atas terendah 166,9) |

Catatan urutan gambar (DOM): `Hair_Back` paling belakang, lalu `Pelvis`, `Leg_L`, `Leg_R`, `Torso`, `Arm_L`, `Arm_R`, `Neck`, `Head_Group`. Di dalam `Arm_*` urutannya `Hand_Mitten`, `Upper_Arm`, `Forearm` (manset forearm menutup pergelangan). Di dalam `Head_Group`: `Ear_L`, `Ear_R`, `Face_Base`, `Details`, `Eye_L`, `Eye_R`, `Glasses`, `Eyebrow_L`, `Eyebrow_R`, `Nose`, `Mouth`, `Hair_Front`. Alis tergambar di atas kacamata, rambut depan di atas alis. Urutan ini tidak diubah di v1.2.

### 2.5 Temuan headroom lompatan

Dengan stretch 1.03, overshoot naik 1 unit, dan margin 4 unit dari tepi atas, apex aman di dalam `viewBox 512` adalah:

| | nath | jejes | vanvan | zazam |
|---|---|---|---|---|
| Apex aman di 512 | 32,5 | 38 | 14,5 | 15 |
| Apex dengan headroom render 20 unit (8.1) | 32 | 32 | 32 | 32 |

Dengan headroom 20 unit, apex 40 pun masih aman untuk keempat karakter (puncak rambut terendah −14,8 pada `vanvan`). Spec memakai 32 supaya `nath` sama dengan versi tanpa headroom.

Di halaman `/` maskot dirender 68–92 px. Apex 14,5 unit di sana hanya 2–3 px, tidak terbaca sebagai lompatan. Ini keputusan terbuka nomor 1 (bagian 8).

## 3. Arsitektur engine v1.2

### 3.1 Perbandingan

| Kriteria | A: driver rAF + spring (TS murni) | B: Web Animations API per layer | C: hybrid (rAF sendi + CSS untuk Solo/kedip) |
|---|---|---|---|
| Ganti state di tengah lompatan | Inertialization per kanal (R14): offset dan kecepatan diwarisi, tidak ada snap | Perlu baca `transform` terhitung untuk ±35 layer lalu bikin partial keyframe (R16); pose + loop di satu elemen butuh `composite: 'add'`, pola yang di v1.1 membuat Chrome membuang pose saat paint | Sama dengan A untuk sendi; kedip CSS tetap restart saat state berubah |
| Gerak prosedural (lirikan acak, viseme, fidget) | Natural, dihitung tiap frame | Harus membuat animasi baru terus | Sebagian |
| Pivot SVG | Dipanggang ke matriks, tanpa `transform-origin` | Tetap butuh `transform-origin`/`transform-box`, kena bug WebKit R20 | Campuran |
| Thread | Main thread, repaint SVG tiap frame | Kompositor di Chrome 89+ (R15) | Campuran |
| Re-render React per frame | Tidak ada | Tidak ada | Tidak ada |
| Determinisme untuk QA filmstrip | Jam bisa diinjeksi | Bisa lewat `currentTime`, tapi tersebar di ratusan objek `Animation` | Dua jam berbeda |
| Dependensi baru | 0 | 0 | 0 |

### 3.2 Keputusan

Opsi A. Satu loop `requestAnimationFrame` bersama untuk semua instance. Tiap instance punya `RigDriver` yang menghitung pose dari klip, inertialization, lapisan look, spring sekunder, dan gerak prosedural. Hasilnya ditulis sebagai atribut `transform="matrix(…)"` ke `<g>`. Pergantian Solo (mulut, mata) memakai atribut `display` dari loop yang sama, jadi wajah dan badan selalu sinkron.

Harga yang dibayar: animasi jalan di main thread dan SVG di-repaint tiap frame, sedangkan CSS/WAAPI di Chrome 89+ bisa di kompositor (R15). Ini dikendalikan lewat LOD, 30 Hz untuk maskot kecil, jeda di luar layar, dan gerbang performa terukur (3.5, 7.5). Kekakuan v1.1 justru lahir dari batasan jalur kompositor (loop tidak bisa diwarisi, pose dibuang saat paint), jadi pertukaran ini disengaja.

### 3.3 Kontrak TypeScript

File baru di `packages/mascot/src/rig/engine/`. Kontrak publik `MascotProps` tidak berubah.

```ts
// engine/types.ts
import type { MascotExpression, MascotId } from '../../types';

export type EaseId = 'E1' | 'E2' | 'E3' | 'E4' | 'E5' | 'E6' | 'E7';

/** Satu kunci. `e` = easing menuju kunci berikutnya; tanpa `e` = hold.
 *  `body.ty` di klip happy disimpan ternormalisasi (apex = −1) lalu dikali `CharacterRig.jumpApex`. */
export interface Key { readonly t: number; readonly v: number; readonly e?: EaseId }
export type Track = readonly Key[];

type LR = 'L' | 'R';
/** Kanal kontinu. Kaki (tx/ty/rot/sy) tidak di-key: diturunkan oleh solver tapak (6.2). */
export type Channel =
  | 'body.ty' | 'body.sx' | 'body.sy'
  | 'upper.tx' | 'upper.ty' | 'upper.rot' | 'torso.sy'
  | 'head.tx' | 'head.ty' | 'head.rot'
  | 'hairBack.tx' | 'hairBack.ty' | 'hairBack.rot'
  | `arm${LR}.rot` | `elbow${LR}.rot` | `wrist${LR}.rot`
  | `legSpread${LR}` | `shoe${LR}.rot`
  | `brow${LR}.ty` | `brow${LR}.rot`
  | 'gaze.x' | 'gaze.y' | 'lid' | 'yaw' | 'pitch'
  | 'shadow.sx' | 'shadow.opacity';

export type MouthShape =
  | 'Idle_Smile' | 'Happy_Open' | 'Speak_A' | 'Speak_E' | 'Speak_O' | 'Encourage_Warm' | 'Retry_Hmm';
export type EyeShape = 'Open' | 'Happy_Arc';
export type Viseme = 'A' | 'E' | 'O' | 'closed';
export interface VisemeKey { readonly t: number; readonly v: Viseme }

export interface Clip {
  readonly state: MascotExpression;
  readonly duration: number;                 // ms, loop
  readonly tracks: Partial<Record<Channel, Track>>;
  readonly mouth: MouthShape | 'visemes';    // 'visemes' = generator 6.9
  readonly mouthDelay?: number;              // ms setelah masuk state (happy: 133)
  readonly eyes: EyeShape;
  readonly airborne?: { readonly from: number; readonly land: number; readonly settle: number };
  readonly staticAt: number;                 // ms yang dipakai untuk reduced motion
}

/** Data per karakter: tabel 2.4 + parameter 4 dan 5. Satu test membandingkannya dengan bbox SVG asli. */
export interface CharacterRig {
  readonly pivots: Readonly<Record<PivotId, readonly [number, number]>>;
  readonly footPlantY: number;
  readonly jumpApex: number;
  readonly parallax: { readonly p: number; readonly qUp: number; readonly qDown: number };
  readonly pupilMax: { readonly x: number; readonly y: number };
  readonly browDownScale: number;            // 0,75 untuk karakter berkacamata
}
export type PivotId =
  | 'ground' | 'upper' | 'head' | 'torso'
  | `shoulder${LR}` | `elbow${LR}` | `wrist${LR}` | `hip${LR}` | `heel${LR}`
  | `eye${LR}` | `brow${LR}` | 'mouth';

export type Lod = 'L' | 'M' | 'S';

export interface DriverOptions {
  readonly reduced: boolean;
  readonly seed: number;            // FNV-1a(character + useId): kedip, lirikan, fidget, viseme
  readonly lod?: Lod;               // default dari ukuran render (3.5)
  readonly clock?: () => number;    // QA filmstrip; default performance.now
}

export interface RigDriver {
  setState(next: MascotExpression): void;
  setLook(x?: number, y?: number): void;          // 0..100 seperti input Rive; undefined = 50
  setReduced(reduced: boolean): void;
  setVisible(visible: boolean): void;              // dari IntersectionObserver
  speak(track?: readonly VisemeKey[]): void;       // opsional; tanpa track = generator 6.9
  dispose(): void;
}

export function createRigDriver(
  svg: SVGSVGElement, character: MascotId, opts: DriverOptions,
): RigDriver;
```

```ts
// engine/spring.ts: solusi eksak (R14), stabil untuk dt berapa pun
export function halflifeToDamping(h: number): number;          // 4·ln2 / h
export function decayCritical(state: { x: number; v: number }, halflife: number, dt: number): void;
export function springFollow(                                   // under-damped, follow-through
  state: { y: number; v: number }, target: number, freqHz: number, zeta: number, dt: number,
): void;
```

Integrasi React (`RigSvg.tsx`): markup tetap di-memo lewat `dangerouslySetInnerHTML`. `useLayoutEffect` membuat driver setelah DOM ada, `useEffect` meneruskan perubahan `state`, `lookX`/`lookY`, dan `reduced`. Unmount memanggil `dispose`. Tidak ada `setState` React per frame. `data-state` tetap ditulis di `<svg>` untuk test dan debug.

### 3.4 Skeleton virtual ke node DOM

Ekspor FigCraft datar: sepatu ada di dalam `Leg_*`, forearm dan tangan bersaudara di dalam `Arm_*`, rambut belakang dan pelvis jauh dari torso di DOM. Driver menyimpan skeleton virtual, menghitung matriks dunia tiap tulang, lalu menulis ke tiap node matriks relatif terhadap induk DOM-nya. Urutan gambar tidak pernah berubah.

| Node DOM yang ditulis | Induk DOM | Matriks yang ditulis (dibaca kiri ke kanan) |
|---|---|---|
| `Body` (wrapper v1.0) | `Character_Root` | `Rp(ground, body.sx, body.sy) · T(0, body.ty)` |
| `Ground_Shadow` | `Character_Root` | `Sp(ground, shadow.sx, 1)`; `opacity` sebagai atribut |
| `Hair_Back` | `Body` | `U · Rp(head, hairBack.rot + follow) · T(hairBack.tx + parallax, hairBack.ty + parallax)` |
| `Pelvis`, `Torso`, `Neck` | `Body` | `U` (Torso ditambah `Sp(torso, 1, torso.sy)`) |
| `Leg_L`, `Leg_R` | `Body` | hasil solver tapak (6.2) |
| `Shoe_L`, `Shoe_R` (diangkat keluar dari `Leg_*`, tepat setelahnya) | `Body` | `T(shoeTx, 0) · Rp(heel, shoe.rot)` |
| `Arm_L/R` | `Body` | `U · Rp(shoulder, arm.rot)` |
| `Forearm_L/R` | `Arm_*` | `Rp(elbow, elbow.rot)` |
| `Hand_Mitten_L/R` | `Arm_*` | `Rp(elbow, elbow.rot) · Rp(wrist, wrist.rot + drag)` |
| `Head_Group` | `Body` | `U · Rp(head, head.rot + look) · T(head.tx + look, head.ty + look)` |
| Sub-layer kepala (`Ear_*`, `Eye_*`, `Eyebrow_*`, `Nose`, `Mouth_Solo`, `Details` anak, `Glasses`, `Hair_Front`) | `Head_Group` | Offset parallax (5) + pose alis |
| `Pupil_*_Look` | `Pupil_*` (clip tetap) | `T(gaze + dart + look)` |
| `Lid_*`, `Eyelid_*` | mata | `T(0, lid · travel)` |

`U` = `Rp(upper, upper.rot) · T(upper.tx, upper.ty)`. `Rp(p, a)` = rotasi `a` di pivot `p`, `Sp` = scale di pivot. Matriks dibentuk sebagai `T(p) · R · S · T(−p)`, jadi tidak ada yang bergantung pada `transform-origin`.

### 3.5 Frame loop dan banyak instance

```
scheduler (satu rAF untuk semua driver aktif)
  tick(now): for driver of active → driver.update(now)       // nol baca layout
driver.update(now)
  dt = min(now − last, 50)                                   // tab kembali aktif: tidak meloncat
  if lod === 'S' and frame ganjil → return                   // 30 Hz
  t = now − stateStart
  base[ch] = sampleClip(clip, ch, t, airborneGuard)          // 6.10
  out[ch]  = base[ch] + inertial[ch] (decayCritical)
  + look (spring, eyes lead 60 ms) + yaw/pitch → parallax (5)
  + lirikan, kedip, fidget, viseme (6.9) + follower sekunder (6.1)
  solver tapak (6.2) → matriks per node → string → setAttribute bila berubah
```

- Satu callback rAF untuk 5 maskot di `/`, bukan 5 callback. Semua driver memakai timestamp yang sama (R18).
- Penulisan hanya terjadi bila string matriks berubah. Presisi: 3 desimal untuk translasi, 4 untuk koefisien rotasi/scale.
- `setVisible(false)` mengeluarkan driver dari scheduler. Saat masuk layar lagi, jam klip lanjut dari waktu sekarang; karena tadinya tidak terlihat, tidak ada lompatan yang tampak.
- Loop scheduler berhenti sendiri bila tidak ada driver aktif.

LOD dari lebar render (`ResizeObserver` di `RigSvg`, `size` prop hanya nilai awal; lihat 9.4):

| Tier | Ukuran | Update | Yang dimatikan | Penguatan |
|---|---|---|---|---|
| L | ≥ 160 px | 60 Hz | – | – |
| M | 96–159 px | 60 Hz | Lirikan mikro, drag pergelangan (F-wrist) | – |
| S | < 96 px (`/`: 68–92 px) | 30 Hz | Sama dengan M, plus sub-layer parallax (kepala tetap ikut look), follower `Hair_Front`, dan rim tema gelap. Yang tersisa: badan, kaki, kepala, lengan, kedip, Solo wajah | Dibatalkan di 9.4 (tanpa ×1,5) |

### 3.6 Strategi anti-bug Chrome GPU dan Safari/WebKit

1. Tidak ada properti CSS `transform`, `rotate`, `translate`, `scale`, `transition`, `animation`, `transform-origin`, atau `transform-box` di node rig. Kelas bug v1.1 (Chrome membuang pose saat ada animasi `transform` di elemen yang sama) tidak punya tempat untuk muncul.
2. Pivot dipanggang ke `matrix(a b c d e f)` di atribut `transform` SVG, yang bekerja di semua browser (R17). Bug WebKit 194903 (zoom) dan 246691 (konten diperkecil) keduanya soal perhitungan `transform-origin`, yang tidak dipakai lagi.
3. Jangan pernah menulis `style.transform` di node rig. CSS akan menimpa atribut dan memunculkan lagi jalur origin.
4. Solo memakai atribut `display="none"`, bukan opacity. Varian yang tidak aktif tidak digambar (sama dengan perilaku Solo di Rive, R4).
5. Tidak ada animasi properti CSS `d` (tidak berefek di Safari, R19). Bila morph dipakai (4.4), path ditulis lewat `setAttribute('d', …)`.
6. Tanpa `will-change`. Elemen anak SVG tidak dijadikan layer.
7. `filter` rim rambut gelap di tema gelap ada di `<svg>` root dan ikut di-rasterisasi ulang tiap frame. Di tier S filter dimatikan; di tier L/M biayanya diukur gerbang performa (7.5).

### 3.7 Reduced motion, SSR, fallback

- `prefers-reduced-motion: reduce` atau prop `reducedMotion`: driver tidak masuk scheduler. Saat state berganti, satu kali tulis pose `clip.staticAt` beserta bentuk wajah, tanpa kedip, lirikan, viseme, atau lompat. `staticAt`: idle 0, listening 0, speaking 0 (mulut `Idle_Smile`), happy 1000 (lengan di atas, kaki di tanah), encourage 0, retry 1500 (setelah shrug).
- SSR dan hidrasi tetap merender `<img>` sampai SVG selesai di-fetch, seperti v1.1.
- Bila SVG gagal diparse, fallback `<img>` dengan animasi `Mascot.module.css` lama tetap berjalan.

## 4. Katalog Solo wajah

### 4.1 Mulut

`normalizeSvg` membungkus `Mouth` asli menjadi `<g data-rig="Mouth_Solo">`. `Idle_Smile` adalah path asli karakter, tidak disentuh. Enam varian lain dibuat dari template di bawah, ditulis relatif terhadap anchor mulut `nath` (256, 159), lalu diletakkan dengan `translate(ax ay) rotate(θ) scale(k) translate(−256 −159)` per karakter. Warna interior sama untuk semua karakter: rongga `#5C2320`, lidah `#E97C7C`, gigi `#FFFFFF`. Bentuk stroke memakai warna dan ketebalan mulut asli karakter, dengan `stroke-width = strokeAsli / k`.

| Varian | Elemen (relatif anchor, unit `nath`) | Batas y relatif |
|---|---|---|
| `Idle_Smile` | Path asli karakter | – |
| `Happy_Open` | Rongga `M-14 -1 C-5.06 0.08 5.07 0.09 14 -1 C10.97 15.73 -10.94 15.72 -14 -1Z`; gigi `rect x=-13 y=-0.9 w=26 h=4.6 rx=1.5`; lidah `ellipse cx=0 cy=9.6 rx=7.5 ry=4.5`. Gigi dan lidah di-clip ke rongga | −1 … +11,5 |
| `Speak_A` | Rongga `ellipse cx=0 cy=4 rx=7.5 ry=6.5`; gigi atas `rect x=-7 y=-3.2 w=14 h=3.6`; lidah `ellipse cx=0 cy=9 rx=5 ry=3`. Gigi dan lidah di-clip ke rongga | −3,2 … +10,5 |
| `Speak_O` | Rongga `ellipse cx=0 cy=3.5 rx=5 ry=5.5` | −2 … +9 |
| `Speak_E` | Rongga `rect x=-11 y=-1.75 w=22 h=7.5 rx=3.75`; gigi `rect x=-10 y=-2.1 w=20 h=3`, di-clip | −2,1 … +5,75 |
| `Encourage_Warm` | Stroke `M-15 -2 C-6.64 6.61 6.65 6.62 15 -2`, tebal 4,4 (×1,1 stroke asli) | −2 … +4,5 |
| `Retry_Hmm` | Stroke `M-9 3 C-1.95 0.43 3.53 2.57 11 0`, tebal = stroke asli | 0 … +3 |

Parameter per karakter:

| | nath | jejes | vanvan | zazam |
|---|---|---|---|---|
| Anchor (titik tengah tali busur mulut asli) | 256, 159 | 257,6, 160,3 | 256, 156 | 256, 151,5 |
| θ / k bentuk terbuka (rongga) | 0° / 1 | −6° / 0,9 | 0° / 1,04 | 0° / 1 |
| θ / k bentuk stroke (`Encourage_Warm`, `Retry_Hmm`) | 0° / 1 | −14,6° / 0,763 (kemiringan dan panjang tali busur senyum asli: 19,84 / 26) | 0° / 1,04 | 0° / 1 |
| Batas atas di rentang x hidung ± 2 (hidung bawah + 4) | 152,6 | 154,5 | 150,7 | 146,7 |
| Batas bawah | 182 (wajah − 4) | 184 | 178 | 164,9 (`Chin_Goatee` atas − 2) |
| Hasil terukur: atas di rentang hidung / bawah terendah | 155,8 / 170,5 | 156,8 / 170,7 | 152,7 / 168,0 | 148,3 / 163,0 |

Angka "hasil terukur" dihitung dari template di atas, termasuk setengah stroke. Paling dekat ke batas: `Speak_A` (gigi atas) di bagian atas dan `Happy_Open` di bagian bawah.

Aturan:

- Semua varian harus lolos kedua batas di semua frame, termasuk saat parallax menggeser mulut (5). Pitch turun menggeser mulut 0,9q dan janggut 0,8q, jadi celah `zazam` menyusut 0,2 unit. Test di 7.3 memeriksanya untuk keempat karakter.
- `zazam`: tidak ada jaw drop tambahan di atas template. Sisa ruang di atas janggut 1,9 unit (1,7 saat pitch turun penuh).
- `jejes`: bentuk terbuka dimiringkan setengah (−6°) supaya rongga tidak terlihat jatuh ke satu sisi. Bentuk stroke memakai kemiringan penuh supaya tetap terbaca sebagai senyum miringnya. Ujung kanan `Encourage_Warm` naik sampai y 154,0, tapi titik itu di luar rentang hidung.
- Pergantian bentuk instan seperti Solo Rive (R4). Bentuk baru masuk dengan `scale(1, 0.88) → 1` selama 50 ms (E2) di anchor, supaya tidak terasa seperti potongan frame. Tahan minimum per bentuk 67 ms.

### 4.2 Mata

`normalizeSvg` membungkus `Eye_L` asli menjadi `<g data-rig="Eye_L_Solo">` berisi `Eye_L` (Open, dengan clip pupil dan kelopak v1.1) dan `Eye_L_Happy`. Sama untuk kanan.

| Bentuk | Cara |
|---|---|
| `Open` | `Eye_*` asli; pupil bergerak di dalam clip sclera |
| `Happy_Arc` | Busur terbalik, relatif pusat sclera: `M-11 5.3 C-6.46 -3.61 6.48 -3.62 11 5.3`, di-scale `k = hw / 11`, stroke `4,2·k`, warna = fill `Eyelid_*` karakter (`nath #3B241C`) |
| Focus / Curious | Bukan gambar baru: kanal `lid` 0,3 (30% turun) + pupil ke atas 1,5 + alis asimetris (listening) |
| Kedip | Kanal `lid` 0 → 1 → 0. Kelopak `Face_Base` v1.1 turun di dalam clip sclera yang diperbesar 1 unit; garis bulu mata ikut di tepinya |

Half-width busur `hw` = 0,733 × setengah lebar sclera, lalu dibatasi `Mole_L`:

| | nath | jejes | vanvan | zazam |
|---|---|---|---|---|
| `hw` | 10,5 (dibatasi mole: ujung stroke 0,9 unit dari `Mole_L`) | 10,6 | 9,35 | 9,9 |
| Stroke | 4,0 | 4,05 | 3,57 | 3,78 |
| Jarak kelopak (`--mr-lid` v1.1 = tinggi sclera + 2) | 18,2 | 19,8 | 18,3 | 17,6 |

Aturan aman:

- Kacamata (`vanvan`, `zazam`): busur, pupil, dan kelopak harus di dalam lubang lensa (2.4). Busur `vanvan` 219,6–241,9 × 124,3–133,5 berada di dalam lubang 212,3–246,7 × 113–141,6. `Glasses` bergeser persis bersama mata saat parallax (5), jadi posisi relatif tidak berubah.
- `Mole_L` (`nath`) bergeser 0,95p sedangkan mata 1,0p. Kasus terburuk u = −1: mole menjauh 0,16, tapi `Eye_R` (sisi dekat) melebar 3% dan ujung busurnya maju 0,37. Celah tersisa ≥ 0,6 unit.
- Batas pupil dari pusat (gabungan gaze, lirikan, look): x ≤ 0,8 × (setengah lebar sclera − jari-jari pupil + 2), y ≤ 3,5. Nilai x: nath 6,4, jejes 6,2, vanvan 5,7, zazam 6,4. Di luar itu pupil terpotong clip terlalu banyak dan mata terlihat kosong.
- Tidak ada kedip saat `Happy_Arc` aktif.

### 4.3 Alis

Pose per state ada di tabel 6.3–6.8 (`Eyebrow_L/R` ty dan rot, pivot = pusat bbox alis). Ringkasan sifatnya:

| State | Kiri | Kanan | Kesan |
|---|---|---|---|
| listening | ty −4…−5, rot −3° | ty −2, rot +2° | Satu alis naik, penasaran |
| speaking | ty −1,5, aksen −3 | ty −1,5, aksen −2,6 | Aksen pada suku kata tekanan |
| happy | ty −4,5, puncak −6 | ty −4,5, puncak −6,2 | Terangkat |
| encourage | ty −2,5…−3,5, rot −1° | ty −2…−3, rot +1° | Hangat |
| retry | ty +0,5, rot −9° | ty −1,5, rot +5° | Ujung dalam naik, empati, sengaja tidak simetris |

Aturan kacamata: alis `vanvan`/`zazam` hanya berjarak 2,5–2,6 unit dari bingkai atas. Dengan −9° penuh, ujung luar `Eyebrow_L` `vanvan` turun 2,15 unit plus ty +0,5 dan menyentuh bingkai. Rotasi yang menurunkan ujung luar dikali `browDownScale = 0,75` (retry menjadi −6,75° / +3,75°): ujung luar turun 1,6 + 0,5, menyisakan celah ±0,4 unit. Alis boleh masuk ke bawah `Hair_Front` (rambut tergambar di atas alis), selama minimal 60% panjang alis tetap terlihat. Harness 7.4 mengukurnya.

### 4.4 Morph path: dievaluasi, bukan default

- CSS `d` tidak berefek di Safari (R19), jadi tidak dipakai.
- SMIL `<animate attributeName="d">` deklaratif dan sulit dipotong di tengah, jadi tidak dipakai.
- Interpolasi `d` lewat JS bisa jalan di semua browser bila semua bentuk punya topologi sama. Untuk mulut ini berarti menggambar ulang rongga `Speak_A`, `Speak_O`, `Speak_E`, dan penutup sebagai 4 kurva kubik tertutup yang sama strukturnya, lalu menulis `d` selama 60–80 ms tiap pergantian. Gigi dan lidah tetap swap.
- Default Tahap 2: swap instan dengan pop 50 ms (4.1), seperti Solo Rive. Morph menjadi keputusan terbuka nomor 2.

## 5. Spesifikasi 2.5D head parallax

Tujuan: saat kepala menoleh, kontur `Face_Base` diam, fitur di depan bergeser searah, telinga dan rambut belakang bergeser berlawanan. Hasilnya kepala terasa punya volume (R9: geser dan scale fitur; R5: satu kontrol menggerakkan mata dan kepala).

Dasar rasio: kepala didekati bola dengan jari-jari R = setengah lebar wajah (nath 49). Fitur di sudut φ dari depan bergeser `R·(sin(φ + θ) − sin φ)` saat kepala berputar θ. Pada θ = 6°: mata (φ ±0,35 rad) bergeser 4,5–4,7 unit, telinga (φ ±1,75 rad) bergeser berlawanan 0,6–1,1 unit, mata yang mendekat melebar 3%, mata yang menjauh menyempit 4%. Angka di tabel adalah rasio terhadap pergeseran mata, lalu dibatasi `p` per karakter supaya mata tidak keluar dari pipi.

Input:

- `yaw u = clamp(0,8·lookXn + clip.yaw, −1, 1)`, `lookXn = (lookX − 50) / 50`. `pitch v` sama dari `lookY` dan `clip.pitch`.
- Pupil (gaze) ikut look dengan spring half-life 35 ms. Kepala dan parallax menyusul setelah jeda 60 ms dengan half-life 140 ms. Mata memimpin, kepala menyusul (R11: saccade jauh lebih cepat dari gerak kepala).

Pergeseran per layer, relatif terhadap `Head_Group` (unit, pada |u| = 1 atau |v| = 1):

| Layer | x (× p) | y (× q) | Tambahan |
|---|---|---|---|
| `Head_Group` keseluruhan | +0,6p, rotasi +3°·u | +0,6q | Sama dengan Look di `scene.rml` (x ±2, rot ±3°) |
| `Face_Base` | 0 | 0 | Kontur acuan, tidak bergerak |
| `Eye_L`, `Eye_R` (termasuk kelopak, bulu mata, pupil) | +1,0 | +1,0 | Mata dekat `scaleX 1 + 0,03·abs(u)`, mata jauh `1 − 0,04·abs(u)`, di pusat sclera |
| `Pupil_*_Look` | gaze sendiri | gaze sendiri | Dibatasi 4.2 |
| `Eyebrow_L/R` | +0,95 | +1,1 | Ditambah pose alis state |
| `Nose` | +1,1 | +1,05 | Titik paling depan |
| `Mouth_Solo` | +0,85 | +0,9 | `scaleX 1 − 0,03·abs(u)` |
| `Blush_L/R` | +0,75 | +0,9 | Pipi jauh `scaleX 0,9` pada abs(u) = 1 |
| `Mole_L` | +0,95 | +1,0 | |
| `Chin_Goatee` | +0,8 | +0,8 | |
| `Glasses` (lensa, jembatan, dan gagang) | +1,0 | +1,0 | Sama persis dengan mata, tanpa scale. Gagang tetap di atas telinga (dicek: `vanvan` 194,9–205,6 vs telinga 192,8–210,9 pada u = −1) |
| `Hair_Front` | +0,45 | +0,5 | |
| Telinga sisi jauh | −0,25 | −0,35 | |
| Telinga sisi dekat | −0,15 | −0,35 | |
| `Hair_Back` | −0,35 | −0,3 | Ditambah rotasi kepala lewat follower spring (6.1) |

"Dekat/jauh": u > 0 berarti fitur bergeser ke kanan layar, jadi sisi kiri layar (`_L`) mendekat dan sisi kanan (`_R`) menjauh.

Batas per karakter:

| | nath | jejes | vanvan | zazam |
|---|---|---|---|---|
| p (x) | 3,2 | 2,6 | 3,6 | 3,6 |
| q naik / q turun | 2,4 / 2,0 | 2,4 / 2,0 | 2,4 / 2,0 | 2,4 / 2,0 |
| Celah tepi luar mata ke kontur pipi: diam / abs(u) = 1 | 5,5 / 3,0 | 4,8 / 2,8 | 10,7 / 7,7 | 9,4 / 6,4 |
| Tepi luar lensa ke kontur pipi: diam / abs(u) = 1 | – | – | 2,5 / −1,1 | 1,0 / −2,6 |

Kasus pengikat adalah mata sisi jauh: ia bergeser ke tepi wajahnya sendiri sambil menyempit 4%. Kontur pipi diukur di ketinggian titik terluar `Eye_*` (termasuk sayap bulu mata). Aturan: celah mata ≥ 2 unit. Lensa sisi jauh boleh keluar dari kontur pipi (nilai negatif di tabel) karena bingkai berada di depan wajah; `zazam` keluar 2,6 unit pada yaw maksimum. Bila filmstrip menunjukkan itu terlihat rusak, turunkan `p` `zazam` ke 3,0 (keluar 2,0).

Pemakaian per state: listening `yaw −0,35` tetap (menoleh ke arah kepala miring), encourage `+0,2`, speaking berayun kecil `0=0 → 333=0,15 → 750=−0,1 → 1167=0,12 → 1583=−0,06 → 2000=0` (E1), retry menggeleng `1000=0 E5 → 1100=−0,5 E1 → 1233=0,5 E1 → 1367=−0,25 E1 → 1500=0`, sinkron dengan `head.tx` retry, jadi gelengan terlihat tiga dimensi, bukan goyang 2D.

## 6. Koreografi dan timing sheet

### 6.1 Legenda easing dan spring

| Kode | cubic-bezier | Pakai untuk |
|---|---|---|
| E1 | (0.42, 0, 0.58, 1) | Napas, sway, gerak bolak-balik |
| E2 | (0.16, 1, 0.3, 1) | Aksen cepat, snap ke pose |
| E3 | (0.33, 0, 0.67, 0.33) | Jatuh (gravitasi, t²), ujung kaki turun |
| E4 | (0.33, 0.67, 0.67, 1) | Lepas landas |
| E5 | (0.2, 0, 0, 1) | Lirikan (saccade) |
| E6 | (0.34, 1.56, 0.64, 1) | Overshoot lalu diam |
| E7 | (0.3, 0, 0.2, 1) | Blend state di `scene.rml`; di v1.2 diganti inertialization |

Spring (unit massa; `k = (2πf)²`, `c = 2ζ·2πf`; integrasi eksak R14):

| Nama | Jenis | Parameter | Kanal |
|---|---|---|---|
| S-face | Kritis (inertialization) | half-life 60 ms | Alis, gaze, lid |
| S-body | Kritis | 80 ms | body, upper, torso, head, hairBack, yaw/pitch klip |
| S-limb | Kritis | 120 ms | arm, elbow, wrist |
| S-leg | Kritis | 80 ms | legSpread, shoe |
| S-gaze | Kritis | 35 ms | Pupil mengikuti look |
| S-look | Kritis + jeda 60 ms | 140 ms | Kepala dan parallax mengikuti look |
| F-hairBack | Under-damped follower | f 2,4 Hz, ζ 0,45, gain 0,6 (k 227,4, c 13,57) | Input `head.rot`, output ditambahkan ke `hairBack.rot` |
| F-hairFront | Under-damped follower | f 4 Hz, ζ 0,6, gain 0,25 (k 631,7, c 30,16) | Input `head.rot`, rotasi `Hair_Front` di pivot kepala |
| F-wrist | Under-damped follower | f 3,5 Hz, ζ 0,5, gain 0,5 (k 483,6, c 21,99) | Input `elbow.rot`, output ditambahkan ke `wrist.rot` |

Follower: `y'' = k(x − y) − c·y'`, kanal ditambah `gain · (y − x)`. Hasilnya drag saat sendi induk bergerak cepat dan nol saat diam.

### 6.2 Aturan bersama

Solver tapak kaki (menggantikan semua key kaki di `scene.rml`): pinggul rest `H = (hipX, hipY)` dipindah oleh `U`, titik tapak `P = (hipX, footPlantY)` tetap di ruang `Body`. Dengan `(dx, dy)` = perpindahan pinggul dan `L = footPlantY − hipY`:

```
rot = atan2(dx, L − dy) + legSpread      // derajat, di pivot pinggul
sy  = hypot(dx, L − dy) / L
Leg = T(dx, dy) · Rp(hip, rot) · Sp(hip, 1, sy)
shoeTx = −L · sin(legSpread)             // sepatu ikut kaki hanya saat kaki dibuka di udara
```

Rumus ini mereproduksi `scene.rml` persis: crouch `dy 8` → `sy 0,95`; `dy 9` → `0,944`; weight shift `dx 1,5` → `rot 0,537°` (`scene.rml`: 0,53); encourage `dx −2,2` → `−0,788°` (`scene.rml`: −0,78); spread 4° → `shoeTx −11,16` (`scene.rml`: −11,2). Saat di tanah, pergelangan kaki tidak pernah meluncur di atas sepatu.

Overlapping action, jeda antar sendi yang sudah ada di klip (diukur dari `scene.rml`):

| Rantai | Jeda |
|---|---|
| Kepala → `Hair_Back` | +67–83 ms (kepala punya ritme sendiri, bukan jeda tetap dari upper) |
| Bahu → siku → pergelangan (idle) | +133 ms, +100 ms |
| Bahu → siku → pergelangan (speaking) | +67 ms, +67 ms |
| Bahu → siku → pergelangan (retry) | +33 ms, +33 ms |
| Siku → pergelangan (encourage, melambai) | +50 ms |
| Kepala → rambut (happy wiggle) | +50 ms |

Prinsip yang ditegakkan oleh engine:

- Arc: lengan dan tangan hanya bergerak lewat rotasi sendi, tidak pernah lewat translasi, jadi lintasan selalu busur. Anggukan = rotasi + ty di pivot kepala.
- Squash/stretch: hanya `Body`, `Torso`, dan kaki (lewat solver). `abs(1 − s) ≤ 0,04` dan `sx · sy` dalam 1 ± 0,005. Stroke mulut dan hidung berubah paling banyak ±0,16 unit. `Head_Group` tidak pernah di-squash; scale wajah hanya foreshortening parallax ≤ 4%.
- Moving hold: tidak ada state yang benar-benar diam. Minimal napas `torso.sy` dan weight shift `upper.tx` (R10).
- Staging: satu gerak utama per state (lompat, lambai, shrug). Lirikan dan fidget tidak berjalan selama gerak utama.

### 6.3 idle (loop 4000 ms)

Klip dasar hanya berisi napas, weight shift, dan ayunan lengan. Alis, lirikan, dan tap sepatu dari `scene.rml` pindah ke fidget acak (6.9) supaya tidak berulang tiap 4 detik (R2).

| Layer | Properti | Kunci |
|---|---|---|
| Upper (pivot 256, hipY) | tx | 0=0 E1 → 2000=1.5 E1 → 4000=0 |
| Upper | ty | 0=0 E1 → 2000=-1 E1 → 4000=0 |
| Upper | rot | 0=0° E1 → 2000=0.6° E1 → 4000=0° |
| Torso | sy | 0=1 E1 → 2000=1.012 E1 → 4000=1 |
| Head_Group | ty | 0=0 E1 → 1333=1.2 E1 → 2500=0 → 4000=0 |
| Head_Group | rot | 0=0° E1 → 1250=1.2° E1 → 2750=-0.6° E1 → 4000=0° |
| Hair_Back | ty | 0=0 E1 → 1417=1.2 E1 → 2583=0 → 4000=0 |
| Hair_Back | rot | 0=0° E1 → 1333=1.2° E1 → 2833=-0.6° E1 → 4000=0° |
| Arm_L | rot | 0=0° E1 → 2000=1.5° E1 → 4000=0° |
| Forearm_L + Hand_L (siku) | rot | 0=0° E1 → 2133=2° E1 → 4000=0° |
| Hand_Mitten_L (pergelangan) | rot | 0=0° E1 → 2233=3° E1 → 4000=0° |
| Arm_R | rot | 0=0° E1 → 2167=-1.2° E1 → 4000=0° |
| Forearm_R + Hand_R | rot | 0=0° E1 → 2300=-1.5° E1 → 4000=0° |
| Hand_Mitten_R | rot | 0=0° E1 → 2400=-2.5° E1 → 4000=0° |
| Wajah | mouth / eyes | `Idle_Smile` / `Open` |
| Kaki | – | Solver tapak (tx 1,5 → rot 0,54°) |

Fidget pool idle dan jadwal lirikan ada di 6.9.

### 6.4 listening (loop 3000 ms)

Kepala miring ke kiri layar dan sedikit menoleh (`yaw −0,35`), dua anggukan "uh-huh", alis asimetris, pandangan ke atas ke arah pengguna, badan condong, ujung sepatu kiri menahan tumpuan. Pupil berpindah dua kali (bukan lirikan acak) supaya terlihat sedang memperhatikan.

| Layer | Properti | Kunci |
|---|---|---|
| Upper | tx | 0=0 E1 → 1500=-1 E1 → 3000=0 |
| Upper | ty | 0=0 E1 → 1500=-0.8 E1 → 3000=0 |
| Upper | rot | 0=-1° E1 → 1500=-1.5° E1 → 3000=-1° |
| Torso | sy | 0=1 E1 → 1500=1.01 E1 → 3000=1 |
| Head_Group | tx | tetap -2 |
| Head_Group | ty | 0=0 E1 → 750=1.8 E1 → 1500=0 E1 → 2250=1.4 E1 → 3000=0 |
| Head_Group | rot | 0=-7° E1 → 750=-8° E1 → 1500=-7° E1 → 2250=-8° E1 → 3000=-7° |
| Hair_Back | tx | tetap -2 |
| Hair_Back | ty | 0=0 E1 → 817=1.8 E1 → 1567=0 E1 → 2317=1.4 E1 → 3000=0 |
| Hair_Back | rot | 0=-7° E1 → 817=-8° E1 → 1567=-7° E1 → 2317=-8° E1 → 3000=-7° |
| Eyebrow_L | ty | 0=-4 E1 → 750=-5 E1 → 1500=-4 E1 → 2250=-5 E1 → 3000=-4 |
| Eyebrow_L | rot | tetap -3° |
| Eyebrow_R | ty / rot | tetap -2 / tetap 2° |
| gaze | x | 0=-1 → 1000=-1 E5 → 1067=1.5 → 2000=1.5 E5 → 2067=-1 → 3000=-1 |
| gaze | y | tetap -1.5 |
| yaw | – | tetap -0.35 |
| Arm_L / siku / pergelangan | rot | 0=1° E1 → 1500=2° E1 → 3000=1° / 0=1.5° E1 → 1633=2.5° E1 → 3000=1.5° / tetap 2° |
| Arm_R / siku / pergelangan | rot | 0=-1° E1 → 1667=-1.7° E1 → 3000=-1° / 0=-2° E1 → 1800=-3° E1 → 3000=-2° / tetap -2° |
| Shoe_L (tumit) | rot | 0=0° → 2000=0° E2 → 2083=5° E3 → 2167=0° → 3000=0° |
| Wajah | mouth / eyes | `Idle_Smile` / `Open`, lid 0,15 (sedikit fokus) |

### 6.5 speaking (loop 2000 ms)

Mulut dari generator viseme (6.9), bukan siklus tetap. Gestur tangan kanan dengan jeda siku dan pergelangan, anggukan pada tekanan, weight shift ringan, `yaw` berayun kecil (5).

| Layer | Properti | Kunci |
|---|---|---|
| Upper | tx | 0=0 E1 → 1000=0.8 E1 → 2000=0 |
| Upper | ty | 0=0 E1 → 1000=-0.6 E1 → 2000=0 |
| Upper | rot | 0=0° E1 → 500=0.5° E1 → 1500=-0.5° E1 → 2000=0° |
| Torso | sy | 0=1 E1 → 500=1.008 E1 → 1000=1 E1 → 1500=1.008 E1 → 2000=1 |
| Head_Group | ty | 0=0 E1 → 250=-1 E1 → 633=0.8 E1 → 1067=-1 E1 → 1500=0.6 E1 → 2000=0 |
| Head_Group | rot | 0=0° E1 → 333=1.5° E1 → 750=-1° E1 → 1167=1.2° E1 → 1583=-0.6° E1 → 2000=0° |
| Hair_Back | ty | 0=0 E1 → 317=-1 E1 → 700=0.8 E1 → 1133=-1 E1 → 1567=0.6 E1 → 2000=0 |
| Hair_Back | rot | 0=0° E1 → 400=1.5° E1 → 817=-1° E1 → 1233=1.2° E1 → 1650=-0.6° E1 → 2000=0° |
| Eyebrow_L | ty | 0=-1.5 → 167=-1.5 E2 → 250=-3 E1 → 500=-1.5 → 1000=-1.5 E2 → 1100=-3 E1 → 1367=-1.5 → 2000=-1.5 |
| Eyebrow_R | ty | 0=-1.5 → 200=-1.5 E2 → 283=-2.5 E1 → 533=-1.5 → 1033=-1.5 E2 → 1133=-2.6 E1 → 1400=-1.5 → 2000=-1.5 |
| Arm_L / siku / pergelangan | rot | 0=1° E1 → 1000=2° E1 → 2000=1° / 0=1.5° E1 → 1133=2.5° E1 → 2000=1.5° / tetap 2° |
| Arm_R | rot | 0=-14° E1 → 500=-16.6° E1 → 1000=-13° E1 → 1500=-17.2° E1 → 2000=-14° |
| Forearm_R + Hand_R (siku) | rot | 0=-18° E1 → 567=-26° E1 → 1067=-17° E1 → 1567=-26° E1 → 2000=-18° |
| Hand_Mitten_R (pergelangan) | rot | 0=-3° E1 → 633=-8° E1 → 1133=-2° E1 → 1633=-8° E1 → 2000=-3° |
| Wajah | mouth / eyes | `visemes` / `Open` |

Saat generator menandai aksen (6.9), `head.ty` mendapat tambahan −1,2 (E2 masuk 83 ms, E1 keluar 250 ms) dan alis −1,5. Tambahan ini menumpuk di atas klip, bukan menggantikannya.

### 6.6 happy (loop 1600 ms)

Urutan: crouch 0–133 ms (lutut dan badan turun, sepatu menapak) → lepas landas 133–367 (stretch di ±217) → apex 367 → kaki membuka dan ujung sepatu menunjuk ke bawah 333–450 → jatuh, mendarat 600 → squash 600–667 → settle 833 → goyang badan dan kepala 1000–1600. Mata `Happy_Arc` sejak 0 ms, mulut `Happy_Open` mulai 133 ms (`mouthDelay`), jadi crouch masih dengan senyum tertutup (anticipation).

Baris yang berbeda dari `scene.rml` ditandai ✱ (alasan: headroom 2.5 dan volume 6.2). `A` = `jumpApex` per karakter (2.5).

| Layer | Properti | Kunci |
|---|---|---|
| Body (pivot tanah) | ty ✱ | 0=0 → 133=0 E4 → 367=−A E3 → 600=0 → 1600=0 |
| Body | sx ✱ | 0=1 E1 → 133=1.025 E2 → 217=0.97 E1 → 333=1 → 533=1 E1 → 600=0.975 E2 → 667=1.04 E6 → 833=1 → 1600=1 |
| Body | sy ✱ | 0=1 E1 → 133=0.975 E2 → 217=1.03 E1 → 333=1 → 533=1 E1 → 600=1.03 E2 → 667=0.96 E6 → 833=1 → 1600=1 |
| Upper | ty ✱ | 0=0 E1 → 133=8 E2 → 250=-1 E1 → 367=0 → 583=0 E2 → 667=9 E1 → 817=-2 E1 → 950=0 → 1600=0 |
| Upper | rot | 0=0° → 1000=0° E1 → 1200=1° E1 → 1400=-1° E1 → 1600=0° |
| Torso | sy | 0=1 E1 → 133=0.985 E2 → 250=1.015 E1 → 400=1 → 617=1 E2 → 700=0.98 E1 → 867=1 → 1600=1 |
| Head_Group | ty ✱ | 0=0 E1 → 150=2 E2 → 283=-1 E1 → 417=0 → 617=0 E2 → 700=3 E1 → 850=-1 E1 → 983=0 → 1600=0 |
| Head_Group | rot | 0=0° → 1000=0° E1 → 1200=4° E1 → 1400=-4° E1 → 1600=0° |
| Hair_Back | ty ✱ | 0=0 E1 → 183=2.5 E2 → 333=-1.5 E1 → 467=0 → 650=0 E2 → 750=4 E1 → 900=-1.5 E1 → 1033=0 → 1600=0 |
| Hair_Back | rot | 0=0° → 1050=0° E1 → 1250=4° E1 → 1450=-4° E1 → 1600=0° |
| Eyebrow_L | ty | 0=-4.5 → 167=-4.5 E2 → 300=-6 E1 → 500=-4.5 → 1600=-4.5 |
| Eyebrow_R | ty | 0=-4.5 → 183=-4.5 E2 → 317=-6.2 E1 → 517=-4.5 → 1600=-4.5 |
| Arm_L | rot | 0=118° E1 → 133=105° E2 → 333=128° E1 → 500=122° E1 → 617=117° E2 → 717=105° E1 → 900=122° E1 → 1033=118° E1 → 1200=122° E1 → 1400=114.6° E1 → 1600=118° |
| Forearm_L + Hand_L (siku) | rot | 0=16° E1 → 167=24° E2 → 367=8° E1 → 533=16° E1 → 633=16° E2 → 750=25° E1 → 933=12° E1 → 1067=16° E1 → 1267=20° E1 → 1467=12° E1 → 1600=16° |
| Hand_Mitten_L (pergelangan) | rot | 0=5.7° E1 → 200=14.3° E2 → 400=-2.9° E1 → 567=5.7° E1 → 667=5.7° E2 → 783=14.9° E1 → 967=0° E1 → 1100=5.7° E1 → 1300=11.5° E1 → 1500=0° E1 → 1600=5.7° |
| Arm_R | rot | 0=-118° E1 → 150=-107° E2 → 350=-130° E1 → 517=-121° E1 → 633=-118° E2 → 733=-107° E1 → 917=-123° E1 → 1050=-118° E1 → 1233=-114° E1 → 1433=-120.9° E1 → 1600=-118° |
| Forearm_R + Hand_R (siku) | rot | 0=-16° E1 → 183=-24° E2 → 383=-8° E1 → 550=-16° E1 → 650=-16° E2 → 767=-25° E1 → 950=-12° E1 → 1083=-16° E1 → 1283=-20° E1 → 1483=-12° E1 → 1600=-16° |
| Hand_Mitten_R (pergelangan) | rot | 0=-5.7° E1 → 217=-14.3° E2 → 417=2.9° E1 → 583=-5.7° E1 → 683=-5.7° E2 → 800=-14.9° E1 → 983=0° E1 → 1117=-5.7° E1 → 1317=-11.5° E1 → 1517=0° E1 → 1600=-5.7° |
| legSpreadL / legSpreadR | – | 0=0° → 167=0° E2 → 333=±4° → 450=±4° E3 → 600=0° → 1600=0° (L +4°, R −4°) |
| Shoe_L / Shoe_R (tumit) | rot | 0=0° → 167=0° E2 → 333=∓14° → 450=∓14° E3 → 583=0° → 1600=0° (L −14°, R +14°) |
| Ground_Shadow | sx ✱ | 0=1 E1 → 133=1.06 E4 → 367=s₀ E3 → 600=1.08 E1 → 767=1 → 1600=1, dengan `s₀ = 1 − 0,38·A/34` |
| Ground_Shadow | opacity ✱ | 0=1 → 133=1 E4 → 367=o₀ E3 → 600=1 → 1600=1, dengan `o₀ = 1 − 0,5·A/34` |
| Wajah | mouth / eyes | `Happy_Open` (mulai 133) / `Happy_Arc` |
| Kaki | – | Solver tapak: crouch `dy 8` → `sy 0,95`; di udara kaki ikut `Body` |

`airborne = { from: 133, land: 600, settle: 833 }`. Lengan sengaja asimetris (kanan tertinggal 17 ms dari kiri dan sudutnya beda), supaya selebrasi tidak terasa seperti cermin.

### 6.7 encourage (loop 2000 ms)

Berat di kaki kiri, kepala miring hangat dengan dua anggukan, tangan kanan melambai di atas kepala (bahu −124°, sama dengan pose v1.1), pergelangan menyusul siku 50 ms, sepatu kanan mengetuk sinkron dengan anggukan.

| Layer | Properti | Kunci |
|---|---|---|
| Upper | tx | 0=-1.5 E1 → 1000=-2.2 E1 → 2000=-1.5 |
| Upper | ty | 0=0 E1 → 1000=-0.8 E1 → 2000=0 |
| Upper | rot | 0=-1° E1 → 1000=-1.5° E1 → 2000=-1° |
| Torso | sy | 0=1 E1 → 1000=1.01 E1 → 2000=1 |
| Head_Group | ty | 0=0 E1 → 500=2 E1 → 1000=0 E1 → 1500=2 E1 → 2000=0 |
| Head_Group | rot | 0=3° E1 → 500=4° E1 → 1000=3° E1 → 1500=4° E1 → 2000=3° |
| Hair_Back | ty | 0=0 E1 → 567=2 E1 → 1067=0 E1 → 1567=2 E1 → 2000=0 |
| Hair_Back | rot | 0=3° E1 → 567=4° E1 → 1067=3° E1 → 1567=4° E1 → 2000=3° |
| Eyebrow_L | ty / rot | 0=-2.5 E1 → 500=-3.5 E1 → 1000=-2.5 E1 → 1500=-3.5 E1 → 2000=-2.5 / tetap -1° |
| Eyebrow_R | ty / rot | 0=-2 E1 → 533=-3 E1 → 1033=-2 E1 → 1533=-3 E1 → 2000=-2 / tetap 1° |
| gaze | x / y | 0=0 → 1167=0 E5 → 1233=-1.2 → 1833=-1.2 E5 → 1900=0 → 2000=0 / tetap -0.5 |
| yaw | – | tetap 0.2 |
| Arm_L / siku / pergelangan | rot | 0=2° E1 → 1000=3° E1 → 2000=2° / 0=2° E1 → 1133=3° E1 → 2000=2° / tetap 2° |
| Arm_R | rot | 0=-124° E1 → 500=-126° E1 → 1000=-124° E1 → 1500=-126° E1 → 2000=-124° |
| Forearm_R + Hand_R (siku) | rot | 0=10° E1 → 250=-16° E1 → 500=10° E1 → 750=-16° E1 → 1000=10° E1 → 1250=-16° E1 → 1500=10° E1 → 1750=-16° E1 → 2000=10° |
| Hand_Mitten_R (pergelangan) | rot | 0=7.2° → 50=12° E1 → 300=-12° E1 → 550=12° E1 → 800=-12° E1 → 1050=12° E1 → 1300=-12° E1 → 1550=12° E1 → 1800=-12° → 2000=7.2° |
| Shoe_R (tumit) | rot | 0=0° → 433=0° E2 → 500=-5° E3 → 567=0° → 1433=0° E2 → 1500=-5° E3 → 1567=0° → 2000=0° |
| Wajah | mouth / eyes | `Encourage_Warm` / `Open` |

Lambaian 2 Hz (setengah siklus 250 ms). Saat masuk dari state lain, bahu kanan naik dengan S-limb, jadi tangan tidak langsung muncul di atas kepala.

### 6.8 retry (loop 3000 ms)

Tahan 400 ms, lalu shrug: tarik napas dan bahu naik (anticipation), telapak menghadap keluar, bahu turun dengan overshoot (menghela), geleng lembut dengan parallax, lirikan menjauh lalu kembali.

| Layer | Properti | Kunci |
|---|---|---|
| Upper | tx | 0=0 E1 → 1833=1.2 E1 → 3000=0 |
| Upper | ty | 0=0 → 400=0 E2 → 533=-3.5 → 733=-3.5 E3 → 900=1 E1 → 1033=0 → 3000=0 |
| Upper | rot | 0=0° E1 → 1833=0.6° E1 → 3000=0° |
| Torso | sy | 0=0.985 → 400=0.985 E2 → 533=1.01 → 733=1.01 E3 → 900=0.98 E1 → 1033=0.985 → 3000=0.985 |
| Head_Group | tx | 0=0 → 1000=0 E5 → 1100=-1.5 E1 → 1233=1.5 E1 → 1367=-0.8 E1 → 1500=0 → 3000=0 |
| Head_Group | ty | 0=3 → 400=3 E2 → 533=1 → 733=1 E1 → 900=3 → 3000=3 |
| Head_Group | rot | 0=-4° → 1000=-4° E5 → 1100=-6° E1 → 1233=-2° E1 → 1367=-5° E1 → 1500=-4° → 3000=-4° |
| Hair_Back | tx | 0=0 → 1067=0 E5 → 1167=-1.5 E1 → 1300=1.5 E1 → 1433=-0.8 E1 → 1567=0 → 3000=0 |
| Hair_Back | ty | 0=3 → 467=3 E2 → 600=1 → 800=1 E1 → 967=3 → 3000=3 |
| Hair_Back | rot | 0=-4° → 1067=-4° E5 → 1167=-6° E1 → 1300=-2° E1 → 1433=-5° E1 → 1567=-4° → 3000=-4° |
| Eyebrow_L | ty / rot | 0=0.5 → 400=0.5 E2 → 533=-1.5 → 733=-1.5 E1 → 900=0.5 → 3000=0.5 / tetap -9° (× browDownScale) |
| Eyebrow_R | ty / rot | 0=-1.5 → 400=-1.5 E2 → 533=-3 → 733=-3 E1 → 900=-1.5 → 3000=-1.5 / tetap 5° (× browDownScale) |
| gaze | x | 0=-2 → 1167=-2 E5 → 1233=1.5 → 2000=1.5 E5 → 2067=-2 → 3000=-2 |
| gaze | y | 0=1.5 → 1167=1.5 E5 → 1233=-0.5 → 2000=-0.5 E5 → 2067=1.5 → 3000=1.5 |
| yaw | – | 1000=0 E5 → 1100=-0.5 E1 → 1233=0.5 E1 → 1367=-0.25 E1 → 1500=0 |
| Arm_L | rot | 0=-4° → 400=-4° E2 → 533=3° → 733=3° E1 → 933=-5° E1 → 1067=-4° → 3000=-4° |
| Forearm_L + Hand_L (siku) | rot | 0=-3° → 433=-3° E2 → 567=25° → 733=25° E1 → 967=-5° E1 → 1100=-3° → 3000=-3° |
| Hand_Mitten_L (pergelangan) | rot | 0=0° → 467=0° E2 → 600=15° → 733=15° E1 → 1000=0° → 3000=0° |
| Arm_R | rot | 0=4° → 417=4° E2 → 550=-3° → 750=-3° E1 → 950=5° E1 → 1083=4° → 3000=4° |
| Forearm_R + Hand_R (siku) | rot | 0=3° → 450=3° E2 → 583=-25° → 750=-25° E1 → 983=5° E1 → 1117=3° → 3000=3° |
| Hand_Mitten_R (pergelangan) | rot | 0=0° → 483=0° E2 → 617=-15° → 750=-15° E1 → 1017=0° → 3000=0° |
| Shoe_R (tumit) | rot | 0=0° → 2167=0° E2 → 2233=-4° E3 → 2300=0° E2 → 2367=-4° E3 → 2433=0° → 3000=0° |
| Wajah | mouth / eyes | `Retry_Hmm` / `Open` |
| Kaki | – | Solver tapak: bahu naik `dy −3,5` → `sy 1,022`; turun `dy +1` → `0,994` |

### 6.9 Perilaku mikro dan generator

Semua acak memakai PRNG ber-seed `opts.seed`, jadi tiap instance berbeda tapi bisa diulang untuk QA.

Kedip (semua state kecuali saat `Happy_Arc` aktif):

- Interval acak 2,8–5,2 s. Peluang kedip ganda 12% (jeda 120 ms).
- Tutup 50 ms (E3), tahan 17 ms, buka 83 ms (E2): total 150 ms, sama dengan `scene.rml`.
- Saat masuk listening, idle, atau retry: peluang 40% kedip pada +60 ms, menutupi pergantian bentuk wajah.

Lirikan (saccade, R11):

- Durasi `50 + 8 × amplitudo` ms (E5), lalu fiksasi 400–1400 ms. Peluang 35% kembali ke tengah.
- Idle: target acak di elips rx 2,5, ry 1,0 (unit `nath`, di-scale dengan lebar sclera / 30), tiap 0,9–2,6 s.
- Speaking: amplitudo 1,5, tiap 1,5–3 s.
- Listening dan retry: memakai kanal `gaze` dari klip, lirikan mikro amplitudo 0,6.
- Happy: tidak ada (mata busur).
- Tier M dan S: dimatikan.

Fidget pool idle (meniru kombinasi acak kepala × badan di R2): tiap 4–7 s pilih satu fidget kepala dan, dengan peluang 50%, satu fidget badan. Fidget menumpuk di atas klip dan masuk lewat S-body.

| Kepala | Isi |
|---|---|
| Lirik samping | gaze 3 unit + yaw 0,3 selama 900 ms, lalu kembali |
| Angguk ganda | head.ty +1,5 dua kali dalam 700 ms |
| Alis naik | kunci alis idle `scene.rml`: L −2,2 / R −1,6 selama 330–500 ms (E2 naik, E1 turun) |
| Miring sejenak | head.rot +2° selama 1200 ms |

| Badan | Isi |
|---|---|
| Tap sepatu | Kunci `Shoe_R` idle `scene.rml`: −6°, 0°, −4°, 0° dalam 333 ms |
| Pindah tumpuan | target upper.tx berbalik ±1,5 selama 1,2 s |
| Tarik napas | torso.sy 1,02 selama 1,5 s |

Empat fidget kepala × tiga fidget badan menghasilkan 12 kombinasi, ditambah variasi waktu.

Generator viseme (speaking, R1):

- Suku kata 140–220 ms. Bentuk terbuka mengisi 60–70% suku kata: A 45%, E 30%, O 25%, bentuk yang sama paling banyak dua kali berturut-turut.
- Sisa suku kata ditutup (`Idle_Smile`). Dengan peluang 40%, sisa itu langsung diisi bentuk terbuka berikutnya, jadi mulut tidak mengepak teratur.
- Kata = 3–6 suku kata, diikuti tutup 120–200 ms. Suku kata pertama setelah jeda kata menjadi aksen (6.5).
- Tahan minimum 67 ms per bentuk. Siklus tetap dari `scene.rml` (A, E, O, A, tutup, …) disimpan sebagai fallback deterministik untuk test.
- `speak(track)` menerima timing viseme dari luar (pola Duolingo: fonem → viseme). Saat track habis atau state berganti, mulut langsung menutup.

### 6.10 Interruptible state blending

1. Kanal kontinu memakai inertialization (R14). Saat `setState`, untuk tiap kanal simpan `off = (keluaranSaatIni) − klipBaru(0)` dan selisih kecepatannya, lalu redam dengan spring kritis sesuai kelompok (S-face, S-body, S-limb, S-leg). Hanya klip baru yang dievaluasi. Pergantian bertubi-tubi (A → B → C dalam 100 ms) tetap kontinu karena offset menumpuk.
2. Kanal diskrit (mulut, mata) berganti saat `setState`. Pengecualian: masuk `happy`, mulut menunggu `mouthDelay` 133 ms.
3. Penjaga udara: bila klip lama `happy` dan `body.ty < −2`, kanal badan (body, upper, legSpread, shoe, shadow) tetap memainkan klip `happy`. Sisa waktu udara dipadatkan ke maksimal 180 ms (rate = sisa / 180, minimal 1), lalu squash pendaratan 600–833 ms dimainkan normal, baru kemudian inertialization ke klip baru. Total penundaan paling lama 413 ms. Wajah, lengan, dan kepala langsung pindah ke state baru.
4. Contoh `happy → idle` pada 300 ms (`body.ty ≈ −30`): wajah berganti di 300 ms; sisa udara 300 ms dimainkan dalam 180 ms (jatuh lebih cepat, tetap E3); mendarat di 480 ms; squash sampai 713 ms; badan lalu menyatu ke idle. Lengan turun dari ±128° dengan S-limb, pergelangan tertinggal lewat F-wrist.
5. Contoh `speaking → retry` pada 700 ms: mulut langsung `Retry_Hmm`, generator viseme berhenti; lengan kanan turun dari gestur lewat S-limb; klip retry mulai dari 0 (tahan 400 ms, lalu shrug).
6. Masuk ke state yang sama: tidak terjadi apa-apa. Lapisan look tidak pernah di-reset oleh pergantian state.
7. Reduced motion: semua pergantian instan (3.7).

## 7. Rencana Tahap 2

### 7.1 File

Rencana sebelum implementasi. Yang akhirnya dibangun dan dihapus tercatat di 9.4.

| File | Aksi |
|---|---|
| `src/rig/engine/types.ts` | Baru: kontrak 3.3 |
| `src/rig/engine/math.ts` | Baru: matriks 2D, cubic-bezier E1–E7, sampling track |
| `src/rig/engine/spring.ts` | Baru: spring eksak, inertialization, follower |
| `src/rig/engine/clips.ts` | Baru: 6 klip dari tabel 6.3–6.8 |
| `src/rig/engine/micro.ts` | Baru: kedip, lirikan, fidget, generator viseme, PRNG ber-seed |
| `src/rig/engine/solve.ts` | Baru: solver tapak, parallax, clamp |
| `src/rig/engine/driver.ts` | Baru: `createRigDriver`, binding node, penulisan atribut |
| `src/rig/engine/scheduler.ts` | Baru: satu rAF bersama |
| `src/rig/faceShapes.ts` | Baru: template 4.1 dan 4.2, parameter per karakter |
| `src/rig/pivots.ts` | Ubah: pivot baru 2.4, `CharacterRig` |
| `src/rig/normalizeSvg.ts` | Ubah: hapus wrapper pose/loop, angkat `Shoe_*`, injeksi `Mouth_Solo` dan `Eye_*_Solo` |
| `src/rig/RigSvg.tsx` | Ubah: host driver |
| `src/rig/MascotRig.module.css` | Ubah: sisa gaya dasar, bayangan dan rim tema gelap |
| `test/normalizeSvg.test.ts` | Ubah sesuai struktur baru |
| `test/engine.test.ts`, `test/pivots.test.ts` | Baru (7.3) |
| `scripts/filmstrip.mjs`, `scripts/lib/png.mjs` | Baru (7.4) |
| `CHANGELOG.md` | Entri v1.2 di akhir Tahap 2 |

### 7.2 Urutan

1. Kontrak dan test merah dulu: `types.ts`, `pivots.test.ts` (pivot vs bbox SVG asli untuk keempat karakter), `engine.test.ts`.
2. Vertical slice `nath`: engine, `normalizeSvg`, `RigSvg`, pembersihan CSS. Gerbang: semua test hijau, filmstrip `nath` lengkap, gerbang performa.
3. `jejes`: senyum miring (θ), rambut panjang, `Hair_Back` paling lebar.
4. `vanvan`: kacamata, pinggul lebar 226,6 / 285,4, rambut pendek.
5. `zazam`: kacamata dan batas janggut.
6. Filmstrip penuh keempat karakter, CHANGELOG, memori.

### 7.3 Test otomatis (`node --test`, tanpa browser)

Driver dijalankan dengan jam manual dan node palsu (`setAttribute` direkam). Untuk keempat karakter:

1. Kontinuitas: semua 30 pasangan state × waktu potong {0, 100, 300, 700, 1500} ms. Perubahan per frame 60 Hz tiap kanal ≤ 3 unit translasi (`body.ty` saat lompat ≤ 6), ≤ 6° rotasi (lengan ≤ 12°). Swap Solo dikecualikan.
2. Puncak rambut ≥ 4 (atau ≥ −16 bila headroom dipilih) di semua frame happy dan semua transisi dari happy.
3. Tapak: saat `body.ty ≥ −0,5`, bawah sepatu = 480 ± 0,25 dan bawah pergelangan kaki tetap di dalam rentang x sepatu.
4. Clamp wajah: celah tepi luar mata ke kontur pipi ≥ 2 pada abs(u) = 1. Mulut di dalam batas 4.1, termasuk pitch penuh. Pupil di dalam batas 4.2. Busur `nath` tidak menyentuh `Mole_L`.
5. Volume: `sx · sy` Body dalam 1 ± 0,005 di semua frame.
6. Reduced motion: satu kali tulis per pergantian state, tidak pernah masuk scheduler.
7. Determinisme: seed sama → urutan tulis sama.

### 7.4 Harness filmstrip multi-frame

Rencana sebelum implementasi. Yang akhirnya dibangun dan dihapus tercatat di 9.4.

`node packages/mascot/scripts/filmstrip.mjs --out=<dir> [--char=nath] [--perf]`

- Build tanpa paket baru: `tsc` (devDependency yang sudah ada) mengompilasi `src/rig/**` ke folder scratch sebagai ESM.
- Server statis `node:http` di 127.0.0.1 menyajikan halaman harness, modul hasil kompilasi, dan 4 SVG dari `apps/english-app/public/mascot/svg/`.
- Chrome headless lewat CDP dengan `WebSocket` bawaan Node (tanpa Playwright, tanpa paket baru). Driver memakai `clock` manual; harness memajukan jam per langkah lalu `Page.captureScreenshot` tiap maskot pada 256 px.
- Kasus per karakter:
  - 6 state × 12 frame. Happy di 0, 67, 133, 217, 300, 367, 450, 533, 600, 667, 833, 1200 ms; state lain di 0–100% durasi klip dengan langkah rata.
  - 6 strip transisi × 10 frame tiap 50 ms: `happy → idle` @300, `happy → speaking` @250, `speaking → retry` @700, `idle → happy → idle` @1200, toggle `listening ↔ encourage` tiap 120 ms, sapuan `lookX` 0 → 100 → 0 selama 1,2 s.
- Label waktu digambar sebagai teks HTML di halaman harness, jadi ikut ter-screenshot tanpa render font di Node.
- Pemeriksaan dari DOM per frame (bukan piksel): `getBBox` gabungan (puncak rambut), bawah sepatu, delta kanal per frame dari kanal debug driver, posisi pupil terhadap sclera.
- Pemeriksaan piksel: idle tidak boleh punya dua frame identik berturut-turut selama 1 s (deteksi "patung").
- Keluaran: `<dir>/strip-<char>-<kasus>.png`, `<dir>/sheet.png` (contact sheet, encoder PNG `node:zlib` dipindah dari `verify-rive.mjs` ke `scripts/lib/png.mjs`), `<dir>/report.json`, dan ringkasan ≤ 20 baris di terminal berisi lulus/gagal per pemeriksaan plus path sheet. Sheet bisa dikirim ke HP tanpa membuka laptop.

### 7.5 Gerbang performa

`--perf`: halaman dengan 5 maskot ukuran 68, 72, 76, 76, 92 px seperti `/`, ditambah satu varian 2 × 240 px. `Emulation.setCPUThrottlingRate` 4×, rekam 10 s di tema terang dan gelap.

- p95 waktu script per frame (`scheduler.tick` untuk 5 maskot) < 4 ms.
- p95 interval antar frame ≤ 20 ms.
- Bila gagal: maskot yang sedang `idle` jalan di 30 Hz, lalu matikan filter rim di tier M. Ukur ulang dan catat angkanya di CHANGELOG.

### 7.6 Status file eksperimen Rive

Rencana sebelum implementasi. Yang akhirnya dibangun dan dihapus tercatat di 9.4.

| Item | Status git | Rekomendasi |
|---|---|---|
| `MASKOT/rive/nath/scene.rml`, `rive.yaml`, `nath-qa/qa.rml` | Di-ignore (`MASKOT/`) | Arsip lokal, tidak disentuh. Semua angka yang dibutuhkan sudah ada di spec ini |
| `MASKOT/rive/nath/build/` | Di-ignore, kosong | Boleh dihapus |
| `packages/mascot/scripts/verify-rive.mjs` | Untracked | Pindah ke `MASKOT/rive/tools/` (arsip, ikut di-ignore). Encoder dan decoder PNG-nya diekstrak ke `scripts/lib/png.mjs` untuk filmstrip. Tidak di-commit di `packages/mascot`, karena jalur publish lewat Rive CLI sudah dibatalkan |
| `src/RiveMascotCanvas.tsx`, dependensi `@rive-app/react-canvas` | Tracked | Biarkan. Jalur v2.0 tetap dorman (`rivAvailable: false`, lazy, tidak dimuat) |

### 7.7 Risiko

- Animasi di main thread bisa tersendat saat JS lain berat (R12). Karena semua klip berbasis waktu dan spring eksak, yang terjadi frame hilang, bukan gerak melambat. Gerbang 7.5 mengukurnya.
- Template mulut didesain dari `nath`. Di `vanvan` (kulit lebih gelap) dan `jejes` (mulut kecil miring) hasilnya perlu dinilai lewat filmstrip, bukan hanya test angka.
- Filter rim tema gelap di-rasterisasi ulang tiap frame untuk tiga karakter berambut gelap.
- Lompatan di dalam 512 untuk `vanvan`/`zazam` hanya 2–3 px di `/` (2.5), menunggu keputusan 1.

## 8. Keputusan yang butuh persetujuan

1. Headroom lompatan. (A) Tetap di `viewBox 512`: apex nath 32,5, jejes 38, vanvan 14,5, zazam 15 unit. Di `/` lompatan vanvan/zazam hanya 2–3 px. (B, rekomendasi) Render rig dengan `viewBox="-10 -20 532 532"` tanpa mengubah file SVG: maskot 3,8% lebih kecil, tepi bawah dan pusat horizontal tetap, garis tanah bergeser 0,2% tinggi kotak. Semua karakter lompat 32 unit (aman sampai 40) dan rambut tetap di dalam kotak render.
2. Mulut. (A, rekomendasi untuk Tahap 2) Swap instan dengan pop 50 ms, seperti Solo Rive. (B) Tambah morph `d` lewat JS untuk A/E/O/tutup: rongga digambar ulang dengan topologi 4 kurva yang sama, kira-kira 120 baris dan satu sesi kerja tambahan.
3. Jumlah viseme. (A, rekomendasi) 4 bentuk (A, E, O, tutup) untuk Tahap 2. (B) Tambah 2 bentuk sekarang: M/B/P (bibir rapat-tekan) dan F/V (gigi atas di bibir bawah), lebih dekat ke set 20+ milik Duolingo tapi menambah 8 bentuk yang harus dicek di 4 karakter.

## 9. Keputusan final untuk Tahap 2 (2026-12-21)

Dipilih user: **1B, 2A, 3B**. Bagian ini menimpa isi bagian lain yang bertentangan.

### 9.1 Headroom (1B)

- Hanya runtime: `normalizeRigSvg` mengembalikan `viewBox` yang diperluas ke atas dan ke samping secara simetris (persegi, tepi bawah tetap 512, pusat x tetap 256). File SVG di `public/` dan `MASKOT/svg/` tetap `0 0 512 512`.
- Apex lompatan 32 unit untuk keempat karakter, `body.ty` ditulis langsung (−32) di klip happy.
- Syarat: puncak rambut ≥ `minY + 2` di semua frame happy, termasuk saat look/yaw/pitch ekstrem dan transisi keluar dari happy. Diverifikasi oleh test geometri (7.3) per karakter; `minY` final dicatat di 9.4.
- Fallback `<img>` diperkecil dengan faktor yang sama (`scale(512 / lebarViewBox)`, origin tengah bawah) supaya tidak ada lompatan ukuran saat rig inline mengganti `<img>`.

### 9.2 Mulut (2A)

Swap Solo instan dengan pop `scaleY 0.88 → 1` selama 50 ms (E2) di anchor. Tidak ada morph `d`.

### 9.3 Viseme (3B): 6 bentuk

| Viseme | Bentuk Solo | Template (relatif anchor, unit `nath`) |
|---|---|---|
| A | `Speak_A` | 4.1 |
| E | `Speak_E` | 4.1 |
| O | `Speak_O` | 4.1 |
| rest | `Idle_Smile` | path asli karakter |
| M/B/P | `Speak_MBP` | Bibir rapat ditekan: stroke `M-10 1.2 C-4 2 4 2 10 1.2`, tebal 1,25 × stroke asli, warna bibir karakter. Lebih pendek dan datar dari senyum idle |
| F/V | `Speak_FV` | Gigi atas di bibir bawah: rongga `rect x=-9 y=-1.6 w=18 h=5 rx=2.5`, gigi `rect x=-8 y=-1.9 w=16 h=3.2 rx=1` di-clip ke rongga, bibir bawah stroke `M-8.5 3.4 C-3 5.4 3 5.4 8.5 3.4` tebal 0,9 × stroke asli |

`Speak_MBP` memakai θ/k bentuk stroke, `Speak_FV` memakai θ/k bentuk terbuka (4.1). Batas 4.1 berlaku juga untuk keduanya (`Chin_Goatee` `zazam`).

Generator (menggantikan 6.9 bagian viseme):

- Kata = 3–6 suku kata, lalu jeda `rest` 120–200 ms. Suku kata pertama tiap kata memicu aksen kepala dan alis (6.5).
- Suku kata 140–220 ms: vokal A/E/O (bobot 0,45/0,3/0,25, tidak sama tiga kali berturut-turut) mengisi 60–70%.
- Sisa suku kata: onset konsonan untuk suku kata berikutnya dengan peluang M/B/P 20%, F/V 15%, `rest` 25%; sisanya vokal diperpanjang.
- Tiap bentuk ditahan minimal 67 ms.

Turunan otomatis dari SVG (berlaku untuk karakter baru tanpa profil): anchor = titik tengah tali busur path `Mouth`; `tilt` = kemiringan tali busur; bentuk stroke θ = tilt, k = panjang tali busur / 26; bentuk terbuka θ = 0,4 × tilt, k = clamp(tali busur / 26, 0,9, 1,1). Hasil untuk `jejes`: stroke −14,6° / 0,763, terbuka −5,8° / 0,9.

### 9.4 Hasil implementasi (2026-12-21)

**Headroom final: `minY = −20`** (`RIG_HEADROOM = 20`, `viewBox="-10 -20 532 532"`, figur 512/532 = 0,962 dari kotak). Fallback `<img>`: `scale(0.96241)`, origin tengah bawah. Titik tertinggi selama happy (lompat 32 ditambah stretch takeoff 1,03, look ekstrem, 2 loop, langkah 8 ms):

| Karakter | Rambut diam | Puncak | Margin ke tepi atas |
|---|---|---|---|
| nath | 42,0 | 0,6 | 20,6 |
| jejes | 46,0 | 4,7 | 24,7 |
| vanvan | 29,0 | −13,1 | 6,9 |
| zazam | 29,5 | −13,0 | 7,0 |

Margin terkecil 6,9 ≥ 2, jadi `−22`/`−24` tidak diperlukan. Rambut naik sekitar 42 unit, bukan 32: stretch `body.sy` 1,03 di t = 217 ms menambah sekitar 13 unit di ketinggian kepala.

Perubahan terhadap rencana yang ditemukan saat QA:

- `Mole_L` dipindah dari `Details` ke atas grup `Eye_*_Solo` (z-order runtime). Sayap bulu mata kanan `nath` turun melewati mole selama sekitar 2 frame tiap kedip. Sekarang bulu mata lewat di bawah mole dan tidak pernah menutupinya.
- Sepatu ditulis di ruang dunia: kaku (tidak ikut squash badan) dan digantung di ujung kaki. Target kaki membatalkan squash badan. Tumit diam tepat di tempatnya selama frame menapak, sebelumnya bergeser sampai 0,9 unit saat mendarat.
- Offset kecepatan inertialization memakai turunan klip 1 ms. Turunan 16 ms membuat kecepatan patah di awal kurva E1/E2.
- Drag follower (`Hair_Front` ±3°, pergelangan ±20°) memakai `tanh`, bukan clamp keras, jadi tidak ada patahan saat mencapai batas.
- Lirikan mikro (rx < 1 unit) hanya di tier L. Lirikan idle yang lebih lebar tetap jalan di semua ukuran.
- LOD S tanpa penguatan ×1,5. LOD mengikuti lebar layout render. Contoh: hero `/` memberi `size={92}` lalu memperbesar lewat transform, jadi tetap S.
- Driver menyetel ulang Solo mulut saat dibuat (remount StrictMode di DOM yang sama).
- Half-life tetap sesuai 6.1. Percobaan memperpanjang half-life lengan untuk ayunan besar dibatalkan, karena lengan happy jadi belum terangkat penuh di apex.

File yang benar-benar dibuat (menggantikan 7.1): `src/rig/engine/{types,math,clips,micro,driver,scheduler}.ts` (spring dan solver masuk ke `math.ts`/`driver.ts`), `src/rig/faceShapes.ts`, `test/engine.test.ts`, `test/support/{resolveTs,fakeSvg}.ts`, dan `scripts/filmstrip.mjs`. Tidak ada `pivots.test.ts`: pivot diuji lewat geometri di `engine.test.ts`. Tidak ada `scripts/lib/png.mjs`: sheet dibuat dari screenshot HTML. `verify-rive.mjs`, `MASKOT/rive/nath-qa/` dan `MASKOT/rive/nath/build/` dihapus. `scene.rml` tinggal sebagai arsip lokal dengan `ARCHIVE.md`.

Harness (menggantikan 7.4): TS disajikan lewat `module.stripTypeScriptTypes`, tanpa build `tsc`. Tiap sel menjalankan driver sendiri dengan jam manual 60 Hz. Pemeriksaan berjalan di browser:
- headroom dari `getBoundingClientRect`
- tepat satu mulut dan satu bentuk mata
- tidak ada transform NaN
- `Mole_L`/`Chin_Goatee` teratas di setiap piksel isi (`isPointInFill` + `elementFromPoint`)
- kacamata membingkai mata

WebKit diuji dengan WKWebView (Swift, `localhost`).

Hasil akhir:

- `node --test packages/mascot/test/`: 97/97.
- Filmstrip: 4 karakter × 2 tema × 67 frame = 536 frame, ditambah sheet wajah 2 × 48 close-up (9 mulut + 3 look ekstrem per karakter). 0 masalah, termasuk interupsi `happy → listening/retry` di t = 250 ms (mendarat ≤ 200 ms, tanpa pop melebihi langkah takeoff klip sendiri).
- WebKit (WKWebView) `nath`: 67 frame, 0 masalah.
- Gerbang 7.5, CPU 4×, trace 6 s dengan pergantian state di tengah:

| Skenario | Tick p95 | Frame p95 | Update/s | Main thread ms/s (script / style / layout / paint) |
|---|---|---|---|---|
| 5 maskot 68–92 px (LOD S) | 0,9 ms | 16,8 ms | 30 × 5 | 18,0 / 5,8 / 7,2 / 51,7 |
| 5 maskot 200 px (LOD L) | 1,2 ms | 16,8 ms | 60 × 5 | 36,8 / 17,5 / 13,1 / 112,7 |
