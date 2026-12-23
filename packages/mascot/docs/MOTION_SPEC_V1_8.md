# Motion spec v1.8: joget kemenangan

Melanjutkan [v1.7](./MOTION_SPEC_V1_7.md). Tiga tokoh punya koreografi sendiri di `src/rig/engine/choreography.ts` (tes: `test/choreography.test.ts`). `vanvan` dan `dugong` tetap memakai joget Brasil dari [v1.9](./MOTION_SPEC_V1_9.md) di `dance.ts`. Lutut ada di `leg.ts`, potongan yang dipakai bersama ada di `beats.ts`.

## Dua status

| Status | Isi | Panjang |
| --- | --- | --- |
| `victory-dance` | Joget penuh | 16 ketukan (`nath`, `vanvan`, `dugong`) atau 32 ketukan (`jejes`, `zazam`) |
| `victory-sway` | Berayun sambil bicara, mulut ikut lip-sync | 4 ketukan |

## Terkunci ke lagu

Panjang ketukan mengikuti lagu tiap tokoh (`src/tempo.ts`). Prop `beatAt` memberi tahu kapan ketukan 0 jatuh.

- Klip bertanda `anchored` (`nath`, `jejes`, `zazam`) menyamakan ketukan 0 joget dengan ketukan 0 lagu. Gerakan besar jadi jatuh di bagian lagu yang sama dengan videonya, juga kalau lagunya masuk terlambat.
- `vanvan` dan `dugong` tetap menyambung ke ketukan terdekat.
- Perpindahannya mulus: pose lama dilebur ke pose baru, tidak melompat.

Referensinya dibaca per setengah ketukan, lalu ditulis ulang untuk rig ini. Videonya tidak disimpan.

## Nath: langkah Brasil “Body Pata Pata”

