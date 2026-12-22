# Fase 7: paritas tata letak dengan Duolingo

Diukur 22 Desember 2026 di `duolingo.com` yang sudah login, lewat Claude in Chrome. Yang dibaca hanya DOM, gaya terhitung, geometri, dan animasi yang sedang berjalan. Bundel JavaScript, API, gambar, suara, dan teks kursus Duolingo tidak diambil. Hasil penerapan ada di bagian 8.

## 0. Cakupan ukur

| Permukaan | Cara | Batas |
| --- | --- | --- |
| `/learn` | 1440×900, 1024×768, 500×844; gelap dan terang | Chrome di Mac tidak bisa lebih sempit dari 500 px. Angka 390 px dihitung dari rumus di bagian 2 |
| Pelajaran | Satu pelajaran utuh, 17 soal, satu jawaban salah; gelap, 1800×1009 | Kolom soal lebarnya tetap 600 px. Tampilan ponselnya tidak diukur karena izinnya satu pelajaran |
| Panduan | 1800 px dan 500 px | – |
| Pengaturan, daftar kursus | 1800 px, gelap dan terang | – |
| Loading | Tidak sempat terlihat, halaman terlalu cepat | Dipakai angka rekaman Fase 6 |

Tipe soal yang muncul: susun kata, isi kata, terjemahan ketik, susun dari suara. Pilihan ganda dan ucapan **tidak muncul**, jadi bentuknya di aplikasi kita diturunkan dari gaya ubin kata.

Skill `rea` dipakai sebagai panduan kerja. Alat bawaannya butuh port debug Chrome, yang tidak dibuka di sini.

## 1. Kerangka halaman

| Bagian | 1440 | 1024 | Ponsel |
| --- | --- | --- | --- |
| Menu kiri | 256 px, garis kanan 2 px, padding 16 | 88 px, ikon saja | Hilang |
| Kolom tengah | x 344, lebar 592 | x 112, lebar 472 | Penuh |
| Jarak tengah ke rel | 48 | 48 | – |
| Rel kanan | 368, menempel di `top: 24` | 368 | Hilang |
| Baris menu | 222×52, jarak 8, radius 12, border 2, ikon 32, teks 15/700 spasi 0,8 | 56×52 | – |
| Bilah atas | – | – | 58 px |
| Bilah bawah | – | – | 82 px, border atas 2, tombol 48×48, ikon 40 |

Rel kanan: baris stat tinggi 44, ikon 28, angka 15/700. Kartu berborder 2 px, radius 16, padding 18, jarak antarkartu 16, judul 19/700. Baris misi: ikon 60, judul 17/700, bilah tinggi 18 dengan angka di dalamnya, peti 35 di ujung.

## 2. Jalur belajar

| Bagian | Ukuran |
| --- | --- |
| Banner unit, desktop | Tinggi 90, radius 13, padding 16, menempel dengan penutup latar 24 px di atasnya |
| Banner unit, ponsel | Tinggi 82 termasuk bibir 4, margin 16, radius 12, tombol panduan 56 px dipisah garis |
| Teks banner | “Section 3, Unit 16” 16/700, judul 22/700 |
| Tombol panduan | 148×54, border 2/2/4, radius 16; di 1024 hanya ikon |
| Pemisah unit | Garis 2 px, judul 19/700 redup, jarak 16 |
| Node | 70×65: elips 70×57 dan bibir 8 (hitam 20%) |
| Jarak antarnode | 86–99 px antarpusat |
| Geser mendatar | 0, −45, −70, −45, 0, lalu dicerminkan di unit berikutnya |
| Peti | 80×90 |
| Cincin node aktif | 98×93 |
| Balon START | 80×45, 17/700, border 2, radius 10; naik turun 8 px, 1000 ms `ease-out`, bolak-balik |
| Kartu node | 295 px, radius 15, padding 16, warna unit, judul 19/700, tombol putih 50 px |
| Tombol kembali ke posisi | 52×52, radius 16 |
| Judul di bawah node, garis penghubung | Tidak ada |

Tokoh di samping jalur berdiri tanpa kartu. Satu tokoh per unit, bergantian kanan dan kiri, selalu di sisi yang kosong.

