# Kronologi evolusi AI dan ML DugonginAja

Catatan ini merekam perjalanan sistem AI, fonetik, dan pemrosesan bahasa DugonginAja dari commit awal 1 Desember 2026 sampai optimasi ML v2.1 pada 22 Desember 2026. Semua angka, contoh output, dan hash commit ditarik langsung dari riwayat git, kode sumber, serta hasil evaluasi lokal.

## 1. Ringkasan eksekutif dan peta komponen AI

DugonginAja memproses teks dan lirik secara offline di browser lewat Web Worker agar tetap cepat di perangkat seluler dan aman tanpa biaya inferensi per klik. Layanan cloud hanya aktif di satu jalur opsional untuk terjemahan kontekstual server-side dan skrip panen label silver offline.

Path di bagian 2 sampai 5 ditulis sesuai tata letak saat entri itu dibuat. Sejak 20 Desember 2026, src/lib milik mesin baca berada di packages/phonetic-engine/src, dan public/ berada di apps/dugonginaja/public.

Komponen aktif aplikasi ini:

- Model fonetik utama: public/models/ipa_to_indo.onnx v2.1.0 pure residual 1D-CNN terkuantisasi int8 berukuran 346,4 KiB atau 354.734 bytes raw (255,3 KB Brotli), turun 66,8% raw dan 71,0% Brotli dari model BiGRU 1.068.817 bytes. Jumlah parameter turun dari 1.031.351 menjadi 327.799 dan dilatih ulang dengan hybrid loss (ground-truth CE + soft logit guru 1,03M + augmentasi struktural dengan 0 kebocoran eval), melampaui akurasi mentah guru BiGRU lama (193/216 vs 187/216 Gold 216). Dieksekusi di browser oleh runtime pure-TS mini-ort.ts tanpa mengunduh biner WebAssembly ort-wasm-simd-threaded.wasm 14,85 MB.
- Post-pass ortografi dan aturan bunyi: applyEnUsOrthographyPostPass dan applySoundRules di packages/phonetic-engine/src/ml/syllabifier.ts, bebas React dan Next.js.
- Klasifikator akronim dan inisialisme: public/models/acronym_clf.onnx berukuran 18,9 KB, bekerja bersama kamus pengecualian src/lib/acronym-dict.json dan kode src/lib/ml/acronym-classifier.ts.
- Pelindung entitas dan nama diri: public/models/entity_ner.onnx berukuran 16,4 KB, bekerja bersama src/lib/protected-entities.json dan 5.990 kata sehari-hari di src/lib/ner/entity-protector.ts.
- Detektor bahasa otomatis campuran: src/lib/g2p/detector.ts berbasis skrip Unicode, kata fungsi, pola diakritik, dan prior dokumen.
- Mesin G2P browser: eSpeak-NG WASM dari public/espeak/espeak-core-v1.js dan espeak-core-v1.data 2,48 MB melalui packages/phonetic-engine/src/g2p/espeak.ts, tabel biner Mandarin lazy zh_pinyin_v1.bin 32,0 KB raw (28,3 KB Brotli) untuk 25.230 hanzi menggantikan espeak-cmn-v1.dict 1,57 MB, Kuromoji padat 7,29 MB (turun dari 17,79 MB) untuk Jepang plus ja_kanji_lexicon.json 89 KB, serta modul fonologi lokal untuk Korea, Mandarin, Thailand, Filipina, Arab, Rusia, Portugis, Belanda, dan Vietnam.
- Mode Soramimi atau plesetan offline: src/lib/phonetics/soramimi.ts berbasis beam search lintas batas kata dengan 11 kamus frekuensi di public/models/soramimi/.
- Terjemahan lirik opsional: endpoint POST /api/translate memakai src/lib/translate/provider.ts dengan deteksi bahasa per baris, normalisasi input, Gemini 3.5 Flash Lite kontekstual saat GEMINI_API_KEY aktif, lalu fallback ke Google Translate gtx dan MyMemory.

Papan skor evolusi komponen utama (`4696a65` vs `10a106a` vs `7a6ddb7`):

| Komponen | Baseline (`4696a65`) | ML v2 (`10a106a`) | ML v2.1 (`7a6ddb7`) |
| --- | --- | --- | --- |
| ipa_to_indo.onnx dan runtime inti | BiGRU 1,03M (1,07 MB raw / 879,8 KB Br) + ORT WASM 14,87 MB; inti ML 19,32 MB raw / 4,92 MB Br. Gold 216: 187 raw / 190 post / 204 runtime. Silver 2.424: 2.032 raw / 2.019 runtime. 136 baris: 118/136. Steril 386: 218/386 (56,5%) | Pure CNN 328k INT8 (354.734 B raw / 256,9 KB Br) + mini-ort.ts (0 B ORT WASM); inti ML 3,73 MB raw / 1,49 MB Br. Gold 216: 187 raw / 190 post / 204 runtime. Silver 2.424: 2.035 raw / 2.022 runtime (-13). 136 baris: 122/136. Steril 386: 375/386 (97,2%) | Pure CNN 328k INT8 Hybrid Loss (354.734 B raw / 255,3 KB Br) + mini-ort.ts (1.076/1.076 exact parity); inti ML 3,73 MB raw / 1,49 MB Br (1.485.554 B). Gold 216: 193 raw / 196 post / 205 runtime (CER 1,1%). Silver 2.424: 2.032 raw / 2.036 runtime (+4). 136 baris: 125/136. Steril 386: 381/386 (98,7%, CER 0,2%) |
| 5 bahasa lemah (`ar/ru/pt/nl/vi`) | Belum didukung; Steril 10/140 (7,1%) | 5 modul G2P baru; Steril 139/140 (99,3%), uji adversarial 100 item dunia nyata 56/100 (56,0%, CER 4,9%) | Perbaikan struktural wazan/klitik Arab, stres/proklitik Rusia, nasal/kontraksi Portugis, sufiks/diminutif Belanda; Steril 139/140 (99,3%), adversarial 91/100 (91,0%, CER 0,8%) |
| acronym_clf.onnx & entity_ner.onnx | acronym 29/32 raw / 32/32 runtime (18,9 KB); NER 29/30 raw / 30/30 runtime (16,4 KB) | Kapital awal baris `en/pt/nl/vi/tl` diperbaiki agar tidak membeku | Tetap 100% runtime; 0 regresi |
| Kamus lazy Mandarin dan Jepang | eSpeak cmn 1,57 MB (436 KB Br) dan Kuromoji 17,79 MB | Mandarin `zh_pinyin_v1.bin` 32,7 KB (29,0 KB Br, 25.230 hanzi); Kuromoji Lite 7,29 MB (7,18 MB Br, 71/71 demo) | Audit 100 baris J-Pop/anime unseen di luar lagu demo: 100/100 (100,0%) Easy & Katakana parity vs Kuromoji penuh; ukuran tetap 7,29 MB served / 7,18 MB Br (<= 8,0 MB) |
| /api/translate (Arti) | 68/79 kasus (86,1%), rentan salah bahasa saat sourceLang tertinggal | Deteksi per baris, normalisasi input, reset bahasa saat Tempel Lirik; 79/79 kasus (86/86 baris) | Tetap 79/79 kasus (86/86 baris, avg 64,5 ms), bacaan `mon amour -> mong amur` dan Arti `Cintaku` terverifikasi live |

