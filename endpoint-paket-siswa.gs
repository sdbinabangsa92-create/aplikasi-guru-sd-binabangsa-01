/* Endpoint tetap Paket Siswa SD Bina Bangsa 01 (v6).
   Siswa membuka siswa.html tanpa link paket; halaman itu mengambil
   paket dari endpoint ini. Urutan jalur paket:
   1) siswaApp.paketTerbit di data-sekolah.json milik akun sekolah;
   2) file paket yang ID-nya tercatat di data sekolah (DriveApp,
      lalu unduh publik anyone-reader sebagai cadangan);
   3) paket-siswa.json yang dibagikan khusus ke akun sekolah dan
      field oleh = pemilik file (jalur ini yang menyelamatkan paket
      guru yang datanya tersimpan di salinan pribadi);
   4) paket-siswa.json milik akun sekolah sendiri.
   File titipan tanpa kaitan itu tidak diterima.
   ?diagnosis=1 hanya mengembalikan hitungan, tanpa nama/NISN/ID.

   v5 — hasil siswa otomatis (POST):
   - aksi "kirimHasil": siswa mengirim jawaban latihan/tugas. Server
     memeriksa nama+kelas+NISN terhadap hash PBKDF2 paket terbit,
     menghitung ulang nilai dari jawaban + kunci paket (nilai kiriman
     siswa tidak dipercaya), lalu menyimpan antrean di file Drive akun
     sekolah "hasil-siswa-otomatis.json" yang TIDAK dibagikan publik.
   - aksi "ambilHasil"/"tandaiHasil": hanya guru. Token Google guru
     diverifikasi ke Google (email + audience aplikasi guru), lalu
     email harus tercatat sebagai pengguna aktif di data bersama,
     atau email sekolah, atau penerbit paket (oleh) — jalur terakhir
     menolong guru yang datanya belum termigrasi ke file sekolah.
   - GET publik tidak pernah mengembalikan antrean/nama/NISN/nilai.

   v6 — Portal Wali Murid (POST):
   - aksi "ambilWali": orang tua masuk dari wali.html cukup dengan
     nama anak + kelas + NISN (tanpa email, tanpa kode guru, tanpa
     peran guru). Server memeriksa hash PBKDF2 terhadap paket-wali.json
     terbaru yang diterbitkan guru dari Aplikasi Guru, lalu
     mengembalikan HANYA snapshot anak yang cocok (nilai per pertemuan,
     absensi, tugas, catatan, les membaca, agenda). Salah nama/kelas/
     NISN ditolak tanpa data anak apa pun.
   - aksi "cekWaliTerbit": bukti paket wali terbaca untuk guru yang
     baru menerbitkan; hanya jumlah anak + waktu terbit, tanpa data.
   - GET publik tidak pernah mengembalikan data wali.
   Sisa risiko yang jujur: NISN bukan kata sandi. Teman yang tahu
   nama+kelas+NISN siswa lain bisa menyamar mengirim hasil atas
   namanya. Karena itu hanya latihan/tugas biasa, bukan ulangan
   rahasia; guru tetap memeriksa nilai yang masuk. */
var NAMA_FILE_PAKET = 'paket-siswa.json';
var NAMA_FILE_DATA = 'data-sekolah.json';
var APP_ID = 'aplikasi-siswa-sd-bina-bangsa-01';
var EMAIL_PEMILIK = 'sdbinabangsa92@gmail.com';
var UKURAN_MAKS_BYTE = 20 * 1024 * 1024;
var NAMA_FILE_ANTREAN = 'hasil-siswa-otomatis.json';
var APP_ANTREAN_ID = 'antrean-hasil-siswa-sd-bina-bangsa-01';
var CLIENT_ID_GURU = '678673995299-gvbe6k1p8og64cdr9udgp4p84d75fdd6.apps.googleusercontent.com';
var POST_MAKS_BYTE = 300 * 1024;
var ANTREAN_MAKS = 3000;
var NAMA_FILE_PAKET_WALI = 'paket-wali.json';
var APP_WALI_ID = 'portal-wali-murid-sd-bina-bangsa-01';

function doGet(e) {
  try {
    if (e && e.parameter && e.parameter.diagnosis === '1') {
      return json_(diagnosis_());
    }
    var teks = paketTerbaru_();
    if (teks) return teks_(teks);
    return json_({ok:false, belumTerbit:true,
      pesan:'Latihan dari gurumu belum diterbitkan. Minta gurumu menerbitkannya dulu ya.'});
  } catch (err) {
    return json_({ok:false, belumTerbit:false, error:'endpoint_gagal',
      pesan:'Paket latihan belum bisa dimuat. Coba lagi sebentar lagi ya.'});
  }
}
function doPost(e) {
  try {
    var isi = (e && e.postData && e.postData.contents) || '';
    if (!isi || isi.length > POST_MAKS_BYTE) {
      return json_({ok:false, error:'isi_tidak_valid',
        pesan:'Kiriman hasil kosong atau terlalu besar.'});
    }
    var req = JSON.parse(isi);
    if (!req || typeof req !== 'object') throw new Error('bukan objek');
    if (req.aksi === 'kirimHasil') return json_(kirimHasil_(req));
    if (req.aksi === 'ambilHasil') return json_(ambilHasil_(req));
    if (req.aksi === 'tandaiHasil') return json_(tandaiHasil_(req));
    if (req.aksi === 'ambilWali') return json_(ambilWali_(req));
    if (req.aksi === 'cekWaliTerbit') return json_(cekWaliTerbit_());
    return json_({ok:false, error:'aksi_tidak_dikenal',
      pesan:'Perintah tidak dikenal.'});
  } catch (err) {
    return json_({ok:false, error:'endpoint_gagal',
      pesan:'Hasil belum bisa diproses. Coba lagi sebentar lagi ya.'});
  }
}

