# Spec koreografi landing English App

Tanggal: 2026-12-22. File: `apps/english-app/src/components/LandingView.tsx` dan `LandingPhoneStage.tsx`. Kepribadian maskot: `MOTION_SPEC_V1_3.md`.

## 1. Audit

| Sekarang | Referensi | Keputusan |
|---|---|---|
| Ponsel rebah (`rotateX 48`, `rotateZ −28`), layar berisi maskot kecil dan dua pil kosong | Duolingo: slab ponsel tebal, layar jelas, karakter keluar dari sana | Ponsel tetap tegak dengan kemiringan kecil. Layar menampilkan latihan yang benar-benar ada di aplikasi. |
| 4 maskot `happy` pada saat yang sama, diam bersama di 3,2 s | Tiap karakter punya reaksi sendiri | 5 maskot, masuk bertahap, bereaksi ke isi layar secara bergantian |
| Token koin/bintang/kilau di sekitar ponsel | Koin menempel pada momen dapat hadiah | Hilang. XP muncul di dalam layar saat jawaban benar. |
| "Ketuk panggung untuk putar ulang animasi" | Tidak ada instruksi animasi | Hilang. Loop berjalan sendiri, maskot bisa diketuk. |
| Strip fitur dengan ikon garis tipis dan dua chevron | Strip bahasa dengan bendera penuh warna | Tabel aksen (water, schedule, dance), tiga fitur berikon flat, dan panel karaoke |
| Logo gelembung chat generik | Duo sebagai logo | Kepala dugong |

