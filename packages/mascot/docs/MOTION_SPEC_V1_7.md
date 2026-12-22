# Gerak maskot v1.7: lengan

Lanjutan [v1.6](./MOTION_SPEC_V1_6.md). Mulut dan lip-sync tidak berubah.

## 1. Kenapa lengannya terlihat encok

Lengan lama terdiri dari dua kapsul kaku. Ujung bawah kapsul lengan atas menjulur sekitar 17 unit melewati engsel siku, jadi tiap tekukan memunculkan benjolan. Saat siku mendekati 0°, lengan terlihat seperti papan. Lengan kanan juga menutupi logo di jaket waktu berpikir.

## 2. Lengan jaket baru

`src/rig/engine/arm.ts` menggambar satu bentuk per lengan dari tiga titik: bahu, siku, ujung lengan baju. Siku adalah kurva kuadratik. Lebarnya diukur dari gambar asli (15 → 13,5 → 12 unit untuk `vanvan`), dan tiap cincin saling menutup, jadi tidak ada celah di sudut mana pun.

- Lengan terbuka memakai kurva lebar. Saat terlipat lebih dari 45° kurvanya menyempit supaya siku tetap di tempatnya.
- Lengan yang menggantung atau terlipat di depan jaket diberi bayangan tipis (10 sampai 20%), dipotong mengikuti bentuk jaket.
- Berkas SVG dan `MASKOT/` tidak diubah. Penggantian terjadi di `normalizeRigSvg` saat aplikasi berjalan.

## 3. Batas sendi

Sudut dihitung ke arah luar badan, sama untuk kiri dan kanan.

| Sendi | Batas |
| --- | --- |
| Bahu | −24° sampai 156° |
| Siku | −158° sampai 96° |
| Pergelangan | −38° sampai 38° |

Delapan derajat terakhir melambat halus. Ayunan lebih dan bagian tubuh yang terlambat ikut dibatasi, jadi tidak ada frame yang lewat.

## 4. Lengan santai

Lengan yang menggantung selalu menekuk: `nath` 11°, `jejes` 8°, `vanvan` 12°, `zazam` 9°. Bahu ikut keluar 0,55 kali sudut itu supaya ada jarak dengan jaket. Efeknya hilang saat lengan terangkat atau terlipat.

## 5. Pose yang berubah

| Pose | Perubahan |
| --- | --- |
| `thinking` dan lirikan `ponder` | Pindah ke lengan kiri, tangan 2 unit di bawah dagu, logo tetap terlihat |
| `streak` | Lengan kanan menekuk seperti mengepal ke atas, lengan kiri menarik ke belakang |
| `encourage` milik `nath` | Lambaian mengalir dari siku ke jari, lengan lain ikut mengayun |
| Tangan di pinggang (`jejes`, `vanvan`) | Siku lebih turun, tidak menusuk ke samping |

Sirip dan ekor dugong diperiksa di semua pose dan tidak perlu diubah.

## 6. Bukti

- `test/arms.test.ts`: 19 tes, termasuk semua state, ketukan, lirikan, dan perpindahan di tengah gerakan.
- `node scripts/filmstrip.mjs --sheets-only` membuat lembar `poses-light.png` dan `poses-dark.png`: 5 tokoh × 12 pose.
