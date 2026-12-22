# Fase 5: rapikan pengalaman pakai dan buka banyak bahasa

Audit 22 Desember 2026 pada commit `16bcf7d`. Audit visual dibaca dari kode; angka ukur di browser dicatat saat Gate 4.

## A. dugonginaja

### A1. Bug animasi

| Bug | Bukti | Perbaikan |
| --- | --- | --- |
| Lirik melompat saat jeda instrumental | Pil hitung mundur disisipkan di alur baris (`KaraokeView.tsx`, `mb-3`) | Tempatkan di ruang yang sudah dipesan, animasikan opacity saja |
| Kedip saat baris aktif berganti | `backdrop-blur` dan `box-shadow` muncul mendadak di baris aktif | Hapus blur per baris; sorotan memakai lapisan yang hanya berubah opacity |
| Beban gambar per kata | `KaraokeWordSpan.tsx` menganimasikan `filter: drop-shadow` | Hanya warna, transform, dan opacity |
| Gulir tetap halus saat gerak dikurangi | `scrollIntoView({behavior:'smooth'})` tanpa cek | `auto` bila `prefers-reduced-motion` |
| Lembar bawah sulit ditutup | `MobileSheet.tsx` tanpa Escape, tanpa tombol tutup, tanpa kunci gulir | Tombol tutup 44px, Escape, fokus kembali ke pemicu, gulir latar terkunci |
| Arti terpotong | Baris terjemahan memakai `truncate` | Boleh dua baris, tinggi dipesan |

`transition-all` dan `ease-linear` sudah 0 di kedua aplikasi. Pertahankan.

### A2. Jangkauan jempol

Hitungan baris kontrol di bawah 44px: `KaraokeView` 58, `GlobalBottomPlayer` 16, `TeleprompterView` 15, `TeksView` 12, `TopBar` 11, `OutputPane` 6.

- Di layar < 768px semua kontrol minimal 44px, jarak minimal 8px.
- Di panggung karaoke, tombol Pengaturan pindah dari kanan atas ke baris bawah, dekat pemutar.
- Baris mode dipisah: ganti mode selalu terlihat, sisanya masuk Pengaturan.
- Pengaturan aplikasi (tema, partikel, arti, bahasa) punya satu pintu dari bilah atas.
- Tidak ada isi di bawah pemutar atau home indicator: padding bawah mengikuti tinggi dok ditambah `env(safe-area-inset-bottom)`.