/* ---------- normalisasi & PBKDF2 (sama persis dengan aplikasi) ---------- */
function normNama_(nama) {
  return String(nama == null ? '' : nama).trim().replace(/\s+/g, ' ').toUpperCase();
}
function normNisn_(nisn) { return String(nisn == null ? '' : nisn).replace(/\D/g, ''); }
function normKelas_(kelas) {
  return String(kelas == null ? '' : kelas).trim().replace(/\s+/g, '').toUpperCase();
}
function hexKeBytes_(hex) {
  var bersih = String(hex || '').trim().toLowerCase(), out = [];
  for (var i = 0; i + 1 < bersih.length; i += 2)
    out.push(parseInt(bersih.substr(i, 2), 16));
  return out;
}
function bytesKeHex_(bytes) {
  var out = '';
  for (var i = 0; i < bytes.length; i++) {
    var h = (bytes[i] & 255).toString(16);
    out += (h.length < 2 ? '0' : '') + h;
  }
  return out;
}
function pbkdf2Hex_(kataSandi, garamHex, iter) {
  var garam = hexKeBytes_(garamHex);
  var kunci = Utilities.newBlob(kataSandi).getBytes();
  var blok = garam.concat([0, 0, 0, 1]);
  var u = Utilities.computeHmacSha256Signature(blok, kunci);
  var t = u.slice();
  for (var i = 1; i < iter; i++) {
    u = Utilities.computeHmacSha256Signature(u, kunci);
    for (var j = 0; j < t.length; j++) t[j] = t[j] ^ u[j];
  }
  return bytesKeHex_(t);
}
/* Periksa nama+kelas+NISN terhadap hash paket. Hasil benar di-cache
   6 jam agar pengiriman berikutnya tidak mengulang PBKDF2 120 ribu
   putaran; kunci cache adalah hash SHA-256, bukan data siswa polos. */
function siswaSah_(nama, kelas, nisn, dataKelas) {
  if (!dataKelas || !dataKelas.garamKelas ||
      !Array.isArray(dataKelas.siswaHash) || !dataKelas.siswaHash.length)
    return false;
  var teks = normNisn_(nisn) + '|' + normNama_(nama) + '|' + normKelas_(kelas);
  var kunciCache = 'verif_' + bytesKeHex_(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
      teks + '|' + dataKelas.garamKelas, Utilities.Charset.UTF_8));
  var cache = CacheService.getScriptCache();
  try { if (cache.get(kunciCache) === '1') return true; } catch (e) {}
  var hash = pbkdf2Hex_(teks, dataKelas.garamKelas, dataKelas.iter || 120000);
  for (var i = 0; i < dataKelas.siswaHash.length; i++) {
    if (String(dataKelas.siswaHash[i]).trim().toLowerCase() === hash) {
      try { cache.put(kunciCache, '1', 21600); } catch (e2) {}
      return true;
    }
  }
  return false;
}

/* ---------- antrean hasil (file Drive akun sekolah, tidak publik) ---------- */
function fileAntrean_(buatBilaBelumAda) {
  var it = DriveApp.getFilesByName(NAMA_FILE_ANTREAN), kandidat = [];
  while (it.hasNext()) {
    var f = it.next();
    try {
      if (f.isTrashed()) continue;
      var o = f.getOwner();
      if (!o || String(o.getEmail()).toLowerCase() !== EMAIL_PEMILIK) continue;
      kandidat.push(f);
    } catch (e) {}
  }
  kandidat.sort(function(a, b) {
    return b.getLastUpdated().getTime() - a.getLastUpdated().getTime(); });
  if (kandidat.length) return kandidat[0];
  if (!buatBilaBelumAda) return null;
  return DriveApp.createFile(NAMA_FILE_ANTREAN, JSON.stringify(
    {app:APP_ANTREAN_ID, version:1, antrean:[]}), 'application/json');
}
function bacaAntrean_(file) {
  if (!file) return [];
  try {
    var data = JSON.parse(file.getBlob().getDataAsString('UTF-8'));
    if (data && data.app === APP_ANTREAN_ID && Array.isArray(data.antrean))
      return data.antrean;
  } catch (e) {}
  return [];
}
function tulisAntrean_(file, antrean) {
  file.setContent(JSON.stringify(
    {app:APP_ANTREAN_ID, version:1, antrean:antrean}));
}

