# Buku suara karakter

Acuan untuk semua kalimat yang diucapkan maskot di DugonginBahasa dan DugonginAja. Kalimatnya ada di `src/dialogue.ts` dan diuji di `tests/voice.test.mjs`.

## 1. Siapa mereka

| Tokoh | Nama asli | Sifat | Cara bicara | Yang tidak pernah ia lakukan |
| --- | --- | --- | --- | --- |
| `nath` | Vinie, perempuan | Hangat, cepat ikut senang, semua hal jadi lagu | Kalimat ceria, banyak “yuk” dan “dong” | Mengejek, bicara dingin |
| `jejes` | Jessica, perempuan | Tajam, fokus, peduli lewat tindakan | Pendek. Titik. Pujiannya sedikit, jadi berarti | Basa-basi, memarahi |
| `vanvan` | Evans, laki-laki | Santai, humor kering, menertawakan diri sendiri | Datar, leluconnya di akhir kalimat | Menggurui, menertawakan pelajar |
| `zazam` | Azzam, laki-laki | Tenang, melihat hal kecil | Sering bertanya atau menunjuk satu detail | Kata motivasi, nasihat umum |
| `dugong` | Dugong | Polos, riang, dunianya laut | Seruan pendek, perbandingan dengan laut | Sinis, pintar-pintaran |

Ujian cepat: tutup nama tokohnya. Kalau kalimat itu cocok diucapkan siapa saja, tulis ulang.

## 2. Aturan kalimat

- Paling banyak dua kalimat pendek dan 60 huruf. Untuk `correct`, `wrong`, dan `streak` paling banyak 42 huruf, karena tampil sebagai judul di bilah bawah.
- Pakai “aku” dan “kamu”.
- Partikel (dong, sih, kok, lho, deh, ya, yuk) paling banyak satu per kalimat. Partikel membawa rasa, bukan arti, jadi dua sekaligus terdengar dibuat-buat.
- Jawaban salah: sebut apa yang bisa dilakukan atau temani. Jangan menyalahkan, jangan juga memuji.
- Kalimat harus benar untuk keadaannya. `rank_up_or_safe` cocok untuk naik maupun bertahan.
- `{bahasa}` hanya ada di `karaoke_invite` dan diganti nama bahasa yang sedang dipelajari.

## 3. Kata yang dilarang

| Jenis | Contoh |
| --- | --- |
| Kaku | Anda, silakan, mohon, pengguna, sesi, fitur |
| Terjemahan mentah | “Kerja bagus!”, “Kamu berada di jalur yang benar”, “Teruskan kerja kerasmu” |
| Motivator | luar biasa, pantang menyerah, versi terbaik, setiap langkah, raih mimpi |
| Gaul yang cepat basi | gaskeun, bestie, slay, gokil, mantul, jujurly |
| Istilah teknis | engine, fonem, leaderboard, progress, update, AI |
| Tanda | emoji, tanda pisah panjang, tanda seru ganda |

## 4. Sembilan momen

| Konteks | Kapan muncul |
| --- | --- |
| `tap_idle` | Maskot diketuk, setelah kata pilihan dari bahasa yang dipelajari |
| `greeting` | Halaman dibuka, sekali per kunjungan per halaman, dan ketukan kedua di DugonginAja |
| `correct` | Judul bilah bawah saat jawaban benar |
| `wrong` | Judul bilah bawah saat jawaban salah, diikuti jawabannya |
| `streak` | Pengganti `correct` mulai tiga benar beruntun |
| `lesson_complete` | Layar pelajaran selesai |
| `rank_up_or_safe` | Pengganti `lesson_complete` saat zona liga naik |
| `triumph` | Peti emas, naik liga, dan komitmen tercapai |
| `karaoke_invite` | Balon dengan tautan DugonginAja, dan ketukan penyanyi di DugonginAja |
| `loading_tip` | Layar muat dan celetukan saat halaman didiamkan |

Satu contoh per tokoh:

| Tokoh | Contoh |
| --- | --- |
| `nath` | Reff semalam masih nyangkut di kepalaku. |
| `jejes` | Peringkat aman kalau besok kamu datang. |
| `vanvan` | Selesai. Aku bahkan belum duduk. |
| `zazam` | Coba dengarkan sekali tanpa membaca. |
| `dugong` | Blub. Itu artinya halo. |

