# Motion spec v1.9: joget Brasil dan pose hati

> Sejak 23 Desember 2026 joget ini dipakai `vanvan` dan `dugong`. `nath`, `jejes`, dan `zazam` punya joget sendiri di [v1.8](./MOTION_SPEC_V1_8.md). Pose hati berlaku untuk semua.

Melanjutkan [v1.8](./MOTION_SPEC_V1_8.md). Isi `victory-dance` ditulis ulang; `victory-sway`, lutut, dan `beatAt` tetap. Kodenya di `src/rig/engine/dance.ts`, tesnya di `test/dance.test.ts`.

## Dari rekaman ke hitungan

Acuannya [Simple Brazil Dance](https://www.youtube.com/shorts/sx_cI02aigU), dibaca bingkai demi bingkai pada 140 ketukan per menit. Satu gerakan diulang terus: satu lengan menyilang dada dengan kepalan di dagu, lengan lain jatuh rendah di samping pinggul, lalu keduanya bertukar. Kaki di sisi lengan yang menyilang ikut bergerak.

Sisi yang menyilang bertahan 2, 2, 2, 1, dan 1 ketukan. Delapan ketukan berikutnya sama dengan kiri dan kanan ditukar, jadi satu putaran 16 ketukan (`DANCE_BEATS`, `SWAPS`).

| Ketukan (`PHASES`) | Lengan yang menyilang | Lengan lain | Kaki dan badan |
| --- | --- | --- | --- |
| 0–4, `running` | Kepalan ke dagu, diagonal | Rendah di samping pinggul | Lutut naik di ketukan pertama, tumit turun di ketukan kedua |
| 4–6, `heel` | Kepalan ke bahu seberang | Terlempar ke samping | Badan condong, tumit mengetuk dua kali ke samping |
| 6–8, `pump` | Lengan bawah rata di depan dada, memompa | Rendah | Ganti sisi tiap ketukan, kaki terangkat sebentar |

Tangan memompa di setiap setengah ketukan dan saling melewati di depan dada 0,24 ketukan sebelum bertukar. Pinggul dan kepala pindah ke atas kaki yang menahan berat.

## Watak

| Tokoh | Turun | Kaki terangkat | Pompa | Ciri |
| --- | ---: | ---: | ---: | --- |
| `nath` | 11 | 17 | 13° | Pinggul paling lebar, tertawa |
| `jejes` | 11,5 | 18 | 14° | Lengan menyentak, senyum miring −14,6° tetap |
| `vanvan` | 17 | 23 | 18° | Paling dalam dan paling bertenaga |
| `zazam` | 8,5 | 12 | 9° | Kecil dan halus |
| `dugong` | – | – | – | Sirip bergantian melipat dan mengepak, badan memantul diagonal, ekor mengayun 17° |

Batas sendi dari v1.7 berlaku. Kacamata `vanvan` dan `zazam` serta jenggot `zazam` ikut grup kepala.

## Pose hati

Hati keluar dari joget dan menjadi gerakan tersendiri, 1,9 detik (`heartGesture`). Ia menumpang di atas pose apa pun, termasuk saat tangan memegang buku.

- Ketukan pertama, ketiga, dan seterusnya pada maskot dijawab hati. Ketukan genap memakai reaksi khas tokohnya.
- Maskot yang diam di jalur belajar membuat hati sendiri tiap 17 sampai 29 detik. Waktunya berbeda untuk tiap tokoh.
- Hati tidak muncul selama joget.

## Gerak dikurangi

Dengan `prefers-reduced-motion: reduce` joget berhenti di ketukan ke-5: tumit di samping, lengan menyilang. Hati tidak muncul sendiri.

## Periksa

```
node --import ./scripts/ts-hooks.mjs --test packages/mascot/test/dance.test.ts
node packages/mascot/scripts/filmstrip.mjs --sheets-only --sheets=dance --skip-perf
```
