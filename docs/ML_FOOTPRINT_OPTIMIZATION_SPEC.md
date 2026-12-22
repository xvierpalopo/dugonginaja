# Ukuran aset AI: hasil ukur dan rencana pengecilan

Diukur 22 Desember 2026 pada commit `16bcf7d`. Satuan byte. Gzip level 9, Brotli level 9. Riwayat model ada di [AI_EVOLUTION.md](./AI_EVOLUTION.md).

## 1. Ukuran sekarang

| Aset (`apps/dugonginaja/public/`) | Raw | Gzip | Brotli | Kapan dimuat |
| --- | ---: | ---: | ---: | --- |
| `espeak/espeak-ng.data` | 24.014.553 | 12.265.449 | 10.160.173 | Awal, di latar |
| `espeak/espeak-ng.js` (berisi WASM) | 841.996 | 246.901 | 222.906 | Awal, di latar |
| `ort/ort-wasm-simd-threaded.wasm` | 14.848.852 | 3.827.372 | 2.798.035 | Awal, di latar |
| `ort/ort-wasm-simd-threaded.mjs` | 24.738 | 9.216 | 8.810 | Awal, di latar |
| `models/ipa_to_indo.onnx` | 1.801.947 | 1.561.577 | 1.555.109 | Awal, di latar |
| `models/acronym_clf.onnx` | 19.324 | 16.498 | 16.261 | Awal, di latar |
| `models/entity_ner.onnx` | 16.756 | 13.936 | 13.798 | Saat teks diproses |
| `models/phoneme_meta.json` | 40.646 | 4.033 | 3.694 | Awal |
| `models/ja_kanji_lexicon.json` | 91.405 | 33.223 | 30.661 | Awal (ikut precache), padahal khusus Jepang |
| `dict/` Kuromoji, 12 file | 17.791.956 | 15.465.711 | 15.293.690 | Hanya bahasa Jepang |
| `models/soramimi/*.json`, 11 file | 644.774 | 222.913 | 196.221 | Per bahasa Plesetan yang dipilih |

"Di latar" berarti Web Worker mengunduhnya setelah halaman tampil, jadi render pertama tidak menunggu. Kuota tetap terpakai, termasuk saat orang baru membuka landing english-app.

Satu set inti (eSpeak, ORT, tiga model, meta): **41.608.812 raw / 14.778.786 Brotli**. english-app membawa set yang sama tanpa Kuromoji dan Soramimi.

## 2. Isi model utama

`ipa_to_indo.onnx`: embedding fonem dan bahasa, 3 Conv1d residual, 1 BiGRU, 2 lapis linear, 2 head. 1.031.351 parameter, opset 17.

| Bagian | Byte | Presisi |
| --- | ---: | --- |
| Bobot BiGRU (`GRU_290`, `GRU_291`) | 983.040 | **FLOAT32** |
| Linear, Conv, embedding | 781.896 | INT8 |
| Bias dan skala | sisanya | FLOAT32 |

`quantize_dynamic` di `train_and_export.py` melewati GRU. Lebih dari separuh file masih presisi penuh.

## 3. Pilihan yang dinilai

| Pilihan | Hemat | Akurasi | Keputusan |
| --- | --- | --- | --- |
| Pangkas kamus eSpeak yang tidak dipakai | 21,5 MB raw, 9,18 MB Brotli | Identik di korpus | **Kerjakan** |
| Simpan bobot GRU sebagai INT8 | 733 KB raw, 675 KB Brotli | Identik di held-out | **Kerjakan** |
| Tunda unduhan mesin di halaman yang tidak butuh | Satu set inti per pengunjung landing | Tidak terkait | **Kerjakan** |
| `ja_kanji_lexicon.json` hanya untuk Jepang | 91 KB raw | Tidak terkait | **Kerjakan** |
| Build ORT khusus operator terpakai | Perkiraan, belum diukur | Tidak terkait | Nanti: perlu toolchain Emscripten |
| Pangkas kamus Kuromoji | Belum diukur | Berisiko ke kanji langka | Tidak: sudah `.gz` dan hanya dimuat untuk Jepang |
| Distilasi atau latih ulang | Belum diukur | Perlu data baru | Nanti: resep di bagian 6 |

### 3a. Paket eSpeak

Paket asli memuat 459 file untuk lebih dari 100 bahasa. Kamus Rusia saja 8.532.944 byte, Faroe 5.669.268, Mandarin 1.566.347. Aplikasi memakai enam suara: `en`, `id`, `es`, `fr`, `de`, `it`.

Kamus beraksara lain tetap diperlukan sebagian, karena eSpeak pindah kamus sendiri saat bertemu huruf asing di tengah kalimat. Kamus kecil itu dipertahankan: `el hi ko pl bn ta te kn ml gu pa si ka hy`.