## 5. Suara

### 5.1 Rekaman

Semua kalimat Indonesia di buku ini, dan semua kalimat kursus Inggris, sudah direkam dengan suara neural. Cara membuatnya ada di bagian 6 `docs/AUDIO_SFX_SPEC.md`.

| Tokoh | Indonesia | Inggris US | Inggris UK | Tempo | Nada |
| --- | --- | --- | --- | ---: | ---: |
| `nath` | Gadis | Jenny | Sonia | +5% | +8 Hz |
| `jejes` | Gadis | Jenny | Sonia | +4% | -4 Hz |
| `vanvan` | Ardi | Guy | Ryan | 0 | 0 |
| `zazam` | Ardi | Guy | Ryan | -8% | -6 Hz |
| `dugong` | Gadis | Jenny | Sonia | +10% | +20 Hz |

Tempo dan nada hanya berlaku untuk rekaman Indonesia. Kalimat yang berubah harus direkam ulang; tes gagal kalau ada yang tertinggal.

### 5.2 Suara perangkat

Dipakai untuk bahasa lain dan teks yang tidak direkam.

| Tokoh | Suara | Nada | Tempo |
| --- | --- | ---: | ---: |
| `nath` | perempuan pertama | 1,08 | 1,00 |
| `jejes` | perempuan kedua | 1,00 | 1,02 |
| `vanvan` | laki-laki pertama | 0,94 | 0,97 |
| `zazam` | laki-laki kedua | 0,87 | 0,92 |
| `dugong` | perempuan ketiga | 1,14 | 0,98 |

Tombol pelan mengalikan tempo dengan 0,65. Gerak mulut memakai tempo yang sama.

Urutan pemilihan (`apps/english-app/src/lib/character-voice.ts`):

1. Suara dengan jenis kelamin yang cocok di wilayah yang diajarkan, misalnya en-GB.
2. Suara yang cocok dari wilayah lain untuk bahasa yang sama.
3. Suara apa pun untuk bahasa itu. Kalau jenis kelaminnya berbeda, nada digeser lebih jauh (0,66 sampai 1,42) supaya kelima tokoh tetap bisa dibedakan.

Suara lelucon Apple (Bahh, Zarvox, dan sejenisnya) tidak pernah dipakai.

## 6. Yang tidak bisa dijamin

- Browser tidak memberi tahu jenis kelamin suara, jadi kami membacanya dari nama. Suara dengan nama yang belum dikenal masuk langkah 3.
- Suara natural di Edge mengabaikan pengaturan nada. Di sana tokoh hanya berbeda lewat suara dan tempo.
- Chrome di Android sering menamai suara dengan kode wilayah, jadi jenis kelaminnya tidak diketahui.
- Suara Google di Chrome desktop tidak melaporkan awal kata. Mulut mengikuti tempo perkiraan.
- Kalimat bahasa asing di sini belum diperiksa penutur asli.

## 7. Sumber

- [Giving our characters voices](https://blog.duolingo.com/character-voices): suara dipilih dari sifat tokoh, dan sifat bisa bergeser antarbahasa. Dari sini aturan satu sifat utama per tokoh.
- [Building character](https://blog.duolingo.com/building-character/): tokoh manusia biasa dengan satu keanehan, bentuknya satu keluarga.
- [Colloquial Jakartan Indonesian, Sneddon 2006](https://core.ac.uk/download/160609532.pdf): daftar partikel percakapan. Kami membaca ringkasan dan daftar isinya, bukan bab lengkapnya.
- [Deh dan dong, jurnal Ranah](https://ojs.badanbahasa.kemdikbud.go.id/jurnal/index.php/jurnal_ranah/article/download/1411/1193): “dong” bisa menegaskan pertanyaan, “deh” tidak. Dibaca lewat ringkasan pencarian.
- [Readium Speech](https://github.com/readium/speech) (BSD-3-Clause): nama dan jenis kelamin suara per bahasa, serta [catatan perilaku tiap browser](https://readium.org/speech/docs/WebSpeech.html) per April 2024.

Halaman pedoman suara merek Duolingo tidak bisa dibuka saat riset (dialihkan), jadi tidak dipakai sebagai sumber.
