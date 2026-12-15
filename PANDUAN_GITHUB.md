# Panduan GitHub Pages — Aplikasi Guru SD Bina Bangsa 01

Panduan ini untuk memasang aplikasi sekolah di **GitHub Pages (gratis, sudah HTTPS)**.
Login memakai **email Google pribadi** masing-masing Guru Kelas, Guru Mapel, TU, dan
Kepala Sekolah. Data sekolah tersimpan sebagai **satu file bersama di Google Drive**
(`data-sekolah.json`), ditambah cadangan pribadi di Drive masing-masing pengguna.

> **Penting, baca dulu:** GitHub Pages hanya menjalankan halaman statis — tidak ada
> server dan database pusat. Data bersama bergantung pada **satu file Drive yang
> dibagikan Kepala Sekolah** ke email guru/TU. Semua yang diberi akses bisa mengubah
> file itu, jadi bagikan hanya ke email guru/TU sekolah. Bila dua orang menyimpan
> bersamaan, aplikasi memberi peringatan dan menawarkan muat ulang data terbaru.

Urutan besar: **1) buat akun GitHub → 2) buat repository → 3) unggah file →
4) aktifkan GitHub Pages → 5) buat Client ID Google → 6) isi config.js →
7) login pertama Kepala Sekolah → 8) bagikan file data ke guru/TU.**

---

## Langkah 1 — Buat akun GitHub (sekali saja)

1. Buka https://github.com/signup
2. Daftar dengan email pribadi (disarankan email Kepala Sekolah/admin sekolah).
3. Pilih username yang rapi, misalnya `sdbinabangsa01` — username ini menjadi
   bagian alamat aplikasi: `https://sdbinabangsa01.github.io/...`
4. Verifikasi email sampai bisa masuk ke github.com.

## Langkah 2 — Buat repository

1. Di github.com klik tombol **+** (kanan atas) → **New repository**.
2. **Repository name:** `aplikasi-guru-sd-bina-bangsa-01`
   (alamat aplikasi nanti: `https://USERNAME.github.io/aplikasi-guru-sd-bina-bangsa-01/`)
3. Pilih **Public** (GitHub Pages gratis hanya untuk repository public).
   Tenang: yang public hanya kode aplikasinya, **data siswa tidak ada di GitHub** —
   data ada di Google Drive.
4. Jangan centang README/gitignore/license. Klik **Create repository**.

## Langkah 3 — Unggah file aplikasi

1. Ekstrak ZIP `aplikasi-guru-sd-bina-bangsa-01-github.zip` di komputer/HP.
2. Di halaman repository kosong, klik tautan **uploading an existing file**
   (atau tombol **Add file → Upload files**).
3. Seret **semua isi folder** hasil ekstrak (bukan foldernya): `index.html`,
   `config.js`, `app-github.js`, `manifest.webmanifest`, `sw.js`, `offline.html`,
   `.nojekyll`, `PANDUAN_GITHUB.md`, `README.md`, dan folder `assets`.
   - Berkas `.nojekyll` mungkin tersembunyi di pengelola file; bila tidak ikut
     terunggah, buat manual: **Add file → Create new file**, nama `.nojekyll`,
     isi dikosongkan, lalu **Commit**.
4. Klik **Commit changes**. Tunggu sampai semua file tampil di repository.

## Langkah 4 — Aktifkan GitHub Pages

1. Di repository, buka **Settings** (tab atas) → menu kiri **Pages**.
2. Bagian **Build and deployment → Source:** pilih **Deploy from a branch**.
3. **Branch:** `main`, folder `/ (root)`, lalu klik **Save**.
4. Tunggu 1–3 menit, muat ulang halaman Settings → Pages. Akan tampil alamat:
   `https://USERNAME.github.io/aplikasi-guru-sd-bina-bangsa-01/`
5. Buka alamat itu. Halaman login aplikasi dengan logo sekolah harus tampil.
   (Tombol login Google belum bisa dipakai sebelum Langkah 5–6; mode lokal
   bisa dicoba untuk melihat tampilan.)

## Langkah 5 — Buat Client ID Google (login email + Drive)

Dikerjakan sekali oleh Kepala Sekolah/admin dengan akun Google-nya.

1. Buka https://console.cloud.google.com/ lalu masuk.
2. Klik pemilih proyek (atas) → **New Project** → nama
   `Aplikasi Guru SD Bina Bangsa 01` → **Create**. Pastikan proyek itu yang aktif.