/* ---------- siswa mengirim hasil ---------- */
function hitungNilaiServer_(butir, jawaban) {
  var peta = {};
  (Array.isArray(jawaban) ? jawaban : []).forEach(function(j) {
    if (j && j.butirId != null)
      peta[String(j.butirId)] = String(j.pilihan || '').trim().toUpperCase();
  });
  var benar = 0, didapat = 0, totalSkor = 0, detail = [];
  (Array.isArray(butir) ? butir : []).forEach(function(b) {
    var pilihan = peta[String(b.id)] || '';
    var kunci = String(b.kunci || '').trim().toUpperCase();
    var bobot = (typeof b.skor === 'number' && b.skor > 0) ? b.skor : 1;
    var tepat = pilihan !== '' && pilihan === kunci;
    totalSkor += bobot;
    if (tepat) { benar++; didapat += bobot; }
    detail.push({butirId:String(b.id), pilihan:pilihan, benar:tepat});
  });
  var nilai = totalSkor > 0 ? Math.round(didapat / totalSkor * 100) : 0;
  if (didapat > 0 && nilai < 1) nilai = 1;
  if (nilai > 100) nilai = 100;
  return {nilai:nilai, benar:benar, total:(butir || []).length, jawaban:detail};
}
function kirimHasil_(req) {
  var nama = String(req.nama || '').trim();
  var kelas = normKelas_(req.kelas), nisn = normNisn_(req.nisn);
  var latihanKirim = Array.isArray(req.latihan) ? req.latihan.slice(0, 20) : [];
  var tugasKirim = Array.isArray(req.tugas) ? req.tugas.slice(0, 20) : [];
  if (!nama || !kelas || !nisn || (!latihanKirim.length && !tugasKirim.length))
    return {ok:false, error:'isi_tidak_valid',
      pesan:'Nama, kelas, NISN, dan hasil harus lengkap.'};
  var teksPaket = paketTerbaru_();
  if (!teksPaket) return {ok:false, belumTerbit:true,
    pesan:'Latihan dari gurumu belum diterbitkan.'};
  var paket = JSON.parse(teksPaket);
  var dataKelas = paket.kelas && paket.kelas[kelas];
  if (!dataKelas) return {ok:false, error:'kelas_tidak_ada',
    pesan:'Kelas ' + kelas + ' belum ada latihan/tugas terbit dari guru.'};
  if (!siswaSah_(nama, kelas, nisn, dataKelas))
    return {ok:false, error:'siswa_tidak_cocok',
      pesan:'Nama, kelas, atau NISN tidak cocok dengan data kelas. Periksa lagi ya.'};

  var sekarang = new Date().toISOString(), entriBaru = [], catatan = [];
  latihanKirim.forEach(function(l) {
    var p = null;
    (dataKelas.paket || []).forEach(function(x) {
      if (String(x.id) === String(l && l.paketId)) p = x; });
    if (!p) { catatan.push('Latihan tidak ditemukan di paket terbit, dilewati.'); return; }
    var hasil = hitungNilaiServer_(p.butir, l.jawaban);
    entriBaru.push({
      id:'otomatis-' + kelas + '-' + nisn + '-latihan-' + String(p.id),
      app:'hasil-siswa-sd-bina-bangsa-01', version:1,
      nama:nama, kelas:kelas, nisn:nisn, dibuatPada:sekarang,
      latihan:[{paketId:String(p.id), judul:String(p.judul || ''),
        mapel:String(p.mapel || ''), kelas:kelas, nilai:hasil.nilai,
        benar:hasil.benar, total:hasil.total,
        selesaiPada:String(l.selesaiPada || sekarang), jawaban:hasil.jawaban}],
      tugas:[]});
  });
  tugasKirim.forEach(function(t) {
    var tg = null;
    (dataKelas.tugas || []).forEach(function(x) {
      if (String(x.id) === String(t && t.tugasId)) tg = x; });
    if (!tg) { catatan.push('Tugas tidak ditemukan di paket terbit, dilewati.'); return; }
    var jawaban = String((t && t.jawaban) || '').slice(0, 5000);
    if (!jawaban.trim()) { catatan.push('Jawaban tugas kosong, dilewati.'); return; }
    entriBaru.push({
      id:'otomatis-' + kelas + '-' + nisn + '-tugas-' + String(tg.id),
      app:'hasil-siswa-sd-bina-bangsa-01', version:1,
      nama:nama, kelas:kelas, nisn:nisn, dibuatPada:sekarang,
      latihan:[],
      tugas:[{tugasId:String(tg.id), judul:String(tg.judul || ''),
        kelas:kelas, jawaban:jawaban,
        dikumpulkanPada:String(t.dikumpulkanPada || sekarang)}]});
  });
  if (!entriBaru.length)
    return {ok:false, error:'tidak_ada_yang_diterima',
      pesan:catatan.join(' ') || 'Tidak ada hasil yang bisa diterima.'};

  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var file = fileAntrean_(true);
    var antrean = bacaAntrean_(file);
    var diterima = 0, duplikat = 0;
    entriBaru.forEach(function(entri) {
      var padaBaru = entri.latihan.length
        ? entri.latihan[0].selesaiPada : entri.tugas[0].dikumpulkanPada;
      var idx = -1;
      for (var i = 0; i < antrean.length; i++)
        if (antrean[i].id === entri.id) { idx = i; break; }
      if (idx >= 0) {
        var lama = antrean[idx];
        var padaLama = (lama.latihan && lama.latihan.length)
          ? lama.latihan[0].selesaiPada
          : ((lama.tugas && lama.tugas.length) ? lama.tugas[0].dikumpulkanPada : '');
        if (padaLama && padaBaru && padaLama >= padaBaru) { duplikat++; return; }
        antrean[idx] = entri; diterima++;
      } else {
        if (antrean.length >= ANTREAN_MAKS) {
          catatan.push('Antrean hasil penuh, minta guru membuka Aplikasi Guru.'); return;
        }
        antrean.push(entri); diterima++;
      }
    });
    if (diterima) tulisAntrean_(file, antrean);
    return {ok:true, diterima:diterima, duplikat:duplikat, catatan:catatan,
      pesan:'Hasil terkirim ke guru. Nilai akan terisi otomatis di Aplikasi Guru.'};
  } finally {
    lock.releaseLock();
  }
}

