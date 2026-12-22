# Gerak maskot v1.4

Lanjutan dari [v1.2](./MOTION_SPEC_V1_2.md) dan [v1.3](./MOTION_SPEC_V1_3.md). Hanya mencatat yang berubah. `rivAvailable` tetap `false`.

## 1. Yang sudah ada dan dipertahankan

- `happy` sudah empat fase: jongkok 133 ms, lompat sampai 367 ms, mendarat gepeng 667 ms, pantulan 817 ms, diam 950 ms.
- Rambut belakang, poni, pergelangan, dan ekor dugong memakai pegas.
- Kedipan acak, kedipan ganda, lirikan, napas, dan kebiasaan tiap tokoh berbeda.

## 2. Yang ditambah

| Bagian | Sebelum | v1.4 |
| --- | --- | --- |
| Masuk ke `listening`, `thinking`, `encourage` | Membaur lurus | Ancang-ancang 90 ms ke arah berlawanan, lewat sedikit di 260 ms, diam di 520 ms. `encourage` hanya memakai badan dan kepala; lengannya membaur lurus supaya tidak tersentak |
| `retry` | Angkat bahu ditahan 200 ms | Ancang-ancang 120 ms, angkat, **tahan sekitar 500 ms**, turun lewat sedikit, diam |
| `retry` dugong | Berenang dengan alis miring | Empat fase yang sama dengan sirip dan ekor |
| `streak` | Tidak ada | State baru: kepalan ke atas, tahan sekitar 500 ms, turun. Lompatan dugong dibatasi 23 satuan supaya tidak keluar bingkai |
| Kacamata | Menempel di wajah | Menyusul kepala lewat pegas, paling jauh 1,2 satuan |
| Ayunan tangan | Hanya ≥ 160 px | Mulai 96 px |
| Lirikan | Hanya acak | `useFocusGaze` mengikuti tombol yang difokus atau disentuh selama 1,6 detik |
| Ukuran | Satu ukuran | Prop `sizeLg` untuk layar ≥ 1024 px, lewat CSS |

## 3. Selisih waktu antarbagian

| Bagian | Menyusul |
| --- | --- |
| Siku | 30–40 ms setelah bahu |
| Tangan | 60–70 ms setelah bahu |
| Rambut belakang | 50–70 ms setelah kepala |
| Poni, jambul, kacamata | pegas, sekitar 40–60 ms |
| Ekor dugong | pegas, sekitar 70 ms |

## 4. Aturan

- Satu `requestAnimationFrame` untuk semua tokoh; berhenti saat di luar layar.
- Hanya transform dan opacity. Tanpa `transition-all`, tanpa `ease-linear`.
- Gerak dikurangi: satu pose diam per state.
- Waktu, tahanan, dan selisih di atas dijaga `packages/mascot/test/motion14.test.ts`.
- Ukuran per tempat ada di [PHASE_6](../../../docs/PHASE_6_FEEL_ACCURACY_REBRAND_SPEC.md#1-proporsi-maskot).

## 5. Hasil ukur

`packages/mascot/scripts/filmstrip.mjs`, CPU diperlambat 4×:

| Uji | Hasil |
| --- | --- |
| 111 potret per tokoh, terang dan gelap | 0 masalah |
| Lima tokoh < 96 px | tick p95 1,6 ms, frame p95 16,8 ms |
| Lima tokoh 200 px | tick p95 1,8 ms, frame p95 16,7 ms |
