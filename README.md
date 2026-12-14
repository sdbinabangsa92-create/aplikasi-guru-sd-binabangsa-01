# Aplikasi Guru SD Bina Bangsa 01 — Versi GitHub Pages

Aplikasi sekolah untuk **Guru Kelas, Guru Mapel, TU, dan Kepala Sekolah**
SD Bina Bangsa 01. Login hanya memakai **email Google pribadi**, data bersama
tersimpan di **Google Drive** (`data-sekolah.json`), dan bisa diinstal di HP
sebagai PWA.

## Cara memasang

Ikuti **[PANDUAN_GITHUB.md](PANDUAN_GITHUB.md)** langkah demi langkah:
buat repository → unggah file → aktifkan GitHub Pages → buat Client ID Google →
isi `config.js` → login pertama Kepala Sekolah → bagikan file data ke guru/TU.

## Isi folder

| Berkas | Fungsi |
|---|---|
| `index.html` | Aplikasi utama (semua menu) |
| `app-github.js` | Login Google, data Drive bersama, peran & persetujuan, PWA |
| `config.js` | Isi `GOOGLE_CLIENT_ID` di sini (dan API key/App ID opsional) |
| `manifest.webmanifest`, `sw.js`, `offline.html` | Instal di HP (PWA) & halaman offline |
| `assets/` | Logo sekolah dan ikon aplikasi |
| `.nojekyll` | Agar GitHub Pages menyajikan file apa adanya |

## Fitur

Dashboard; Data Siswa (impor per kelas 1A–6D dari Excel, format unduhan,
file siswa tanpa nilai); Nilai & Analisis (file nilai terpisah, impor cocok
NISN, rekap per mapel, remedial di bawah KKM); Absen Kelas; Jurnal Kelas;
Catatan Siswa; Jurnal Les Membaca kelas 1–3; Tujuan Pembelajaran Kurikulum
Merdeka kelas 1–6 semua mata pelajaran per fase A/B/C; Tugas & PR;
Kalender & Agenda; Komunikasi Orang Tua (WhatsApp); Catatan Cepat pribadi;
Rekap per Semester; Surat Aktif/Pindah; Inventaris; Pengumuman; Profil;
Pengaturan KKM; Akun Pengguna (persetujuan TU/Kepala Sekolah, khusus
Kepala Sekolah); Unduh & Simpan Data (Excel untuk tabel, Word untuk tulisan).

Hanya **TU dan Kepala Sekolah** yang mengakses semua aplikasi; guru hanya
kelas atau mata pelajarannya.