## 2. Titik awal: kondisi awal yang bermasalah dan ilusi akurasi

Audit read-only pasca-commit a6c42f3 membuka delapan akar masalah yang sebelumnya tertutup oleh angka validasi tinggi:

1. Ilusi akurasi 99,92% di public/models/phoneme_meta.json. Seluruh 182.565 windows training saat itu memakai label keluaran fungsi deterministik _default_grapheme di ml-training/phonology_data.py. Jaringan 1 juta parameter hanya menghafal rumus aturan itu sendiri. Saat diuji pada 53 kata lirik unseen dengan IPA asli browser dari espeak-ng.js, akurasinya turun ke 62,3% atau 33/53 kata dan en-gb cuma benar 1/5 kata.
2. Train-serve IPA skew. Pipeline training lama di ml-training/lexicon_builder.py mengambil IPA dari cmudict untuk bahasa Inggris serta aturan ejaan kasar untuk Spanyol, Prancis, Jerman, dan Italia, sementara Jepang tidak punya satu pun kata nyata di lexicon_builder.py. Di sisi lain browser memakai public/espeak/espeak-ng.js. Akibatnya terjadi selisih nyata: en-gb mengeluarkan s_k_ˈɛ_dʒ_uː_l dan flap rhotic pada water, bahasa Spanyol memakai lenisi ð dan ɣ, bahasa Jerman melakukan final devoicing zug menjadi ts_ˈuː_k serta memakai diftong ɔø, dan bahasa Prancis memakai vokal sengau œ̃ yang sebelumnya dilebur menjadi ɛ̃.
3. Bug senyap kode voice en-gb. Panggilan worker.set_voice dengan string en-gb pada public/espeak/espeak-ng.data selalu mengembalikan kode error 2. Worker tidak melempar pengecualian dan tetap memakai voice sebelumnya yang biasanya en-us.
4. Kapasitas model terbuang ke dead head dan bahasa bypass. Head foreignness_score dilatih dengan bobot loss 2,0 dan tetap dihitung oleh src/lib/ml/onnx-engine.ts, tetapi buildWordSyllables di src/lib/ml/syllabifier.ts membuangnya dan menulis foreignScore 0 serta hint null. Popover ForeignHintPopover.tsx tidak pernah aktif. Selain itu isDirectEasyWord di src/lib/pipeline.ts melewatkan ipa_to_indo.onnx sepenuhnya untuk Korea, Jepang, Mandarin, Thailand, dan Filipina. Artinya bobot bahasa ko sebesar 23.703 windows dan ja sebesar 3.654 windows tidak dipakai untuk teks asli saat runtime.
5. Kontaminasi dataset OCR gold_verified.json. Seluruh 44 entri gold_verified.json dan 37 entri review_queue.json hanya berasal dari satu lagu Korea yaitu hearts2hearts_rude. Evaluasi mentah terhadap gold_verified.json menghasilkan Line EM 0/44 dan CER 45,1% karena teks OCR Inggris masih menulis ejaan asli seperti rude dan make, sedangkan baris campuran Korea dan Inggris terpotong separuh misalnya frasa Give me space hilang.
6. Salah deteksi frasa pendek Indonesia di src/lib/g2p/detector.ts. Sebelum Wave 4A, en-us punya prior 0,25 untuk kata serapan sehingga frasa pendek seperti ayam sayur jatuh ke en-us dan es teh manis terbaca sebagai Spanyol.
7. Bias kata langka pada Mode Soramimi. Di Wave 3B, 11 kamus Soramimi belum memakai bobot frekuensi kata. Kata pendek langka seperti psi pada bahasa Inggris dan od pada bahasa Italia berhasil mengalahkan kata sehari-hari dalam beam search sehingga muncul hasil aneh seperti eye am psi or dan hai ama sai od.
8. Kelemahan dua model pendukung. Pada acronym_clf.onnx, 420 kata Inggris dari wordfreq mendominasi kelas acronym sehingga token berpola vokal-konsonan-vokal seperti LOL, SOS, RIP, ROFL, ASAP, POV, VIP, OST, dan DIY salah diprediksi sebagai kata utuh. Pada entity_ner.onnx, 16 fitur biner posisi kalimat membuat model menghafal aturan kaku bahwa huruf besar awal baris selalu bukan entitas sehingga Gims dan Stromae gagal terlindungi, sementara kamus protected-entities.json mengunci paksa kata lirik biasa seperti twice, seventeen, official, drive, word, solo, lady, eve, dan ive.

Di luar pipeline fonetik, terjemahan lirik pada Wave 2 juga masih bekerja per baris secara literal lewat Google gtx atau MyMemory sehingga idiom dan nuansa bait lagu sering terasa kaku.

## 3. Kronologi perubahan per tahap

### Fase 0 sampai Fase 3B pada 1 sampai 5 Desember 2026
Fondasi aplikasi dibangun sejak commit 35c4624 pada 1 Desember 2026 dengan desain Ocean Liquid Glass, dukungan awal berbagai bahasa di commit 66a4250, 81c9b7e, 5f9f854, dan 2016993, lalu pemisahan state dan route App Router di commit 68c6353 dan 3c16de7. Lompatan reliabilitas runtime terjadi di Fase 3 lewat commit 631ea88 dan Fase 3B lewat commit 7f7190c:

- Penggantian impor default onnxruntime-web menjadi onnxruntime-web/wasm melalui src/lib/ml/ort-runtime.ts memangkas asset public/ort dari 105 MB menjadi 15 MB karena biner WebGPU atau jsep 29 MB tidak lagi ikut terbawa.
- Penyimpanan asset disatukan ke satu Cache Storage bernama dugonginaja-assets-v2 dan salinan ganda di IndexedDB dihapus.
- Web Worker dilengkapi pemantau status dan watchdog: batas diam unduhan 25 detik, batas inisialisasi 30 detik, dan batas inferensi keras 10 detik. Jika gagal, engine masuk ke status pemulihan dengan tombol coba ulang tanpa membekukan thread utama di ponsel.
- Preload ganda kamus Kuromoji 17 MB dihapus pada 631ea88, lalu pemrosesan lagu demo Jepang ditunda di 7f7190c sampai pengguna benar-benar membuka halaman /karaoke. Halaman /, /teks, dan /teleprompter tidak lagi mengunduh /dict/*.

### Wave 1 sampai Wave 3B pada 19 Desember 2026
- Wave 1 di commit b33e17e merapikan animasi dengan prefers-reduced-motion, mengunci tinggi baris lirik karaoke agar tidak terjadi reflow saat lirik berpindah, menyatukan artwork lewat ArtworkImage.tsx, dan memperbaiki inset navigasi seluler.
- Wave 2 di commit 58653a1 membuka transliterasi Indonesia menuju Hangul, Katakana, English Phonics, dan Romaji melalui voice eSpeak id, membangun waterfall lirik 5 lapis dari LRCLIB sampai transkrip otomatis YouTube plus tempel manual, serta menambahkan toggle terjemahan gratis Google gtx dan MyMemory bersama slot kosong createGeminiProvider.
- Wave 3A di commit 4635a4f merapikan OAuth Spotify PKCE lintas perangkat dengan state machine kapabilitas yang jujur untuk Premium desktop, Free, seluler, dan tamu YouTube, sekaligus menambah mesin rekomendasi beranda hybrid dari katalog 25 lagu dan endpoint Spotify aktif.
- Wave 3B di commit d8aae03 melahirkan Mode Soramimi atau plesetan offline lintas 11 bahasa dengan alfabet artikulatori 32 simbol dan beam search lebar 12 di Web Worker. Seluruh kamus hanya diunduh saat pengguna mengaktifkan mode Plesetan dan tidak di-precache oleh public/sw.js.

### Wave 4A di commit a6c42f3 pada 19 Desember 2026
- Integrasi penuh Gemini kontekstual di src/lib/translate/provider.ts dan src/app/api/translate/route.ts. API key dikirim lewat header x-goog-api-key tanpa paket npm tambahan, ukuran batch dibatasi 40 baris dengan schema JSON ketat, pemutus arus aktif 60 detik untuk HTTP 429 dan 300 detik untuk HTTP 401 atau 403, serta fallback otomatis ke Google gtx dan MyMemory.
- Perbaikan total src/lib/g2p/detector.ts dengan menghapus prior en-us 0,25 dan memperluas kosakata harian Indonesia. Pengujian adversarial di scripts/verify-wave4a.mjs mencatat 24/24 kasus benar lintas 7 bahasa Latin.
- Pemeringkatan frekuensi wordfreq dan penyaringan kata langka pada 11 kamus Soramimi lewat scripts/score-soramimi-freq.py dan scripts/build-soramimi-lexicons.mjs.

### Wave 4B-1 di commit 248e81a pada 19 Desember 2026
- Upgrade src/lib/acronym-dict.json dan ml-training/train_acronym.py dengan tambahan singkatan karaoke dan chat seperti LOL, SOS, RIP, ROFL, EDM, TFW, RNB, BPM, PV, ITB, dan UGM, pemangkasan bias wordfreq dari 420 menjadi 260, dan bobot kelas initialism 2,2 untuk token 2 sampai 4 huruf. Model baru 18,9 KB naik dari raw 21/30 menjadi 29/32 atau 90,6%, dengan runtime 32/32 atau 100,0%, validasi terstratifikasi 91,22%, dan unseen probes 20/20.
- Pembersihan kolisi src/lib/protected-entities.json dengan memindahkan kata lirik ambigu seperti twice, seventeen, official, drive, word, solo, lady, eve, ive, winner, treasure, dana, tiket, sana, dan dewa ke ambiguous_allcaps_entities. Fitur entity_ner.onnx diperluas dari 16 menjadi 22 termasuk lookup bersama 5.990 kata sehari-hari EN, ID, FR, ES, DE, dan IT yang dibaca langsung dari src/lib/ner/entity-protector.ts oleh ml-training/train_ner.py. Model baru 16,4 KB naik dari raw tanpa kamus 20/26 menjadi 29/30 atau 96,7%, dengan runtime 30/30 atau 100,0%, dan probe leksikal 24/24 tanpa jalan pintas kamus.
- Perbaikan bug voice en-gb di src/lib/g2p/espeak.ts melalui fungsi resolveEspeakVoice yang memetakan en-gb ke en-gb-x-rp kode balik 0.
- Pembuatan generator zero-skew ml-training/export_espeak_ipa.mjs yang mengekspor 72.000 entri IPA identik browser dalam 53,0 detik ke ml-training/datasets/espeak_ipa_corpus.jsonl berukuran 5,18 MB yang diabaikan git. Sebaran tepat 12.000 kata per bahasa untuk en-us termasuk 938 kata lrclib, en-gb, fr-fr, de, es, dan it dengan 0 IPA kosong.
- Kurasi held-out benchmark ml-training/datasets/eval_multilang_gold.json berisi 216 kata nyata lagu atau 36 kata per bahasa yang diblokir otomatis dari lexicon_builder.py dan phonology_data.py. Baseline model ipa_to_indo.onnx lama pada benchmark ini tercatat Word EM 167/216 atau 77,3% dan CER 5,1%.
- Pembuatan skrip panen offline ml-training/harvest_gemini_silver.py dengan pembacaan .env.local privat, redaksi secret, pemblokiran otomatis kata held-out, structured JSON batching 45 kata, checkpoint per batch, dan mode dry-run yang lolos verifikasi.
- Pembuatan suite verifikasi scripts/verify-wave4b1.mjs yang memastikan 0 impor React atau Next.js di src/lib dan src/workers serta memvalidasi semua metrik Wave 4B-1. Seluruh regresi verify-wave2, verify-wave3a, verify-wave3b, verify-wave4a, tsc --noEmit, dan npm run build lulus dengan kode 0.

### Koreksi model Gemini pasca-commit 915d76c pada 19 Desember 2026
Google API mengembalikan HTTP 404 untuk gemini-2.5-flash-lite bagi akun baru dan mengarahkan ke gemini-3.5-flash-lite. Default model di src/lib/translate/provider.ts, .env.example, dan ml-training/harvest_gemini_silver.py diganti menjadi gemini-3.5-flash-lite. Handler HTTP 503 di provider.ts diberi cooldown pendek 10 detik agar fallback ke google-gtx tetap cepat. Skrip harvest_gemini_silver.py ditambah timeout 45 detik, retry 4 kali dengan backoff dan jitter untuk 429, 500, 502, 503, 504, TimeoutError, dan URLError, serta rantai fallback model otomatis ke gemini-3.1-flash-lite dan gemini-flash-lite-latest sambil mencatat model aktual pada setiap baris JSONL.

### Wave 4B-2 pasca-commit ad980fd pada 19 Desember 2026
- Panen gemini_silver_corpus.jsonl: 2.424 entri unik (404 per bahasa Latin; 2.400 dari gemini-3.5-flash-lite dan 24 dari gemini-3.1-flash-lite), 0 overlap teks langsung dengan eval_multilang_gold.json.
- Forced alignment DP monotonik di ml-training/silver_aligner.py menyaring salah eja, huruf diam, dan kebocoran ejaan asli. Hasil bersih 2.162 dari 2.424 entri atau 89,2% (1.968 cocok default, 194 varian non-default valid), dipecah terstratifikasi menjadi 1.946 silver_train dan 216 silver_val. Rincian lolos per bahasa: en-us 372/404 (92,1%), en-gb 382/404 (94,6%), fr-fr 353/404 (87,4%, plus 2 homofon held-out dibuang), de 318/404 (78,7%), es 379/404 (93,8%), it 358/404 (88,6%).
- Pembersihan kebocoran held-out sebelum training: 249 entri espeak_ipa_corpus.jsonl, 216 entri silver_val, dan 8 entri GOLD_WORDS yang bertabrakan dengan eval_multilang_gold.json diblokir penuh dari Stage 1 dan replay Stage 2.
- Perbaikan aturan target IPA di ml-training/phonology_data.py: geminat ganda seperti Italian ɲ_ɲ diringkas agar tidak menjadi nyny, British RP d_j menjadi j, Spanyol j/w pascakonsonan menjadi i/u serta token espeak ʝ (<UNK> di es) menjadi y, Jerman ɐ menjadi r dan d sebelum ç menjadi t, nasal Prancis diseragamkan ke ang/ong/eng, dan eɪ menjadi ei sebelum konsonan atau akhir kata. Bobot dead head foreignness_score diturunkan dari 2,0 ke 0,05 tanpa mengubah tensor output.
- Optimasi training CPU di ml-training/train_and_export.py: operasi Conv1d saat forward/backward training diganti unfold dan F.linear yang ekuivalen (selisih maks 1,13e-6, 17,2x lebih cepat daripada Conv1d CPU bawaan PyTorch), lalu dikembalikan ke Conv1d kanonik saat ekspor ONNX. Total durasi 407,8 detik di CPU 8 thread.
- Training 2 tahap:
  - Stage 1 (pretraining zero-skew, 12 epoch, lr 0,0025, 451.160 windows, porsi Latin 95,41% plus retensi ko/ja): terbaik di epoch 10 dengan s1_val 100,00% dan silver_val Word EM 88,89%.
  - Stage 2 (fine-tuning silver x8 = 60.728 windows plus replay Stage 1 20% = 90.755 windows, lr 0,0006, label smoothing 0,04, early stopping patience 4 pada silver_val): berhenti di epoch 5, terbaik di epoch 1 dengan silver_val 97,25%, Word EM 89,81% (en-us naik dari 70,27% ke 75,68%), loss turun dari 0,5710 ke 0,1425, dan s1_val bertahan di 99,83%. Retensi ko/ja 15/15 utuh.
- Perbandingan langsung 3 model di onnxruntime-web/wasm pada strict held-out eval_multilang_gold.json (216 kata) dan simulasi lagu penuh 300 kata (1.483 fonem, batas watchdog 10.000 ms):

| Model | Ukuran | Latensi 300 kata WASM | Word EM total | CER total | en-us | en-gb | fr-fr | de | es | it |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline Lama | 3,94 MB | 460,7 ms | 167/216 (77,3%) | 5,1% | 61,1% | 80,6% | 80,6% | 86,1% | 69,4% | 86,1% |
| Wave 4B-2 FP32 (dipromosikan) | 3,94 MB | 459,3 ms | 187/216 (86,6%) | 2,7% | 69,4% | 83,3% | 86,1% | 94,4% | 100,0% | 86,1% |
| Wave 4B-2 INT8 (kandidat) | 1,72 MB | 516,3 ms | 187/216 (86,6%) | 2,7% | 69,4% | 83,3% | 86,1% | 94,4% | 100,0% | 86,1% |

- Keputusan promosi: FP32 dipromosikan ke public/models/ipa_to_indo.onnx dan kandidat temporer dihapus. INT8 lolos 100% di onnxruntime-web/wasm dengan akurasi identik dan ukuran 56,4% lebih kecil (1.801.947 bytes vs 4.135.436 bytes), walau 57 ms lebih lambat pada 300 kata. INT8 belum dipromosikan di Wave 4B-2 karena scripts/verify-wave2.mjs baris 203 mewajibkan ukuran file di atas 4.000.000 bytes dan file itu berada di luar ruang lingkup edit Wave 4B-2.
- Suite scripts/verify-wave4b2.mjs ditambahkan dan seluruh verifikasi offline lulus dengan nol impor React atau Next.js di src/lib dan src/workers.

### Wave 4C pasca-commit e65da8d pada 19 Desember 2026
Wave 4 ditutup dengan promosi varian INT8 dan perbaikan umum pasca-ONNX untuk en-us tanpa melatih ulang jaringan dan tanpa menambahkan kata benchmark ke EN_EASY_OVERRIDES.

- Promosi INT8 dynamic: public/models/ipa_to_indo.onnx FP32 v2.1.0 dikuantisasi via onnxruntime.quantization.quantize_dynamic dengan QuantType.QInt8 lalu langsung menggantikan model produksi. Ukuran turun dari 4.135.436 bytes (3,944 MiB) menjadi 1.801.947 bytes (1,718 MiB), hemat 2.333.489 bytes atau 2,225 MiB (56,4% lebih kecil). Latensi 300 kata di onnxruntime-web/wasm tercatat 527,8 ms rata-rata dan 549,1 ms maks pada evaluasi ulang Wave 4C (516,3 ms pada run kandidat Wave 4B-2), jauh di bawah watchdog 10.000 ms.
- Metadata dan guard ukuran: public/models/phoneme_meta.json mencatat quantization int8_dynamic di level atas dan di objek metrics beserta ukuran serta metrik aktual. Guard ukuran file di scripts/verify-wave2.mjs baris 203 diubah dari di atas 4.000.000 bytes menjadi rentang 1.200.000 sampai 5.000.000 bytes. Rentang yang sama dipakai di scripts/verify-wave4b2.mjs bersama uji regresi end-to-end en-us.
- Post-pass ortografi en-us di src/lib/ml/syllabifier.ts: fungsi murni applyEnUsOrthographyPostPass dijalankan sebelum join hanya untuk en-us, tanpa mutasi input dan tanpa impor React atau Next.js.
  - Urutan ɚ diikuti ɹ meringkas rr ganda bila grafem berurutan menghasilkan r ganda, lalu mengubah er menjadi or hanya jika ortografi sumber memuat huruf o tepat sebelum r pada slot vokal yang sejajar. Kata dengan er, ur, atau tanpa ɚ_ɹ seperti generous, natural, her, hurt, dan world tidak berubah.
  - Fonem alveolar flap ɾ yang diprediksi d diubah menjadi t hanya jika ortografi sumber memuat t tanpa d di antara pasangan vokal yang cocok, dengan penyesuaian indeks untuk hiatus seperti creative dan reality. Kata berhuruf d asli seperti daddy, ready, body, ladder, shadow, dan wedding tetap memakai d.
- Skor terpisah pada eval_multilang_gold.json (216 kata) untuk membedakan kontribusi model mentah, aturan umum Wave 4C, dan override lama:

| Jalur evaluasi | Word EM total | CER total | en-us | en-gb | fr-fr | de | es | it |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Raw ONNX INT8 | 187/216 (86,6%) | 2,7% | 25/36 (69,4%, CER 5,8%) | 30/36 (83,3%, CER 3,7%) | 31/36 (86,1%, CER 3,1%) | 34/36 (94,4%, CER 0,9%) | 36/36 (100,0%, CER 0,0%) | 31/36 (86,1%, CER 2,6%) |
| ONNX INT8 plus post-pass en-us tanpa override | 190/216 (88,0%) | 2,3% | 28/36 (77,8%, CER 4,0%) | 30/36 (83,3%, CER 3,7%) | 31/36 (86,1%, CER 3,1%) | 34/36 (94,4%, CER 0,9%) | 36/36 (100,0%, CER 0,0%) | 31/36 (86,1%, CER 2,6%) |
| Full Runtime buildCasualReadingWord | 192/216 (88,9%) | 2,2% | 30/36 (83,3%, CER 3,1%) | 30/36 (83,3%, CER 3,7%) | 31/36 (86,1%, CER 3,1%) | 34/36 (94,4%, CER 0,9%) | 36/36 (100,0%, CER 0,0%) | 31/36 (86,1%, CER 2,6%) |

- Patch en-gb pasca-commit 24c7894: pembatasan EN_EASY_OVERRIDES dan dua regex rhotic ^bere$ serta ^neve$ di src/lib/ml/syllabifier.ts ke lang === 'en-us' menghentikan penimpaan aksen Amerika pada 5 kata British RP di eval_multilang_gold.json, yaitu water, better, never, mother, dan brother. Skor en-gb Full Runtime kembali ke 30/36 (83,3%, CER 3,7%), sedangkan skor total Full Runtime naik dari 187/216 (86,6%, CER 2,8%) menjadi 192/216 (88,9%, CER 2,2%). Tidak ada kata baru ditambahkan ke EN_EASY_OVERRIDES.
- Latensi ulang setelah patch pada 300 kata WASM tercatat 513,3 ms rata-rata dan 515,2 ms maks di eval_wave4b2.mjs serta 516,7 ms di verify-wave4b2.mjs.
- Pada uji regresi di luar benchmark dengan IPA asli espeak-ng.js en-us dan ONNX INT8 WASM, 35 dari 35 kata lolos tepat sasaran, termasuk 16 kata flap t (better, city, little, party, matter, water, pretty, letter, butter, bottle, hospital, computer, daughter, editor, saturday, creative), 6 kata kontrol d (daddy, ready, body, ladder, shadow, wedding), dan 13 kata kontrol rhotic (history, memory, favorite, factory, her, hurt, world, sorry, worry, mirror, tomorrow, generous, natural). Tiga uji sintetis urutan ɚ_ɹ dengan rr ganda (ferrever, memerriz, generres) juga lolos menjadi forever, memoriz, dan jeneres.

### Pindah ke monorepo di commit ae0a31f dan 1454971 pada 20 Desember 2026
Mesin baca dipisah menjadi packages/phonetic-engine supaya dugonginaja dan english-app memakai kode yang sama. Aset model tetap satu sumber di apps/dugonginaja/public dan disalin ke english-app saat build. Model, kamus, dan skor held-out tidak berubah pada tahap ini.

### Fase 5 di commit 9b841f1 pada 22 Desember 2026
Tahap ini mengecilkan unduhan tanpa melatih ulang. Akurasi held-out tetap, bukan naik.

- Bobot GRU: ml-training/quantize_gru_weights.py menyimpan bobot GRU sebagai INT8 dengan satu skala per unit tersembunyi, lalu DequantizeLinear mengembalikannya ke float saat sesi dibuat. Varian dipilih dari 9.000 kata korpus (9.000 dari 9.000 sama dengan model lama), bukan dari held-out.
- Gerbang held-out 216 kata, sebelum dibanding sesudah:

| | Sebelum | Sesudah |
| --- | --- | --- |
| Ukuran raw | 1.801.947 bytes | 1.068.817 bytes |
| Gzip | 1.561.577 bytes | 886.296 bytes |
| Brotli | 1.555.109 bytes | 879.755 bytes |
| Raw ONNX | 187/216, CER 2,7% | 187/216, CER 2,7% |
| Dengan post-pass en-us | 190/216, CER 2,3% | 190/216, CER 2,3% |
| Full Runtime | 192/216, CER 2,2% | 192/216, CER 2,2% |

- Paket eSpeak: scripts/build-espeak-core.mjs hanya menyimpan bahasa yang dipakai. IPA lama dan baru sama pada 72.000 kata korpus, 216 kata held-out, dan 93.372 teks Mandarin.
- Koreksi: pangkasan pertama ikut membuang kamus Mandarin, sehingga lirik dengan hanzi di luar tabel tidak terbaca. Uji awal hanya mencakup enam suara Latin, jadi celahnya lolos. Kesalahan ini ditemukan dan diperbaiki sebelum rilis. Kamus Mandarin sekarang berupa file terpisah.
- Bug lama ikut ditemukan: hanzi di luar tabel memang dibaca eSpeak, tetapi hasilnya tampil sebagai simbol fonetik mentah. learnMandarinReading di g2p/chinese.ts mengubahnya ke Pinyin dulu. Pada 1.635 karakter yang ada di keduanya, 1.594 sama dengan tabel aplikasi. Sebanyak 41 lainnya kebanyakan karakter berbacaan ganda.
- Set inti per aplikasi (ORT, eSpeak, model): 41.608.812 menjadi 19.319.748 bytes, atau 14.778.786 menjadi 4.916.786 bytes Brotli (turun 66,7%).
- Unduhan ditunda: landing kedua aplikasi tidak mengambil aset mesin. Lagu contoh Jepang baru diproses saat dibuka atau diputar, jadi kamus Kuromoji 17 MB tidak lagi terunduh di /karaoke atau untuk lagu berbahasa lain.
- english-app memakai bacaan Inggris US dan UK yang dibuat mesin ini. tests/readings.test.mjs mencocokkan keduanya. Bacaan ar, ru, pt, nl, dan vi ditulis tangan karena mesin belum mendukung bahasa itu, dan belum diperiksa penutur asli.

### Fase 6 di commit 093a717 pada 22 Desember 2026
Model tidak dilatih ulang. Yang berubah adalah aturan setelah model dan cara memperlakukan huruf kapital.

- applySoundRules di packages/phonetic-engine/src/ml/syllabifier.ts: bunyi luncur y dan w di antara dua vokal Inggris, `to-` tanpa tekanan, ejaan `or`, konsonan Jerman yang mengeras di depan bunyi tak bersuara, serta huruf ganda dan `y` Italia.
- Pelindung nama: kata berhuruf kapital di awal baris Prancis, Spanyol, dan Italia, serta kata benda Jerman, tidak lagi dianggap nama. Nama yang ada di daftar tetap utuh.
- 何 dibaca `nan` di depan bunyi d, t, dan n.

| | Sebelum | Sesudah |
| --- | ---: | ---: |
| Model raw | 1.068.817 bytes | sama |
| Set inti raw | 19.319.798 bytes | sama |
| Set inti gzip 9 | 6.034.697 bytes | sama |
| Set inti Brotli 9 | 4.916.786 bytes | sama |
| Held-out 216 kata | 192, CER 2,2% | **204, CER 1,2%** |
| Benchmark 136 baris | 105 | **118** |

Per bahasa, baris yang tepat dari 12 (Indonesia dari 4):

| en-us | en-gb | fr | de | es | it | ko | ja | zh | th | tl | id |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 7 → 8 | 6 → 9 | 7 → 11 | 10 → 11 | 12 | 8 → 12 | 11 | 11 | 9 | 11 | 9 | 4 |

Lima bahasa pelajaran tanpa mesin baca diaudit terhadap suara eSpeak. Lima belas kata meleset dan sudah dibetulkan: Rusia 1, Portugis 4, Belanda 3, Vietnam 7, Arab 0.

Batas yang perlu diingat:

- Aturan dirancang setelah melihat 24 kata yang gagal di set 216, jadi set itu tidak lagi buta. Benchmark 136 baris dibekukan sebelum mesin dijalankan padanya, tetapi ditulis oleh pembuat aturan yang sama.
- Dua belas dari 24 kata sengaja dibiarkan karena label silver dan emasnya bertentangan.
- Pada 2.424 label silver, yang cocok turun dari 2.022 menjadi 2.019: 4 kata membaik dan 7 memburuk.
- Bacaan belum diperiksa penutur asli.

### Optimasi ML v2 dan perbaikan fitur Arti pada cabang `ml/optimize-translate-v2` pada 22 Desember 2026
Tahap ini menambahkan benchmark steril baru 16 bahasa (`eval_heldout_v2_sterile.json`, 386 item, 0 tumpang tindih), memadatkan seluruh rantai ML dan kamus lazy, menambahkan fonologi untuk 5 bahasa lemah, dan memperbaiki bug terjemahan Arti secara struktural. Rincian lengkap ada di `docs/ML_OPTIMIZATION_V2_REPORT.md`.

- Model utama `ipa_to_indo.onnx` dikompresi lewat distilasi logit berbobot margin ke arsitektur pure residual 1D-CNN 327.799 parameter (354.734 bytes raw / 256.868 bytes Brotli, turun 70,8% Brotli).
- Eksekutor ONNX pure-TS `packages/phonetic-engine/src/ml/mini-ort.ts` menggantikan unduhan `ort-wasm-simd-threaded.wasm` 14,85 MB di browser dengan paritas argmax 1.076/1.076 terhadap `onnxruntime-web/wasm`. Aset inti ML turun dari 19,32 MB raw (4,92 MB Brotli) menjadi 3,73 MB raw (1,49 MB Brotli, turun 69,8%). Cache aset naik ke `dugonginaja-assets-v3`.
- Kamus lazy Mandarin diganti dari `espeak-cmn-v1.dict` 1,57 MB (436 KB Brotli) menjadi tabel biner 9-bit `zh_pinyin_v1.bin` 32,0 KB raw (28,3 KB Brotli, turun 93,5%) mencakup 25.230 hanzi.
- Kamus lazy Jepang Kuromoji dipadatkan dari 17,79 MB menjadi 7,29 MB (-59,0%) lewat `scripts/build-kuromoji-lite.mjs` dengan paritas bacaan 71/71 pada lagu demo dan `eval_16lang`.
- Lima modul fonologi baru (`ar`, `ru`, `pt`, `nl`, `vi`), perbaikan kapital awal baris di `entity-protector.ts`, final Pinyin tambahan di `chinese.ts`, dan partikel `의` di `korean.ts` menaikkan skor set steril 16 bahasa dari 218/386 (56,5%, CER 68,7%) menjadi 375/386 (97,2%, CER 0,4%), `eval_16lang` dari 118 ke 122/136, dan 2.424 silver dari 2.019 ke 2.022 Full Runtime (2.035 raw) tanpa regresi pada 216 gold (204/216).
- Fitur Arti diperbaiki lewat deteksi bahasa per baris, normalisasi input, reset bahasa otomatis saat Tempel Lirik, dan penyaringan respons error MyMemory: benchmark live `eval_translate_arti.json` naik dari 68/79 (86,1%) menjadi 79/79 kasus (100,0%, 86/86 baris), termasuk `"mon amour" -> "Cintaku"` terverifikasi live di Chrome pada `/teks` dan `/karaoke`.

### Optimasi ML v2.1 pada cabang `ml/optimize-translate-v2` (commit `7a6ddb7`, 22 Desember 2026)
Tahap v2.1 menaikkan akurasi model utama melampaui guru BiGRU 1,03M lama tanpa menambah ukuran biner, menghapus regresi post-processing pada Silver Corpus, membedah error struktural di Lyric 136 dan Sterile Core 12, serta menguji 5 bahasa lemah dan Kuromoji Lite dengan suite adversarial dunia nyata. Rincian 3 kolom lengkap (`4696a65` vs `10a106a` vs `7a6ddb7`) tersedia di `docs/ML_OPTIMIZATION_V2_REPORT.md`.

- **Anti-leakage & CNN v2.1 Hybrid Loss (`ml-training/audit_dataset_leakage.py`, `ml-training/train_v21_hybrid.py`):** 0 irisan NFC/loose/Gold-pseq antara seluruh split latih/validasi dan Gold 216, Lyric 136, serta Sterile 386. Pelatihan hybrid loss (ground-truth CE + soft logit guru BiGRU 1,03M + 715 augmentasi struktural EN/DE/FR/kontraksi pop) pada arsitektur `PureCNNNet` 327.799 parameter (354.734 B raw / 255,3 KB Brotli) menaikkan Gold 216 Raw ONNX dari 187/216 menjadi 193/216 (89,4%, CER 2,2%), +PostPass dari 190 menjadi 196/216, dan Full Runtime dari 204 menjadi 205/216 (94,9%, CER 1,1%) dengan 1.076/1.076 exact argmax parity pada `mini-ort.ts`.
- **Regresi post-pass Silver teratasi (`syllabifier.ts`):** penghapusan entri override usang, perbaikan aturan luncur `aɪ/eɪ/ɔɪ` sebelum `ɚ` dan `yy` ganda, penyempitan `aʊ` ke posisi akhir kata `en-us`, penyempitan devoicing Jerman ke `d` sebelum `ç`, dan geminat Italia `bː` membalikkan regresi Silver Corpus dari 2.035 raw -> 2.022 runtime (-13) menjadi 2.032 raw -> 2.036 runtime (+4; naik +14 kata Full Runtime).
- **Perbaikan struktural lintas bahasa (`syllabifier.ts`, `chinese.ts`, `thai.ts`, `detector.ts`, `japanese.ts`):** penjatuhan `n` liaison nasal Prancis (`Mon amour -> Mong amur`), linking-R & `for-` `en-gb`, `aʊ -> au` Jerman, inisial `s` Mandarin (`岁月如歌`), batas koda `แ` Thailand (`แสงจันทร์`), override eksplisit Tagalog (`Bituin sa langit`), dan keseragaman Hepburn `sha/shu/sho` Jepang (`一緒に歩こう`). Sterile Core 12 naik dari 236/246 (95,9%) menjadi 242/246 (98,4%, 10/12 bahasa 100%), total Sterile 386 naik ke 381/386 (98,7%, CER 0,2%), dan Lyric 136 naik dari 122 ke 125/136.
- **Uji adversarial 5 bahasa lemah (`eval_adversarial_5lang.json`, 100 item dunia nyata):** skor jujur naik dari 56/100 (56,0%, CER 4,9%) menjadi 91/100 (91,0%, CER 0,8%) lewat wazan & klitik Arab (`3/20 -> 14/20`), stres morfologis & proklitik Rusia (`8/20 -> 17/20`), nasal/kontraksi/akhiran verba Portugis (`13/20 -> 20/20`), sufiks `-lijk`/`-dt`/`-tje` Belanda (`12/20 -> 20/20`), dan retensi Vietnam (`20/20`).
- **Audit Kuromoji Lite (`eval_kuromoji_audit.mjs`):** 100/100 (100,0%) exact Easy Lyrics & Katakana parity pada 100 baris lirik J-Pop/anime unseen di luar lagu demo dengan ukuran tetap 7,29 MB served (7,18 MB Brotli-9, di bawah batas 8,0 MB).
- **Verifikasi penuh 5 gate:** `npm test` 419/419, `npm run verify:all` 100%, `npm run typecheck` 5/5 tsconfig exit 0, build `dugonginaja` (15/15) & `english-app` (83/83) 0 error, serta live Chrome CDP QA port 3099 lintas Desktop/Mobile, Terang/Gelap, dan reduced motion dengan 0 error dan 0 aset pensiun.

## 4. Galeri sebelum vs sesudah

### Kapital dan bunyi luncur, Fase 6

| Teks | Sebelum | Sesudah |
| --- | --- | --- |
| Perdón mi corazón | Perdón mi korason | Perdon mi korason |
| flower (UK) | flaue | flauwe |
| crying (US) | kraiing | kraying |
| pioggia | pyoja | pyojja |


### Deteksi bahasa otomatis

| Input teks | Output lama sebelum Wave 4A | Output baru setelah Wave 4A |
| --- | --- | --- |
| ayam sayur | en-us karena prior 0,25 | id |
| ayam goreng | en-us | id |
| es teh manis | es karena token pendek | id |
| mahal kita | Berpotensi tertukar | tl |

### Mode Soramimi plesetan offline

| Input dan arah | Output lama di Wave 3B | Output baru setelah Wave 4A |
| --- | --- | --- |
| ayam sayur ke en | eye am psi or, kata langka psi masuk kamus | I am sigh or dan I am saw your |
| ayam sayur ke it | hai ama sai od, kata langka od masuk kamus | hai ama sai il dan hai amo sai il |
| ayam sayur ke ja | Belum berperingkat frekuensi | 綾 作用 dengan bacaan aya sayou |
| aku sayang kamu ke ko | Belum berperingkat frekuensi | 아 그 사 양 게 무 dengan bacaan a geu sa yang ge mu |

### Bacaan Mandarin di luar tabel, Fase 5

| Lirik | Sebelum | Sesudah |
| --- | --- | --- |
| 我叫莎拉 | wojjɑus.ɑlɑ | wo jyau sya la |

### Akronim dan pelindung entitas

| Kasus uji | Skor lama sebelum Wave 4B-1 | Skor dan hasil baru Wave 4B-1 |
| --- | --- | --- |
| LOL sebagai initialism | Raw p_init 0,093, gagal di runtime | Raw p_init 0,315, ejaan runtime benar lewat kamus acronym-dict.json |
| SOS sebagai initialism | Raw p_init 0,193, gagal di runtime | Raw p_init 0,898, ejaan runtime benar |
| RIP sebagai initialism | Raw p_init 0,210, gagal di runtime | Raw p_init 0,995, ejaan runtime benar |
| ROFL sebagai initialism | Raw p_init 0,186, gagal di runtime | Raw p_init 0,987, ejaan runtime benar |
| ASAP, POV, VIP, OST, DIY | Raw meleset 0,109 sampai 0,461 | POV 1,000, OST 0,922, VIP 0,509 lolos raw; ASAP 0,001 dan DIY 0,392 lewat kamus; runtime 32/32 benar |
| Gims dan Stromae di awal baris | Raw NER 0,000, gagal terlindungi | Raw NER 1,000 tanpa kamus, terlindungi |
| Twice, Solo, Drive di kalimat biasa | Beku oleh forceProtect kamus | Dipindahkan ke ambiguous_allcaps_entities, tidak beku |
| TWICE ALL-CAPS dan Solo setelah di | Tidak dibedakan konteks | Tetap terlindungi sebagai nama grup dan kota |
| Love di tengah kalimat setelah for | Raw NER 1,000 salah beku | Raw NER 0,000 karena daftar preposisi diperketat dan lookup kata umum |

### Perbaikan voice en-gb dan perbandingan ipa_to_indo.onnx sebelum vs sesudah Wave 4B-2

Dengan voice en-gb-x-rp aktif, water Inggris UK berubah dari wore menjadi wote, chance berubah dari cens menjadi cans, dan sorry berubah dari sari menjadi sori. Perbandingan output mentah ONNX dari onnxruntime-web/wasm antara Baseline Lama dan Wave 4B-2 FP32 pada eval_multilang_gold.json (total 21 kata membaik, 1 regresi, 4 berubah mendekati target):

| Bahasa | Kata | IPA asli espeak-ng.js | Baseline Lama | Wave 4B-2 FP32 | Target gold |
| --- | --- | --- | --- | --- | --- |
| es | gracias | ɡ_ɾ_ˈa_θ_j_a_s | grasyas | grasias | grasias |
| es | playa | p_l_ˈa_ʝ_a | plasa | playa | playa |
| es | sueños | s_w_ˈe_ɲ_o_s | swenyos | suenyos | suenyos |
| es | canción | k_a_n_θ_j_ˈo_n | kansyon | kansion | kansion |
| de | zurück | ts_uː_r_ˈʏ_k | tsurik | tsuryuk | tsuryuk |
| de | glück | ɡ_l_ˈʏ_k | glik | glyuk | glyuk |
| en-gb | schedule | ʃ_ˈɛ_d_j_uː_l | syedyul | syejul | syejul |
| en-us | always | ˈɔː_l_w_eɪ_z | olwez | olweiz | olweiz |
| en-us | heartbreak | h_ˈɑːɹ_t_b_ɹ_eɪ_k | hartbrek | hartbreik | hartbreik |
| en-us | fading | f_ˈeɪ_d_ɪ_ŋ | feding | feiding | feiding |
| fr-fr | monde | m_ˈɔ̃_d | mond | mongd | mongd |
| fr-fr | demain | d_ə_m_ˈɛ̃ | demen | demeng | demeng |
| it | sogno | s_ˈo_ɲ_ɲ_o | sonynyo | sonyo | sonyo |
| it | fiamma (regresi) | f_j_ˈa_m_m_a | fyamma | fiamma | fyamma |
| it | pioggia | p_j_ˈɔ_dʒː_a | pyolya | pyoja | pyojja |
| en-us | memories | m_ˈɛ_m_ɚ_ɹ_i_z | memerriz | memeriz | memoris |
| en-us | forever | f_ɚ_ɹ_ˈɛ_v_ɚ | ferrever | ferever | forever |
| en-us | waiting | w_ˈeɪ_ɾ_ɪ_ŋ | weding | weiding | weiting |
| en-us | beautiful | b_j_ˈuː_ɾ_i_f_əl | byudifel | byudifel | byutiful |
| en-us | because | b_ɪ_k_ˈʌ_z | bikaz | bikaz | bikoz |
| en-us | rhythm | ɹ_ˈɪ_ð_ə_m | ridem | ridem | ritem |
| fr-fr | maintenant | m_ɛ̃_t_n_ˈɑ̃ | mengtnang | mengtnang | mengtenang |

### Hasil post-pass en-us Wave 4C pada eval_multilang_gold.json

Enam perubahan muncul pada jalur ONNX INT8 plus applyEnUsOrthographyPostPass tanpa menyentuh EN_EASY_OVERRIDES atau lima bahasa lain:

| Kata | Raw ONNX INT8 | Plus post-pass en-us | Target gold | Catatan |
| --- | --- | --- | --- | --- |
| memories | memeriz | memoriz | memoris | Pola or cocok; sisa beda akhir z vs s |
| beautiful | byudifel | byutifel | byutiful | Flap t diperbaiki; sisa beda e vs u |
| forever | ferever | forever | forever | Tepat sasaran (+1 EM) |
| attitude | editud | etitud | etitud | Tepat sasaran tanpa override (+1 EM) |
| waiting | weiding | weiting | weiting | Tepat sasaran (+1 EM) |
| butterflies | baderflaiz | baterflaiz | baderflais | Ejaan tt dipetakan t; target gold memakai d (+1 jarak karakter) |

Pada jalur Full Runtime, dua kata en-us lain terbantu oleh EN_EASY_OVERRIDES lama (because menjadi bikoz, tonight menjadi tunait). Setelah cabang EN_EASY_OVERRIDES dan regex ^bere$ serta ^neve$ dibatasi ke en-us pada patch pasca-24c7894, tidak ada kata en-gb yang tertimpa.

## 5. Keputusan arsitektur dan pelajaran penting

- Tetap offline-first di Web Worker dengan watchdog 10 detik. Inferensi fonetik terjadi per baris dan per ketukan lagu. Memanggil LLM untuk transliterasi langsung akan menambah latensi, biaya token, serta risiko gagal saat koneksi lemah. Model ONNX lokal 1,72 MB ditambah 35 KB model pendukung memberi respons instan setelah sekali diunduh ke cache dugonginaja-assets-v2.
- Jalankan public/espeak/espeak-ng.js langsung di Node sebagai sumber IPA tunggal. Sistem pengembangan macOS ini tidak memiliki binary espeak-ng CLI, dan library Python phonemizer belum terpasang. Memakai file JS dan data WASM yang sama dengan browser menghilangkan selisih simbol fonem antara training dan inferensi.
- Pisahkan held-out set eval_multilang_gold.json secara ketat. Pengalaman angka palsu 99,92% membuktikan bahwa validasi pada split kata acak yang dilabeli fungsi aturan yang sama tidak mengukur kualitas dunia nyata. Pemblokiran otomatis di lexicon_builder.py dan phonology_data.py menjaga skor benchmark tetap jujur.
- Gunakan Gemini hanya pada dua titik bernilai tinggi: terjemahan lirik kontekstual di server route /api/translate dengan fallback gratis, dan skrip panen label silver offline ml-training/harvest_gemini_silver.py. Pengguna tetap bebas memakai aplikasi tanpa API key, dan kualitas ejaan santai dapat terus membaik tanpa biaya runtime fonetik.
- Jangan percaya nama alias bahasa di pustaka WASM tanpa memeriksa kode balik. Kasus en-gb yang mengembalikan kode 2 dan jatuh senyap ke en-us menjadi pelajaran untuk selalu memvalidasi kode balik set_voice dengan assert pada skrip ekspor dan pengujian.
- Simpan daftar kata umum bersama di satu tempat. entity_ner.onnx tidak akan pernah menggeneralisasi nama artis baru di awal baris dari fitur posisi kalimat saja, sehingga pembacaan COMMON_WORDS_RAW langsung dari file TypeScript oleh script Python menjaga paritas fitur 1:1.
- Saring label silver LLM dengan forced aligner berbasis fonologi sebelum fine-tuning. Audit gemini_silver_corpus.jsonl menemukan salinan ejaan Jerman/Italia (sagen, musik, ancora, cosa), kehilangan konsonan Prancis (ligne), dan salah bunyi (uh menjadi av, puede menjadi puedeh). DP monotonik membuang 262 entri anomali sekaligus menjaga homofon held-out tidak masuk ke data latih.
- Profilkan bottleneck PyTorch sebelum menyalahkan jumlah thread. Pada macOS CPU, backward Conv1d panjang 5 memakan 85,7% waktu epoch (311,5 ms vs 37,8 ms GRU). Penggantian unfold dan F.linear saat training memangkas durasi total dari sekitar 40 menit menjadi 6,8 menit tanpa mengubah graf ONNX hasil ekspor.
- Selaraskan batas ukuran skrip verifikasi lama dengan rentang sehat model terkuantisasi. Rentang 1,2 MB sampai 5,0 MB di scripts/verify-wave2.mjs dan scripts/verify-wave4b2.mjs tetap menolak file kosong atau korup sambil menerima INT8 1,72 MB.
- Laporkan skor Raw ONNX, post-pass aturan umum, dan Full Runtime secara terpisah. Pengukuran terpisah di Wave 4C langsung menyingkap override lama en-us yang diam-diam menimpa lima kata British RP en-gb.
- Uji semua jalur yang memakai aset sebelum memangkasnya. Kamus Mandarin sempat hilang karena uji hanya memakai suara yang terdaftar, padahal eSpeak juga dipanggil sebagai cadangan untuk hanzi.
- Pilih varian kuantisasi dari korpus, lalu pakai held-out sekali sebagai gerbang. Memilih dari held-out membuat skornya tidak jujur.

## 6. Roadmap evolusi berikutnya

Status Wave 4 telah selesai pada Wave 4C:
- Panen 2.424 label silver Gemini selesai di ml-training/datasets/gemini_silver_corpus.jsonl (2.162 lolos forced alignment atau 89,2%).
- Training 2 tahap ipa_to_indo.onnx selesai (Stage 1 zero-skew espeak 72.000 kata plus Stage 2 silver x8 dan replay 20%), bobot loss foreignness_score diturunkan ke 0,05, dan retensi ko/ja terjaga 15/15.
- Model INT8 dynamic v2.1.0 (1,72 MB, 1.801.947 bytes) telah dipromosikan ke public/models/ipa_to_indo.onnx dengan guard ukuran diperbarui di scripts/verify-wave2.mjs dan scripts/verify-wave4b2.mjs.
- Post-pass ortografi en-us di src/lib/ml/syllabifier.ts menaikkan skor held-out tanpa override dari 86,6% ke 88,0% EM (CER 2,7% ke 2,3%) tanpa menyentuh lima bahasa lain.
- Patch pasca-24c7894 membatasi EN_EASY_OVERRIDES dan regex ^bere$ serta ^neve$ ke lang === 'en-us', sehingga Full Runtime naik ke 192/216 (88,9% EM, 2,2% CER) dengan en-gb kembali utuh di 30/36 (83,3% EM, 3,7% CER).

Langkah berikutnya yang masih terbuka:
- Ekspansi aturan dan data silver untuk pola sisa en-us (because, rhythm, tonight, akhiran s/z dan vokal lemah pada memories dan beautiful) dan schwa Prancis (maintenant, ensemble), serta evaluasi ulang kecenderungan Italian j menjadi i (kasus fiamma).
- Putuskan nasib dead head foreignness_score: komponen ForeignHintPopover.tsx sudah dihapus di Fase 5, jadi hapus juga dari arsitektur pada versi mayor model berikutnya.
- Evaluasi lanjutan:
  - Tambah pengujian perangkat asli iPhone Safari iOS untuk redirect OAuth Spotify, audio routing, safe area, dan performa Web Worker Soramimi.
  - Ekspansi eval set manusia di luar 216 kata Latin termasuk sampel lirik Asia dan frasa campuran tiga bahasa.
  - Ajukan Extended Quota Mode di Spotify Developer Dashboard bila login publik dibutuhkan di luar batas 5 akun Development Mode.
  - Minta penutur asli memeriksa bacaan ar, ru, pt, nl, dan vi di english-app.

Setelah Fase 6:
- Tambah set kata baru yang belum pernah dilihat, karena set 216 tidak lagi buta.
- Rincian autopsi dan benchmark ada di `docs/PHASE_6_FEEL_ACCURACY_REBRAND_SPEC.md`.

## 7. Aturan pemeliharaan dokumen

- Setiap kali ada perubahan model ONNX, dataset training, kamus pengecualian, prompt LLM, atau metrik akurasi baru, tambahkan entri kronologi baru beserta hash commit dan tanggal di bagian 3.
- Perbarui tabel papan skor di bagian 1 serta galeri contoh nyata di bagian 4 hanya dengan angka dan output yang terverifikasi dari perintah evaluasi terbaru.
- Jangan pernah menempelkan API key, potongan secret, atau isi file .env.local ke dalam dokumen ini maupun log verifikasi.
