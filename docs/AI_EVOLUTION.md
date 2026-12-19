# Kronologi evolusi AI dan ML DugonginAja

Catatan ini merekam perjalanan sistem AI, fonetik, dan pemrosesan bahasa DugonginAja dari commit awal 1 Desember 2026 sampai Wave 4B-1 pada 19 Desember 2026. Semua angka, contoh output, dan hash commit ditarik langsung dari riwayat git, kode sumber, serta hasil evaluasi lokal.

## 1. Ringkasan eksekutif dan peta komponen AI

DugonginAja memproses teks dan lirik secara offline di browser lewat Web Worker agar tetap cepat di perangkat seluler dan aman tanpa biaya inferensi per klik. Layanan cloud hanya aktif di satu jalur opsional untuk terjemahan kontekstual server-side dan skrip panen label silver offline.

Daftar komponen aktif yang membentuk otak aplikasi ini:

- Model fonetik utama: public/models/ipa_to_indo.onnx berukuran 3,9 MB atau 4.135.436 bytes, arsitektur residual 1D-CNN dan BiGRU berjumlah 1.031.351 parameter. Model ini hanya dipakai untuk enam bahasa Latin yaitu en-us, en-gb, fr-fr, de, es, dan it saat target bacaan adalah Bahasa Indonesia santai.
- Klasifikator akronim dan inisialisme: public/models/acronym_clf.onnx berukuran 18,9 KB, bekerja bersama kamus pengecualian src/lib/acronym-dict.json dan kode src/lib/ml/acronym-classifier.ts.
- Pelindung entitas dan nama diri: public/models/entity_ner.onnx berukuran 16,4 KB, bekerja bersama src/lib/protected-entities.json dan 5.990 kata sehari-hari di src/lib/ner/entity-protector.ts.
- Detektor bahasa otomatis campuran: src/lib/g2p/detector.ts berbasis skrip Unicode, kata fungsi, pola diakritik, dan prior dokumen.
- Mesin G2P browser: eSpeak-NG WASM dari public/espeak/espeak-ng.js dan espeak-ng.data melalui src/lib/g2p/espeak.ts, Kuromoji 17 MB untuk Jepang di src/lib/g2p/japanese.ts plus kamus kanji ja_kanji_lexicon.json 89 KB, serta modul aturan lokal untuk Korea, Mandarin, Thailand, dan Filipina.
- Mode Soramimi atau plesetan offline: src/lib/phonetics/soramimi.ts berbasis beam search lintas batas kata dengan 11 kamus frekuensi di public/models/soramimi/.
- Terjemahan lirik opsional: endpoint POST /api/translate memakai src/lib/translate/provider.ts dengan Gemini 3.5 Flash Lite sebagai jalur utama saat GEMINI_API_KEY aktif, lalu jatuh ke Google Translate gtx dan MyMemory bila key kosong atau kuota habis.

Papan skor evolusi komponen utama:

| Komponen | Kondisi awal | Kondisi sekarang di Wave 4B-1 | Target Wave 4B-2 dan seterusnya |
| --- | --- | --- | --- |
| ipa_to_indo.onnx | Validasi sintetis 99,92%, probe unseen 62,3% atau 33/53 kata, en-gb 1/5 | Belum ditimpa, baseline held-out 216 kata: Word EM 77,3% atau 167/216, CER 5,1% | Latih ulang 2 tahap dengan korpus espeak 72.000 kata plus silver Gemini, target Word EM di atas 88% dan CER di bawah 3%, uji kuantisasi INT8 |
| acronym_clf.onnx | Raw 70,0% atau 21/30, non-kamus 7/11 | Raw 90,6% atau 29/32, runtime 100,0% atau 32/32, ukuran 18,9 KB | Jaga akurasi di atas 95% pada token karaoke baru tanpa menambah ukuran di atas 40 KB |
| entity_ner.onnx | Raw tanpa kamus 76,9% atau 20/26, runtime 20/26 | Raw tanpa kamus 96,7% atau 29/30, runtime 100,0% atau 30/30, ukuran 16,4 KB | Uji pada korpus lirik asli multibahasa agar kata langka awal baris tidak ikut membeku |
| Voice en-gb eSpeak | Kode en-gb mengembalikan error 2 dan diam-diam jatuh ke voice en-us | Dipetakan ke en-gb-x-rp kode 0, IPA British RP aktif di runtime dan exporter | Pastikan akurasi en-gb ikut naik di model fonetik baru |
| detector.ts | Prior en-us 0,25 menjatuhkan frasa pendek Indonesia ke Inggris atau Spanyol | 24/24 lolos pada uji adversarial 7 bahasa Latin | Perluas uji untuk lirik campur tiga bahasa dan slang pendek |
| Soramimi 11 bahasa | Tanpa bobot frekuensi sehingga kata langka psi dan od menang | Ranking frekuensi wordfreq aktif, filter kata langka di 11 kamus | Tambah variasi frasa populer dan evaluasi uji dengar manusia |
| /api/translate | Literal per baris via Google gtx dan MyMemory tanpa konteks lagu | Slot Gemini 3.5 Flash Lite terpasang dengan circuit breaker 429, 503 maks 15 detik, dan 401/403 plus fallback gratis | Verifikasi live di lingkungan produksi setelah GEMINI_API_KEY aktif |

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

## 4. Galeri sebelum vs sesudah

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

### Perbaikan voice en-gb dan baseline error ipa_to_indo.onnx untuk Wave 4B-2

Dengan voice en-gb-x-rp aktif, water Inggris UK berubah dari wore menjadi wote, chance berubah dari cens menjadi cans, dan sorry berubah dari sari menjadi sori. Daftar error ipa_to_indo.onnx lama yang masih tersisa pada eval_multilang_gold.json dan menjadi target utama training Wave 4B-2:

| Bahasa | Kata | IPA asli espeak-ng.js | Output ONNX sekarang | Target gold |
| --- | --- | --- | --- | --- |
| en-us | memories | m_ˈɛ_m_ɚ_ɹ_i_z | memerriz | memoris |
| en-us | beautiful | b_j_ˈuː_ɾ_i_f_əl | byudifel | byutiful |
| en-us | forever | f_ɚ_ɹ_ˈɛ_v_ɚ | ferrever | forever |
| en-us | because | b_ɪ_k_ˈʌ_z | bikaz | bikoz |
| en-us | rhythm | ɹ_ˈɪ_ð_ə_m | ridem | ritem |
| en-gb | schedule | ʃ_ˈɛ_d_j_uː_l | syedyul | syejul |
| en-gb | tomorrow | t_ə_m_ˈɒ_ɹ_əʊ | temorow | tumorow |
| en-gb | forever | f_ə_ɹ_ˈɛ_v_ɐ | fereve | foreve |
| fr-fr | maintenant | m_ɛ̃_t_n_ˈɑ̃ | mengtnang | mengtenang |
| fr-fr | ensemble | ɑ̃_s_ˈɑ̃_b_l | angsangbl | angsambl |
| de | zurück | ts_uː_r_ˈʏ_k | tsurik | tsuryuk |
| es | gracias | ɡ_ɾ_ˈa_θ_j_a_s | grasyas | grasias |

## 5. Keputusan arsitektur dan pelajaran penting