/* ---------- guru mengambil antrean ---------- */
function verifikasiTokenGuru_(tokenGoogle) {
  if (!tokenGoogle || typeof tokenGoogle !== 'string' || tokenGoogle.length > 4096)
    return null;
  try {
    var resp = UrlFetchApp.fetch(
      'https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=' +
        encodeURIComponent(tokenGoogle),
      {muteHttpExceptions:true, followRedirects:true});
    if (resp.getResponseCode() !== 200) return null;
    var info = JSON.parse(resp.getContentText('UTF-8'));
    var aud = String(info.aud || info.azp || '');
    if (aud !== CLIENT_ID_GURU) return null;
    if (!info.email || String(info.email_verified) !== 'true') return null;
    if (info.expires_in != null && Number(info.expires_in) <= 0) return null;
    return String(info.email).toLowerCase();
  } catch (e) { return null; }
}
/* Guru yang boleh mengambil: email sekolah, pengguna aktif tercatat
   di data bersama, atau penerbit paket terbit (oleh). Mengembalikan
   {email, pengguna|null, penerbit:boolean} atau null. */
function guruBolehAmbil_(tokenGoogle) {
  var email = verifikasiTokenGuru_(tokenGoogle);
  if (!email) return null;
  var pengguna = null;
  dataSekolahList_().forEach(function(d) {
    ((d.data && d.data.users) || []).forEach(function(u) {
      if (u && String(u.email || '').toLowerCase() === email &&
          String(u.status || 'aktif') === 'aktif' &&
          ['Guru Kelas','Guru Mapel','TU','Kepala Sekolah'].indexOf(u.role) >= 0)
        pengguna = u;
    });
  });
  var penerbit = false;
  try {
    var teksPaket = paketTerbaru_();
    if (teksPaket && String(JSON.parse(teksPaket).oleh || '').toLowerCase() === email)
      penerbit = true;
  } catch (e) {}
  if (email === EMAIL_PEMILIK || pengguna || penerbit)
    return {email:email, pengguna:pengguna, penerbit:penerbit};
  return null;
}
function antreanUntukGuru_(guru, antrean) {
  var u = guru.pengguna;
  if (!u || u.role === 'TU' || u.role === 'Kepala Sekolah' ||
      guru.email === EMAIL_PEMILIK) return antrean;
  var rombel = (u.rombelList && u.rombelList.length)
    ? u.rombelList : (u.rombel ? [u.rombel] : []);
  if (!rombel.length) return antrean; /* penerbit tanpa catatan rombel */
  return antrean.filter(function(a) {
    return rombel.indexOf(normKelas_(a.kelas)) >= 0; });
}
function ambilHasil_(req) {
  var guru = guruBolehAmbil_(req.tokenGoogle);
  if (!guru) return {ok:false, error:'guru_tidak_terverifikasi',
    pesan:'Akun Google ini belum tercatat sebagai guru sekolah.'};
  var antrean = antreanUntukGuru_(guru, bacaAntrean_(fileAntrean_(false)));
  return {ok:true, jumlah:antrean.length, antrean:antrean};
}
function tandaiHasil_(req) {
  var guru = guruBolehAmbil_(req.tokenGoogle);
  if (!guru) return {ok:false, error:'guru_tidak_terverifikasi',
    pesan:'Akun Google ini belum tercatat sebagai guru sekolah.'};
  var ids = {};
  (Array.isArray(req.ids) ? req.ids.slice(0, 1000) : []).forEach(function(id) {
    ids[String(id)] = 1; });
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var file = fileAntrean_(false);
    if (!file) return {ok:true, terhapus:0};
    var antrean = bacaAntrean_(file);
    var boleh = {};
    antreanUntukGuru_(guru, antrean).forEach(function(a) { boleh[a.id] = 1; });
    var sisa = antrean.filter(function(a) {
      return !(ids[a.id] && boleh[a.id]); });
    var terhapus = antrean.length - sisa.length;
    if (terhapus) tulisAntrean_(file, sisa);
    return {ok:true, terhapus:terhapus};
  } finally {
    lock.releaseLock();
  }
}