| | File | Raw | Gzip | Brotli |
| --- | ---: | ---: | ---: | ---: |
| Sebelum | 459 | 24.014.553 | 12.265.449 | 10.160.173 |
| Prototipe | 164 | 2.482.833 | 1.034.463 | 976.406 |

Bukti prototipe, IPA lama dibanding IPA baru:

- 72.000 kata `espeak_ipa_corpus.jsonl`: 0 selisih.
- 216 kata held-out: 0 selisih.
- 39 aksara dan bahasa dicoba lewat 7 suara: selisih hanya pada teks Kiril dengan suara Italia. Versi lama pun mengejanya sebagai "cirillico" per huruf, dan Rusia bukan bahasa sumber aplikasi.

Koreksi saat dikerjakan: prototipe ini juga membuang kamus Mandarin. Suaranya tidak ada di daftar enam suara, tetapi aplikasi memakainya sebagai cadangan untuk hanzi di luar tabel. Kamus itu kini file terpisah, `espeak-cmn-v1.dict` (1.566.347 byte, Brotli 373.659), yang hanya diunduh dugonginaja saat perlu. `scripts/verify-espeak-core.mjs` menguji 93.372 teks Mandarin: 0 selisih.

### 3b. Bobot GRU

Bobot disimpan INT8 per sumbu, lalu `DequantizeLinear` mengembalikannya ke float saat sesi dibuat. Kernel GRU tidak berubah.

Tiga varian dipilih lewat kecocokan pada 9.000 kata korpus, bukan lewat set held-out:

| Varian | Byte | Sama dengan model produksi |
| --- | ---: | ---: |
| `axis1` | 1.068.817 | **9.000/9.000** |
| `axis2` | 1.066.577 | 8.999/9.000 |
| `row` + Reshape | 1.072.891 | 8.999/9.000 |

`axis1` dipilih. Varian Reshape juga dihindari karena ada [laporan salah hitung pada pola DequantizeLinear ke Reshape](https://github.com/microsoft/onnxruntime/issues/28491).

## 4. Gerbang held-out

Set: `ml-training/datasets/eval_multilang_gold.json`, 216 kata, 6 bahasa Latin. Model produksi hanya diganti bila **ukuran lebih kecil dan akurasi tidak turun**, dihitung total dan per bahasa.

| | Sebelum | Kandidat `axis1` |
| --- | ---: | ---: |
| Raw | 1.801.947 | 1.068.817 |
| Brotli | 1.555.109 | 879.755 |
| Raw ONNX | 187/216, CER 2,7% | 187/216, CER 2,7% |
| Dengan post-pass en-us | 190/216, CER 2,3% | 190/216, CER 2,3% |
| Runtime penuh | 192/216, CER 2,2% | 192/216, CER 2,2% |
| Per bahasa (runtime) | en-us 30, en-gb 30, fr 31, de 34, es 36, it 31 | sama |
| 300 kata di WASM | 517,4 ms | 517,7 ms |

Lolos. Kecepatan tidak berubah; yang turun hanya unduhan.

## 5. Target

| Set inti | Raw | Brotli |
| --- | ---: | ---: |
| Sekarang | 41.608.812 | 14.778.786 |
| Target | 19.319.748 | 4.916.786 |
| Selisih | −53,6% | **−66,7%** |

Landing english-app: dari 14,8 MB aset mesin menjadi 0 sampai pelajaran dibuka.

Aturan rilis:

1. Aset hasil pangkas memakai **nama file baru**, karena header-nya `immutable` satu tahun. Nama lama akan membuat pengunjung lama mencampur JS baru dengan data lama.
2. Paket dibuat ulang oleh `scripts/copy-wasm-assets.mjs` dari `node_modules`. Script gagal keras bila metadata paket berubah bentuk.
3. Entri cache lama dihapus dari Cache Storage supaya ponsel tidak menyimpan 24 MB yang tidak terpakai.
4. ORT tetap satu varian. Tidak ada `jsep`, `jspi`, atau `asyncify`. Lihat [panduan deploy ORT Web](https://onnxruntime.ai/docs/tutorials/web/deploy.html).

## 6. Menaikkan akurasi, belum dikerjakan

Pengecilan di atas tidak menaikkan akurasi. Sisa salah terbanyak: en-us 6, en-gb 6, fr 5, it 5.

1. Tambah label silver khusus en-us dan fr-fr yang tidak beririsan dengan held-out.
2. Bersihkan pola `j` Italia yang condong ke `i`.
3. Latih ulang dengan `train_and_export.py`, ekspor FP32, `quantize_dynamic`, lalu langkah GRU di atas.
4. Terima hanya bila lolos gerbang bagian 4.

Kata held-out tidak boleh masuk `EN_EASY_OVERRIDES`, data latih, atau data silver.

Rujukan lain: [build ORT Web khusus](https://onnxruntime.ai/docs/build/web.html).
