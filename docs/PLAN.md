# Roadmap UI `apps/english-app` (Referensi Duolingo)

Sumber referensi lokal: `referensiduo/deskripsi.md` (screenshot PNG/JPG lokal di `referensiduo/` diabaikan oleh `.gitignore`).

## Prinsip Adaptasi
- Ambil struktur layout, ritme gamifikasi, tombol 3D taktil (punya ketebalan/lip bawah), dan kehadiran maskot yang hidup.
- Pertahankan identitas visual DugonginAja (paritas Light & Dark Mode) dan 4 maskot lokal (`Vanvan`, `Grivin`, `Jejes`, `Zazam`).
- Jangan tiru paywall atau iklan berbayar; ganti slot tersebut dengan jembatan ke DugonginAja Karaoke, mode aksen US vs UK, dan progres fonetik offline.

## Animasi Khusus Wajib
- **Landing Page (Ponsel Berputar & 4 Maskot Keluar Radial):**
  1. State awal: ponsel 3D flat-geometric miring dengan layar putih dan wajah maskot utama mengintip di tengah layar.
  2. Transisi masuk/loop: ponsel berputar/rebah miring (rotasi 3D perspektif), lalu `Vanvan`, `Grivin`, `Jejes`, dan `Zazam` menyembul keluar secara radial dari dalam layar ponsel bersama elemen koin/bintang kecil.
  3. Aksesibilitas: wajib menghormati `prefers-reduced-motion` (langsung tampilkan komposisi akhir tanpa rotasi ekstrem).
- **Progress Bar GPU:** seluruh progress bar di Quests, Learn, dan Loading memakai `scaleX` (tanpa animasi `width`, tanpa `transition-all`).

## Urutan Prioritas Implementasi

### Prioritas 1
1. **Landing Page (`/welcome` atau state belum mulai):** Layout 2 kolom (stage animasi ponsel & maskot di kiri, headline 2 baris + 2 tombol 3D taktil bertumpuk di kanan), top bar logo + dropdown bahasa situs, serta bottom strip daftar aksen/bahasa dengan panah `<` `>`.
2. **Layar Loading Maskot:** Layar transisi penuh sesuai tema aktif dengan 1 maskot animasi (idle ceria/bersiul) dan label status kontekstual saat inisialisasi Web Worker `phonetic-engine` (WASM & ONNX).
3. **Upgrade Shell 3-Kolom & Learn Path (`/`):**
   - Sidebar kiri desktop: `LEARN`, `PRACTICE`, `LEADERBOARDS`, `QUESTS`, `SHOP`, `PROFILE`, `MORE`.
   - Panel kanan: stats strip (`US`/`UK`, Streak, Koin/XP, Hearts) + kartu widget (Daily Quests & Jembatan DugonginAja).
   - Kanvas tengah: banner unit + tombol `GUIDEBOOK`, jalur S-curve dengan node 3D (selesai, aktif `START`, peti harta karun, terkunci), maskot samping jalur, serta modal pengumuman/sinkronisasi (`GOT IT!`).
   - Mobile: menyusut menjadi Top Status Bar + Konten Utama + Bottom Tab Bar.

### Prioritas 2
4. **Upgrade Practice Hub (`/practice`):**
   - *Today's Review* (hero card gradien, latihan dengar & shadowing aksen US/UK).
   - *Conversation* (kartu horizontal latihan dengar/bicara cepat).
   - *Your Collections* (kartu `Words` / Bridge Inbox dari DugonginAja dengan badge angka + kartu `Mistakes` untuk review kesalahan).
5. **Halaman Quests (`/quests`):**
   - Banner misi harian dengan maskot, 3 target harian berbasis `localStorage` (Earn 10 XP, Spend 3 minutes learning, Earn 15 Combo Bonus XP), progress bar `scaleX`, peti hadiah, dan kartu `Monthly Badges`.

### Prioritas 3
6. **Halaman Profile (`/profile`) & Modal Pilih Maskot:**
   - Banner profil, identitas user, grid `Statistics` (Day Streak, Total XP, Current League / Lesson selesai), serta modal pilih/kustomisasi maskot pendamping (`Vanvan`, `Grivin`, `Jejes`, `Zazam`).
7. **Halaman Shop (`/shop`) & Leaderboards (`/leaderboards`) [Opsional / Fase Lanjut]:**
   - Shop lokal berbasis koin XP (mis. *Streak Freeze*, tema/stiker maskot) tanpa paywall.
   - Leaderboards liga mingguan + kartu `Set your status` dengan grid stiker ekspresi 2x6 (lokal dulu sebelum ada backend auth).

## Fase 5 (22 Desember 2026)
Selesai: banyak bahasa, Pengaturan, dan login jujur. Rancangannya di `docs/PHASE_5_UX_MULTILANG_SPEC.md`, `docs/AUTH_REALITY_AUDIT.md`, dan `docs/ML_FOOTPRINT_OPTIMIZATION_SPEC.md`.