| Lebar kolom | Kotak | Geser dari tengah |
| ---: | ---: | ---: |
| 592 | 299 | 130,5 |
| 500 | 253 | 107,5 |
| 472 | 239 | 100,5 |
| **390** | **198** | **80** (dihitung) |

Rumusnya cocok di tiga titik ukur: kotak = 0,5 × kolom + 3; geser = 0,25 × kolom − 17,5. Gambar tokohnya sendiri 129×161 px pada kolom 592, jadi sekitar 85×107 px pada 390.

Idle berulang tiap 5,2 detik: sekitar dua pertiga bergerak, sisanya diam. Saat diklik, tokoh Duolingo di web **tidak bereaksi**. Reaksi ketuk di aplikasi kita adalah tambahan sendiri.

## 3. Layar pelajaran

| Bagian | Ukuran |
| --- | --- |
| Kepala | Tiga elemen: tutup 18 px, bilah, hati 32 + angka 17/700. Lebar maks 1080, padding samping 40, padding atas 50 |
| Bilah progres | Tinggi 16, radius 8, kilau putih 3 px berjarak 4 dari tepi, perubahan 400 ms `ease` |
| Kolom soal | 600 px, di tengah layar |
| Instruksi | 32/700, satu baris |
| Tokoh | Kotak 118×175, gambarnya setinggi 136–152 |
| Balon | Menempel ke kotak tokoh, border 2, radius 12, padding 10/14, ekor 18×20 |
| Kalimat | 20/400, baris 32, garis bawah putus-putus per kata, ikon suara 29×22 di depan |
| Arti kata | Kartu di bawah kata, border 2, radius 15, baris 52, teks 17 |
| Garis jawaban | Tiap 60 px, tebal 2 |
| Ubin kata | Tinggi 52, padding 12/16, radius 12, border 2/2/4, teks 19/400, jarak 8 |
| Ubin terpakai | Lubang abu-abu seukuran ubin |
| Ubin terbang | 200 ms `ease-out`, garis lurus |
| Soal dengar | Tombol 100 dan 70 px (pelan), radius 25% |
| Ganti soal | 400 ms `ease-out`, geser 100 px dan memudar; yang lama ke kiri, yang baru dari kanan |
| Kaki | Tinggi 140, garis atas 2, tombol 150×50 radius 16, teks 17/700 |
| Benar atau salah | Latar kaki berganti seketika; hanya ikonnya memantul 400 ms. Lingkaran 80, judul 24/700, isi 17/400 |
| Hati berkurang | Mengecil ke 0,6 lalu kembali, 500 ms |
| Soal salah | Diulang di akhir dengan label “Previous mistake” 16/700 |
| Selesai | Tokoh di tengah, judul, kartu hasil 163×94, kaki yang sama |

## 4. Panduan dan Pengaturan

Panduan: tokoh, judul 25/700, satu kalimat pengantar 19/400, garis 2 px, lalu “Key phrases” 17/700. Tiap frasa adalah balon berekor dengan ikon suara, kalimat 17/400, dan arti yang redup. Balasannya muncul di kanan dengan latar berbeda.

Pengaturan: judul 32/700, kelompok 24/700 dengan garis 2 px, baris 20/700 setinggi 56, sakelar 56×32. Tidak ada kartu di kolom tengah. Daftar kursus: 244 px, border 2, radius 15, baris 55.

## 5. Warna permukaan

| Peran | Gelap | Terang |
| --- | --- | --- |
| Latar | `#131F24` | `#FFFFFF` |
| Garis | `#37464F` | `#E5E5E5` |
| Permukaan kedua, kaki benar/salah gelap | `#202F36` | `#F7F7F7` |
| Teks utama | `#F1F7FB` | `#4B4B4B` |
| Teks redup | `#52656D` | `#AFAFAF` |

Yang diambil hanya perannya: garis pejal 2 px dan jarak terang antara latar, garis, dan teks. Warnanya tetap palet DugonginAja. Teks redup kita dibuat lebih kontras, karena `#AFAFAF` di atas putih hanya 2,2:1.

## 6. Kondisi kita sebelum Fase 7