Dasarnya: tombol tutup yang terlihat pada [bottom sheet](https://www.nngroup.com/articles/bottom-sheet/) dan target sentuh [48dp](https://support.google.com/accessibility/android/answer/7101858).

### A3. Yang ditiru dari produk lain

- Apple Music menaruh [cara baca dan arti di bawah lirik asli](https://www.idownloadblog.com/2025/07/15/how-to-use-lyrics-translation-pronunciation-apple-music/), dan lirik asli bisa disembunyikan. Urutan dugonginaja sudah sama; pertahankan dan perjelas ukurannya.
- Login musik bersifat tambahan. Fitur inti jalan tanpa akun.

### A4. Yang tidak boleh rusak

Lirik lima lapis, Tempel Lirik, tombol Arti, Spotify dengan cadangan YouTube, Plesetan 11 kamus.

## B. english-app

### B1. Aturan pemenggalan baris

| Elemen | Aturan |
| --- | --- |
| Judul, subjudul, label kartu, balon maskot | `text-wrap: balance` |
| Deskripsi pendek | `text-wrap: pretty`, maks 2 baris di 390px |
| Tombol 3D, pil, tab, lencana | `whitespace-nowrap`, teks maks 3 kata |

`balance` hanya bekerja untuk [blok pendek, sekitar enam baris di Chromium](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/text-wrap), dan tidak dipasang ke semua elemen.

### B2. Anggaran teks

| Tempat | Batas |
| --- | --- |
| Judul hero | 8 kata |
| Subjudul | 16 kata |
| Kartu fitur | Judul 4 kata, isi 12 kata |
| Kartu unit | Judul 5 kata, isi 10 kata |
| Instruksi latihan | 8 kata |
| Balon maskot | 9 kata |

### B3. Ganti istilah teknis

| Lama | Baru |
| --- | --- |
| IPA, phonetic, fonetik | Cara baca |
| STT | Cek ucapanmu |
| TTS | Dengar suara |
| WASM, ONNX, engine, mesin baca | (hapus) atau "suara dan cara baca" |
| flap T | Huruf 't' di tengah dibaca ringan seperti 'd' |
| rhotic, "r" rhotic | Huruf 'r' di akhir terdengar jelas |
| schwa, vokal netral | dibaca 'e' pendek |
| vokal, konsonan | huruf hidup, huruf mati, atau sebut hurufnya |
| token | kata |
| Sinkronisasi Lirik (Offset) | Geser waktu lirik |
| SRT, LRC, bertimestamp | Lirik dengan waktu |
| Bilingual | Dua bahasa |
| prediksi model | cara baca awal |

Dijaga tes yang membaca teks JSX dan string tampilan.

### B4. US/UK hanya di Pengaturan

Dihapus dari header landing, header aplikasi, rel kanan, pelajaran, dan latihan. Pengaturan ada di `/settings`, bisa dibuka dari Profil dan menu desktop. Pilihan aksen hanya muncul bila kursus aktif Inggris.

Isi Pengaturan: bahasa belajar, aksen Inggris, efek suara, target harian, tema, teman belajar, cadangan progres.

### B5. Kontrak data

```ts
type CourseId = 'en'|'ko'|'ja'|'id'|'fr'|'es'|'de'|'zh'|'it'|'ar'|'ru'|'th'|'pt'|'nl'|'vi'|'tl';

interface CourseMeta {
  id: CourseId;
  name: string;            // "Korea"
  nativeName: string;      // "한국어"
  tier: 'main' | 'more';   // Bahasa Utama | Bahasa Lainnya
  speechLocale: string;    // "ko-KR"
  dir: 'ltr' | 'rtl';
  tokenJoiner: '' | ' ';   // '' untuk Jepang, Mandarin, Thai
  readingLabel: string;    // "Cara baca"; Indonesia: "Versi santai"
}

interface LessonPhrase { id: string; text: string; reading?: string; meaning: string; tip?: string; usNote?: string; ukNote?: string }
interface CourseUnit   { id: string; order: number; title: string; description: string; lessons: LessonItem[] }

interface UserCourseProgress { xp; completedLessonIds; lessonScores; claimedChestUnitIds; mistakes; savedPhrases }
```

- Satu kunci penyimpanan per bahasa: `belajar-course-<CourseId>-v1`. Permata, hati, streak, misi, dan lencana tetap milik orangnya, dipakai bersama.
- Progres lama `englishapp-progress-v1` dipindahkan ke `en` sekali, tanpa kehilangan XP. Kunci lama tidak dihapus.
- Duolingo juga [menyimpan progres per kursus](https://blog.duolingo.com/add-new-course/).

### B6. Daftar bahasa

| Kelompok | Bahasa | Suara | Isi |
| --- | --- | --- | --- |
| Utama | Inggris | en-US / en-GB | 3 unit, 8 pelajaran |
| Utama | Korea | ko-KR | 3 unit, 8 pelajaran |
| Utama | Jepang | ja-JP | 3 unit, 8 pelajaran |
| Utama | Indonesia (baku dan santai) | id-ID | 3 unit, 8 pelajaran |
| Lainnya | Prancis, Spanyol, Jerman, Italia, Portugis, Belanda | fr-FR, es-ES, de-DE, it-IT, pt-BR, nl-NL | 1 unit, 3 pelajaran |
| Lainnya | Mandarin, Thailand, Vietnam, Filipina, Rusia | zh-CN, th-TH, vi-VN, fil-PH, ru-RU | 1 unit, 3 pelajaran |
| Lainnya | Arab, kanan ke kiri | ar-SA | 1 unit, 3 pelajaran |

Total 16. Tiap pelajaran berisi 3 kalimat, 2 kuis arti, 1 susun kata. Tidak ada unit kosong atau "segera hadir".

Cara baca ditulis tangan dengan ejaan Indonesia. Untuk bahasa yang didukung mesin baca proyek, hasil tulis tangan dibandingkan dengan keluaran mesin saat ditulis. Penutur asli belum meninjaunya; itu dicatat sebagai risiko.

Bila ponsel tidak punya suara bahasa itu, tombol Dengar memberi pesan ramah dan pelajaran tetap bisa selesai.

### B7. Pemilih bahasa

Bendera SVG multiwarna sendiri, bukan emoji. Lembar bawah di ponsel, dialog di desktop. Dua kelompok: Bahasa Utama dan Bahasa Lainnya. Setiap baris menampilkan nama, nama asli, dan XP bahasa itu.

## C. Gerbang

1. Tes: maskot 124, kurikulum, anti istilah teknis, auth, held-out.
2. `npm run typecheck` 5/5.
3. Build produksi terisolasi kedua aplikasi.
4. QA langsung di 1440×900, 1024×768, 390×844; terang, gelap, gerak dikurangi.
5. Commit bertema, push, cek Vercel tanpa mengubah apa pun.
