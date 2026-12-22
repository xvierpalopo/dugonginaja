# Gerak maskot v1.5: kegiatan dan reaksi ketuk

Lanjutan [v1.4](./MOTION_SPEC_V1_4.md). Rig tetap SVG inline, `rivAvailable` tetap `false`.

## 1. Yang baru

| Bagian | v1.4 | v1.5 |
| --- | --- | --- |
| Idle di jalur belajar | Napas dan gerakan sesekali | Prop `activity`: tiap tokoh sibuk dengan kegiatannya |
| Ketukan | Pindah state selama 1,9 detik | Prop `poke`: reaksi 1,1 detik di atas gerak yang sedang jalan |
| Properti | Tidak ada | Buku untuk `zazam`, tiga gelembung untuk `dugong` |

## 2. Kegiatan

Panjang putaran memakai kelipatan tempo tiap tokoh, jadi lima tokoh yang tampil bersama tidak bergerak serempak.

| Tokoh | Kegiatan | Putaran |
| --- | --- | ---: |
| `nath` | Bersenandung: pinggul berayun, jari menjentik, dua not melayang | 5,7 dtk |
| `jejes` | Berkacak pinggang, mata menyipit, mengangguk tegas dua kali lalu sekali | 7,8 dtk |
| `vanvan` | Bersandar di satu kaki, mengangguk ke orang lewat, kacamata berkilat | 6,1 dtk |
| `zazam` | Membaca: mata menyusuri baris, mengangguk pelan, membalik halaman | 8,7 dtk |
| `dugong` | Berenang di tempat, sirip bertepuk sekali, gelembung dari moncong | 6,5 dtk |

## 3. Reaksi ketuk

| Waktu | Fase |
| ---: | --- |
| 0–90 ms | Ancang-ancang: badan memendek |
| 90–250 ms | Regang ke puncak |
| 250–450 ms | Lewat sedikit ke arah balik |
| 450–920 ms | Pantulan kecil, lalu diam |

- Bagian yang lepas menyusul 30–70 ms: rambut setelah kepala, siku setelah bahu, sirip dan ekor setelah badan.
- Dua kedip beruntun menutup reaksi.
- Ketukan berikutnya diterima setelah 320 ms dan mulai dari pose terakhir, jadi ketukan cepat tidak membuat badan melompat.
- Reaksi mulai di frame berikutnya, tanpa jeda karakter.

| Tokoh | Reaksi |
| --- | --- |
| `nath` | Dua tangan naik, satu not |
| `jejes` | Mengangguk dengan alis terangkat |
| `vanvan` | Menunjuk, kacamata berkilat |
| `zazam` | Mendongak dari buku, lalu tersenyum |
| `dugong` | Berguling kecil, sirip terbuka, gelembung |

## 4. Gerak dikurangi

`activity` menjadi satu pose diam. `poke` tidak menggerakkan apa pun; balon ucapan tetap muncul.

## 5. Tes

`packages/mascot/test/motion15.test.ts`: 38 tes untuk putaran tanpa sentakan, batas bingkai, urutan fase, selisih 30–70 ms, ketukan beruntun, dan gerak dikurangi. `scripts/filmstrip.mjs` mendapat baris `activity` dan `tap`: 130 potret per tokoh, terang dan gelap, 0 masalah.
