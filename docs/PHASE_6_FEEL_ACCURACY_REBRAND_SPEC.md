# Fase 6: gerak, akurasi, dan nama

Audit 22 Desember 2026 pada commit `57e3573`, selesai dikerjakan hari yang sama. Hasil akhirnya di bagian 10. Resep gerak ada di [MOTION_SPEC_V1_4.md](../packages/mascot/docs/MOTION_SPEC_V1_4.md); riwayat model ada di [AI_EVOLUTION.md](./AI_EVOLUTION.md).

## 0. Dari mana angkanya

| Sumber | Dipakai untuk | Batasnya |
| --- | --- | --- |
| Beranda publik Duolingo lewat rea, 1440×900 dan 390×844, profil sementara | Proporsi beranda | Tanpa login |
| Rekaman iPhone pemilik proyek, 576×1248 piksel = 393×852 pt | Jalur belajar, loading, Pengaturan, daftar kursus | Tidak ada layar latihan |
| Tangkapan web pemilik proyek, lebar 1024 piksel; sidebar 145 piksel = 256 px CSS, jadi skala 1,77 | Tata letak desktop | Ketelitian sekitar ±3 px |
| Build produksi kita di Chrome headless, 3 ukuran layar | Ukuran maskot kita | Bukan ponsel fisik |

Tab Duolingo yang sudah login tidak diukur. Ekstensi Chrome tidak tersedia, dan rea tidak mendukung mode sambungan Chrome yang meminta izin per koneksi. Ukuran karakter di layar latihan referensi tidak diketahui; target kita di sana adalah keputusan sendiri.

## 1. Proporsi maskot

Kotak maskot kita persegi, dan tokohnya mengisi sekitar 90% tinggi kotak. Yang dibandingkan adalah tinggi.

| Tempat | Referensi (l × t) | Kita sebelumnya | Target ponsel / desktop |
| --- | --- | ---: | --- |
| Samping jalur `/learn` | 91 × 110 pt; web 129 × 162 px (22% kolom 595 px) | 92 | 124 / 160 |
| Samping soal latihan | tidak terukur | 60 / 108 | 96 / 160 |
| Banner Latihan | tinggi ±143 pt | 116 | 128 / 144 |
| Banner Misi | 88 × 85 pt; web 115 × 124 px | 108 | 116 / 132 |
| Banner Toko | web 92 × 113 px | 108 | 116 / 132 |
| Rel kanan, lima tokoh | ikon rel 41 × 64 px | 36 | – / 44 |
| Selesai latihan | tidak terukur | 148 | 168 / 184 |
| Pengaturan | tidak ada tokoh | 64 | 88 / 88 |
| Beranda, tokoh pendukung | 60–120 px | 92–100 / 140–152 | Tetap |
| Beranda, tokoh utama | 180 × 140 px | 124 / 188 | Tetap |
| Layar loading | 104 × 133 pt | 108 | 136 / 152 |
| dugonginaja, seluruh layar | – | **tidak ada maskot** | Beranda 104 / 128, status dan loading 136 |

Panggung karaoke tetap tanpa maskot. Di sana lirik yang utama.

## 2. Tata letak dan Pengaturan

Ukuran web referensi: sidebar 256 px, kolom tengah 595 px, rel 369 px, baris menu 60 px, node 71 px. Ponsel: node 63 pt, baris Pengaturan 50 pt, enam ikon di bilah bawah.

Pengaturan referensi berisi tiga kelompok: Account (Preferences, Profile, Notifications, Courses, Duolingo for Schools, Social accounts, Privacy settings), Subscription (Choose a plan, Restore subscription), dan Support (Help Center). Courses membuka daftar bahasa dengan tombol hapus per baris.

| Pola | Putusan | Di tempat kita |
| --- | --- | --- |
| Tiga kolom desktop, bilah bawah ponsel | Adopsi | Sudah ada |
| Banner unit menempel, node berkelok, popover node | Adopsi | Sudah ada |
| Pengaturan satu daftar, dikelompokkan | Adopsi | Sudah ada di `/settings` dan dialog dugonginaja |
| Pemilih bahasa dari bendera | Modifikasi | 16 bahasa, dua kelompok, progres terpisah |
| Tokoh di samping jalur | Modifikasi | Lima tokoh, bisa dipilih dan disapa |
| Loading penuh dengan tokoh dan satu kalimat | Modifikasi | Teks pendek, tanpa klaim statistik |
| Permata dan hati | Modifikasi | Hanya hasil belajar, tidak pernah dijual |
| Paket berbayar, promosi, liga, hitung mundur event | Buang | – |
| Permintaan izin notifikasi di atas konten | Buang | – |

