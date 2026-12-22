# Audit jujur login dan koneksi akun

Diperiksa 22 Desember 2026 pada commit `16bcf7d`, dari kode, env Vercel (nama variabel saja), dan respons produksi. Login penuh dengan akun nyata tidak diuji: itu butuh akun Spotify pemilik.

## 1. Setiap pintu login

| Lokasi | Tampilan | Status | Kenyataan |
| --- | --- | --- | --- |
| dugonginaja `WelcomeView.tsx` | "Masuk dengan Spotify" | **Asli, ada bug** | PKCE S256 sungguhan ke `accounts.spotify.com` |
| dugonginaja `WelcomeView.tsx` | "Lanjut dengan Google" | **GIMMICK** | Hanya memunculkan teks "segera hadir". Tidak ada kode OAuth Google |
| dugonginaja `WelcomeView.tsx` | "Masuk / Daftar" | **Menyesatkan** | Tidak ada pendaftaran akun di aplikasi ini |
| dugonginaja `WelcomeView.tsx` | "Lanjut sebagai Tamu" | Asli | Masuk ke `/karaoke`, semua fitur jalan lewat YouTube |
| dugonginaja `TopBar.tsx` | "Hubungkan Akun Spotify" | Asli, ada bug | Jalur PKCE yang sama |
| dugonginaja `TopBar.tsx` | "Putuskan Spotify" | Asli | Menghapus token, profil, PKCE, dan cache rekomendasi |
| dugonginaja `SpotifyLibrarySection.tsx` | "Hubungkan Ulang", "Perbarui Izin" | Asli, ada bug | Kegagalan sebelum pindah halaman tidak ditangkap |
| dugonginaja `HomeRecommendations.tsx` | Ajakan hubungkan akun | Asli | Membuka modal yang sama |
| dugonginaja `/auth/spotify/callback` | Halaman kembali | Asli | Tidak punya tombol "Coba lagi" |
| english-app, seluruh halaman | Tidak ada login | Jujur | Progres hanya di `localStorage`, tetapi tidak ada cara mencadangkannya |

## 2. TEMUAN KRITIS

1. **Tombol Google palsu.** Tidak ada client ID, backend, atau callback Google di repo maupun Vercel. Tombol dihapus.
2. **Isi playlist pasti gagal.** `spotify-auth.ts` memanggil `GET /playlists/{id}/tracks`, yang [sudah dihapus Spotify pada Februari 2026](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide). Penggantinya `GET /playlists/{id}/items`.
3. **`limit` pencarian melebihi batas.** Kode mengizinkan sampai 20; batas baru 10 per panduan yang sama.

## 3. Bug alur PKCE

| Bug | Akibat | Perbaikan |
| --- | --- | --- |
| `readPkceState()` memilih `sessionStorage` tanpa mencocokkan `state` | Login di dua tab bisa ditolak padahal sah | Cari catatan yang `state`-nya cocok di kedua penyimpanan |
| Refresh gagal karena internet mati mengembalikan `null` | Pengguna terlihat keluar padahal token masih ada | Bedakan "putus jaringan" dari "ditolak"; pertahankan sesi |
| Dua tab memakai refresh token yang sama | Tab kedua ditolak lalu menghapus sesi tab pertama | Kunci lintas tab, baca ulang token sebelum refresh |
| `localhost` dipakai sebagai redirect | Spotify [hanya menerima HTTPS atau IP loopback](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri) | Pindah ke `127.0.0.1` sebelum login |
| `startSpotifyLogin()` tanpa `catch` | Tombol diam saat gagal | Tampilkan pesan dan tombol coba lagi |
| Error 429 tidak dibaca | Permintaan terus berulang | Hormati `Retry-After`; berhenti bila [kuota habis](https://developer.spotify.com/documentation/web-api/concepts/quota-modes) |
| Pesan mentah: "Token tidak ditemukan", "Spotify API error (400)" | Membingungkan | Bahasa sehari-hari |
| `show_dialog` selalu aktif | Layar izin muncul terus | Hanya saat memperbarui izin |

Yang sudah benar: S256, `state` acak 24 byte dengan masa 10 menit, refresh 2 menit sebelum habis, token hanya di browser pengguna, tanpa client secret.

## 4. Batas dari Spotify, bukan dari kode

- Dev Mode dibatasi [5 pengguna terdaftar per Client ID dan pemiliknya perlu Premium](https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security). Dokumen lama menulis 25; itu sudah usang.
- Akun di luar daftar mendapat 403. Aplikasi menjelaskan ini dan lanjut lewat YouTube.
- Audio Spotify langsung hanya untuk Premium di browser desktop.

## 5. Pengganti login di english-app

Tidak ada backend, jadi tidak ada tombol masuk. Pengaturan mendapat:

- Status "Tersimpan di perangkat ini".
- **Unduh cadangan**: file JSON berisi progres semua bahasa.
- **Pulihkan cadangan**: divalidasi dulu, file rusak ditolak tanpa menyentuh progres lama.

## 6. Langkah manual pemilik

Di [Spotify Developer Dashboard](https://developer.spotify.com/dashboard), buka aplikasi DugonginAja lalu Settings:

1. Redirect URIs harus memuat `https://dugonginaja.vercel.app/auth/spotify/callback` dan `http://127.0.0.1:3000/auth/spotify/callback`.
2. User Management harus memuat email akun Spotify yang boleh masuk.

Kedua hal ini tidak bisa diperiksa dari luar dashboard.

## 7. Syarat selesai

- Nol tombol login palsu di kedua aplikasi, dijaga tes.
- Tes untuk pencocokan `state`, redirect, putus jaringan, refresh ditolak, logout, dan 429.
- Tamu bisa memakai semua fitur tanpa diminta login.
