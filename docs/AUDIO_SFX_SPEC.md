# Bunyi dan lagu kemenangan

Berlaku untuk DugonginBahasa (`apps/english-app`). Kodenya di `src/lib/sound-engine.ts` dan `src/lib/victory-music.ts`, tesnya di `tests/sound.test.mjs`.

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

Semua dibuat saat itu juga dengan Web Audio. Tidak ada file suara, jadi 0 KB dan tetap jalan tanpa internet. Bunyi CC0 dari luar tidak dipakai.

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
- Saat maskot bicara, efek dan lagu turun ke 22%, lalu kembali.
- Bunyi ketukan dipasang di satu tempat, `SoundHost`. Atribut `data-sound` mengganti bunyinya, dan `none` mematikannya.

## 4. Lima lagu

Dicek lewat IFrame API di `localhost` dengan `youtube-nocookie.com`. Kelimanya diputar sampai status `PLAYING`.

| Tokoh | Lagu | Video | Mulai | Tempo |
| --- | --- | --- | ---: | ---: |
| `vanvan` | Anak Kampung (Thailand Edit), Bulan Triana, prod. 0landrys | `putCWm1pff4` | 16,9 dtk | 134,75 |
| `zazam` | Kasih Tau Mama, Rombongan Bodonk Koplo | `E7hC5hWAL90` | 40,0 dtk | 119 |
| `nath` | Konco Mesra, Nella Kharisma | `7j3xw0ytlcY` | 46,5 dtk | 134,75 |
| `jejes` | Ngga Dulu, Akbar Chalay, Ciloqciliq, Zynakal | `uX7sposDAzc` | 30,9 dtk | 125 |
| `dugong` | Genderang UI | `2NvinfnNd1c` | 3,5 dtk | 120 |

- Tempo dihitung dari pola hentakan selama 18 sampai 40 detik di halaman YouTube. Genderang UI dimainkan orang, jadi temponya bergeser sedikit; 120 adalah rata-ratanya.
- Awal reff diambil dari lonjakan energi, dibantu waktu lirik dan grafik “paling sering diputar ulang” kalau ada.
- “Genderang UI dengan Lirik” dari FORMAKARA (`7NQuDS4X8a4`) menolak disematkan (error 150), jadi tidak dipakai.

## 5. Urutan sepuluh detik

| Waktu | Lagu | Maskot |
| --- | --- | --- |
| 0 | Bunyi `finish`, lagu diminta | Ancang-ancang |
| 0,3 dtk | Lagu 100% | Joget |
| 1,2 dtk | Kalau YouTube belum berbunyi, nada buatan sendiri masuk | Joget |
| 5,0 dtk | Turun ke 22% | Bicara satu kalimat sambil berayun |
| 7,5 dtk | Naik ke 60%, lalu memudar | Joget |
| 10,5 dtk | Diam | Santai |

- Pemutar YouTube berukuran 1×1 px dan dipasang setelah sentuhan pertama, saat pelajaran dimulai atau tokoh dipilih. Halaman depan tidak pernah menghubungi YouTube.
- `seekTo` dan `playVideo` dipanggil di dalam ketukan LANJUT terakhir.
- Nada cadangan tiap tokoh ditulis untuk aplikasi ini. Temponya sama dengan lagunya, melodinya tidak.

## 6. Yang tidak bisa dijamin

- YouTube bisa menayangkan iklan dulu. Kalau begitu, atau kalau internetnya lambat, nada cadangan yang terdengar.
- Safari di iPhone sering menolak lagu di pemutar sematan. Belum diuji di ponsel fisik.
- Pemilik video bisa melarang penyematan kapan saja. Video yang menolak tidak diminta lagi sampai halaman dimuat ulang.
- Aturan YouTube meminta pemutar yang terlihat dan berukuran minimal 200×200 px. Pemutar 1×1 px tidak memenuhinya, jadi ini perlu diputuskan sebelum aplikasi dipromosikan luas. Dengan “Lagu kemenangan” dimatikan, tidak ada yang diminta dari YouTube.