## 3. Layar loading

Rekaman 30 fps saat ganti kursus:

| Fase | Referensi | Resep kita |
| --- | --- | --- |
| Sebelum muncul | ±630 ms layar kosong | 150 ms, layar lama tetap terlihat bila muat lebih cepat |
| Muncul | ±300 ms, hanya opacity | 240 ms ease-out |
| Tampil | ±1,7 detik | Selama perlu, tanpa durasi buatan |
| Hilang | ±150 ms | Langsung diganti halaman yang sudah siap |
| Isi | Tokoh, satu label, satu kalimat | Tokoh, satu kalimat, kerangka halaman tujuan di belakangnya |

Gerak dikurangi: pose diam, hanya opacity.

Next menahan halaman lama sampai halaman baru siap, jadi `loading.tsx` saja tidak pernah terlihat saat pindah halaman. `usePendingPath` mencatat ketukan tautan dan menampilkan layar yang sama di atas halaman lama.

## 4. Otopsi 24 kata gagal

| Akar | Kata | Jumlah | Rencana |
| --- | --- | ---: | --- |
| Bunyi luncur di antara dua vokal hilang | crying, staying, flower, power, gioia | 5 | Aturan umum |
| Huruf ganda atau `y` Italia | sorriso, pioggia, fiamma | 3 | Aturan umum |
| `to-` tanpa tekanan, ejaan `or` | tomorrow, together, forever (UK) | 3 | Aturan umum |
| Konsonan Jerman mengeras | mädchen | 1 | Aturan umum |
| Vokal atau konsonan Prancis | maintenant, souvenir, dernière, lumière, ensemble | 5 | Tidak: label silver berkata lain |
| `s` atau `z` di akhir, vokal lemah | memories, beautiful, silenzio | 3 | Tidak: `always` berlabel `z`, `servizio` berlabel `i` |
| Label emas tidak konsisten | rhythm, butterflies, after, luftballons | 4 | Tidak disentuh |

Angka di atas berjumlah 24. Dua belas kata terakhir sengaja dibiarkan. Memaksanya hanya menaikkan skor, bukan mutu bacaan.

Kata-kata ini sudah dilihat saat aturan dirancang. Karena itu set 216 tidak lagi buta, dan benchmark baru di bagian 5 menjadi pembanding utamanya.

## 5. Benchmark 16 bahasa

`ml-training/datasets/eval_16lang_lines.json`: 136 baris pendek, 12 jalur mesin (Inggris dihitung dua aksen), 12 baris per jalur dan 4 baris Indonesia. Target ditulis sebelum mesin dijalankan pada baris itu. SHA-256 `20c72d72…5ec64`. Satu kata (`nuit`) juga ada di set 216.

Baris diuji lewat jalur yang sama dengan aplikasi, termasuk pelindung nama. Tiga koreksi dilakukan pada alat ukur, bukan pada target:

1. Kamus Jepang tidak termuat di Node, jadi skor awalnya terlalu rendah.
2. Filipina ditulis per suku kata, jadi spasi diabaikan seperti bahasa Asia lain.
3. Vokal Korea ㅡ boleh `u` (gaya karaoke) atau `eu` (gaya pelajaran).

Lima bahasa tanpa mesin baca (Arab, Rusia, Portugis, Belanda, Vietnam) diaudit terpisah. Setiap kata pelajaran dibandingkan dengan suara eSpeak bahasa itu dan aturan ejaan yang sama.

| Bahasa | Kata yang meleset |
| --- | --- |
| Arab | – |
| Rusia | медленнее |
| Portugis | desculpe, não, entendi, onde |
| Belanda | heet, kun, hoeveel |
| Vietnam | chào, bao, nhiều, hiểu, nhiêu, chậm, đâu |

## 6. Masalah terbesar bukan modelnya

Kata berhuruf kapital di awal baris sering dianggap nama, lalu dibiarkan tanpa bacaan: `Bonjour`, `Perdón`, `Scusi`. Bahasa Jerman lebih parah karena semua kata benda berhuruf besar: `Bahnhof`, `Kaffee`, `Straße`. Held-out lama tidak menangkapnya karena menguji kata lepas berhuruf kecil.