- Tetap offline-first di Web Worker dengan watchdog 10 detik. Inferensi fonetik terjadi per baris dan per ketukan lagu. Memanggil LLM untuk transliterasi langsung akan menambah latensi, biaya token, serta risiko gagal saat koneksi lemah. Model ONNX lokal 3,9 MB ditambah 35 KB model pendukung memberi respons instan setelah sekali diunduh ke cache dugonginaja-assets-v2.
- Jalankan public/espeak/espeak-ng.js langsung di Node sebagai sumber IPA tunggal. Sistem pengembangan macOS ini tidak memiliki binary espeak-ng CLI, dan library Python phonemizer belum terpasang. Memakai file JS dan data WASM yang sama dengan browser menghilangkan selisih simbol fonem antara training dan inferensi.
- Pisahkan held-out set eval_multilang_gold.json secara ketat. Pengalaman angka palsu 99,92% membuktikan bahwa validasi pada split kata acak yang dilabeli fungsi aturan yang sama tidak mengukur kualitas dunia nyata. Pemblokiran otomatis di lexicon_builder.py dan phonology_data.py menjaga skor benchmark tetap jujur.
- Gunakan Gemini hanya pada dua titik bernilai tinggi: terjemahan lirik kontekstual di server route /api/translate dengan fallback gratis, dan skrip panen label silver offline ml-training/harvest_gemini_silver.py. Pengguna tetap bebas memakai aplikasi tanpa API key, dan kualitas ejaan santai dapat terus membaik tanpa biaya runtime fonetik.
- Jangan percaya nama alias bahasa di pustaka WASM tanpa memeriksa kode balik. Kasus en-gb yang mengembalikan kode 2 dan jatuh senyap ke en-us menjadi pelajaran untuk selalu memvalidasi kode balik set_voice dengan assert pada skrip ekspor dan pengujian.
- Simpan daftar kata umum bersama di satu tempat. entity_ner.onnx tidak akan pernah menggeneralisasi nama artis baru di awal baris dari fitur posisi kalimat saja, sehingga pembacaan COMMON_WORDS_RAW langsung dari file TypeScript oleh script Python menjaga paritas fitur 1:1.

## 6. Roadmap evolusi berikutnya

Slot ini disiapkan untuk diisi ketika Wave 4B-2 dan fase lanjutan selesai:

- Panen label silver Gemini: jalankan ml-training/harvest_gemini_silver.py --limit 2400 --batch-size 45 --sleep-sec 1.2 setelah GEMINI_API_KEY aktif di .env.local. Catat jumlah entri akhir, distribusi per bahasa, dan jumlah kegagalan batch di ml-training/datasets/gemini_silver_corpus.jsonl.
- Training 2-tahap ipa_to_indo.onnx pada Wave 4B-2:
  - Tahap 1 pre-training memakai korpus zero-skew espeak_ipa_corpus.jsonl sebanyak 72.000 kata lintas 6 bahasa Latin ditambah penanganan geminat Italia l_l dari espeak-ng.js.
  - Tahap 2 fine-tuning memakai label silver Gemini terverifikasi dan aturan pembersihan ejaan Dugong yang konsisten.
  - Putuskan nasib dead head foreignness_score: sambungkan kembali ke ForeignHintPopover.tsx atau pangkas loss head tersebut agar kapasitas model fokus pada grafem.
  - Putuskan apakah bahasa ko dan ja tetap dilepas dari ipa_to_indo.onnx selama runtime masih memakai jalur bypass native.
  - Bandingkan FP32 vs kuantisasi dinamis INT8: ukuran file MB, latensi inferensi WASM di perangkat seluler di bawah watchdog 10 detik, serta skor Word EM dan CER per bahasa di eval_multilang_gold.json sebelum vs sesudah.
- Evaluasi lanjutan:
  - Tambah pengujian perangkat asli iPhone Safari iOS untuk redirect OAuth Spotify, audio routing, safe area, dan performa Web Worker Soramimi.
  - Ekspansi eval set manusia di luar 216 kata Latin termasuk sampel lirik Asia dan frasa campuran tiga bahasa.
  - Ajukan Extended Quota Mode di Spotify Developer Dashboard bila login publik dibutuhkan di luar batas 25 akun allowlist.
  - Persiapan Fase 4 Monorepo untuk memisahkan packages/phonetic-engine setelah akurasi model stabil.

## 7. Aturan pemeliharaan dokumen

- Setiap kali ada perubahan model ONNX, dataset training, kamus pengecualian, prompt LLM, atau metrik akurasi baru, tambahkan entri kronologi baru beserta hash commit dan tanggal di bagian 3.
- Perbarui tabel papan skor di bagian 1 serta galeri contoh nyata di bagian 4 hanya dengan angka dan output yang terverifikasi dari perintah evaluasi terbaru.
- Jangan pernah menempelkan API key, potongan secret, atau isi file .env.local ke dalam dokumen ini maupun log verifikasi.
