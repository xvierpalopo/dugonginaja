# Motion spec v1.8: joget kemenangan

Melanjutkan [v1.7](./MOTION_SPEC_V1_7.md). Kodenya di `src/rig/engine/dance.ts` dan `leg.ts`, tesnya di `test/dance.test.ts`. Acuan geraknya [Simple Brazil Dance](https://www.youtube.com/shorts/sx_cI02aigU), ditonton lalu ditulis ulang untuk rig ini.

## Dua status baru

| Status | Isi | Panjang |
| --- | --- | --- |
| `victory-dance` | Joget penuh | 8 ketukan, lalu 8 ketukan yang sama dengan kiri dan kanan ditukar |
| `victory-sway` | Berayun sambil bicara, mulut ikut lip-sync | 4 ketukan |

Panjang ketukan mengikuti lagu tiap tokoh (`src/tempo.ts`). Prop `beatAt` memberi tahu kapan satu ketukan lagu jatuh, lalu rig menyambung ke ketukan itu tanpa lompatan.

## Empat gerakan

| Ketukan | Lengan | Kaki dan badan |
| --- | --- | --- |
| 0–2 | Dua lengan melipat di depan dada, bahu memompa | Dua lutut menekuk ke luar tepat di ketukan, lurus di antaranya |
| 2–4 | Siku melebar, tangan bertemu membentuk hati | Lutut tetap menekuk, badan bergeser sedikit ke kanan lalu kiri |
| 4–6 | Satu tangan ke pipi, satu lagi terayun rendah, lalu bertukar | Pinggul pindah ke atas satu kaki, kaki lain terangkat dan menekuk |
| 6–8 | Satu lengan memompa di depan dada, satu lagi lepas | Langkah yang sama, berganti kaki tiap ketukan |

Lengan, pinggul, dan lutut mencapai titik paling menekuk pada saat yang sama. Itu yang membuat jogetnya terbaca sebagai gerak seluruh badan.

## Lutut

Gambar asli punya satu potong celana per kaki. Sekarang celana itu melengkung di lutut:

- Besar tekukan dihitung dari turunnya pinggul, jadi panjang kaki tetap. Batasnya 34 unit.
- Pinggang dan ujung celana tidak ikut bergeser. Lipatan kain muncul di sisi dalam saat tekukannya cukup besar.
- Telapak yang menapak tidak bergeser. Kaki yang bebas terangkat 10 sampai 21 unit.
- Di luar dua status ini bentuk kaki tetap seperti v1.7.

## Watak

| Tokoh | Turun | Kaki terangkat | Ciri |
| --- | ---: | ---: | --- |
| `nath` | 9 | 15 | Pinggul paling lebar, hati lebar, tertawa |
| `jejes` | 10 | 17 | Hati miring, senyum miring −14,6° tetap |
| `vanvan` | 16 | 21 | Paling dalam, bahu paling kuat |
| `zazam` | 7,5 | 10 | Paling kecil dan halus |
| `dugong` | – | – | Sirip bertemu di depan moncong, ekor mengayun 17°, badan memipih dan memanjang. Tidak punya siku atau lutut |

Batas bahu, siku, dan pergelangan dari v1.7 berlaku di seluruh joget. Kacamata dan jenggot ikut grup kepala.

## Gerak dikurangi

Dengan `prefers-reduced-motion: reduce` yang tampil adalah pose hati di ketukan ke-3, diam. Konfeti disembunyikan.

## Periksa

```
node --import ./scripts/ts-hooks.mjs --test packages/mascot/test/dance.test.ts
node packages/mascot/scripts/filmstrip.mjs --sheets-only --sheets=dance --skip-perf
```