function paketTerbaru_() {
  var kandidat = [];
  var dataList = dataSekolahList_();
  var i, teks;
  for (i = 0; i < dataList.length; i++) {
    var sa = dataList[i].data && dataList[i].data.siswaApp;
    if (sa && sa.paketTerbit) {
      teks = validasiObjek_(sa.paketTerbit);
      if (teks) kandidat.push(teks);
    }
    if (sa && sa.fileId) {
      teks = bacaPaketTercatat_(String(sa.fileId));
      if (teks) kandidat.push(teks);
    }
  }
  var guruTerdaftar = {};
  for (i = 0; i < dataList.length; i++) {
    var users = (dataList[i].data && dataList[i].data.users) || [];
    for (var u = 0; u < users.length; u++) {
      if (users[u] && users[u].email) guruTerdaftar[String(users[u].email).toLowerCase()] = 1;
    }
  }
  var dibagikan = paketDibagikan_(guruTerdaftar);
  for (i = 0; i < dibagikan.length; i++) kandidat.push(dibagikan[i]);
  var milik = paketMilikSekolah_();
  if (milik) kandidat.push(milik);
  if (!kandidat.length) return null;
  kandidat.sort(function(a, b) {
    return String(JSON.parse(b).diterbitkanPada || '')
      .localeCompare(String(JSON.parse(a).diterbitkanPada || ''));
  });
  return kandidat[0];
}

/* Semua salinan data-sekolah.json milik akun sekolah yang bisa dibaca. */
function dataSekolahList_() {
  var hasil = [];
  var it = DriveApp.getFilesByName(NAMA_FILE_DATA);
  while (it.hasNext()) {
    var f = it.next();
    try {
      if (f.isTrashed()) continue;
      var o = f.getOwner();
      if (!o || String(o.getEmail()).toLowerCase() !== EMAIL_PEMILIK) continue;
      hasil.push({file:f, data:JSON.parse(f.getBlob().getDataAsString('UTF-8'))});
    } catch (e) {}
  }
  return hasil;
}

function bacaPaketTercatat_(fileId) {
  try {
    var file = DriveApp.getFileById(fileId);
    if (!file.isTrashed() && file.getName() === NAMA_FILE_PAKET) {
      var teks = bacaDanValidasi_(file);
      if (teks) return teks;
    }
  } catch (e) {}
  /* Cadangan: file anyone-reader diunduh publik. Apps Script kadang
     tidak bisa membuka file guru yang belum masuk Drive sekolah. */
  try {
    var url = 'https://drive.google.com/uc?export=download&confirm=t&id='
      + encodeURIComponent(fileId);
    var resp = UrlFetchApp.fetch(url, {muteHttpExceptions:true, followRedirects:true});
    if (resp.getResponseCode() === 200) {
      var isi = resp.getContentText('UTF-8');
      if (isi && isi.length <= UKURAN_MAKS_BYTE) {
        if (isi.charCodeAt(0) === 0xFEFF) isi = isi.substring(1);
        return validasiTeks_(isi);
      }
    }
  } catch (e2) {}
  return null;
}

/* Paket yang dibagikan khusus ke akun sekolah. Pemilik file harus
   sama dengan field oleh di dalam paket dan kelasnya harus memuat
   hash siswa. Catatan kepercayaan: aplikasi guru memang tanpa
   persetujuan peran dan file bersama siapa-saja-bisa-edit, jadi
   jalur ini setara tingkat kepercayaannya; diagnosis tetap
   melaporkan berapa pemilik yang guru terdaftar. */
function paketDibagikan_(guruTerdaftar) {
  var hasil = [];
  var it = DriveApp.getFilesByName(NAMA_FILE_PAKET);
  while (it.hasNext()) {
    var f = it.next();
    try {
      if (f.isTrashed() || f.getSize() > UKURAN_MAKS_BYTE) continue;
      var o = f.getOwner();
      var emailPemilik = o ? String(o.getEmail()).toLowerCase() : '';
      if (!emailPemilik || emailPemilik === EMAIL_PEMILIK) continue;
      var teks = bacaDanValidasi_(f);
      if (!teks) continue;
      var isi = JSON.parse(teks);
      if (String(isi.oleh || '').toLowerCase() !== emailPemilik) continue;
      var adaHash = false;
      for (var k in isi.kelas) {
        if (isi.kelas[k] && (isi.kelas[k].siswaHash || []).length) adaHash = true;
      }
      if (!adaHash) continue;
      hasil.push(teks);
    } catch (e) {}
  }
  return hasil;
}

