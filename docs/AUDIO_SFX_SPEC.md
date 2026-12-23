# Bunyi, suara, dan lagu kemenangan

Berlaku untuk DugonginBahasa (`apps/english-app`). Kodenya di `src/lib/sound-engine.ts`, `src/lib/victory-music.ts`, dan `src/lib/voice-clips.ts`. Tesnya di `tests/sound.test.mjs`, `tests/audio.test.mjs`, dan `apps/english-app/test/victory.test.ts`.

## 1. Yang diamati di Duolingo

22 Desember 2026, Chrome di macOS, akun yang sudah login, satu soal susun kata di `/lesson`. Pelajarannya ditinggalkan sebelum selesai.

| Kejadian | Bunyi | Terukur |
| --- | --- | --- |
| Ketuk node jalur | Tidak ada | – |
| Soal baru | Suara tokoh membaca kalimatnya | 2,1 dan 2,6 detik, volume 1 |
| Ketuk ubin kata (7 kali) | Tidak ada | – |
| Jawaban benar | Satu bunyi | 1,17 detik, volume 0,35, mulai 23 ms setelah tombol ditekan |
| Tombol lanjut | Tidak ada | – |

Batasnya:

- Yang dibaca hanya kapan pemutar dipanggil, berapa lama, dan volumenya. File audionya tidak diunduh.
- Arah nada tidak terukur. Browser melarang membaca isi audio dari domain lain, dan larangan itu tidak diakali.
- Jawaban salah, combo, peti, dan naik liga tidak diamati, karena memancingnya akan mengubah nyawa dan progres akun.

Yang ditiru: bunyi benar pelan dan langsung berbunyi saat tombol ditekan. Nada dan bentuk semua bunyi dirancang sendiri. Bunyi ketuk ubin adalah tambahan kita.

## 2. Daftar bunyi

Semua efek dibuat saat itu juga dengan Web Audio. Tidak ada file untuk efek, jadi 0 KB dan tetap jalan tanpa internet. Bunyi CC0 dari luar tidak dipakai.

| Nama | Kapan | Bentuk |
| --- | --- | --- |
| `tap` | Tombol biasa dan sakelar | 520 turun ke 400 Hz, 55 ms |
| `node` | Node jalur, Panduan, maskot | 330 naik ke 440 Hz, lalu 660 Hz |
| `tile` | Ubin kata dan pilihan jawaban | Klik desis 18 ms dan 740 Hz |
| `correct` | Jawaban benar | E5, A5, E6 |
| `combo` | Benar ke-3, 5, 10, lalu tiap 5 | Arpeggio mayor 3, 4, 5 nada; nada dasarnya naik 0, 3, 7 semitone |
| `wrong` | Jawaban salah | 196 lalu 147 Hz, tapis 800 Hz |
| `skip` | Lewati | 480 turun ke 300 Hz |
| `slow` | Tombol kura-kura | Dua nada rendah turun |
| `chest` | Peti misi dan peti unit | Ketukan kayu, lalu lima nada naik |
| `league` | Naik liga | Tiga nada, lalu akor C mayor |
| `finish` | Pelajaran selesai | Tiga nada, lalu akor dan desis |

## 3. Aturan

- Audio dibuka pada sentuhan atau tombol pertama, dan dibuka lagi kalau terputus, misalnya karena telepon.
- Bunyi yang sama dalam 50 ms diabaikan.
- Saat kalimat dibacakan, efek turun ke 22%, lalu kembali.
- Bunyi ketukan dipasang di satu tempat, `SoundHost`. Atribut `data-sound` mengganti bunyinya, dan `none` mematikannya.

## 4. Lima lagu

Dicek lewat IFrame API di `localhost` dengan `youtube-nocookie.com`. Kelimanya diputar sampai status `PLAYING`.

| Tokoh | Lagu | Video | Mulai | Ketukan 0 | Tempo |
| --- | --- | --- | ---: | ---: | ---: |
| `vanvan` | Anak Kampung (Thailand Edit), Bulan Triana, prod. 0landrys | `putCWm1pff4` | 16,9 dtk | 17,01 dtk | 134,75 |
| `zazam` | DJ Kasih Tau Mama, Elart Remix | `7DWGyMbNoGw` | 41,0 dtk | 41,35 dtk | 117,45 |
| `nath` | Body Pata Pata (Thailand Edit), Copacabana | `k7Nns3-L-9I` | 30,3 dtk | 30,65 dtk | 130 |
| `jejes` | Ai Đưa Em Về (Cukak Remix), TIA & Lê Thiện Hiếu | `9s4u7Jg3WCw` | 24,1 dtk | 24,43 dtk | 128 |
| `dugong` | Genderang UI | `2NvinfnNd1c` | 3,5 dtk | 3,57 dtk | 120 |

Kenapa mulai di situ:

- `zazam`: bass kembali di 41,35 dtk setelah bagian tenang dari 23 sampai 41 dtk.
- `nath`: bass masuk di 30,65 dtk setelah jeda empat ketukan, dan bagian itu habis di 58,3 dtk. Acaranya selesai di 58,0 dtk. Video referensinya memakai potongan lagu yang sama persis.
- `jejes`: potongan yang dipakai di [TikTok referensinya](https://www.tiktok.com/@sam.thai13/video/7666989381869112596). Bass masuk di 31,9 dtk, tepat saat jogetnya berganti. Bagian yang paling sering diputar ulang (30 sampai 35 dtk) ikut terdengar.

Mencari lagu Jejes: label suara di TikTok hanya “오리지널 사운드 - dd0ra.e”. Judulnya ketemu lewat sidik audio, lalu dipastikan dengan mencocokkan rekaman TikTok ke audio YouTube. Keduanya sama di detik 24,06 pada kecepatan 1,00. Video cadangan dengan rekaman yang sama: `wBHbQtuLlj0` (kanal Cukak).

- Tempo tiga lagu baru dihitung dari pengulangan hentakan sepanjang 4 sampai 48 ketukan, ketelitiannya sekitar 0,01. Genderang UI dimainkan orang, jadi temponya bergeser sedikit; 120 adalah rata-ratanya.
- Awal reff diambil dari lonjakan energi, dibantu waktu lirik dan grafik “paling sering diputar ulang” kalau ada.
- “Genderang UI dengan Lirik” dari FORMAKARA (`7NQuDS4X8a4`) menolak disematkan (error 150), jadi tidak dipakai.

## 5. Layar selesai, 28 detik

| Waktu | Lagu | Maskot |
| --- | --- | --- |
| 0 | Bunyi `finish`, lagu diminta | Ancang-ancang |
| 0,3 dtk | Lagu penuh | Joget |
| 1,2 dtk | Kalau YouTube belum berbunyi, nada buatan sendiri masuk | Joget |
| 25,5 dtk | Memudar | Joget |
| 28 dtk | Diam | Santai |

- Lagunya tampil di kartu “Sedang diputar”: video, judul, nama tokoh, artis, tautan karaoke, lalu tombol jeda dan bisu 48 px. Kalau yang terdengar nada cadangan, kartunya tertulis “Lagu kemenangan”.
- Videonya 240×200 px di samping teks mulai lebar 640 px, dan 338×200 px di bawah teks pada layar 390 px. Batas YouTube 200×200 px selalu terpenuhi, dan tidak ada yang menutupi atau memotong videonya.
- Joget dimulai dari status `PLAYING`. Setelah itu jam pemutar dibaca tiap detik, dan joget digeser kalau selisihnya lebih dari 45 ms. Nada cadangan juga mulai di ketukan 0.
- Maskot tidak bicara sendiri di layar selesai. Kalimatnya hanya dibacakan kalau maskotnya diketuk.
- Lagu yang baru siap belakangan tetap main penuh, jadi panjangnya 27 sampai 28 detik.
- Pemutarnya satu untuk seluruh aplikasi, di `components/victory/SoundHost.tsx`, dan dipasang setelah sentuhan pertama. Halaman depan tidak pernah menghubungi YouTube.
- Nada cadangan tiap tokoh ditulis untuk aplikasi ini. Temponya sama dengan lagunya, melodinya tidak.

## 6. Suara rekaman

Kalimat Inggris dan semua kalimat Indonesia kelima tokoh sudah direkam lebih dulu dengan suara neural Microsoft lewat `edge-tts`, lalu disimpan di repo.

| Folder | Isi | Suara | Berkas |
| --- | --- | --- | ---: |
| `public/audio/en-us/` | Kalimat dan kata kursus Inggris | Jenny, Guy | 458 |
| `public/audio/en-gb/` | Sama, aksen Inggris | Sonia, Ryan | 458 |
| `public/audio/mascot/` | Kalimat lima tokoh | Gadis (Nath, Jejes, Dugong), Ardi (Vanvan, Zazam) | 190 |

Totalnya 1.106 berkas, 5,25 MB. Nath, Jejes, dan Dugong memakai suara cewek; Vanvan dan Zazam memakai suara cowok.

- Format: MP3 32 kbps mono, 24 kHz, target -16 LUFS, hening di awal dan akhir dipotong.
- Nama berkas adalah hash isinya. Teks yang berubah mendapat nama baru, jadi cache lama tidak pernah salah.
- `manifest.json` memetakan teks ke berkas. Kunci kata tunggal ditulis kecil tanpa tanda baca.

Membuat ulang setelah kalimat berubah, dari root repo, dengan Python yang punya `edge-tts` dan `ffmpeg` di PATH:

```bash
python3 scripts/generate-tts.py
```

Yang direkam hanya yang belum ada. Skrip lalu memeriksa semua berkas (di atas 1 KB, di atas 0,25 detik, tidak bisu) dan berhenti dengan galat kalau ada yang cacat.

Saat diputar:

1. `speakText` mencari teksnya di manifest. Manifest diambil setelah pengguna masuk ke aplikasi, bukan di halaman depan.
2. Berkasnya diunduh saat pertama diputar dan disimpan di Cache Storage `englishapp-audio-v1`.
3. Tombol pelan memakai berkas yang sama dengan `playbackRate` 0,72 dan `preservesPitch`.
4. Volume suaranya dibaca `AnalyserNode`, dan bukaan rahang maskot mengikutinya.
5. Teks di luar manifest dibacakan suara bawaan perangkat. Ini berlaku untuk 15 bahasa lain, kata dari DugonginAja, dan kalimat yang diketik sendiri.

## 7. Yang tidak bisa dijamin

- YouTube bisa menayangkan iklan dulu. Kalau begitu, atau kalau internetnya lambat, nada cadangan yang terdengar.
- Safari di iPhone sering menolak lagu di pemutar sematan. Lagu dan rekaman belum diuji di ponsel fisik.
- Pemilik video bisa melarang penyematan kapan saja. Video yang menolak tidak diminta lagi sampai halaman dimuat ulang.
- `edge-tts` memakai layanan Read Aloud di Edge tanpa perjanjian resmi. Berkas yang sudah ada tetap jalan, tetapi layanannya bisa berhenti kapan saja. Izin pemakaian suaranya perlu diperiksa sebelum aplikasi dijual.
- Hanya ada dua suara Indonesia untuk lima tokoh. Bedanya tempo dan geseran nada paling jauh 20 Hz.