## 7. Strategi

| Pilihan | Putusan |
| --- | --- |
| Aturan bunyi umum setelah model | **Dipilih**: 0 byte unduhan baru |
| Huruf kapital di awal baris tidak dianggap nama untuk Prancis, Spanyol, Italia; tidak pernah untuk Jerman | **Dipilih** |
| 何 dibaca `nan` di depan bunyi d, t, n | **Dipilih** |
| Latih ulang model | Tidak sekarang: label Prancis dan Italia di korpus masih bertentangan |
| Mesin baca baru untuk 5 bahasa | Tidak: kamus Rusia saja 8,5 MB |

Gerbang: 216 kata harus di atas 192, total 136 baris harus naik, tidak ada bahasa yang turun, berkas model tidak bertambah.

## 8. Nama

"Dugongin Inggris" tersisa di 2 komentar kode dan `docs/HANDOFF.md`. Nama yang tampil sudah "Dugongin", tetapi mudah tertukar dengan DugonginAja dan tidak menyebut bahasa. Titik yang tampil: judul tab, manifest, halaman offline, header, sidebar, footer, layar loading, ponsel beranda, dan Pengaturan dugonginaja.

| | Nama | Alasan |
| --- | --- | --- |
| **1** | **DugonginBahasa** | Seirama dengan DugonginAja, langsung terbaca untuk bahasa apa pun |
| 2 | DugonginYuk | Paling hangat dan pendek, tetapi tidak menyebut bahasa |
| 3 | BahasaDugong | Mudah dicari, tetapi terdengar seperti nama bahasa |

Folder `apps/english-app/`, project Vercel `dugongin-inggris`, dan URL tidak berubah. Bila nanti ingin URL baru, tambahkan domain di project yang sama.

### Jembatan "Latih kata ini"

Tiga titik mengunci ke Inggris: tipe di `packages/bridge`, `practiceHrefFor` di dugonginaja, dan `setCourseId('en')` di halaman Latihan. Rencananya, tautan membawa kode bahasa dan bacaan dari karaoke, lalu aplikasi belajar membuka bahasa itu. Bacaan ikut dikirim, jadi kata Jepang tidak memicu unduhan kamus.

## 9. Gerbang rilis

1. Tes unit, kurikulum, jembatan, auth, dan skor baca.
2. `npm run typecheck`.
3. Build produksi kedua aplikasi di klon terpisah.
4. QA Chrome di tiga ukuran, terang, gelap, dan gerak dikurangi.
5. Commit bertema, push, cek Vercel tanpa mengubah apa pun.

## 10. Hasil

| Gerbang | Hasil |
| --- | --- |
| Tes | 187 lolos: 133 maskot, 54 lainnya |
| Skrip verifikasi mesin | 7 dari 7 lolos |
| Typecheck | 5 dari 5 bersih |
| Build terpisah | Kedua aplikasi selesai |
| QA | 14 halaman × 3 ukuran × terang, gelap, gerak dikurangi: 0 luber, 0 error konsol, 0 galat HTTP, 0 permintaan `.riv`, beranda 0 unduhan mesin |
| 216 kata | 192 → **204**, tidak ada kata yang tadinya benar menjadi salah |
| 136 baris | 105 → **118**, tidak ada bahasa yang turun |
| Unduhan mesin | Berkas sama persis dengan sebelumnya |

Loading diukur pada latensi 700 ms: mulai terlihat 172–186 ms setelah ketukan, penuh sekitar 310 ms. Pada latensi 15–20 ms tidak pernah terlihat.

Dua temuan yang tidak ada di audit:

- Di ponsel, maskot hilang begitu soal dimulai, jadi reaksi benar dan salah tidak pernah terlihat. Sekarang ia berdiri di samping soal, 104 px.
- `verify-wave4b2` mewajibkan bacaan Inggris UK sama dengan keluaran mentah model. Aturan baru berlaku untuk semua bahasa, jadi syarat itu diganti: aturan tidak boleh merusak satu kata pun yang sudah benar.

Batas: belum diuji di ponsel fisik. Bacaan Arab, Rusia, Portugis, Belanda, dan Vietnam dicocokkan dengan suara eSpeak, bukan penutur asli.