Acuan: [Brazil Dance Bodypatapataholic](https://www.youtube.com/shorts/BNoTnC3HGyM), lagu yang sama, 130 ketukan per menit. Tiga langkah lambat, dua cepat. Dua yang cepat jatuh di antara ketukan (`NATH_HITS`). Ketukan 8–16 sama dengan kiri dan kanan ditukar.

| Ketukan | Lengan | Kaki dan badan |
| --- | --- | --- |
| 0, 2, 4 | Satu lengan menyilang ke dagu seberang, satu lagi rendah di pinggul | Lutut di sisi yang sama naik, pinggul pindah ke kaki yang menapak |
| +0,5 | Tangan ke hidung | Tumit mengetuk ke lantai, ujung sepatu naik |
| +1 | Tangan keluar sedikit | Kaki terangkat kecil |
| +1,5 | Dua lengan bawah bersilang di perut | Kaki rapat, badan tegak |
| 5,5 dan 6,5 | Tangan ke mulut, lengan lain terlempar ke samping | Badan turun paling dalam, ujung kaki membuka |

Muka: tertawa di langkah lambat, mulut bulat di hentakan pertama yang cepat.

## Jejes: tutup mulut, sapu, silang, buka

Acuan: [TikTok @sam.thai13](https://www.tiktok.com/@sam.thai13/video/7666989381869112596), 128 ketukan per menit. Rekamannya cocok dengan detik 24,06 lagu di YouTube, jadi jogetnya jatuh di tempat yang sama dengan videonya.

| Ketukan | Lengan | Kaki dan badan |
| --- | --- | --- |
| 0 dan 1 | Satu tangan menutup mulut, lengan lain menyapu turun ke lutut seberang | Lutut menekuk, badan condong |
| 0,5 dan 3,5 | Lengan yang menyapu terangkat tinggi | Badan tegak, ujung sepatu naik |
| 1,5 dan 2,5 | Dua lengan bawah bersilang di depan leher | Lompat kecil |
| 2 dan 3 | Dua tangan membuka rendah di samping pinggul | Turun paling dalam |

Satu frasa 4 ketukan, diulang empat kali (0–16). Di ketukan 16 bass masuk dan gerakannya berganti: dua kepalan bergulir di depan dada, badan pindah sisi tiap ketukan (16–24). Lalu dua frasa lagi dengan sisi ditukar (24–32).

Muka: senyum miring −14,6° di balik tangan, tertawa begitu lengannya membuka.

## Zazam: kepalan, pistol jari, “telepon aku”, kamera

Acuan: [Dc Kasih Tau Mama](https://www.youtube.com/shorts/0cNnwTtFvxw), 117,45 ketukan per menit mengikuti lagunya. Urutannya mengikuti keterangan di video itu (`ZAZAM_CUES`). Ketukan 16–32 sama dengan kiri dan kanan ditukar.

| Ketukan | Gerakan | Badan |
| --- | --- | --- |
| 0 dan 0,5 | Kepalan atas mendarat di kepalan bawah, dua kali | Mengangguk tiap pukulan |
| 1–3 | Tangan turun | Langkah samping kiri, lalu kanan |
| 3,5 → 4 dan 5 → 5,5 | Kepalan, lalu dua pistol jari di samping dagu | Condong ke kiri, lalu ke kanan |
| 6,5 sampai 8 | Kepalan empat kali, tiap setengah ketukan | Mengangguk |
| 9, 10, 11 | Tangan “telepon aku” ke pelipis, tiga kali | Tumit maju, badan condong |
| 12 | Kamera: satu tangan di atas, satu di bawah muka | Kilat di kacamata, lalu berkedip |
| 13–15,5 | Gerak lambat: dua tangan melayang turun, pergelangan bergulir | Berayun pelan tanpa pantulan |

Di video, penarinya duduk dan rig ini tidak punya jari. Langkah kakinya dirancang sendiri, dan bentuk jarinya diganti posisi tangan.

## Lengan di depan muka

Biasanya kepala digambar di atas lengan. Klip bertanda `armsFront` memindahkan kedua lengan ke atas kepala selama joget, dan kulit tangan diberi garis tepi tipis supaya terpisah dari muka. Setelah joget selesai urutannya kembali seperti semula.

## Lutut

Gambar asli punya satu potong celana per kaki. Sekarang celana itu melengkung di lutut:

- Besar tekukan dihitung dari turunnya pinggul, jadi panjang kaki tetap. Batasnya 34 unit.
- Pinggang dan ujung celana tidak ikut bergeser. Lipatan kain muncul di sisi dalam saat tekukannya cukup besar.
- Telapak yang menapak tidak bergeser. Kaki yang bebas terangkat 10 sampai 21 unit.
- Di luar dua status ini bentuk kaki tetap seperti v1.7.

## Watak

| Tokoh | Turun paling dalam | Ciri |
| --- | ---: | --- |
| `nath` | 13 | Pinggul paling lebar |
| `jejes` | 18 | Naik turun paling jelas, tangan menutup mulut |
| `vanvan` | 17 | Joget Brasil, paling bertenaga |
| `zazam` | 11 | Tangan paling sibuk, badan paling tenang |
| `dugong` | – | Sirip bergantian, badan memantul, ekor mengayun |

Batas bahu, siku, dan pergelangan dari v1.7 berlaku di seluruh joget. Kacamata dan jenggot ikut grup kepala.

## Gerak dikurangi

Dengan `prefers-reduced-motion: reduce` yang tampil satu pose diam: `nath` di ketukan 4,5 (tumit di lantai, tangan di hidung), `jejes` di 2,5 (lengan bersilang), `zazam` di 12 (kamera). Konfeti disembunyikan.

## Periksa

```
node --import ./scripts/ts-hooks.mjs --test packages/mascot/test/dance.test.ts packages/mascot/test/choreography.test.ts
node packages/mascot/scripts/filmstrip.mjs --sheets-only --sheets=dance --skip-perf
```