function paketMilikSekolah_() {
  var it = DriveApp.getFilesByName(NAMA_FILE_PAKET), kandidat = [];
  while (it.hasNext()) {
    var f = it.next();
    try {
      if (f.isTrashed() || f.getSize() > UKURAN_MAKS_BYTE) continue;
      var o = f.getOwner();
      if (!o || String(o.getEmail()).toLowerCase() !== EMAIL_PEMILIK) continue;
      kandidat.push(f);
    } catch (e) {}
  }
  kandidat.sort(function(a,b){ return b.getLastUpdated().getTime() - a.getLastUpdated().getTime(); });
  for (var i = 0; i < Math.min(kandidat.length, 20); i++) {
    var teks = bacaDanValidasi_(kandidat[i]);
    if (teks) return teks;
  }
  return null;
}

function hitungPaket_(teks) {
  try {
    var d = JSON.parse(teks), kelas = d.kelas || {};
    var jmlKelas = 0, jmlPaket = 0, jmlTugas = 0;
    for (var k in kelas) {
      jmlKelas++;
      jmlPaket += (kelas[k].paket || []).length;
      jmlTugas += (kelas[k].tugas || []).length;
    }
    return {kelas:jmlKelas, paket:jmlPaket, tugas:jmlTugas,
      diterbitkanPada:String(d.diterbitkanPada || '')};
  } catch (e) { return {kelas:0, paket:0, tugas:0, diterbitkanPada:''}; }
}

function diagnosis_() {
  var d = {ok:true, diagnosis:true, versiEndpoint:6,
    dataSekolah:{total:0, milikSekolah:0, bisaDibaca:0, denganFileId:0,
      denganPaketTerbit:0, siswa:0, paketSoal:0, tugas:0, pengguna:0},
    paketTercatat:{dicoba:0, bisaDibuka:0, namaCocok:0, appCocok:0},
    paketDibagikanKeSekolah:{ditemukan:0, guruTerdaftar:0, appCocok:0},
    paketMilikSekolah:0, paketTerbaru:null, antreanHasil:0,
    paketWaliTerbaru:null};
  var it = DriveApp.getFilesByName(NAMA_FILE_DATA);
  var guruTerdaftar = {};
  while (it.hasNext()) {
    var f = it.next(); d.dataSekolah.total++;
    try {
      if (f.isTrashed()) continue;
      var o = f.getOwner();
      if (!o || String(o.getEmail()).toLowerCase() !== EMAIL_PEMILIK) continue;
      d.dataSekolah.milikSekolah++;
      var data = JSON.parse(f.getBlob().getDataAsString('UTF-8'));
      d.dataSekolah.bisaDibaca++;
      d.dataSekolah.siswa += (data.siswa || []).length;
      d.dataSekolah.paketSoal += (data.paketSoal || []).length;
      d.dataSekolah.tugas += (data.tugas || []).length;
      d.dataSekolah.pengguna += (data.users || []).length;
      (data.users || []).forEach(function(u) {
        if (u && u.email) guruTerdaftar[String(u.email).toLowerCase()] = 1;
      });
      var sa = data.siswaApp || {};
      if (sa.paketTerbit && validasiObjek_(sa.paketTerbit)) d.dataSekolah.denganPaketTerbit++;
      if (sa.fileId) {
        d.dataSekolah.denganFileId++;
        d.paketTercatat.dicoba++;
        try {
          var pf = DriveApp.getFileById(String(sa.fileId));
          d.paketTercatat.bisaDibuka++;
          if (pf.getName() === NAMA_FILE_PAKET) d.paketTercatat.namaCocok++;
          if (bacaDanValidasi_(pf)) d.paketTercatat.appCocok++;
        } catch (e1) {
          if (bacaPaketTercatat_(String(sa.fileId))) d.paketTercatat.appCocok++;
        }
      }
    } catch (e) {}
  }
  var it2 = DriveApp.getFilesByName(NAMA_FILE_PAKET);
  while (it2.hasNext()) {
    var pf2 = it2.next();
    try {
      if (pf2.isTrashed()) continue;
      var o2 = pf2.getOwner();
      var em = o2 ? String(o2.getEmail()).toLowerCase() : '';
      if (em === EMAIL_PEMILIK) { d.paketMilikSekolah++; continue; }
      d.paketDibagikanKeSekolah.ditemukan++;
      if (guruTerdaftar[em]) d.paketDibagikanKeSekolah.guruTerdaftar++;
      var teks = bacaDanValidasi_(pf2);
      if (teks && String(JSON.parse(teks).oleh || '').toLowerCase() === em) {
        d.paketDibagikanKeSekolah.appCocok++;
      }
    } catch (e2) {}
  }
  var terbaru = paketTerbaru_();
  if (terbaru) d.paketTerbaru = hitungPaket_(terbaru);
  try {
    var teksWali = paketWaliTerbaru_();
    if (teksWali) {
      var isiWali = JSON.parse(teksWali);
      d.paketWaliTerbaru = {
        anak:Array.isArray(isiWali.anak) ? isiWali.anak.length : 0,
        diterbitkanPada:String(isiWali.diterbitkanPada || '')};
    }
  } catch (eWali) {}
  try { d.antreanHasil = bacaAntrean_(fileAntrean_(false)).length; } catch (e3) {}
  return d;
}