3. Aktifkan Drive API: menu **APIs & Services → Library** → cari
   **Google Drive API** → **Enable**.
4. Atur layar persetujuan: **APIs & Services → OAuth consent screen**
   - User type: **External** → **Create**.
   - App name: `Aplikasi Guru SD Bina Bangsa 01`, email dukungan: email Anda,
     email kontak pengembang: email Anda → **Save and Continue** sampai selesai.
   - Pada **Test users**, tambahkan email Kepala Sekolah, TU, dan guru-guru
     yang akan memakai aplikasi (selama aplikasi belum dipublikasikan Google,
     hanya email test user yang bisa login; maksimal 100 email).
   - Nanti bila sudah mantap, klik **Publish app** agar semua email bisa masuk
     (Google mungkin meminta verifikasi karena aplikasi mengakses Drive).
5. Buat Client ID: **APIs & Services → Credentials → Create Credentials →
   OAuth client ID**
   - Application type: **Web application**
   - Name: `Aplikasi Guru SD Bina Bangsa 01 Web`
   - **Authorized JavaScript origins** → **Add URI**, isi alamat GitHub Pages
     **tanpa** garis miring di akhir dan tanpa nama repository, contoh:
     `https://sdbinabangsa01.github.io`
   - Authorized redirect URIs: **kosongkan** (aplikasi ini memakai token model
     di browser, tidak butuh redirect).
   - Klik **Create**. Salin **Client ID** yang tampil
     (bentuknya `1234567890-xxxx.apps.googleusercontent.com`).
6. (Opsional, untuk tombol "Pilih File Data yang Dibagikan"/Google Picker)
   - **Credentials → Create Credentials → API key**, salin API key-nya.
   - Catat **Project number** di **IAM & Admin → Settings**.
   - Bila tidak diisi, guru tetap bisa masuk selama file data bersama sudah
     dibagikan dan terlihat oleh aplikasi.

## Langkah 6 — Isi config.js

1. Di repository GitHub, klik berkas **`config.js`** → ikon pensil (**Edit**).
2. Ganti `ISI_GOOGLE_CLIENT_ID_ANDA_DI_SINI` dengan Client ID dari Langkah 5.
   Bila memakai Picker, isi juga `GOOGLE_API_KEY` dan `GOOGLE_APP_ID`.
3. Klik **Commit changes**. Tunggu 1–2 menit agar GitHub Pages memperbarui.
4. Buka lagi alamat aplikasi, klik **Masuk dengan Google**, pilih email
   Kepala Sekolah, dan izinkan akses Drive yang diminta.

## Langkah 7 — Login pertama Kepala Sekolah

1. Kepala Sekolah masuk dengan email Google pribadinya.
2. Karena file data bersama belum ada, aplikasi menawarkan
   **"Saya Kepala Sekolah Pertama — Buat File Data Bersama"**. Klik itu.
   File `data-sekolah.json` dibuat di folder Drive
   **"Aplikasi Guru SD Bina Bangsa 01"** milik Kepala Sekolah.
3. Pilih jenis data **Kepala Sekolah** → **Simpan & Masuk Aplikasi**.
   Kepala Sekolah pertama langsung aktif dan bisa mengakses semua menu.
4. Data awal masih **data contoh**. Sebelum mengisi data asli, buka menu
   **Data & Google Drive → Kosongkan Data Contoh**, lalu impor data siswa
   per kelas dari Excel di menu Data Siswa.

## Langkah 8 — Bagikan file data ke guru & TU

1. Kepala Sekolah (atau TU yang sudah aktif) buka menu
   **Data & Google Drive → Bagikan File Data Bersama**.
2. Tulis email guru/TU satu per satu → **Bagikan ke Email Ini**.
   Penerima mendapat akses mengubah file data bersama.
3. Jangan lupa tambahkan email mereka sebagai **Test users** di Google Cloud
   (Langkah 5.4) selama aplikasi belum dipublish.
4. Guru/TU membuka alamat aplikasi, **Masuk dengan Google** memakai email
   pribadinya, lalu memilih jenis datanya:
   - **Guru Kelas:** pilih rombel yang diampu (1A–6D) → langsung aktif,
     hanya mengakses kelasnya.
   - **Guru Mapel:** pilih mata pelajaran + centang rombel yang diajar →
     langsung aktif, hanya kelas/mapelnya.
   - **TU / Kepala Sekolah:** menunggu persetujuan Kepala Sekolah di menu
     **Akun Pengguna**, setelah disetujui bisa mengakses **semua aplikasi**.