| Masalah | Tempat |
| --- | --- |
| Dua kartu putih besar | `LessonPlayerView`: kartu soal dan kartu pendamping |
| Tiga tab mode, lencana “Kalimat 1 dari 3”, tombol Sebelumnya | `LessonPlayerView` |
| Sembilan lapis teks, hampir semua tebal | Kartu perkenalan |
| Cara baca di kotak sendiri, 27 px tebal, menyaingi kalimat asli | Kartu perkenalan |
| Pendamping terkurung di kolom kanan | `LessonPlayerView`, `AppShell` |
| Judul di bawah tiap node dan garis putus-putus | `LearningPathView` |
| Satu maskot di unit pertama saja | `LearningPathView` |
| Kapsul warna-warni di rel kanan | `AppShell` |

## 7. Keputusan

| Pola | Putusan |
| --- | --- |
| Kerangka, jalur, kepala dan kaki pelajaran, gerak ubin | Ikuti angka di atas |
| Kalimat asli 400 | Diubah jadi 700, supaya langsung beda dengan cara baca |
| Cara baca | Satu baris di bawah kalimat: lebih kecil, 500, warna aksen |
| Teori, contoh balasan, catatan bunyi | Pindah ke Panduan |
| Tokoh diam saat diketuk | Diganti reaksi empat fase |
| Satu tokoh diam per unit | Lima tokoh, masing-masing dengan kegiatannya |
| Super, liga, toko di rel | Tidak dibuat di Fase 7. Liga ditambahkan di Fase 7C, lihat bagian 10 |
| “Too easy / Too difficult / Report” | Tidak dibuat, tidak ada yang menerimanya |

## 8. Hasil penerapan

| Bagian | Sebelum | Sesudah |
| --- | --- | --- |
| Kartu di layar pelajaran | 2 | 0 |
| Tab mode, lencana nomor kalimat, tombol Sebelumnya | Ada | Tidak ada |
| Urutan soal | Pilih tab sendiri | Dengar → pilih arti → susun kata → ucapkan → selesai |
| Soal salah | Diulang di tempat | Muncul lagi di akhir, akurasi dihitung dari jawaban pertama |
| Lapis teks per kalimat | 9, hampir semua tebal | 3: kalimat 700, cara baca 500 warna aksen, arti 400 |
| Arti per kata | Tidak ada | Ketuk kata di balon; 16 bahasa |
| Garis jawaban | Kotak putus-putus | Garis 2 px tiap 60 px, ubin terbang 200 ms |
| Teori, contoh balasan, catatan bunyi | Di layar soal | Di Panduan |
| Kolom tengah 1440 / 1024 | 740 px / 508 px | 592 px / 472 px, posisi sama dengan Duolingo |
| Rel kanan | 296–324 px, empat kapsul, pilihan pendamping | 368 px: bahasa, streak, hati, Misi harian, karaoke |
| Maskot di jalur | 1, di unit pertama | 1 per unit, tanpa kartu, bisa diketuk |
| Pengaturan | Satu kartu besar | Baris di atas halaman, sakelar 56×32 |

Yang berbeda dari Duolingo dan alasannya:

- Unit kita berisi 2–3 pelajaran, jadi satu lengkungan jalur per unit sudah cukup.
- Pelajaran yang belum sampai tetap bisa dibuka lewat “Lompat ke sini”.
- Di 1024 px tombol Panduan tetap bertulisan. Tempatnya cukup.
- Soal ucapan hanya muncul di browser yang bisa mendengar (Chrome, Safari).
- Toko tetap ada di menu karena menukar permata hasil belajar. Tidak ada pembayaran.

## 9. Hasil uji

| Uji | Hasil |
| --- | --- |
| `npm test` | 234 lulus (187 lama, 47 baru) |
| `npm run typecheck` | Bersih |
| Build produksi kedua app di salinan terpisah | 0 error |
| 12 halaman × 3 ukuran × terang, gelap, gerak dikurangi (108 tampilan) | 0 error konsol, 0 respons 4xx/5xx, 0 `.riv`, tidak ada geser samping |
| Unduhan model di beranda | 0 |
| Jarak antarframe p95, CPU 4× | 16,7 ms di `/learn`, 16,8 ms di pelajaran dan DugonginAja |

