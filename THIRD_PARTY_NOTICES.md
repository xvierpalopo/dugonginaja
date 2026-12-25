# Komponen pihak ketiga

DugonginAja dan DugonginBahasa mengirim eSpeak NG, yang berlisensi GPL-3.0, ke browser pengguna. Karena itu kode di repo ini juga memakai GPL-3.0. Teks lengkapnya ada di [`LICENSE`](./LICENSE), dan setiap aplikasi menyajikannya di `/licenses.txt`.

## Terkirim ke browser

| Komponen | Dipakai untuk | Lisensi | Sumber |
| --- | --- | --- | --- |
| eSpeak NG | Mengubah kata menjadi bunyi | GPL-3.0 | https://github.com/espeak-ng/espeak-ng |
| `@echogarden/espeak-ng-emscripten` | eSpeak NG dalam bentuk WebAssembly | GPL-3.0 | https://github.com/echogarden-project/espeak-ng-emscripten |
| `@sglkc/kuromoji` | Memecah kalimat Jepang | Apache-2.0 | https://github.com/sglkc/kuromoji.js |
| mecab-ipadic 2.7.0-20070801 | Kamus untuk Kuromoji | Lisensi NAIST dan ICOT | https://github.com/taku910/mecab |
| React, Next.js, Framer Motion, Tailwind CSS | Tampilan | MIT | Halaman tiap proyek |
| Lucide | Sebagian ikon | ISC | https://github.com/lucide-icons/lucide |

Berkas eSpeak NG yang dikirim sudah dipangkas menjadi kamus bahasa yang dipakai. Kodenya tidak diubah, dan skrip yang memangkasnya ada di `scripts/build-espeak-core.mjs`. Tabel pinyin Mandarin (`zh_pinyin_v1.bin`) dibuat dari kamus Mandarin eSpeak NG oleh `scripts/build-zh-pinyin-dict.mjs`, jadi ikut GPL-3.0. Kamus Jepang dipadatkan oleh `scripts/build-kuromoji-lite.mjs`.

## Model ONNX

Tiga model kecil di `apps/dugonginaja/public/models/` dilatih untuk proyek ini dan disimpan dalam format [ONNX](https://github.com/onnx/onnx) (Apache-2.0): `ipa_to_indo.onnx`, `acronym_clf.onnx`, dan `entity_ner.onnx`.

Browser menjalankannya dengan `packages/phonetic-engine/src/ml/mini-ort.ts`, runtime TypeScript yang ditulis di repo ini. [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT) terpasang untuk memeriksa hasil runtime itu dan tidak ikut terkirim ke pengguna.

Data latihannya memakai CMUdict lewat paket `cmudict` (GPL-3.0-or-later) dan `wordfreq` (kode Apache-2.0, datanya CC BY-SA 4.0).

## Hanya di server

| Komponen | Dipakai untuk | Lisensi |
| --- | --- | --- |
| `yt-search` | Mencari video lagu | MIT |

## Tidak termasuk lisensi repo ini

- Karakter maskot, logo, dan lambang yang tampil pada gambarnya.
- Rekaman suara di `apps/english-app/public/audio/`. Suaranya dibuat dengan `edge-tts` dan suara neural Microsoft.
- Lagu, video, dan lirik. Video diputar dari YouTube, dan lirik diambil dari penyedianya saat lagu dibuka. Contoh lirik di `apps/dugonginaja/src/lib/lyrics/samples.ts` dan baris uji di `ml-training/datasets/` tetap milik pemegang haknya.