Sumber: `referensiduo/` (frame ponsel tegak dan frame ledakan karakter), `duolingo.mp4`, [Duolingo: Building character](https://blog.duolingo.com/building-character/), [Apple: Behind the Design](https://developer.apple.com/news/?id=jhkvppla), [NN/g: Animation duration](https://www.nngroup.com/articles/animation-duration/), [ScreensDesign: Finch](https://screensdesign.com/showcase/finch-self-care-pet).

## 2. Panggung

| | Desktop ≥ 1024 | Tablet 640–1023 | Mobile < 640 |
|---|---|---|---|
| Kotak panggung | 520 × 540 | 520 × 540 | lebar layar − 32, tinggi 420 |
| Ponsel | 224 × 448 | 224 × 448 | 168 × 336 |
| Kemiringan dasar | `rotateY −13`, `rotateX 5`, `rotateZ 1,5` | sama | `rotateY −7`, `rotateX 3` |
| Pointer | ±5° dengan pegas 150/20 | tidak | tidak |
| Scroll | `rotateX` 5 → 14 selama hero keluar | sama | tidak |

Tinggi panggung tetap, jadi tidak ada layout shift. Tebal ponsel dibuat dari bayangan padat, bukan blur. Di mobile isi layar dikecilkan dengan `zoom: 0.75`, bukan `scale`, supaya teksnya tetap tajam.

Posisi (pusat, persen dari kotak panggung) dan ukuran:

| Maskot | Desktop (x, y) | px | Mobile (x, y) | px | Masuk | Pegas |
|---|---|---|---|---|---|---|
| `dugong` | 15%, 75% | 188 | 16%, 70% | 124 | 160 ms | 130/15 |
| `nath` | 14%, 21% | 150 | 12%, 17% | 99 | 300 ms | 260/14 |
| `vanvan` | 87%, 48% | 152 | 88%, 46% | 100 | 380 ms | 240/16 |
| `jejes` | 84%, 81% | 146 | 85%, 80% | 96 | 520 ms | 210/28 |
| `zazam` | 87%, 17% | 140 | 88%, 14% | 92 | 700 ms | 120/20 |

Ukuran mobile = desktop × 0,66. Figur manusia sempit di dalam kotak persegi, jadi yang terlihat sekitar sepertiga lebar kotaknya.

Urutan dan pegas mengikuti sifat: `nath` memantul, `jejes` mendarat tanpa overshoot, `zazam` datang terakhir.

## 3. Demo di layar

Tiga latihan dari kurikulum Unit 1, memakai token warna aplikasi. Teks bukan karangan: kalimat dan artinya diambil dari `data/curriculum.ts`.

| Adegan | Isi | Aksi |
|---|---|---|
| `order` | "Senang akhirnya bisa ketemu kamu." | 5 ubin mengisi baris satu per satu |
| `meaning` | "Could I get a glass of water?" | jawaban pertama dipilih |
| `speak` | "How are you doing today?" + cara baca | tombol mikrofon ditekan, gelombang suara |

```text
prompt 900 ms → act (n × 380 ms) → press 260 ms → correct 1900 ms → leave 260 ms → adegan berikutnya
```

- `press`: tombol turun 4 px dan bibirnya hilang, sama dengan `.tactile-primary`.
- `correct`: panel hijau naik (`y 100% → 0`), centang pop, bar progres maju sepertiga (`translateX`, supaya ujungnya tetap bulat) dengan kilau yang lewat satu kali.
- `leave`: kartu geser `x −16` dan memudar, kartu baru masuk dari `x 16`.
- Bar penuh setelah adegan ketiga, lalu kembali ke 0 saat adegan pertama dimulai lagi.
- Timer berhenti saat panggung keluar dari viewport atau tab tersembunyi.
- Layar `aria-hidden`. Panggung punya satu label teks yang menjelaskan isinya.

Reduced motion: adegan `order` dalam keadaan selesai, tanpa timer.

## 4. Reaksi maskot

| Fase | `dugong` | `nath` | `jejes` | `vanvan` | `zazam` |
|---|---|---|---|---|---|
| `prompt` | idle | idle | idle | idle | idle |
| `act` | idle | `listening` saat `speak` | idle | idle | `thinking` |
| `correct` `order` | `happy` | idle | `happy` | idle | idle |
| `correct` `meaning` | idle | idle | idle | `happy` | `happy` |
| `correct` `speak` | `happy` | `happy` | idle | idle | idle |

Paling banyak dua maskot bersorak sekaligus, dan `reactMs` membuat keduanya tidak melompat pada frame yang sama.

Tatapan: default ke tengah layar ponsel. Saat CTA di-hover atau fokus, kelimanya melirik ke CTA. Nilai `lookX/lookY` hanya berubah pada kejadian itu, tidak per gerakan pointer.

## 5. Balon

- Satu balon dalam satu waktu. Pertama muncul 2,6 s setelah panggung terbuka, lalu berganti pembicara tiap 8,2 s. Lama tampil mengikuti panjang teks: 3 s + 38 ms per huruf, ditambah 1,2 s bila ada tautan karaoke.
- Urutan otomatis desktop: `dugong`, `nath`, `vanvan`, `jejes`, `zazam`. Mobile: tanpa `vanvan`, karena balonnya akan menutup layar ponsel. Ia tetap menjawab saat diketuk.
- Setelah dua putaran, balon otomatis berhenti. Ketukan selalu dijawab.
- Balon berada di lapisan `fixed`, dijepit 8 px dari tepi viewport, dan ekornya tetap menunjuk ke pembicara. Sisi dipilih dari empat kandidat: yang paling sedikit menutup area bertanda `data-bubble-avoid`.
- Baris `nath` mengajak nyanyi dan menaut ke DugonginAja.
- Balon ditutup dengan tombol, Escape, atau otomatis. Waktu berhenti saat di-hover atau fokus.

## 6. Mikro-animasi landing

| Elemen | Gerak | Durasi |
|---|---|---|
| CTA utama | turun 4 px saat ditekan; kilau lewat sekali 1,2 s setelah masuk | 110 ms; 700 ms |
| Teks hero | `opacity` + `y 14` | 320 ms, jeda 80 ms |
| Kartu fitur | reveal sekali saat masuk viewport, `y 16`, jeda 60 ms | 320 ms |
| Ikon fitur | hover: `rotate −6`, `scale 1,08`, hanya `(hover: hover)` | pegas 300/18 |
| Ganti tema | ikon silang-pudar; `dugong` memberi komentar | 160 ms |

Aturan:

1. Hanya `transform` dan `opacity`. Tidak ada `transition-all`, tidak ada `ease-linear`.
2. Tidak ada perubahan ukuran atau posisi dokumen setelah render pertama.
3. Status yang bergantung pada media query dibaca setelah mount (mencegah React #418).
4. Target sentuh ≥ 44 px, `overflow-x: clip`, tidak ada maskot keluar dari layar di 390 px.
5. Balon tidak boleh menutup CTA.