5. Bila guru melihat pesan file data belum terlihat, minta Kepala Sekolah
   memastikan file sudah dibagikan ke email yang sama persis, lalu guru
   masuk lagi; atau gunakan tombol **Pilih File Data yang Dibagikan**
   (butuh API key + App ID pada Langkah 5.6).

## Memasang di HP (PWA & APK)

- **PWA (disarankan):** buka alamat GitHub Pages di **Chrome HP** → menu ⋮ →
  **Instal aplikasi / Tambahkan ke layar utama**. Ikon logo sekolah muncul di
  layar utama dan aplikasi terbuka layar penuh. Di iPhone: Safari → tombol
  Bagikan → **Tambahkan ke Layar Utama**.
- **APK yang sudah ada:** buka APK, isi alamat aplikasi dengan alamat
  GitHub Pages (`https://USERNAME.github.io/aplikasi-guru-sd-bina-bangsa-01/`),
  lalu masuk. Catatan: Google kadang menolak login dari dalam APK; bila itu
  terjadi, pakai PWA dari Chrome karena login Googlenya paling aman.

## Cara data tersimpan

- Setiap perubahan otomatis disimpan (beberapa detik setelah diubah) ke file
  bersama `data-sekolah.json` di Drive; statusnya tampil di kanan atas dan di
  menu **Data & Google Drive**, lengkap dengan tombol **Simpan Sekarang** dan
  **Muat Ulang dari Drive**.
- Salinan cadangan pribadi `cadangan-pribadi-EMAIL.json` ikut diperbarui di
  folder Drive masing-masing pengguna.
- Bila Drive gagal/tidak terhubung, aplikasi menyimpan cadangan di perangkat
  (localStorage) dan memberi peringatan. **Mode lokal** (tanpa login Google)
  datanya hanya ada di perangkat itu — cocok untuk mencoba, bukan untuk data
  bersama sekolah.
- File data siswa hasil unduhan/impor **hanya berisi data siswa**; nilai berada
  di file terpisah di menu Nilai & Analisis. Unduhan lain: Excel untuk data
  tabel, Word untuk data tulisan, lewat menu Unduh & Simpan Data.
- **Pembuatan Soal:** menu **Pembuatan Soal** untuk membuat paket soal
  Ulangan Harian, Ulangan Tengah Semester, Ulangan Akhir Semester, PR, dan
  Latihan (kelas 1A–6D, semua mata pelajaran, semester, tanggal, waktu, dan
  petunjuk), dikaitkan dengan Tujuan Pembelajaran Kurikulum Merdeka sesuai
  kelas dan mata pelajaran. Butir soal bisa pilihan ganda (A–D), isian
  singkat, dan uraian, masing-masing dengan kunci/pedoman jawaban, skor, dan
  TP terkait; butir bisa ditambah, diubah, dihapus, diduplikat, dan diurutkan
  naik-turun, total skor terhitung otomatis. Paket tersimpan di **bank soal**
  pada data bersama Drive (guru hanya kelas/mata pelajarannya; TU dan Kepala
  Sekolah melihat semua) dan bisa dicari/difilter per kelas, mata pelajaran,
  dan jenis. Dari daftar paket bisa diunduh **lembar soal Word** siap cetak
  (kop sekolah, nama/tanggal/kelas, petunjuk, tanpa kunci), **kunci jawaban
  Word** terpisah, dan **bank soal Excel**. Satu paket bertanda **[CONTOH]**
  disertakan sebagai contoh dan ikut terhapus saat data contoh dikosongkan.
