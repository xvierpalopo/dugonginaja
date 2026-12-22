# Motion Spec v1.3: kepribadian gerak, anti-unison, dan rig `dugong`

Tanggal: 2026-12-22. Berlaku untuk `nath`, `jejes`, `vanvan`, `zazam`, `dugong`. Melanjutkan `MOTION_SPEC_V1_2.md`; semua yang tidak disebut di sini tetap mengikuti v1.2 (unit, arah sudut, easing E1–E7, headroom, LOD).

## 1. Masalah yang diselesaikan

Di v1.2 semua karakter memakai `CLIPS` yang sama, dan waktu klip dihitung dari saat state dimulai. Lima maskot yang muncul bersamaan bernapas, miring, dan melompat pada frame yang sama. Seed hanya membedakan kedip, lirikan, dan fidget, dan ketiganya diambil dari kolam yang sama.

| Titik di kode v1.2 | Akibat |
|---|---|
| `clips.ts`: satu `idle` 4000 ms untuk semua | napas dan kepala serempak |
| `driver.ts`: `mod(now - stateStart, duration)` | fase awal selalu 0 |
| `micro.ts`: kedip 2800–5200 ms, fidget 4000–7000 ms, satu kolam | tidak ada ciri per karakter |
| `RigSvg.tsx`: `setState` langsung | reaksi massal pada frame yang sama |

## 2. Riset

Dibuka dan dibaca:

| # | Sumber | Yang dipakai |
|---|---|---|
| S1 | [Duolingo: Building character](https://blog.duolingo.com/building-character/) | Karakter dibangun dari bentuk sederhana dan keunikan ("quirk is key"). Tiap karakter punya animasi sendiri saat jawaban benar. Dipakai di §4 dan §5. |
| S2 | [Apple: Behind the Design, Duolingo](https://developer.apple.com/news/?id=jhkvppla) | Lily bertepuk tangan malas, Oscar dramatis, Eddy antusias. Hadiahnya adalah reaksi kecil yang berbeda. Dipakai di `happy` per karakter. |
| S3 | [Wikipedia: Dugong](https://en.wikipedia.org/wiki/Dugong) | Ekor bercabang seperti lumba-lumba (beda dengan manatee), sirip seperti dayung, moncong turun, badan fusiform, tanpa sirip punggung. Dipakai di §6. |
| S4 | [NN/g: Animation duration](https://www.nngroup.com/articles/animation-duration/) | Makin sering animasi muncul, makin pendek dan halus. Dipakai untuk amplitudo idle dan cooldown quirk. |
| S5 | [ScreensDesign: Finch](https://screensdesign.com/showcase/finch-self-care-pet) | Peliharaan ikut di setiap interaksi, dengan peringatan soal volume yang berlebihan. Dipakai di §8. |
| S6 | [web.dev: prefers-reduced-motion](https://web.dev/articles/prefers-reduced-motion) (bagian awal) | Gerak dimatikan, informasi tetap ada. Dipakai di §7. |

Hanya terbaca dari ringkasan hasil pencarian, jadi dipakai sebagai arah dan bukan angka pasti:

- [Bentivoglio dkk. 1997](https://pubmed.ncbi.nlm.nih.gov/9399231/): laju kedip sekitar 17/menit saat istirahat dan jauh lebih rendah saat membaca. Rentang kedip di §4 mengapit nilai itu.
- [SICB: kinematika renang manatee](https://sicb.org/?p=36101): frekuensi kibasan 0,33–0,46 Hz. Data khusus dugong tidak ditemukan. Idle dugong sengaja lebih lambat (0,15 Hz) karena ia mengambang, bukan berenang.
- [Chrome: motion guidance](https://developer.chrome.com/docs/modern-web-guidance/guides/ui-behaviors/motion): animasikan `transform` dan `opacity`.

Tidak ada sumber yang membuktikan rasio emas untuk kasus maskot. Alasannya matematis: dua osilasi dengan rasio frekuensi irasional tidak pernah kembali ke pasangan fase yang sama, dan urutan `frac(n·φ⁻¹)` menyebar titik fase tanpa menggerombol.

## 3. Arsitektur

```ts
interface MotionProfile {
  tempo: number;                       // laju idle terhadap 4000 ms, irasional antar karakter
  phase: number;                       // frac(n · φ⁻¹), 0..1 dari satu putaran idle
  reactMs: number;                     // jeda sebelum bereaksi terhadap state baru
  clips: Record<MascotExpression, Clip>;
  blink: { every: [number, number]; double: number; stretch: number };
  follow: number;                      // pengali frekuensi spring rambut/pergelangan/ekor
  quirks: { every: [number, number]; pool: Quirk[] };
}
interface Quirk extends Shot { id: string; weight: number; cooldown: number }
interface CharacterRig {
  kind?: 'humanoid' | 'aquatic';       // default humanoid
  alias?: Record<string, string>;      // nama engine → nama layer SVG
  motion?: MotionProfile;              // tanpa profil = perilaku v1.2
  joints; footPlantY?; parallax;
}
```

| File | Isi |
|---|---|
| `engine/profiles.ts` | `MOTION_PROFILES` kelima karakter: klip, tempo, fase, kedip, quirk |
| `engine/aquatic.ts` | badan `dugong`: ekor, sirip, perut, moncong, kelopak bawah |
| `engine/driver.ts` | state, inertialization, wajah; memanggil badan humanoid atau aquatic |
| `engine/micro.ts` | `Blinker` berparameter dan `QuirkScheduler` |
| `pivots.ts` | sendi, `kind`, `alias`, `motion` per karakter |

Aturan waktu:

- `idle`: `t = mod((now − stateStart) · 1 + phase · D, D)` dengan `D = 4000 / tempo` yang sudah tertanam di durasi klip.
- `listening`, `speaking`, `encourage`, `thinking`: laju `tempo^0,35`, fase awal 0, supaya pose masuknya tetap terbaca.
- `happy`, `retry`, `oops`: laju 1. Perbedaan datang dari klip masing-masing dan `reactMs`.
- `Clip.lag[channel]` menggeser satu channel terhadap yang lain. Dipakai untuk follow-through tanpa menulis ulang kunci.

`reactMs` diterapkan di `RigSvg`, bukan di driver. Driver tetap deterministik untuk test. Saat reduced motion jedanya 0.

Scheduler quirk:

1. Jadwal berikutnya diambil acak (seed per instance) dari `every`.
2. Kandidat harus lewat `cooldown` sendiri dan tidak sama dengan quirk terakhir. Pilihan berbobot.
3. Hanya jalan di `idle`. Pergantian state tidak menghentikan shot yang sedang berjalan; semua track kembali ke 0.
4. Jadwal yang terlewat lebih dari 1 s (tab tersembunyi, di luar layar) dijadwalkan ulang, tidak langsung dimainkan. Tanpa ini semua maskot akan bereaksi bersamaan saat tab dibuka lagi.
5. `<Mascot quirks={false}>` mematikan scheduler. Dipakai di Lesson Runner.

Tab tersembunyi: `rigScheduler` membatalkan rAF saat `document.hidden` dan memulai lagi saat terlihat. Di luar viewport tetap ditangani IntersectionObserver v1.2.

Cara menambah karakter: satu SVG, satu entri `MASCOT_RIGS`, satu profil sendi, satu `MotionProfile`. Rig tanpa `motion` tetap memakai `CLIPS` v1.2, jadi 97 test lama tidak berubah.

## 4. Matriks kepribadian

`φ⁻¹ = 0,6180…`. Fase = `frac(n · φ⁻¹)` untuk n = 1…5.

| | `nath` | `jejes` | `vanvan` | `zazam` | `dugong` |
|---|---|---|---|---|---|
| Peran | musikal, spontan | locked-in, terukur | cool builder | pemikir | host yang mengambang |
| Tempo | √2 | 1/√1,3 | √(4/3) | 1/√2,1 | φ⁻¹ |
| Periode idle | 2828 ms | 4561 ms | 3464 ms | 5797 ms | 6472 ms |
| Frekuensi | 0,354 Hz | 0,219 Hz | 0,289 Hz | 0,173 Hz | 0,155 Hz |
| Fase | 0,618 | 0,236 | 0,854 | 0,472 | 0,090 |
| `reactMs` | 0 | 110 | 50 | 240 | 80 |
| Kepala idle | −1,5…5,5° | 0…0,5° | −2,8…−0,2° | 1…3,6° | −2…2° |
| Badan idle | ±1,6° | 0,2° | ±0,9° | 0,5° | ±2,2° |
| Lengan idle | 4° | 0,8° | 2,6° | 1,2° | sirip 9°, bergantian |
| Napas (`torso.sy`) | 1,014 | 1,010 | 1,012 | 1,018 | 1,012 |
| Kedip | 2,0–4,2 s, ganda 22% | 4,2–5,6 s, ganda 4% | 2,6–4,8 s, ganda 12% | 3,6–7,6 s, 1,5× lebih lambat | 3,0–6,5 s, 1,35× lebih lambat |
| Lirikan | lebar, sering | tipis, mendatar | sedang, ke samping | jarang, condong ke atas | sedang |
| Pengali spring | 1,15 | 0,9 | 1,25 | 0,8 | 0,7 |
| Jeda quirk | 2,8–5,6 s | 6,5–11 s | 3,8–7,2 s | 7–12 s | 4,2–8,2 s |
| `happy` | lompat penuh, kepala ikut beat | satu lompat 0,72×, angguk tegas, smirk −14,6° | lompat penuh, side-nod, kilau kacamata | lompat 0,5×, lengan hanya naik 40°, lalu senyum puas | melambung, sirip bertepuk, ekor mengibas |
| `thinking` | miring santai | menyipit, nyaris diam | lirik samping | tangan ke dagu, mata ke atas | sirip ke moncong |
| `oops` | bahu naik, mulut O | tarikan kecil | mundur sedikit | kedip lambat | kaget kecil, ekor menekuk |

Quirk khas:

- `nath`: `beat` (kepala dan bahu 3 ketukan + not balok kecil), `tilt` (kepala miring lepas), `shoulder` (bahu bergantian).
- `jejes`: `scan` (lirik kiri-kanan cepat dengan mata menyipit), `nod` (angguk tipis tegas), `squint` (fokus 900 ms).
- `vanvan`: `side-nod` (lirik samping lalu angguk), `glint` (kilau di sudut lensa), `lean` (condong ke arah user).
- `zazam`: `ponder` (miring pelan, mata ke atas samping, tangan naik ke dagu), `aha` (alis naik, angguk), `sigh` (napas dalam).
- `dugong`: `tail-swish`, `snout-wiggle`, `flipper-paddle`.

## 5. State baru untuk semua karakter

`MascotExpression` bertambah `thinking` (index 6) dan `oops` (index 7). Enam index lama tidak berubah, jadi kontrak input Rive tetap.

| State | Mulut humanoid | Mulut dugong | Mata |
|---|---|---|---|
| `thinking` | `Retry_Hmm` | `Mouth_Thinking` | terbuka, ke atas samping |
| `oops` | `Speak_O` | `Mouth_Oops` | terbuka, alis naik |

`rivAvailable` tetap `false` untuk kelima karakter.

## 6. Rig `dugong`

Master: `packages/mascot/assets/dugong.svg`. Salinan yang dirilis: `apps/english-app/public/mascot/svg/dugong.svg` (test memastikan keduanya identik).

Bentuk diambil dari dua referensi di `MASKOT/` (hanya dibaca): lembar ekspresi untuk pose 3/4 dan proporsi, vektor flat untuk warna dan moncong dua lobus. Semua bidang datar tanpa garis tepi gelap, tanpa gradien, tanpa tekstur.

Palet: badan `#5B8FB9`, highlight `#7EB2DD`, bayangan `#3E6D96`, perut `#F1F5F9`, mata `#071B2B`, pipi `#F4978E`. Turunan datar: bayangan perut `#C6D6E4`, lobus bawah moncong `#6AA0CD`, garis senyum `#244F76`.

```text
Root
├─ Ground_Shadow
└─ Body_Group
   ├─ Tail_Fluke         pivot (200,340)
   ├─ Torso_Base         pivot napas (232,360)
   ├─ Belly              ikut Torso_Base
   ├─ Flipper_L          pivot (178,226)
   ├─ Head_Snout         pivot (262,206)
   │  ├─ Head_Base, Head_Highlight
   │  ├─ Cheek_L/R
   │  ├─ Eye_L/R         Eye_*_Sclera, Eye_*_Pupil (Eye_*_Catch), Lid_*, Lid_*_Low
   │  ├─ Eye_L/R_Happy   Solo dengan Eye_L/R
   │  ├─ Brow_L/R
   │  └─ Snout           Mouth_* (Solo), Snout_Base, Nostrils, Snout_Detail
   └─ Flipper_R          pivot (355,238), di atas kepala supaya bisa menyentuh moncong
```

Bounds pose diam: x 96–416, y 44–448, bayangan sampai 492. Headroom runtime tetap `-10 -20 532 532`. Batas gerak: naik ≤ 34 unit, ekor ±24°, jarak ke tepi ≥ 2 unit di semua state.

Sambungan: pangkal ekor masuk 55 unit ke dalam torso, pangkal sirip 24 unit, kepala 90 unit. Test memeriksa pangkal tetap berada di dalam torso pada rotasi terjauh.

| Bagian | Fisika |
|---|---|
| Badan | naik-turun 11 unit, putaran ±2,2° terlambat seperempat periode |
| Ekor | klip `tail.rot` + pegas 1,1 Hz (ζ 0,38) yang mengikuti kecepatan vertikal badan |
| Sirip | mengayuh bergantian: R tertinggal setengah periode dari L |
| Moncong | parallax 1,7× wajah, `snout.tx/ty` untuk wiggle |
| Bayangan | mengecil dan memudar saat badan naik |
| Kelopak bawah | naik 0–9 unit saat senyum hangat |

LOD: < 96 px 30 Hz tanpa parallax sub-layer, 96–159 px 60 Hz, ≥ 160 px penuh. Di 32 px detail moncong (freckle) disembunyikan supaya siluet bersih. Tema gelap: rim dingin yang sama dengan karakter berambut gelap, karena bayangan `#3E6D96` turun kontrasnya di atas `#090A0F`.

## 7. Reduced motion

- Satu tulisan pose statis per perubahan (`staticAt`), tanpa rAF, quirk, not balok, atau kilau.
- `reactMs` = 0.
- Preferensi dibaca lewat `useSyncExternalStore` dengan snapshot server `false`, jadi render pertama sama di server dan klien (tidak memicu React #418).

## 8. Penempatan di aplikasi

| Tempat | Karakter | Ukuran | Balon |
|---|---|---|---|
| Landing | kelimanya | 72–148 px | bergantian, lihat `LANDING_CHOREOGRAPHY_SPEC.md` |
| `/learn` samping kurva | pendamping | 92 px | sapa saat masuk, tap, peti dibuka |
| Rail kanan | pendamping | 72 px | tap, spontan dengan cooldown ≥ 75 s |
| `/practice`, `/profile`, `/quests`, `/shop` | pendamping | 82–108 px | tap |
| Lesson Runner | pendamping | sesuai komponen | tidak ada balon spontan, `quirks={false}` |
| Loading | dugong | 108 px | tidak ada |

`dugong` bisa dipilih sebagai pendamping utama. Default lama (`vanvan`) tidak diubah supaya pilihan user tersimpan tetap berlaku.

`apps/dugonginaja` tidak memuat `@dugongin/mascot`. Di v1.3 aplikasinya tidak disentuh; cukup dipastikan build-nya lulus.

## 9. Rencana test

`test/profiles.test.ts`:

- registry: 5 id, `dugong` terdaftar, `rivAvailable` `false` untuk semua, master dan salinan rilis identik
- anti-unison: rasio tempo tiap pasangan tidak mendekati pecahan kecil, fase berjarak ≥ 0,1, dan pose kelima karakter berbeda pada timestamp yang sama sepanjang 60 s
- quirk: cooldown dihormati, tidak berulang berurutan, jadwal basi tidak dimainkan, `quirks: false` diam
- semua klip per karakter: channel dikenal, kunci terurut, loop tanpa patah
- identitas terkunci tetap: `Mole_L` nath tidak tertutup selama quirk, kacamata membingkai mata, goatee bebas dari mulut

`test/dugong.test.ts`:

- XML, layer, palet, tanpa gradien/filter, nol stroke gelap selain fitur wajah
- setiap state: satu mulut, satu bentuk mata, transform finite, jarak ≥ 2 unit dari tepi viewBox
- pangkal ekor dan sirip tetap di dalam torso
- reduced motion: satu update, tanpa tick
