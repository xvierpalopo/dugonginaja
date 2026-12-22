# DugonginAja

DugonginAja mengubah lirik, kutipan, atau paragraf bahasa asing menjadi panduan cara baca santai dalam ejaan bahasa Indonesia alami langsung di peramban — tanpa LLM, tanpa server backend berbayar, dan tanpa kunci API.

Aplikasi saudaranya, **DugonginBahasa** (`apps/english-app`), berisi latihan pendek untuk 16 bahasa. Mengetuk kata di karaoke bisa langsung membuka latihannya di sana. Isinya:

- Pelajaran dengar, arti, susun kata, dan bicara, dengan liga mingguan dan tiga misi harian.
- Lima teman belajar yang bicara, bereaksi, dan joget dengan lagunya sendiri saat pelajaran selesai.
- Target harian 1 sampai 4 pelajaran, dan komitmen streak 7, 14, 30, atau 50 hari.
- Semua progres disimpan di perangkat, dengan cadangan yang bisa diunduh.

## Fitur Utama

- **Gaya Baca Alami (`Santai` & `Rapi`):** Menghasilkan ejaan baca santai 26 huruf Latin tanpa tanda hubung, tanpa kapitalisasi suku kata, dan tanpa simbol teknis IPA, dengan penyambungan wicara kasual (`want to -> wona`, `going to -> gona`, `give me -> gimi`, liaison Prancis) di mode `Santai` serta pemisahan kata rapi di mode `Rapi`.
- **Kamus Kustom Klik-untuk-Ubah:** Klik kata mana saja di hasil bacaan (di `Teks` maupun `Karaoke`) untuk menyesuaikan ejaannya, tersimpan otomatis di peramban (`localStorage`) dan berlaku lintas mode dengan opsi reset maupun ekspor JSON.
- **Deteksi Otomatis & Bahasa Campuran:** Mengenali teks campuran (seperti Korea + Inggris pada lirik K-Pop, Jepang + Inggris, atau Indonesia + Prancis/Inggris) secara lokal di Web Worker tanpa membekukan UI. Kata bahasa Indonesia diteruskan apa adanya sementara kata asing langsung diterjemahkan ke cara baca Indonesia.
- **Pelindung Nama & Merek (2-Lapis):** Menjaga nama orang, artis, tempat, merek, dan objek nyata (`Budi`, `Jakarta`, `Twice`, `Spotify`, `iPhone`, `YouTube`) tetap utuh menggunakan kamus kurasi + klasifikator NER ONNX lokal (`public/models/entity_ner.onnx`), dilengkapi tombol `Pertahankan Nama`.
- **3 Mode Kerja & Utilitas Berbagi:**
  - **Teks:** Editor dua panel terpadu (`Teks Asli` dan `Cara Baca`) dengan sorotan kata dua arah, audio pelafalan (`0.7x` / `1x`), salin cepat, `Buat Kartu` (ekspor PNG Story 9:16 & Square 1:1 di Canvas), dan `Layar Penuh`.
  - **Teleprompter:** Tampilan panggung penuh dengan zona baca aktif di tengah, pengguliran halus `requestAnimationFrame`, kontrol kecepatan/ukuran huruf, jeda napas (`/` dan `//`), teks referensi asli, dan mode cermin (`scaleX(-1)`).
  - **Karaoke:** Pencarian lirik gratis lewat proksi IPv4 `/api/lyrics/search` ke LRCLIB (dengan fallback otomatis ke `/api/lyrics/fallback` via `lyrics.ovh`), ekstraktor metadata YouTube oEmbed (`/api/youtube/meta`), indikator jeda intro/interlude (`• • •`), unduh `.SRT`/`.LRC` (Dugong atau Bilingual dengan Sync Offset), `Buat Kartu`, serta 3 sumber sinkronisasi (`Timer Mandiri`, `Audio Lokal`, dan `YouTube IFrame Mini-Player`).
- **Riwayat & PWA Offline:** Menyimpan otomatis 8 teks/lagu terakhir (termasuk tautan YouTube & Sync Offset) lewat panel `Riwayat`, serta mendukung instalasi offline PWA (`/manifest.json`, `/sw.js`) dan header cache aset statis jangka panjang di `next.config.ts`.

## Arsitektur 100% Lokal

1. **Tahap 1 (G2P & Entity NER di Peramban):**
   - Segmentasi otomatis per skrip (`ko` Hangul Jamo + aturan fonologi Korea, `ja` Kuromoji + kana-to-IPA, serta bahasa Latin via `@echogarden/espeak-ng-emscripten` WASM) serta deteksi entitas lokal (`public/models/entity_ner.onnx`).
2. **Tahap 2 (Model Saraf BiGRU + 1D-CNN PyTorch -> ONNX):**
   - `PhonologicalSequenceNet` (`ml-training/train_and_export.py`) yang dilatih pada leksikon `cmudict` + `wordfreq` memetakan jendela konteks 5 fonem berfitur artikulatori menjadi token ejaan Indonesia kasual lewat `public/models/ipa_to_indo.onnx` di `onnxruntime-web`.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`. Untuk DugonginBahasa, jalankan `npm run dev:english` lalu buka `http://localhost:3001`. Tesnya `npm test`.

Untuk build produksi lokal:

```bash
npm run typecheck
npm run build
npm run start
```

## Melatih Ulang Model ML (`ml-training/`)

```bash
python3.12 -m venv ml-training/.venv
ml-training/.venv/bin/pip install -r ml-training/requirements.txt
ml-training/.venv/bin/python ml-training/train_and_export.py
```

## Kesiapan Deploy ke Vercel

- Tidak ada `requirements.txt` di root proyek.
- `.vercelignore` mengecualikan `ml-training/` dan lingkungan `.venv`.
- `public/models/` dilacak di Git agar model ONNX langsung tersedia saat deploy ke Vercel.
