# DugonginAja & DugonginBahasa

Dua aplikasi web untuk belajar bahasa lewat lagu. DugonginAja memutar karaoke dan menulis cara baca lirik asing dengan ejaan Indonesia, misalnya `지금 뭐 해요?` menjadi `jigeum mwo heyo`. DugonginBahasa mengambil kata dari lagu itu dan menjadikannya pelajaran lima menit.

- Karaoke: https://dugonginaja.vercel.app
- Belajar: https://dugongin-inggris.vercel.app

## Yang bisa dicoba

- **Belajar dari lagu.** Tiga lagu: Blueming (IU), Lemon (Kenshi Yonezu), dan Yellow (Coldplay). Kenali enam kata, dengarkan tanpa teks, tangkap katanya saat lagu diputar, lalu susun kalimat, isi rumpang, dan ucapkan.
- **Ulangan kata.** Kata yang salah muncul lagi hari itu juga, lalu setelah 1, 3, 7, 14, dan 30 hari. Cara bacanya disembunyikan dan bisa diintip.
- **Karaoke dengan cara baca.** Cari lagu, ikuti liriknya, ketuk kata untuk melatihnya. Ada mode plesetan yang menulis bunyi lirik dengan kata dari bahasa lain.
- **Pelajaran harian.** Enam belas bahasa, soal dengar, arti, susun kata, dan bicara, ditemani lima karakter. Aplikasinya bisa dipakai dalam bahasa Indonesia, Inggris, Jepang, dan Korea.

Semua progres disimpan di perangkat dan bisa diunduh sebagai cadangan. Belum ada akun atau sinkronisasi.

## Demo tiga menit

Buka DugonginBahasa di ponsel, suara menyala. Pakai jendela penyamaran supaya mulai dari nol.

| Waktu | Yang dilakukan | Yang ditunjukkan |
| --- | --- | --- |
| 0:00 | Buka `/`, gulir ke “Belajar dari lagu”, ketuk **Blueming** | Masuk pelajaran dengan satu ketukan, tanpa daftar |
| 0:15 | Dengarkan `글자`, baca `geulja`, ketuk **Lanjut** sekali, lalu **Lewati** | Audio, cara baca, dan contoh kalimat |
| 0:35 | Jawab tiga soal dengar | Teksnya baru muncul setelah dijawab |
| 1:00 | Di “Tangkap katanya”, ketuk `글자` saat terdengar di detik ke-9, lalu `마음` di detik ke-11 | Videonya terlihat penuh, dan tombol **Lanjut ke kuis** selalu aktif |
| 1:20 | Kerjakan empat soal, salahkan satu dengan sengaja | Susun kata dan isi rumpang |
| 1:55 | Ucapkan kalimatnya, atau pilih **Tidak bisa berbicara sekarang** | Soal yang tadi salah kembali sebelum pelajaran selesai |
| 2:10 | Berhenti sebentar di layar selesai | XP datang dari soal, dan kata yang salah masuk ulangan |
| 2:15 | Ketuk **Nyanyikan di DugonginAja**, lalu putar lagunya | Lagu yang sama langsung terbuka dengan lirik dan cara baca |
| 2:40 | Nyalakan **Arti**, lalu ketuk satu kata di baris yang sedang dinyanyikan | Arti per baris dan latihan untuk kata itu |
| 2:55 | Tunjukkan tombol **Belajar** | Jalan kembali ke pelajaran lagu ini |

Sebelum tampil, buka lagunya di DugonginAja dan nyalakan **Arti** sekali, karena terjemahan pertama butuh beberapa detik. Mesin baca dan halamannya juga jadi tersimpan di perangkat. Video dan pencarian lirik tetap butuh internet.

## Isi repo

```
apps/dugonginaja          Karaoke, cara baca teks, dan teleprompter (port 3000)
apps/english-app          DugonginBahasa: pelajaran, lagu, ulangan, dan liga (port 3001)
packages/phonetic-engine  Mesin baca, tanpa React dan tanpa Next.js
packages/bridge           Tautan antar-aplikasi dan daftar lagu yang punya pelajaran
packages/mascot           Karakter, gerak, dan sinkron bibir
ml-training               Pelatihan dan evaluasi model
scripts, tests            Aset, rekaman suara, dan pemeriksaan
```

Kedua aplikasi memakai Next.js 15, React 19, Tailwind CSS 4, dan TypeScript.

## Cara baca dihitung di perangkat

Teks lirik diproses di Web Worker, jadi lagu tetap berjalan mulus selama cara bacanya dibuat.

1. Bahasa dikenali per kata. Nama orang dan merek dibiarkan utuh.
2. Bahasa Inggris, Prancis, Jerman, Spanyol, dan Italia diubah menjadi bunyi oleh eSpeak NG dalam WebAssembly. Model 1D-CNN residual INT8 lalu menuliskan bunyi itu dengan ejaan Indonesia. Model ini berjalan di `mini-ort.ts`, runtime TypeScript kecil, sehingga browser tidak perlu mengunduh ONNX Runtime.
3. Bahasa lain memakai aturan yang ditulis di repo ini. Kanji Jepang dibaca lebih dulu oleh Kuromoji.

| Ukuran | Hasil |
| --- | --- |
| Model utama | 327.799 parameter, 354.734 byte (255,3 KB dengan Brotli) |
| 216 kata yang tidak dipakai melatih | 205 benar (94,9%) |
| 136 baris lirik dalam 16 bahasa | 125 benar (91,9%) |
| Lagu 50 baris, sekitar 300 kata | Rata-rata 0,24 detik di laptop |

Cara mengukurnya ada di [`docs/ML_OPTIMIZATION_V2_REPORT.md`](./docs/ML_OPTIMIZATION_V2_REPORT.md), dan perubahan modelnya dari awal ada di [`docs/AI_EVOLUTION.md`](./docs/AI_EVOLUTION.md).

## Yang memakai server

Route handler Next.js mencari lirik dan video, serta menerjemahkan arti lirik. `/api/translate` memakai Gemini kalau `GEMINI_API_KEY` diisi, dan layanan gratis kalau kosong. Setiap alamat IP mendapat 30 permintaan per menit dan 300 per jam, sedangkan lirik yang sudah pernah diterjemahkan tidak dihitung.

Hitungan itu disimpan di memori tiap server, jadi batasnya longgar kalau Vercel menjalankan beberapa server sekaligus. Pasang juga batas biaya di akun Google pemilik kuncinya.

## Menjalankan

```bash
npm install
npm run dev           # DugonginAja, http://localhost:3000
npm run dev:english   # DugonginBahasa, http://localhost:3001
```

Semua variabel di [`.env.example`](./.env.example) opsional. Salin yang diperlukan ke `.env.local` di folder aplikasinya.

```bash
npm run typecheck
npm test
npm run verify:all
npm run build && npm run build:english
```

Untuk Vercel, buat dua proyek dari repo ini dengan Root Directory `apps/dugonginaja` dan `apps/english-app`.

Rekaman suara dibuat dengan `python3 scripts/generate-tts.py`, dan hanya kalimat baru yang direkam. Model dilatih dengan `ml-training/train_v21_hybrid.py`. Pelatihannya butuh korpus dan model guru yang tidak disimpan di repo, dan daftarnya ada di awal berkas itu.

## Lisensi

Kode di repo ini memakai [GPL-3.0](./LICENSE), mengikuti eSpeak NG yang ikut dikirim ke browser. Komponen lain dan hal yang tidak tercakup, termasuk karakter dan rekaman suara, ada di [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).
