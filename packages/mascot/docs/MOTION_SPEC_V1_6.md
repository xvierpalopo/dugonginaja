# Gerak maskot v1.6: mulut dan lip-sync

Lanjutan [v1.5](./MOTION_SPEC_V1_5.md). Rig tetap SVG inline, `rivAvailable` tetap `false`, berkas di `MASKOT/` tidak disentuh.

## 1. Bentuk mulut

Tiap tokoh punya 13 bentuk. Bentuk manusia digambar di `src/rig/faceShapes.ts`, bentuk dugong di `assets/dugong.svg`.

| Peran | Bentuk | Dipakai di |
| --- | --- | --- |
| Netral | `Mouth` (dugong: `Mouth_Neutral`) | `idle` |
| Senang | `Happy_Open`: rongga lebar, gigi, lidah | `happy`, ketukan `nath` dan `dugong` |
| Menyemangati | `Encourage_Warm`: senyum lebar tertutup, sudut pipi | `encourage`, ketukan `zazam` |
| Bingung | `Retry_Hmm`: garis bergelombang | `retry` (jawaban salah) |
| Kaget kecil | `Oops`: “o” kecil miring | `oops` |
| Takjub | `Wow_O`: “O” besar dengan lidah | `streak` |
| Fokus | `Focus_Press`: bibir tipis miring | `thinking`, `listening` |
| Seringai | `Smirk` | ketukan `jejes` dan `vanvan` |

## 2. Ciri tiap tokoh

| Tokoh | Aturan |
| --- | --- |
| `nath` | Bukaan paling lebar (1,08×). Di jalur belajar bergumam mengikuti ketukan |
| `jejes` | Garis mulut miring −14,6° di netral, seringai, dan bentuk garis lain. Bentuk terbuka hanya miring 40%-nya |
| `vanvan` | Tawa lebih pendek (0,86×), sudut kanan 2,4 unit lebih tinggi |
| `zazam` | Kedalaman 0,92×. Janggut turun sampai 4 unit (sekitar 1,4 px pada ukuran 188 px) mengikuti rahang, celahnya minimal 1,5 unit |
| `dugong` | Bibir bawah dari dua lapis warna kulit, muncul dari balik moncong |

## 3. Rahang

Saat bentuk berganti, bentuk baru mulai dari ukuran bentuk lama, memantul sekali, lalu diam dalam 240 ms: `1 + (awal − 1) · e^(−t/38) · cos(2πt/190)`. Skalanya ditulis di layer `Mouth_Jaw` dengan poros garis bibir. Ukuran tiap bentuk ada di `MOUTH_SIZE`.

## 4. Viseme

| Kelompok | Huruf | Bentuk |
| --- | --- | --- |
| Tertutup | m b p, jeda antarkata | `Speak_MBP`, atau bentuk state saat jeda |
| Kecil | e i y, konsonan lidah di antara dua vokal terbuka | `Speak_E` |
| Gigi di bibir | f v | `Speak_FV` |
| Terbuka | a | `Speak_A` |
| Bulat | o u w ö ü | `Speak_O` |

Huruf Kiril dipetakan langsung. Aksara lain memakai cara bacanya. Kalau cara baca tidak ada, tiap huruf membuka mulut sekali dengan bentuk yang selalu sama.

## 5. Lip-sync

`LipSync` (`src/lipSync.ts`) berjalan di luar React, jadi tidak ada render ulang per bunyi.

1. `play(teks, { rate, reading, words, delay })` menyusun jadwal bentuk mulut. Vokal 130 ms, bibir 75 ms, lidah 70 ms, jeda kata 70 ms, koma 190 ms, titik 320 ms.
2. `boundary(posisi)` dipanggil saat browser melaporkan awal kata. Mulut pindah ke kata itu, dan temponya disesuaikan dengan kecepatan suara yang sebenarnya.
3. Browser yang tidak melapor tetap memakai jadwal dibagi `rate`. Tombol pelan ikut melambat.
4. `stop()` menutup mulut di frame berikutnya. Balon lama tidak bisa menghentikan kalimat yang lebih baru.

Balon ucapan memakai jadwal yang sama tanpa suara. Jawaban benar, salah, dan beruntun langsung memotong ucapan; ketukan tidak.

Pengukuran di Chrome 22 Desember 2026, suara Samantha, “How are you doing today?”:

| Tombol | Selisih mulut dengan laporan kata | Mulut menutup setelah suara selesai |
| --- | ---: | ---: |
| Normal | 2–8 ms | 5 ms |
| Pelan | 2–8 ms | 8 ms |

## 6. Gerak dikurangi

Bentuk mulut tetap berganti sesuai state. Viseme tidak dijalankan.

## 7. Tes

`test/mouth.test.ts` (39 tes): bentuk berbeda per perasaan dan bunyi, mulut menutup setelah kalimat selesai, celah janggut di semua state, tempo pelan, penyesuaian tempo dari laporan kata, dan gerak dikurangi. Tiga harapan di tes lama diperbarui karena bentuknya memang diganti: mulut `listening` di semua tokoh, serta `encourage` dan `retry` milik dugong.