/* ---------- Portal Wali Murid (v6) ----------
   Orang tua membuka wali.html (alamat khusus orang tua, terpisah dari
   Aplikasi Guru) dan masuk cukup dengan nama anak + kelas + NISN.
   Server memeriksa hash PBKDF2 terhadap paket-wali.json terbaru yang
   diterbitkan guru, lalu mengembalikan HANYA snapshot anak yang cocok.
   Salah nama/kelas/NISN ditolak tanpa data anak apa pun. Urutan jalur
   paket wali sama seperti paket siswa:
   1) waliApp.paketTerbit di data-sekolah.json milik akun sekolah;
   2) file paket-wali.json yang ID-nya tercatat di data sekolah;
   3) paket-wali.json yang dibagikan khusus ke akun sekolah dan
      field oleh = pemilik file;
   4) paket-wali.json milik akun sekolah sendiri.
   GET publik tidak pernah mengembalikan data wali/nama/NISN/nilai. */
function ambilWali_(req) {
  var nama = String(req.nama || '').trim();
  var kelas = normKelas_(req.kelas), nisn = normNisn_(req.nisn);
  if (!nama || !kelas || !nisn)
    return {ok:false, error:'isi_tidak_valid',
      pesan:'Nama anak, kelas, dan NISN harus lengkap.'};
  var teksPaket = paketWaliTerbaru_();
  if (!teksPaket) return {ok:false, belumTerbit:true,
    pesan:'Data Portal Wali Murid belum diterbitkan guru. Minta guru kelas menerbitkannya dulu ya.'};
  var paket = JSON.parse(teksPaket);
  var entriKelas = (paket.anak || []).filter(function(e) {
    return e && normKelas_(e.kelas) === kelas && e.hash && e.garam && e.snapshot; });
  if (!entriKelas.length)
    return {ok:false, error:'tidak_cocok',
      pesan:'Nama, kelas, atau NISN tidak cocok. Periksa ejaan nama anak seperti di data sekolah, lalu coba lagi.'};
  var teks = nisn + '|' + normNama_(nama) + '|' + kelas;
  /* garam sama per kelas; kelompokkan agar hash dihitung sekali per garam */
  var garamList = [];
  entriKelas.forEach(function(e) {
    if (garamList.indexOf(String(e.garam)) < 0) garamList.push(String(e.garam)); });
  for (var g = 0; g < garamList.length; g++) {
    var garam = garamList[g];
    var kunciCache = 'wali_' + bytesKeHex_(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
        teks + '|' + garam + '|' + APP_WALI_ID, Utilities.Charset.UTF_8));
    var cache = CacheService.getScriptCache();
    var hash = null;
    try { hash = cache.get(kunciCache); } catch (e1) {}
    if (!hash) {
      var iter = 120000;
      entriKelas.forEach(function(e) {
        if (String(e.garam) === garam && e.iter) iter = e.iter; });
      hash = pbkdf2Hex_(teks, garam, iter);
    }
    for (var i = 0; i < entriKelas.length; i++) {
      var entri = entriKelas[i];
      if (String(entri.garam) !== garam) continue;
      if (String(entri.hash).trim().toLowerCase() === hash) {
        try { cache.put(kunciCache, hash, 21600); } catch (e2) {}
        return {ok:true, diterbitkanPada:String(paket.diterbitkanPada || ''),
          snapshot:entri.snapshot};
      }
    }
  }
  return {ok:false, error:'tidak_cocok',
    pesan:'Nama, kelas, atau NISN tidak cocok. Periksa ejaan nama anak seperti di data sekolah, lalu coba lagi.'};
}
/* Bukti paket wali terbaca untuk guru yang baru menerbitkan: hanya
   hitungan anak + waktu terbit, tanpa nama/NISN/data anak. */