- **Import Soal:** di menu **Pembuatan Soal** ada panel **Import Soal** untuk
  memasukkan butir soal tanpa mengetik satu-satu, dari empat cara:
  **Excel/CSV** (.xlsx/.xls/.csv), **Word** (.docx), **berkas teks** (.txt),
  atau **tempel teks soal** langsung dari Word/WhatsApp/AI ke kotak yang
  disediakan. Ketuk **Unduh Format Excel** untuk format tabel (satu baris
  satu butir: Jenis Soal Pilihan Ganda/Isian Singkat/Uraian, Pertanyaan,
  Pilihan A–D, Kunci Jawaban — untuk pilihan ganda cukup huruf A–D — Skor,
  dan Tujuan Pembelajaran), atau **Unduh Format Word** untuk format tulisan
  (soal bernomor `1.`, pilihan `a.`–`d.` di bawahnya, lalu baris `Kunci: B`;
  isian/uraian tanpa pilihan cukup baris `Kunci:`/`Pedoman:`; judul, kelas,
  dan mata pelajaran boleh ditulis di baris paling atas). Format Word yang
  sudah diisi disimpan sebagai **Word Document (.docx)** lewat
  File → Save As; berkas .doc lama tidak bisa dibaca aplikasi. Setelah
  berkas dipilih atau teks ditempel, aplikasi menampilkan **pratinjau**:
  periksa daftar butirnya, hapus butir yang tidak perlu, dan perhatikan
  butir bertanda **kuning** yang kunci/pilihannya belum lengkap (tetap bisa
  dimasukkan dan dilengkapi di editor). Soal contoh dan soal dobel otomatis
  dilewati; baris yang tidak valid dilaporkan nomor dan alasannya. Ketuk
  **Masukkan sebagai Paket Baru** (atau **Tambahkan ke Paket Ini** di dalam
  editor paket yang sedang dibuka), lalu periksa dan edit judul, jenis,
  kelas, mata pelajaran, TP, butir, kunci, dan skornya, dan ketuk
  **Simpan ke Bank Soal**. Berkas **bank soal Excel** hasil unduhan aplikasi
  ini juga bisa diimpor kembali. Import tetap menghormati hak akses: Guru
  Kelas hanya rombelnya, Guru Mapel hanya mata pelajaran dan rombel yang
  diajar, TU dan Kepala Sekolah semua.
## Pemecahan masalah

- **"Error 400: origin_mismatch" / "redirect_uri_mismatch":** Authorized
  JavaScript origins di Google Cloud belum sama persis. Isi hanya
  `https://USERNAME.github.io` (tanpa `/nama-repo`, tanpa garis miring akhir),
  simpan, tunggu beberapa menit, coba lagi.
- **"Access blocked: app not verified" / email tidak bisa masuk:** email itu
  belum ditambahkan sebagai **Test users** (Langkah 5.4), atau aplikasi perlu
  di-Publish. Layar peringatan "Google hasn't verified this app" bisa
  dilanjutkan lewat **Advanced → Go to ... (unsafe)** untuk pengguna test.
- **Popup login diblokir/tidak muncul:** izinkan popup untuk alamat aplikasi
  di browser, matikan pemblokir popup, atau buka lewat Chrome langsung
  (bukan dari dalam aplikasi chat). Di APK yang ditolak Google, pakai PWA.
- **Halaman 404 di GitHub Pages:** pastikan Settings → Pages sudah
  `main` + `/ (root)`, berkas `index.html` ada di akar repository, dan tunggu
  beberapa menit setelah commit.
- **Perubahan config.js belum terasa:** tunggu 1–2 menit, lalu muat ulang
  dengan Ctrl+Shift+R (komputer) atau tutup-buka PWA (HP).
- **Guru tidak melihat data bersama / data berbeda-beda:** kemungkinan file
  belum dibagikan ke emailnya, atau guru membuat file sendiri. Periksa di
  menu Data & Google Drive statusnya "terhubung", dan pastikan semua memakai
  file `data-sekolah.json` milik Kepala Sekolah yang sama.
- **Data berubah oleh pengguna lain:** aplikasi menawarkan muat ulang sebelum
  menimpa. Biasakan klik **Muat Ulang dari Drive** sebelum mengedit banyak
  data, dan hindari dua orang mengedit bersamaan.

## Batasan yang perlu diketahui

- Tanpa server/database pusat: keamanan data bersama bergantung pada siapa saja
  yang diberi akses file Drive. Cabut akses dari Drive bila guru pindah tugas.
- Peran Guru/TU/Kepala Sekolah diatur di dalam file data bersama; pengguna
  yang punya akses mengubah file secara teknis bisa mengubah isinya di luar
  aplikasi. Untuk sekolah kecil ini biasanya cukup, tetapi bukan pengaman
  tingkat server seperti versi hosting PHP/MySQL.
- Repository GitHub bersifat public (kode aplikasi terlihat), tetapi tidak ada
  data siswa, kata sandi, atau Client Secret di dalamnya. Client ID memang
  boleh tampil di kode browser.