Belum diuji di ponsel fisik. Ukuran 390 px diperiksa lewat emulasi Chrome.

## 10. Fase 7C: rel kanan, liga, dan misi

### 10.1 Ukuran Duolingo

Diukur 22 Desember 2026 di `/learn`, `/leaderboard`, dan `/quests`, jendela 1800×1009, tema gelap. Lebar rel tetap 368 px, sama dengan ukuran di 1440 dan 1024 px pada bagian 1. Bagian ini tidak diukur ulang di tema terang atau 390 px.

| Bagian | Ukuran |
| --- | --- |
| Kartu | Lebar 368 px, garis 2 px, sudut 16 px, padding 18 px, jarak antarkartu 16 px |
| Kartu sorotan | Tinggi 233 px: judul 19/700, teks 17/400, tombol selebar kartu 15/700 |
| Kartu liga | Tinggi 178 px: judul 19/700, tautan 15/700, peringkat 17/700 |
| Misi | Tinggi 371 px: tiga baris berjarak 103 px, angka 14/700 di tengah bar, peti di ujung bar |
| Tautan kecil | 13/700 huruf besar, dua baris berjarak 32 px |
| Halaman liga | Judul 25/700, keterangan 19/400, sisa hari 17/700, baris 64 px, avatar 48 px |

### 10.2 Gerak

| Gerak | Duolingo | Kita |
| --- | --- | --- |
| Balon “Mulai” | 1000 ms bolak-balik, `ease-out`, 8 px | Sama (`start-bob`) |
| Maskot jalur muncul | Memudar 600 ms | Sama (`fade-in`) |
| Balon muncul | Memudar 400 ms | Pegas, memudar 120 ms |
| Peti siap dibuka | Tidak terlihat saat pengukuran | Goyang tiap 2000 ms, buka 460 ms |
| Peringkat naik | Tidak terlihat saat pengukuran | Baris bergeser dengan pegas setelah 800 ms |

### 10.3 Yang dibuat

- Rel empat blok di `components/layout/RightRail.tsx`: sorotan, liga, misi, tautan kecil. Pas di 1440×900 tanpa digulir.
- Kartu sorotan membuka lagu di DugonginAja. Untuk bahasa yang belum punya lagu, kartunya mengarah ke Latihan.
- Liga di `lib/league.ts` dan `/leaderboard`: 7 tingkat, 15 peserta, 5 teratas naik, 4 terbawah turun, mulai lagi tiap Senin. XP semua bahasa dijumlahkan.
- Liga berjalan di perangkat. 14 peserta lain adalah teman latihan otomatis dengan jadwal tetap, dan halamannya mengatakan itu.
- XP pelajaran: dasar, ditambah akurasi (3 atau 5), jawaban beruntun (2 atau 5), dan streak (sampai 5).
- Misi: XP harian, skor 90%, lima jawaban benar beruntun. Peti perunggu, perak, dan emas dibuka dengan ketukan.
- Halaman `/tentang`, `/panduan`, `/privasi`, `/bantuan`.
- Liga dan misi ikut dalam berkas cadangan.

### 10.4 Aset Google Flow

Tiga perintah, enam gambar, 0 kredit. Tiga lembar dipakai dan dipotong menjadi 20 berkas WebP transparan (264 KB) di `apps/english-app/public/assets/flow/`.

| Lembar | Berkas |
| --- | --- |
| Perisai liga | `liga-perunggu`, `-perak`, `-emas`, `-safir`, `-rubi`, `-zamrud`, `-berlian` |
| Peti | `peti-perunggu`, `-perak`, `-emas`, masing-masing juga `-buka` |
| Dugong dan ikon | `dugong-karaoke`, `petir`, `target`, `api`, `hati`, `hati-patah`, `piala` |

`hati` dan `hati-patah` dipakai untuk nyawa di pelajaran, `piala` di layar selesai dan komitmen (Fase 7D).

### 10.5 Hasil uji