function cekWaliTerbit_() {
  var teks = paketWaliTerbaru_();
  if (!teks) return {ok:true, ada:false, jumlahAnak:0, diterbitkanPada:''};
  var paket = JSON.parse(teks);
  return {ok:true, ada:true,
    jumlahAnak:Array.isArray(paket.anak) ? paket.anak.length : 0,
    diterbitkanPada:String(paket.diterbitkanPada || '')};
}
function paketWaliTerbaru_() {
  var kandidat = [];
  var dataList = dataSekolahList_();
  var i, teks;
  for (i = 0; i < dataList.length; i++) {
    var wa = dataList[i].data && dataList[i].data.waliApp;
    if (wa && wa.paketTerbit) {
      teks = validasiWaliObjek_(wa.paketTerbit);
      if (teks) kandidat.push(teks);
    }
    if (wa && wa.fileId) {
      teks = bacaPaketWaliTercatat_(String(wa.fileId));
      if (teks) kandidat.push(teks);
    }
  }
  var dibagikan = paketWaliDibagikan_();
  for (i = 0; i < dibagikan.length; i++) kandidat.push(dibagikan[i]);
  var milik = paketWaliMilikSekolah_();
  if (milik) kandidat.push(milik);
  if (!kandidat.length) return null;
  kandidat.sort(function(a, b) {
    return String(JSON.parse(b).diterbitkanPada || '')
      .localeCompare(String(JSON.parse(a).diterbitkanPada || ''));
  });
  return kandidat[0];
}
function bacaPaketWaliTercatat_(fileId) {
  try {
    var file = DriveApp.getFileById(fileId);
    if (!file.isTrashed() && file.getName() === NAMA_FILE_PAKET_WALI) {
      var teks = bacaDanValidasiWali_(file);
      if (teks) return teks;
    }
  } catch (e) {}
  try {
    var url = 'https://drive.google.com/uc?export=download&confirm=t&id='
      + encodeURIComponent(fileId);
    var resp = UrlFetchApp.fetch(url, {muteHttpExceptions:true, followRedirects:true});
    if (resp.getResponseCode() === 200) {
      var isi = resp.getContentText('UTF-8');
      if (isi && isi.length <= UKURAN_MAKS_BYTE) {
        if (isi.charCodeAt(0) === 0xFEFF) isi = isi.substring(1);
        return validasiWaliTeks_(isi);
      }
    }
  } catch (e2) {}
  return null;
}
function paketWaliDibagikan_() {
  var hasil = [];
  var it = DriveApp.getFilesByName(NAMA_FILE_PAKET_WALI);
  while (it.hasNext()) {
    var f = it.next();
    try {
      if (f.isTrashed() || f.getSize() > UKURAN_MAKS_BYTE) continue;
      var o = f.getOwner();
      var emailPemilik = o ? String(o.getEmail()).toLowerCase() : '';
      if (!emailPemilik || emailPemilik === EMAIL_PEMILIK) continue;
      var teks = bacaDanValidasiWali_(f);
      if (!teks) continue;
      var isi = JSON.parse(teks);
      if (String(isi.oleh || '').toLowerCase() !== emailPemilik) continue;
      var adaHash = (isi.anak || []).some(function(e) { return e && e.hash; });
      if (!adaHash) continue;
      hasil.push(teks);
    } catch (e) {}
  }
  return hasil;
}
function paketWaliMilikSekolah_() {
  var it = DriveApp.getFilesByName(NAMA_FILE_PAKET_WALI), kandidat = [];
  while (it.hasNext()) {
    var f = it.next();
    try {
      if (f.isTrashed() || f.getSize() > UKURAN_MAKS_BYTE) continue;
      var o = f.getOwner();
      if (!o || String(o.getEmail()).toLowerCase() !== EMAIL_PEMILIK) continue;
      kandidat.push(f);
    } catch (e) {}
  }
  kandidat.sort(function(a,b){ return b.getLastUpdated().getTime() - a.getLastUpdated().getTime(); });
  for (var i = 0; i < Math.min(kandidat.length, 20); i++) {
    var teks = bacaDanValidasiWali_(kandidat[i]);
    if (teks) return teks;
  }
  return null;
}
function validasiWaliObjek_(obj) {
  try {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    if (obj.app !== APP_WALI_ID) return null;
    if (!Array.isArray(obj.anak)) return null;
    return JSON.stringify(obj);
  } catch (e) { return null; }
}
function validasiWaliTeks_(teks) {
  try {
    var data = JSON.parse(teks);
    return validasiWaliObjek_(data) ? teks : null;
  } catch (e) { return null; }
}
function bacaDanValidasiWali_(file) {
  try {
    if (file.getSize() > UKURAN_MAKS_BYTE) return null;
    var teks = file.getBlob().getDataAsString('UTF-8');
    if (!teks) return null;
    if (teks.charCodeAt(0) === 0xFEFF) teks = teks.substring(1);
    return validasiWaliTeks_(teks);
  } catch (err) { return null; }
}

function validasiObjek_(obj) {
  try {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    if (obj.app !== APP_ID) return null;
    if (!obj.kelas || typeof obj.kelas !== 'object' || Array.isArray(obj.kelas)) return null;
    return JSON.stringify(obj);
  } catch (e) { return null; }
}
function validasiTeks_(teks) {
  try {
    var data = JSON.parse(teks);
    return validasiObjek_(data) ? teks : null;
  } catch (e) { return null; }
}
function bacaDanValidasi_(file) {
  try {
    if (file.getSize() > UKURAN_MAKS_BYTE) return null;
    var teks = file.getBlob().getDataAsString('UTF-8');
    if (!teks) return null;
    if (teks.charCodeAt(0) === 0xFEFF) teks = teks.substring(1);
    return validasiTeks_(teks);
  } catch (err) { return null; }
}
function teks_(teks) {
  return ContentService.createTextOutput(teks).setMimeType(ContentService.MimeType.JSON);
}
function json_(obj) { return teks_(JSON.stringify(obj)); }