| Uji | Hasil |
| --- | --- |
| Tes | 311 lulus |
| `npm run typecheck` | Bersih |
| Build produksi kedua app di salinan terpisah | 0 error |
| 17 halaman × 3 ukuran × terang, gelap, gerak dikurangi (153 tampilan) | 0 error konsol, 0 respons 4xx/5xx, 0 `.riv`, tidak ada geser samping |
| Jarak antarframe p95, CPU 4× | 16,7 ms, DugonginAja di 390 px 16,8 ms |
| Dua pelajaran sampai selesai, tiga tokoh | XP 47 lalu 64, peringkat 7 lalu 6, peti menambah 20 XP |
| Suara di Chrome, macOS | Lima tokoh memakai suara atau nada berbeda; tombol pelan 0,65 |

## 11. Fase 7D sampai 7F: layar selesai dan streak

Layar streak meniru susunan Duolingo dari arahan produk. Ukurannya tidak diambil langsung, karena akun uji tidak dibawa ke layar itu.

| Layar | Isi |
| --- | --- |
| Pelajaran selesai | Kolom 460 px, maskot 262 px joget, tiga angka, liga dengan satu keterangan, lagu |
| Streak (ketuk ikon api) | Api, angka 92 px, minggu Senin sampai Minggu, bar komitmen, jumlah Beku Streak |
| Komitmen | Maskot, satu judul, empat baris setinggi 60 px, satu toggle taruhan, satu tombol |

- Satu layar satu keputusan, tanpa paragraf. Risiko taruhan tertulis di toggle saat dinyalakan dan di kartu Toko.
- Tempat toggle selalu ada. Baris dan tombol berada di titik yang sama untuk 7, 14, 30, dan 50 hari.

### 11.1 Hasil uji

| Uji | Hasil |
| --- | --- |
| Tes | 397 lulus |
| `npm run typecheck` | Bersih |
| Build produksi kedua app di salinan terpisah | 0 error |
| 17 halaman × 4 mode (390 terang dan gelap, 1440 terang, 1024 gelap dengan gerak dikurangi) | 0 error konsol, 0 respons 4xx/5xx, 0 `.riv`, tidak ada geser samping |
| Jarak antarframe p95, CPU 4× | 16,7 sampai 16,8 ms. Halaman kosong juga 16,8 ms, karena jam browser dibulatkan ke 0,1 ms |
| Kerja per frame p95, CPU 4× | Joget 2,8 ms, layar streak 3,0 ms, komitmen 3,7 ms, DugonginAja di 390 px 5,5 ms |
| Lagu di Chrome, macOS | Berbunyi 0,7 detik setelah ketukan, turun ke 22 saat maskot bicara, naik ke 60, lalu habis di 10,5 detik |
| YouTube diblokir, internet mati | Nada cadangan main, joget tetap jalan |

## 12. Fase 7G: video lagu, soal bicara, dan taruhan 2×

| Bagian | Ukuran |
| --- | --- |
| Pelajaran selesai, 390 px | Satu kolom: maskot 200 px, tiga angka, video 354×200, lalu bonus dan liga |
| Pelajaran selesai, mulai 1024 px | Dua kolom, 880 px. Maskot di kiri, angka dan video di kanan. Muat tanpa menggulir di 1440×900 |
| Video | Rasio 16:9, tinggi minimal 200 px, lebar maksimal 356 px. Tombol jeda dan suara 48 px |
| Tombol mikrofon | Selebar kolom, tinggi 64 px, merah dengan lima batang gelombang saat mendengarkan |

Tautan “Putar di YouTube” hanya tampil saat videonya tidak ada. Tombol “Putar Ulang Joget” digantikan tombol putar di kartu lagu.

### 12.1 Hasil uji

| Uji | Hasil |
| --- | --- |
| Lima lagu lewat pelajaran sungguhan, Chrome macOS | Masing-masing 27,7 detik, tanpa suara maskot, 0 galat |
| Lagu dengan pemutar yang belum siap saat ketukan terakhir | Berbunyi 0,8 detik setelah ketukan |
| YouTube diblokir | Nada cadangan main, joget tetap jalan |
| Mikrofon: penilaian otomatis, rekam mandiri, izin ditolak, tanpa perangkat, pengenal suara rusak | Semua bisa lanjut, mikrofon tertutup setelahnya. Perangkatnya disimulasikan |
| Taruhan 7 hari dengan jam digeser | 303 ke 253 XP saat mulai, 333 ke 583 saat klaim, liga bertambah 200 |
| Unduh cadangan, kosongkan, pulihkan | Tiga bahasa kembali |
| 14 halaman × 4 mode (390 dan 1440, terang dan gelap, dengan dan tanpa gerak dikurangi) | 0 error konsol, 0 respons 4xx/5xx, 0 `.riv`, tidak ada geser samping |
| Layar selesai, CPU 4× | Jarak antarframe p95 16,8 ms, kerja per frame rata-rata 3,8 ms |

## 13. Fase 8A: mikrofon, 16 kursus, dan bahasa aplikasi

### 13.1 Yang bisa dan tidak bisa diamati di Duolingo

22 Desember 2026, Chrome di macOS, akun yang sudah login, kursus Indonesia. Satu pelajaran latihan dibuka, satu soal dijawab, lalu ditinggalkan. Nyawa tidak berkurang.

| Pertanyaan | Hasil |
| --- | --- |
| Beda soal bicara dengan soal dengar dan susun kata | Tidak teramati. Pengaturan kursus Indonesia tidak punya sakelar “Speaking exercises”, jadi soal bicaranya tidak muncul |
| Kapan rekaman mulai dan berhenti | Tidak teramati. Panggilan ke `SpeechRecognition`, `getUserMedia`, dan `MediaRecorder` dipantau dan tetap kosong |
| Sorotan kata saat bicara | Tidak teramati |
| “Tidak bisa berbicara sekarang” | Tidak teramati, dan pencarian web tidak menemukan penjelasan resmi |

Kursus akunnya tidak diganti demi pengamatan ini. Perilaku di bawah mengikuti permintaan pemilik proyek, bukan hasil ukur Duolingo.

### 13.2 Mikrofon

| Bagian | Aturan |
| --- | --- |
| Tempat | Setiap “Dengar dan tirukan”, setiap soal ucapkan, Latihan, dan kata dari DugonginAja. Komponennya satu, tinggi 64 px, di semua ukuran layar |
| Mendengarkan | `continuous` dan `interimResults`. Semua potongan digabung, dan kata yang cocok menjadi hijau saat itu juga |
| Berhenti | Tombol Selesai, semua kata sudah cocok, atau hening 2,5 detik setelah kata terakhir. Tanpa suara sama sekali, berhenti setelah 20 detik |
| Browser menutup sendiri | Dibuka lagi, dan kata yang sudah terdengar tetap dihitung |
| Tanpa pengenal suara | Rekam dan dengarkan sendiri. Rekamannya tidak diunggah |
| “Tidak bisa berbicara sekarang” | Soal bicara dilewati tanpa mengurangi nyawa atau skor, di pelajaran itu dan selama 15 menit |

### 13.3 Kursus dan bahasa aplikasi

- Inggris, Korea, Jepang, dan Indonesia: 4 unit, 18 pelajaran, 54 kalimat. Dua belas bahasa lain: 2 unit, 7 pelajaran, 21 kalimat.
- Aplikasinya tersedia dalam Indonesia, Inggris, Jepang, dan Korea. Arti, tips, dan cara baca ikut berganti.
- Kursus yang sama dengan bahasa aplikasi disembunyikan. Progresnya tetap tersimpan dan muncul lagi kalau bahasa aplikasinya diganti.

### 13.4 Hasil uji

| Uji | Hasil |
| --- | --- |
| Tes | 489 lulus |
| `npm run typecheck` | Bersih |
| Build produksi kedua app di salinan terpisah | 0 error |
| 14 halaman × 6 mode (1440, 1024, dan 390 px; terang, gelap, gerak dikurangi; empat bahasa) | 0 error konsol, 0 respons 4xx/5xx, 0 `.riv`, tidak ada geser samping, target sentuh minimal 44 px |
| Halaman depan | 0 unduhan suara, model, atau YouTube |
| Rekaman US, UK, dan maskot | Diputar, tombol pelan 0,72 dengan nada tetap |
| Gerak mulut | Skala rahang 0,42 sampai 1,54 mengikuti suara |
| Mikrofon di 1440 dan 390 px | Kata pertama tidak mematikannya, tiga dari empat kata menyala hijau, selesai otomatis setelah semua cocok. Pengenal suaranya disimulasikan |
