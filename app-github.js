/* Aplikasi Guru SD Bina Bangsa 01 — lapisan GitHub Pages:
   login Google (GIS token model) + data bersama di Google Drive + mode lokal. */
(function(){
"use strict";
var CFG=window.APP_CONFIG||{};
var CLIENT_ID=(CFG.GOOGLE_CLIENT_ID||"").trim();
var CONFIGURED=CLIENT_ID && CLIENT_ID.indexOf("ISI_")!==0;
var FOLDER_NAME=CFG.DRIVE_FOLDER_NAME||"Aplikasi Guru SD Bina Bangsa 01";
var DATA_NAME=CFG.DRIVE_DATA_FILE||"data-sekolah.json";
var LS_KEY="guru-bina-bangsa-01-db-v1", LS_USER="guru-bina-bangsa-01-user-v1";
var token=null, me=null, DB=null, driveFileId=null, driveFolderId=null, backupFileId=null;
var lastModified=null, lastSavedAt=null, mode="local", saving=false, saveTimer=null, dirty=false;
var savePromise=null, saveGen=0; /* antrean simpan: simpan baru tidak boleh hilang saat simpan lain berjalan */
var SAMPLE={siswa:siswa,jurnal:jurnal,catatan:catatan,agenda:agenda,tugas:tugas,inventaris:inventaris,pengumuman:pengumuman,paketSoal:paketSoal,cepat:cepat.slice()};

function $(id){return document.getElementById(id)}
function nowISO(){return new Date().toISOString()}
function fmtTime(iso){if(!iso)return"belum pernah";try{return new Date(iso).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"})}catch(e){return iso}}
function setStatus(t){var e=$("syncStatus");if(e)e.textContent=t;var e2=$("driveStatusText");if(e2)e2.textContent=t}
function emptyDB(){return{version:1,updatedAt:nowISO(),updatedBy:"",kkm:75,users:[],siswa:[],jurnal:[],catatan:[],agenda:[],tugas:[],inventaris:[],pengumuman:[],paketSoal:[],cepatPribadi:{},nilaiPertemuan:[],waliLinks:[],absenRiwayat:[],mapelTambahan:[],siswaApp:{fileId:"",garamKelas:{},paketTerbit:null},waliApp:{fileId:"",garamKelas:{},paketTerbit:null},tugasPengumpulan:[],contoh:false,dataBersih:2}}
function sampleDB(){return emptyDB()}

/* ---------- pembersihan data contoh bawaan (sekali, ditandai dataBersih) ----------
   Hanya item contoh yang persis dikenal yang dibuang; data asli guru tidak disentuh. */
var NAMA_CONTOH=["Aisyah Putri","Bima Aditya","Citra Lestari","Dimas Prasetyo","Eka Nuraini","Fajar Ramadhan","Gita Amelia","Hadi Saputra","Intan Permata","Joko Santoso","Kirana Ayu","Lutfi Hakim","Maya Anggraini","Naufal Rizki","Olivia Sari","Putra Wijaya","Qonita Zahra","Rafi Akbar","Salsabila Nisa","Taufik Hidayat","Umi Kulsum","Vino Alvaro","Wulan Dari","Yusuf Maulana","Zahra Aulia","Andi Kurnia","Bella Safira","Cahya Nugroho","Dewi Sartika","Erlangga Putra"];
var NISN_CONTOH={};for(var _ci=0;_ci<288;_ci++)NISN_CONTOH["31"+(10000000+_ci*137)]=1;
function siswaContoh(s){return !!(s&&NISN_CONTOH[String(s.nisn)]&&NAMA_CONTOH.indexOf(s.nama)>=0&&!s.ortu&&!s.wa&&!s.alamat&&!s.tglLahir)}
var SIG_CONTOH={
 jurnal:['{"tgl":"Senin, 14 Des 2026","kelas":"4A","mapel":"IPAS","materi":"Harmoni dalam ekosistem: rantai makanan","catatan":"Siswa antusias membuat diagram rantai makanan berkelompok."}',
         '{"tgl":"Jumat, 11 Des 2026","kelas":"4A","mapel":"Matematika","materi":"Pecahan senilai","catatan":"5 siswa masih perlu pendampingan, dijadwalkan remedial."}'],
 catatan:['{"siswa":"Bima Aditya","isi":"Sering terlambat masuk kelas minggu ini, sudah dibicarakan dengan orang tua.","tgl":"12 Des 2026"}',
          '{"siswa":"Kirana Ayu","isi":"Juara 1 lomba membaca puisi tingkat sekolah.","tgl":"10 Des 2026"}'],
 agenda:['{"tgl":"15 Des 2026","judul":"Rapat guru & persiapan rapor","ket":"Ruang guru, 13.00 WIB"}',
         '{"tgl":"18 Des 2026","judul":"Pembagian rapor semester ganjil","ket":"Di kelas masing-masing"}',
         '{"tgl":"21 Des 2026 – 3 Jan 2027","judul":"Libur semester","ket":"Masuk kembali 4 Januari 2027"}'],
 tugas:['{"judul":"PR Matematika: pecahan senilai hal. 42","kelas":"4A","tempo":"16 Des 2026","status":"Berlangsung"}',
        '{"judul":"Membaca cerita & menulis ringkasan","kelas":"4A","tempo":"17 Des 2026","status":"Berlangsung"}',
        '{"judul":"Proyek IPAS: poster rantai makanan","kelas":"5A","tempo":"12 Des 2026","status":"Selesai"}'],
 pengumuman:['{"judul":"Libur semester 21 Desember 2026 – 3 Januari 2027","isi":"Siswa masuk kembali Senin, 4 Januari 2027."}',
             '{"judul":"Pengumpulan nilai rapor","isi":"Nilai akhir semester dikumpulkan ke TU paling lambat 16 Desember 2026."}'],
 inventaris:['["Proyektor kelas","4 unit","Baik"]','["Laptop guru","12 unit","Baik"]','["Buku paket IPAS kelas 4","86 eksemplar","Baik"]','["Meja & kursi siswa","324 set","3 perlu perbaikan"]','["Papan tulis putih","24 unit","Baik"]']};
var CEPAT_CONTOH=["Siapkan soal ulangan IPAS Bab 3 untuk Kamis","Hubungi orang tua siswa yang belum mengumpulkan tugas","Cetak daftar hadir semester genap"];
function buangSig(list,sigs){return (list||[]).filter(function(x){return sigs.indexOf(JSON.stringify(x))<0})}
function adaSisaContoh(){
  if(!DB)return false;
  if(DB.contoh)return true;
  if((DB.siswa||[]).some(siswaContoh))return true;
  if((DB.paketSoal||[]).some(function(p){return p&&(p.contoh||p.id==="contoh-ipas-4a")}))return true;
  return false;
}
function bersihkanDataContoh(paksa){
  if(!DB)return 0;
  if(!paksa&&(DB.dataBersih||0)>=2)return 0;
  var flagContoh=!!DB.contoh, dibuang=0;
  var nisnDibuang={};
  DB.siswa=(DB.siswa||[]).filter(function(s){if(siswaContoh(s)){nisnDibuang[String(s.nisn)]=1;dibuang++;return false}return true});
  var sebelum=(DB.paketSoal||[]).length;
  DB.paketSoal=(DB.paketSoal||[]).filter(function(p){return !(p&&(p.contoh||p.id==="contoh-ipas-4a"))});
  dibuang+=sebelum-DB.paketSoal.length;
  if(flagContoh||paksa){
    ["jurnal","catatan","agenda","tugas","pengumuman","inventaris"].forEach(function(k){
      var n=(DB[k]||[]).length;DB[k]=buangSig(DB[k],SIG_CONTOH[k]);dibuang+=n-DB[k].length;});
    if(DB.cepatPribadi)Object.keys(DB.cepatPribadi).forEach(function(e){
      DB.cepatPribadi[e]=(DB.cepatPribadi[e]||[]).filter(function(c){return CEPAT_CONTOH.indexOf(c)<0})});
  }
  /* nilai per pertemuan, absensi, dan tautan wali milik siswa contoh ikut dibuang */
  DB.nilaiPertemuan=(DB.nilaiPertemuan||[]).map(function(p){
    if(p&&p.nilai){var n={};Object.keys(p.nilai).forEach(function(nisn){if(!nisnDibuang[nisn])n[nisn]=p.nilai[nisn]});p=Object.assign({},p,{nilai:n})}
    return p}).filter(function(p){return !(p&&p.materi==="Nilai awal (data lama)"&&(!p.nilai||!Object.keys(p.nilai).length))});
  DB.absenRiwayat=(DB.absenRiwayat||[]).filter(function(a){return !nisnDibuang[String(a.nisn)]});
  DB.waliLinks=(DB.waliLinks||[]).filter(function(l){return !nisnDibuang[String(l.nisn)]});
  DB.contoh=false;DB.dataBersih=2;
  return dibuang;
}
function applyDB(){
  var _dibuangContoh=bersihkanDataContoh(false);
  DB.nilaiPertemuan=DB.nilaiPertemuan||[];DB.waliLinks=DB.waliLinks||[];DB.absenRiwayat=DB.absenRiwayat||[];
  pastikanSiswaAppDB();pastikanWaliAppDB();
  siswa=DB.siswa||[];jurnal=DB.jurnal||[];catatan=DB.catatan||[];agenda=DB.agenda||[];
  tugas=DB.tugas||[];inventaris=DB.inventaris||[];pengumuman=DB.pengumuman||[];paketSoal=DB.paketSoal||[];
  state.kkm=DB.kkm||75;
  cepat=(DB.cepatPribadi&&me&&DB.cepatPribadi[me.email])||[];
  if(_dibuangContoh&&me)setTimeout(function(){markDirty()},600);
}
function collectDB(){
  DB.nilaiPertemuan=DB.nilaiPertemuan||[];DB.waliLinks=DB.waliLinks||[];DB.absenRiwayat=DB.absenRiwayat||[];
  pastikanSiswaAppDB();pastikanWaliAppDB();
  DB.siswa=siswa;DB.jurnal=jurnal;DB.catatan=catatan;DB.agenda=agenda;DB.tugas=tugas;
  DB.inventaris=inventaris;DB.pengumuman=pengumuman;DB.paketSoal=paketSoal;DB.kkm=state.kkm;
  if(me){DB.cepatPribadi=DB.cepatPribadi||{};DB.cepatPribadi[me.email]=cepat}
  DB.updatedAt=nowISO();DB.updatedBy=me?me.email:"";
  return DB;
}
/* akses guru mapel multi-rombel */
var origMySiswa=mySiswa;
mySiswa=function(){if(fullAccess())return siswa;var list=state.rombelList&&state.rombelList.length?state.rombelList:[state.rombel];
  return siswa.filter(function(s){return list.indexOf(s.kelas)>=0})};
myJurnal=function(){if(fullAccess())return jurnal;var list=state.rombelList&&state.rombelList.length?state.rombelList:[state.rombel];
  return jurnal.filter(function(j){return list.indexOf(j.kelas)>=0})};
myTugas=function(){if(fullAccess())return tugas;var list=state.rombelList&&state.rombelList.length?state.rombelList:[state.rombel];
  return tugas.filter(function(t){return list.indexOf(t.kelas)>=0})};

/* ---------- Drive REST ---------- */
function api(path,opts){opts=opts||{};opts.headers=Object.assign({Authorization:"Bearer "+token},opts.headers||{});
  return fetch("https://www.googleapis.com/"+path,opts).then(function(r){
    if(!r.ok)return r.text().then(function(t){throw new Error("Drive "+r.status+": "+t.slice(0,200))});
    return r.status===204?null:r.json()})}
function q(s){return encodeURIComponent(s)}
function findFile(name,mime){
  var query="name='"+name.replace(/'/g,"\\'")+"' and trashed=false"+(mime?" and mimeType='"+mime+"'":"");
  return api("drive/v3/files?q="+q(query)+"&fields=files(id,name,modifiedTime,owners(emailAddress),shared)&pageSize=20")
   .then(function(r){return (r.files||[])[0]||null})}
function ensureFolder(){
  if(driveFolderId)return Promise.resolve(driveFolderId);
  return findFile(FOLDER_NAME,"application/vnd.google-apps.folder").then(function(f){
    if(f){driveFolderId=f.id;return f.id}
    return api("drive/v3/files",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({name:FOLDER_NAME,mimeType:"application/vnd.google-apps.folder"})})
      .then(function(c){driveFolderId=c.id;return c.id})})}
function createJsonFile(name,obj,parents){
  var boundary="-------gbb01"+Date.now();
  var body="--"+boundary+"\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n"
    +JSON.stringify({name:name,mimeType:"application/json",parents:parents||[]})
    +"\r\n--"+boundary+"\r\nContent-Type: application/json\r\n\r\n"+JSON.stringify(obj)
    +"\r\n--"+boundary+"--";
  return fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime",
    {method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"multipart/related; boundary="+boundary},body:body})
    .then(function(r){if(!r.ok)throw new Error("Gagal membuat file Drive ("+r.status+")");return r.json()})}
function updateJsonFile(id,obj){
  return fetch("https://www.googleapis.com/upload/drive/v3/files/"+id+"?uploadType=media&fields=id,modifiedTime",
    {method:"PATCH",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(obj)})
    .then(function(r){if(!r.ok)throw new Error("Gagal menyimpan ke Drive ("+r.status+")");return r.json()})}
function downloadJson(id){
  return fetch("https://www.googleapis.com/drive/v3/files/"+id+"?alt=media",{headers:{Authorization:"Bearer "+token}})
   .then(function(r){if(!r.ok)throw new Error("Gagal membaca file Drive ("+r.status+")");return r.json()})}
function fileMeta(id){return api("drive/v3/files/"+id+"?fields=id,name,modifiedTime,shared,owners(emailAddress)")}

/* ---------- simpan / muat ---------- */
function saveLocal(){try{localStorage.setItem(LS_KEY,JSON.stringify(collectDB()))}catch(e){}}
function loadLocal(){try{var raw=localStorage.getItem(LS_KEY);return raw?JSON.parse(raw):null}catch(e){return null}}
function markDirty(){dirty=true;saveGen++;setStatus(mode==="drive"?"Perubahan belum tersimpan ke Drive…":"Mode lokal — tersimpan di perangkat ini");
  clearTimeout(saveTimer);saveTimer=setTimeout(function(){saveAll(false)},2500)}
function saveAll(manual){
  if(!DB||!me||state.role==="Wali Murid")return Promise.resolve();
  collectDB();
  if(mode!=="drive"){saveLocal();dirty=false;lastSavedAt=nowISO();setStatus("Mode lokal — tersimpan di perangkat ini "+fmtTime(lastSavedAt));return Promise.resolve()}
  if(savePromise){ /* JANGAN diam-diam berhasil: antrekan simpan sungguhan sesudah simpan berjalan selesai,
       supaya perubahan sesudah snapshot simpan berjalan (mis. siswaApp.fileId saat menerbitkan) tetap tertulis. */
    return savePromise.then(function(){return saveAll(manual)},function(){return saveAll(manual)});}
  saving=true;setStatus("Menyimpan ke Google Drive…");var genSaatSimpan=saveGen;
  var pre=driveFileId?fileMeta(driveFileId):Promise.resolve(null);
  savePromise=pre.then(function(meta){
    if(meta&&lastModified&&meta.modifiedTime>lastModified&&!manual){
      saving=false;
      if(confirm("Data di Drive sudah diubah pengguna lain pada "+fmtTime(meta.modifiedTime)+".\n\nOK = muat ulang data terbaru (perubahan Anda yang belum tersimpan akan hilang)\nBatal = timpa dengan data Anda")){
        return reloadFromDrive();
      }
      saving=true;
    }
    var op=driveFileId?updateJsonFile(driveFileId,DB)
      :ensureFolder().then(function(fid){return createJsonFile(DATA_NAME,DB,[fid])});
    return op.then(function(res){
      driveFileId=res.id||driveFileId;lastModified=res.modifiedTime||nowISO();lastSavedAt=nowISO();
      if(saveGen===genSaatSimpan)dirty=false; /* perubahan sesudah snapshot tetap kotor sampai simpan berikutnya */
      saving=false;
      setStatus("Tersimpan di Google Drive • "+fmtTime(lastSavedAt));
      if(manual)toast("Data tersimpan ke Google Drive");
      /* Portal Wali Murid diterbitkan ulang sendiri sesudah data tersimpan */
      if(typeof jadwalTerbitWaliOtomatis==="function")jadwalTerbitWaliOtomatis("simpan");
      return backupPribadi();
    });
  }).catch(function(err){saving=false;setStatus("Gagal simpan ke Drive — cadangan lokal disimpan");
    saveLocal();toast("Gagal menyimpan ke Drive: "+err.message);throw err});
  var janjiIni=savePromise;
  janjiIni.then(function(){if(savePromise===janjiIni)savePromise=null},
                function(){if(savePromise===janjiIni)savePromise=null});
  return savePromise;
}
function backupPribadi(){
  if(mode!=="drive"||!token)return Promise.resolve();
  var name="cadangan-pribadi-"+me.email.replace(/[^a-zA-Z0-9]+/g,"-")+".json";
  var snap={dicadangkanPada:nowISO(),oleh:me.email,peran:state.role,data:DB};
  var find=backupFileId?Promise.resolve({id:backupFileId}):findFile(name,"application/json");
  return find.then(function(f){
    if(f){backupFileId=f.id;return updateJsonFile(f.id,snap)}
    return ensureFolder().then(function(fid){return createJsonFile(name,snap,[fid])})
      .then(function(c){backupFileId=c.id})}).catch(function(){/* cadangan pribadi gagal tidak menggagalkan simpan utama */});
}
function reloadFromDrive(){
  if(mode!=="drive"||!driveFileId){toast("Belum terhubung ke file Drive bersama");return Promise.resolve()}
  setStatus("Memuat ulang dari Google Drive…");
  return Promise.all([downloadJson(driveFileId),fileMeta(driveFileId)]).then(function(r){
    DB=Object.assign(emptyDB(),r[0]);lastModified=r[1].modifiedTime;applyDB();refreshMeFromDB();
    setStatus("Data terbaru dimuat dari Drive • "+fmtTime(lastModified));go(state.view||"dashboard");
    toast("Data terbaru berhasil dimuat");
  }).catch(function(e){toast("Gagal memuat ulang: "+e.message)});
}
window.saveAll=saveAll;window.reloadFromDrive=reloadFromDrive;window.markDirty=markDirty;
document.addEventListener("click",function(){if(me&&DB&&state.role!=="Wali Murid")setTimeout(markDirty,350)},true);
document.addEventListener("change",function(){if(me&&DB&&state.role!=="Wali Murid")setTimeout(markDirty,350)},true);
document.addEventListener("visibilitychange",function(){if(document.hidden&&dirty)saveAll(false).catch(function(){})});

/* ---------- pengguna & peran ---------- */
function findUser(email){return (DB.users||[]).filter(function(u){return u.email===email})[0]||null}
function hasKepsekAktif(){return (DB.users||[]).some(function(u){return u.role==="Kepala Sekolah"&&u.status==="aktif"})}
function refreshMeFromDB(){
  var u=findUser(me.email);if(!u)return;
  state.role=u.role;state.rombel=u.rombel||state.rombel;state.rombelList=u.rombelList||[state.rombel];
  state.mapel=u.mapel||state.mapel;state.nama=String(u.nama||"").trim().slice(0,80);
  me.status=u.status;me.record=u;if(state.nama)me.name=state.nama;
  var ul=$("userLine");if(ul)ul.textContent=(state.nama||me.email)+" • "+state.role+(fullAccess()?" • akses semua":state.role==="Guru Mapel"?" • "+state.mapel+" ("+state.rombelList.join(", ")+")":" • kelas "+state.rombel);
}
function enterApp(){
  if(typeof migrasiNilaiLama==="function"){migrasiNilaiLama();sinkronRataRata()}
  $("login").style.display="none";$("app").style.display="block";
  refreshMeFromDB();buildNav();go("dashboard");
  if(mode==="drive"&&state.role!=="Wali Murid"){
    setTimeout(function(){if(window.ambilHasilOtomatis)ambilHasilOtomatis(false)},800);
    /* data selesai dimuat: Portal Wali Murid terbuka otomatis tanpa guru menekan tombol */
    setTimeout(function(){if(typeof jadwalTerbitWaliOtomatis==="function")jadwalTerbitWaliOtomatis("muat")},1500);
  }
  setStatus(mode==="drive"?("Terhubung ke Google Drive • data bersama "+DATA_NAME):"Mode lokal — data hanya di perangkat ini");
  if(mode!=="drive")toast("Mode lokal: data hanya tersimpan di perangkat ini");
}
function showRoleForm(){
  $("googleBox").style.display="none";$("roleBox").style.display="block";
  $("roleEmail").textContent=me.email;
  if(!hasKepsekAktif())$("firstNote").style.display="block";
}
function showWaiting(){
  $("googleBox").style.display="none";$("roleBox").style.display="none";$("waitingBox").style.display="block";
  $("waitingText").textContent="Akun "+me.email+" terdaftar sebagai "+state.role+" dan menunggu persetujuan Kepala Sekolah. Setelah disetujui, muat ulang halaman ini lalu masuk lagi.";
}
function afterLogin(){
  var u=findUser(me.email);
  if(!u){showRoleForm();return}
  me.record=u;me.status=u.status;refreshMeFromDB();
  if(u.status!=="aktif"){u.status="aktif";collectDB();if(mode==="drive")saveAll(false).catch(function(){})}
  enterApp();
}
window.submitRole=function(){
  var role=state.role;
  var rombelList=[];
  if(role==="Guru Kelas")rombelList=[$("rombel").value];
  if(role==="Guru Mapel"){rombelList=Array.prototype.slice.call(document.querySelectorAll(".rombelCheck:checked")).map(function(c){return c.value});
    if(!rombelList.length)rombelList=[$("rombel").value]}
  var status="aktif";
  var rec={email:me.email,nama:me.name||"",role:role,rombel:rombelList[0]||"",rombelList:rombelList,
    mapel:role==="Guru Mapel"?$("mapel").value:"",status:status,daftarPada:nowISO()};
  DB.users=DB.users||[];DB.users.push(rec);me.record=rec;me.status=status;
  collectDB();
  var done=function(){refreshMeFromDB();if(status!=="aktif")showWaiting();else{enterApp();toast("Selamat datang, "+role+"!")}};
  if(mode==="drive"){saveAll(true).then(done).catch(done)}else{saveLocal();done()}
};


/* File bersama sekolah (SHARED_FILE_ID) adalah satu-satunya file data
   yang dibaca endpoint Aplikasi Siswa. File bernama sama di Drive guru
   TIDAK boleh mengalahkannya: itu penyebab paket terbit tidak pernah
   sampai ke siswa (data guru tersimpan di salinan pribadi, endpoint
   membaca file sekolah yang masih kosong). */
function dbKosongInti(d){
  if(!d||typeof d!=="object")return true;
  return !((d.siswa||[]).length||(d.paketSoal||[]).length||(d.tugas||[]).length
    ||(d.jurnal||[]).length||(d.catatan||[]).length||(d.nilaiPertemuan||[]).length);
}
function dbAdaInti(d){return !dbKosongInti(d)}
function muatDbDariFile(id){
  return Promise.all([downloadJson(id),fileMeta(id)]).then(function(r){
    return{data:Object.assign(emptyDB(),r[0]),modifiedTime:r[1].modifiedTime};});
}
/* ---------- login Google ---------- */
function startGoogle(){
  if(!CONFIGURED){toast("GOOGLE_CLIENT_ID belum diisi di config.js");return}
  if(!window.google||!google.accounts){toast("Pustaka Google belum termuat. Periksa koneksi internet lalu muat ulang.");return}
  var client=google.accounts.oauth2.initTokenClient({
    client_id:CLIENT_ID,
    scope:"openid email profile https://www.googleapis.com/auth/drive.file",
    callback:function(resp){
      if(resp.error){toast("Login Google gagal: "+resp.error);return}
      token=resp.access_token;mode="drive";setStatus("Masuk dengan Google, memuat data Drive…");
      fetch("https://www.googleapis.com/oauth2/v3/userinfo",{headers:{Authorization:"Bearer "+token}})
       .then(function(r){return r.json()})
       .then(function(info){
         me={email:info.email,name:info.name||"",picture:info.picture||""};mode="drive";
         if(waliMode){tampilkanFormWali();return null}
         if(CFG.SHARED_FILE_ID){
           /* UTAMAKAN file bersama sekolah. Salinan bernama sama di Drive
              guru hanya dipakai bila file sekolah masih kosong sedangkan
              salinan guru berisi data (migrasi: penerbitan/simpan berikut
              menulis ke file sekolah, data guru tidak hilang). */
           return muatDbDariFile(CFG.SHARED_FILE_ID).then(function(bersama){
             return findFile(DATA_NAME,"application/json").then(function(f){
               if(f&&f.id!==CFG.SHARED_FILE_ID&&dbKosongInti(bersama.data)){
                 return muatDbDariFile(f.id).then(function(lain){
                   if(dbAdaInti(lain.data)){
                     driveFileId=f.id;lastModified=lain.modifiedTime;DB=lain.data;
                   }else{
                     driveFileId=CFG.SHARED_FILE_ID;lastModified=bersama.modifiedTime;DB=bersama.data;
                   }
                   applyDB();afterLogin();
                 },function(){
                   driveFileId=CFG.SHARED_FILE_ID;lastModified=bersama.modifiedTime;DB=bersama.data;
                   applyDB();afterLogin();});
               }
               driveFileId=CFG.SHARED_FILE_ID;lastModified=bersama.modifiedTime;DB=bersama.data;
               applyDB();afterLogin();
             });
           }).catch(function(){
             return findFile(DATA_NAME,"application/json").then(function(f){
               if(f){driveFileId=f.id;lastModified=f.modifiedTime;
                 return downloadJson(f.id).then(function(data){DB=Object.assign(emptyDB(),data);applyDB();afterLogin()})}
               driveFileId=null;DB=sampleDB();applyDB();
               $("googleBox").style.display="none";$("noFileBox").style.display="block";
               $("noFileEmail").textContent=me.email;siapkanFormPermintaan();
             });});
         }
         return findFile(DATA_NAME,"application/json").then(function(f){
           if(f){driveFileId=f.id;lastModified=f.modifiedTime;
             return downloadJson(f.id).then(function(data){DB=Object.assign(emptyDB(),data);applyDB();afterLogin()})}
           DB=sampleDB();applyDB();
           $("googleBox").style.display="none";$("noFileBox").style.display="block";
           $("noFileEmail").textContent=me.email;siapkanFormPermintaan();
         });
       })
       .catch(function(e){toast("Gagal memuat data Drive: "+e.message);setStatus("Gagal memuat Drive — coba mode lokal")});
    }});
  client.requestAccessToken({prompt:"select_account"});
}
window.startGoogle=startGoogle;
window.createSharedFile=function(){
  ensureFolder().then(function(fid){return createJsonFile(DATA_NAME,collectDB(),[fid])})
   .then(function(c){driveFileId=c.id;lastModified=c.modifiedTime;$("noFileBox").style.display="none";
     toast("File data bersama dibuat di Drive Anda");afterLogin()})
   .catch(function(e){toast("Gagal membuat file data: "+e.message)});
};
window.pickSharedFile=function(){
  if(!CFG.GOOGLE_API_KEY||!CFG.GOOGLE_APP_ID){toast("GOOGLE_API_KEY dan GOOGLE_APP_ID belum diisi di config.js untuk Google Picker. Minta Kepala Sekolah membagikan file lalu coba masuk lagi, atau isi keduanya sesuai panduan.");return}
  function open(){
    var view=new google.picker.DocsView(google.picker.ViewId.DOCS).setMimeTypes("application/json");
    new google.picker.PickerBuilder().setAppId(CFG.GOOGLE_APP_ID).setOAuthToken(token)
      .setDeveloperKey(CFG.GOOGLE_API_KEY).addView(view)
      .setCallback(function(data){
        if(data.action===google.picker.Action.PICKED&&data.docs&&data.docs[0]){
          driveFileId=data.docs[0].id;
          Promise.all([downloadJson(driveFileId),fileMeta(driveFileId)]).then(function(r){
            DB=Object.assign(emptyDB(),r[0]);lastModified=r[1].modifiedTime;applyDB();
            $("noFileBox").style.display="none";afterLogin();
          }).catch(function(e){toast("Gagal membuka file pilihan: "+e.message)});
        }}).build().setVisible(true);
  }
  if(window.google&&google.picker)open();
  else{var s=document.createElement("script");s.src="https://apis.google.com/js/api.js";
    s.onload=function(){gapi.load("picker",open)};document.head.appendChild(s)}
};

/* ===== PERMINTAAN AKSES OTOMATIS GURU =====
   Guru yang file bersamanya belum terlihat memilih peran/kelas, aplikasi
   membuat file permintaan-akses-<email>.json di Drive guru dan membagikannya
   (reader) ke email sekolah. Kepala Sekolah/TU memuat file permintaan itu
   lewat Picker di menu Data & Google Drive; Guru Kelas/Mapel langsung
   disetujui otomatis (file data bersama dibagikan writer + akun terdaftar
   aktif), TU/Kepala Sekolah tetap menunggu persetujuan Kepala Sekolah.
   File tidak pernah dibuka ke publik. */
var SCHOOL_EMAIL=(CFG.SCHOOL_EMAIL||"sdbinabangsa92@gmail.com").trim();
function siapkanFormPermintaan(){
  var sel=$("reqRombel");
  if(sel&&!sel.options.length&&typeof KELAS!=="undefined")
    sel.innerHTML=KELAS.map(function(k){return "<option>"+k+"</option>"}).join("");
  toggleReqRole();
}
window.toggleReqRole=function(){
  var r=$("reqRole")?$("reqRole").value:"Guru Kelas";
  if($("reqRombelWrap"))$("reqRombelWrap").style.display=r==="Guru Kelas"?"block":"none";
  if($("reqMapelWrap"))$("reqMapelWrap").style.display=r==="Guru Mapel"?"block":"none";
};
function keputusanPermintaan(req,approverRole){
  if(!req||!req.email||req.email.indexOf("@")<1)return "abaikan";
  if(req.role==="Guru Kelas"||req.role==="Guru Mapel")return "otomatis";
  if(req.role==="TU"||req.role==="Kepala Sekolah")
    return approverRole==="Kepala Sekolah"?"persetujuan-kepsek":"tunggu-kepsek";
  return "abaikan";
}
window.kirimPermintaanAkses=function(){
  var msg=$("reqMsg");
  if(me.email===SCHOOL_EMAIL){if(msg)msg.textContent="Ini email sekolah. Gunakan tombol Buat File Data Bersama, atau Pilih File Data yang Dibagikan.";return}
  var role=$("reqRole").value, rombelList=[];
  if(role==="Guru Kelas")rombelList=[$("reqRombel").value];
  if(role==="Guru Mapel"){
    rombelList=($("reqRombelMapel").value||"").split(",").map(function(x){return x.trim().toUpperCase()})
      .filter(function(x){return typeof KELAS==="undefined"||KELAS.indexOf(x)>=0});
    if(!rombelList.length){if(msg)msg.textContent="Tulis rombel yang diajar, contoh 4A,4B,5A.";return}
  }
  var req={jenis:"permintaan-akses-guru",sekolah:"SD Bina Bangsa 01",email:me.email,nama:me.name||"",
    role:role,rombel:rombelList[0]||"",rombelList:rombelList,
    mapel:role==="Guru Mapel"?$("reqMapel").value:"",status:"menunggu",dimintaPada:nowISO()};
  var name="permintaan-akses-"+me.email.replace(/[^a-zA-Z0-9]+/g,"-")+".json";
  if(msg)msg.textContent="Mengirim permintaan akses ke Drive sekolah…";
  findFile(name,"application/json").then(function(f){
    if(f)return updateJsonFile(f.id,req).then(function(){return f.id});
    return ensureFolder().then(function(fid){return createJsonFile(name,req,[fid])})
      .then(function(c){return c.id});
  }).then(function(id){
    return api("drive/v3/files/"+id+"/permissions?sendNotificationEmail=true",{method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({type:"user",role:"reader",emailAddress:SCHOOL_EMAIL})})
      .catch(function(){/* sudah pernah dibagikan */});
  }).then(function(){
    if(msg)msg.innerHTML="✅ Permintaan akses <b>"+esc(role)+(rombelList.length?" • "+esc(rombelList.join(", ")):"")
      +"</b> sudah terkirim otomatis ke Drive sekolah ("+esc(SCHOOL_EMAIL)+").<br>"
      +"Setelah disetujui Kepala Sekolah/TU, Anda menerima email pemberitahuan dari Google Drive. "
      +"Lalu masuk lagi ke aplikasi ini dan ketuk <b>Sudah Disetujui? Pilih File Data yang Dibagikan</b>, pilih <b>"+DATA_NAME+"</b>.";
    toast("Permintaan akses terkirim ke sekolah");
  }).catch(function(e){if(msg)msg.textContent="Gagal mengirim permintaan: "+e.message});
};
function bagikanFileKe(email,rolePerm){
  return api("drive/v3/files/"+driveFileId+"/permissions?sendNotificationEmail=true",{method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({type:"user",role:rolePerm||"writer",emailAddress:email})});
}
function daftarkanPengguna(req,status){
  DB.users=DB.users||[];
  var u=findUser(req.email);
  if(!u){u={email:req.email,daftarPada:req.dimintaPada||nowISO()};DB.users.push(u)}
  u.nama=req.nama||u.nama||"";u.role=req.role;u.rombel=req.rombel||"";
  u.rombelList=req.rombelList||[];u.mapel=req.mapel||"";u.status=status;
  return u;
}
var daftarPermintaan=[];
function renderPermintaan(){
  var box=$("permintaanBox");if(!box)return;
  if(!daftarPermintaan.length){box.innerHTML='<p class="mut">Belum ada permintaan dimuat. Ketuk tombol di atas, lalu pilih file <b>permintaan-akses-….json</b> yang dibagikan guru ke email sekolah (bisa pilih banyak sekaligus).</p>';return}
  box.innerHTML=daftarPermintaan.map(function(r,i){
    var k=keputusanPermintaan(r,state.role);
    var aksi=r._hasil?'<b>'+esc(r._hasil)+'</b>'
      :k==="tunggu-kepsek"?'<span class="mut">Menunggu persetujuan Kepala Sekolah</span>'
      :'<button class="btn small" onclick="setujuiPermintaan('+i+')">Setujui &amp; Bagikan</button>';
    return '<div style="border-top:1px solid #e5e7eb;padding:10px 0"><b>'+esc(r.nama||"-")+'</b> • '+esc(r.email)
      +'<br>'+esc(r.role)+(r.rombelList&&r.rombelList.length?' • '+esc(r.rombelList.join(", ")):'')
      +(r.mapel?' • '+esc(r.mapel):'')+'<br><span class="mut">Diminta '+fmtTime(r.dimintaPada)+'</span><br>'+aksi+'</div>';
  }).join("");
}
window.setujuiPermintaan=function(i){
  var r=daftarPermintaan[i];if(!r)return;
  if(mode!=="drive"||!driveFileId){toast("File Drive bersama belum terhubung");return}
  bagikanFileKe(r.email,"writer").then(function(){
    daftarkanPengguna(r,"aktif");collectDB();return saveAll(true);
  }).then(function(){
    r._hasil="✅ Disetujui & dibagikan — guru tinggal masuk lagi dan memilih file data bersama.";
    renderPermintaan();toast("Akses diberikan ke "+r.email);
  }).catch(function(e){r._hasil="Gagal: "+e.message;renderPermintaan()});
};
window.pilihPermintaanAkses=function(){
  if(!CFG.GOOGLE_API_KEY||!CFG.GOOGLE_APP_ID){toast("Google Picker belum dikonfigurasi");return}
  function open(){
    var view=new google.picker.DocsView(google.picker.ViewId.DOCS).setMimeTypes("application/json").setOwnedByMe(false);
    new google.picker.PickerBuilder().setAppId(CFG.GOOGLE_APP_ID).setOAuthToken(token)
      .setDeveloperKey(CFG.GOOGLE_API_KEY).addView(view)
      .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
      .setCallback(function(data){
        if(data.action!==google.picker.Action.PICKED||!data.docs)return;
        Promise.all(data.docs.map(function(d){return downloadJson(d.id).catch(function(){return null})}))
        .then(function(list){
          daftarPermintaan=list.filter(function(r){return r&&r.jenis==="permintaan-akses-guru"});
          if(!daftarPermintaan.length){toast("File pilihan bukan file permintaan akses guru");renderPermintaan();return}
          renderPermintaan();
          var otomatis=daftarPermintaan.filter(function(r){return keputusanPermintaan(r,state.role)==="otomatis"&&!r._hasil});
          if(!otomatis.length)return;
          toast("Menyetujui otomatis "+otomatis.length+" guru…");
          otomatis.reduce(function(chain,r){
            return chain.then(function(){return bagikanFileKe(r.email,"writer")
              .then(function(){daftarkanPengguna(r,"aktif");
                r._hasil="✅ Disetujui otomatis & dibagikan — guru tinggal masuk lagi dan memilih file data bersama."})
              .catch(function(e){r._hasil="Gagal: "+e.message})});
          },Promise.resolve()).then(function(){collectDB();return saveAll(true)})
            .then(function(){renderPermintaan();toast("Permintaan guru selesai diproses")})
            .catch(function(){renderPermintaan()});
        });
      }).build().setVisible(true);
  }
  if(window.google&&google.picker)open();
  else{var sc=document.createElement("script");sc.src="https://apis.google.com/js/api.js";
    sc.onload=function(){gapi.load("picker",open)};document.head.appendChild(sc)}
};

window.startLocal=function(){
  var e=($("email").value||"").trim();
  if(e.indexOf("@")<1){toast("Tulis email pribadi yang benar untuk mode lokal");return}
  mode="local";me={email:e,name:""};
  DB=loadLocal()||sampleDB();applyDB();afterLogin();
};
window.gantiEmail=function(){
  if(!confirm("Ganti email? Email yang teringat di perangkat ini akan dihapus supaya Anda bisa masuk dengan email lain. Data aplikasi tidak hilang."))return;
  waliMode=false;waliData=null;
  try{localStorage.removeItem(LS_USER)}catch(e){}
  if(mode==="local"&&DB){try{saveLocal()}catch(e){}}
  else if(dirty&&state.role!=="Wali Murid"){try{saveAll(false).catch(function(){})}catch(e){}}
  if(token&&window.google&&google.accounts)google.accounts.oauth2.revoke(token,function(){});
  token=null;me=null;DB=null;driveFileId=null;backupFileId=null;dirty=false;
  var ei=$("email");if(ei)ei.value="";
  $("app").style.display="none";$("login").style.display="grid";
  $("googleBox").style.display="block";$("roleBox").style.display="none";
  $("waitingBox").style.display="none";$("noFileBox").style.display="none";
  if($("waliBox"))$("waliBox").style.display="none";
  toast("Email teringat dihapus. Silakan masuk dengan email guru Anda.");
  if(ei)ei.focus();
};
window.logoutApp=function(){
  if(!confirm("Keluar dari aplikasi?"))return;
  waliMode=false;waliData=null;
  if(dirty&&state.role!=="Wali Murid")saveAll(false).catch(function(){});
  if(token&&window.google&&google.accounts)google.accounts.oauth2.revoke(token,function(){});
  token=null;me=null;DB=null;driveFileId=null;backupFileId=null;
  $("app").style.display="none";$("login").style.display="grid";
  $("googleBox").style.display="block";$("roleBox").style.display="none";
  $("waitingBox").style.display="none";$("noFileBox").style.display="none";
  if($("waliBox"))$("waliBox").style.display="none";
};

/* ---------- menu tambahan ---------- */
MENUS.forEach(function(g){if(g.g==="Administrasi")g.items.push(["drive","☁️","Data & Google Drive"]);
  if(g.g==="Akun")g.items.push(["akun","👥","Akun Pengguna"])});
VIEWS.drive=function(){
  var shareBox=fullAccess()
   ?'<div class="card"><h3>Bagikan File Data Bersama</h3><p class="mut">Kepala Sekolah/TU membagikan file <b>'+DATA_NAME+'</b> ke email guru/TU agar semua memakai data yang sama. Penerima mendapat akses mengubah (writer).</p>'
    +'<label class="f">Email penerima</label><input type="email" id="shareEmail" placeholder="guru@gmail.com">'
    +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn small" onclick="shareDataFile()">Bagikan ke Email Ini</button></div>'
    +'<p class="mut" id="shareMsg"></p></div>'
    +'<div class="card"><h3>Akses Otomatis Tanpa Persetujuan</h3><p class="mut">Aktifkan sekali dari akun sekolah: file data bersama dibagikan <b>siapa saja yang punya link bisa mengubah</b>, lalu ID file dipasang ke aplikasi. Setelah itu guru/TU/Kepala Sekolah cukup login email pribadi dan pilih peran/kelas — langsung terhubung, tanpa menunggu persetujuan siapa pun.</p>'
    +'<button class="btn small" onclick="aktifkanAksesOtomatis()">Aktifkan Akses Otomatis</button>'
    +'<p class="mut" id="aksesOtomatisMsg">'+(CFG.SHARED_FILE_ID?"✅ Akses otomatis sudah aktif (ID file terpasang di aplikasi).":"Belum aktif: ID file belum terpasang di aplikasi.")+'</p></div>'
   :'<div class="card"><h3>File Data Bersama</h3><p class="mut">File data bersama dibagikan oleh Kepala Sekolah/TU ke email Anda.</p></div>';
  $("main").innerHTML=head("Data & Google Drive","Status penyimpanan dan cadangan data sekolah.")
   +(adaSisaContoh()?'<div class="card" style="border:2px solid #b45309"><h3>Data Contoh Masih Ada</h3><p class="mut">Aplikasi ini masih memuat data contoh bawaan. Ketuk tombol ini untuk menghapus data contoh saja; data asli yang sudah Anda isi tidak ikut terhapus.</p><button class="btn" onclick="clearSample()">Kosongkan Data Contoh</button></div>':"")
   +'<div class="card"><h3>Status</h3><p id="driveStatusText">'+esc($("syncStatus")?$("syncStatus").textContent:"")+'</p>'
   +'<p class="mut">Mode: <b>'+(mode==="drive"?"Google Drive (data bersama)":"Lokal (perangkat ini saja)")+'</b>'
   +'<br>Terakhir tersimpan: '+fmtTime(lastSavedAt)+'<br>File bersama: '+DATA_NAME+(driveFileId?" (terhubung)":" (belum terhubung)")
   +(DB&&DB.contoh?'<br><b>Data contoh masih ada — kosongkan lewat tombol di atas.</b>':"")+'</p>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small" onclick="saveAll(true)">Simpan Sekarang</button>'
   +'<button class="btn ghost" onclick="reloadFromDrive()">Muat Ulang dari Drive</button>'
   +'<button class="btn ghost" onclick="downloadBackupJson()">Unduh Cadangan JSON</button></div></div>'
   +kartuKirimDrive()
   +shareBox
   +"";
};


window.bukaLinkDataBersama=function(){
  if(!CFG.SHARED_FILE_ID){toast("Akses otomatis belum diaktifkan sekolah");return}
  window.open("https://drive.google.com/file/d/"+CFG.SHARED_FILE_ID+"/view","_blank");
  toast("Setelah file terbuka di Drive, kembali ke aplikasi dan ketuk tombol 2");
};

window.aktifkanAksesOtomatis=function(){
  var msg=$("aksesOtomatisMsg");
  if(mode!=="drive"||!driveFileId){toast("File Drive bersama belum terhubung");return}
  if(!confirm("Aktifkan akses otomatis tanpa persetujuan?\n\nFile data bersama akan dibagikan 'siapa saja yang punya link bisa mengubah'. Guru langsung terhubung begitu login dan memilih peran/kelas, tanpa persetujuan. Konsekuensinya: siapa pun yang mengetahui link/ID file juga bisa membaca dan mengubah data sekolah."))return;
  api("drive/v3/files/"+driveFileId+"/permissions",{method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({type:"anyone",role:"writer"})})
   .then(function(){
     if(msg)msg.innerHTML="✅ File sudah dibagikan lewat link. ID file bersama:<br><b style='word-break:break-all'>"+esc(driveFileId)+"</b><br>Kirim ID ini ke Mus untuk dipasang ke aplikasi, setelah itu guru langsung terhubung otomatis begitu login.";
     toast("Akses otomatis diaktifkan, kirim ID file ke Mus");
   }).catch(function(e){if(msg)msg.textContent="Gagal mengaktifkan: "+e.message});
};

window.shareDataFile=function(){
  var email=($("shareEmail").value||"").trim();
  if(email.indexOf("@")<1){toast("Tulis email penerima yang benar");return}
  if(mode!=="drive"||!driveFileId){toast("File Drive bersama belum terhubung");return}
  api("drive/v3/files/"+driveFileId+"/permissions?sendNotificationEmail=true",{method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({type:"user",role:"writer",emailAddress:email})})
   .then(function(){$("shareMsg").textContent="Berhasil dibagikan ke "+email+". Minta penerima masuk dengan email tersebut.";
     toast("File data dibagikan ke "+email)})
   .catch(function(e){$("shareMsg").textContent="Gagal membagikan: "+e.message});
};
window.downloadBackupJson=function(){
  saveBlob(new Blob([JSON.stringify(collectDB(),null,2)],{type:"application/json"}),
    "cadangan-data-sekolah-"+stamp()+".json")};
window.clearSample=function(){
  if(!confirm("Kosongkan data contoh bawaan? Hanya data contoh yang dihapus; data asli yang sudah Anda isi dan akun pengguna tetap disimpan."))return;
  var n=bersihkanDataContoh(true);applyDB();collectDB();markDirty();go("drive");
  toast(n?"Data contoh dikosongkan ("+n+" item). Silakan isi data asli sekolah.":"Data contoh sudah bersih")};
VIEWS.akun=function(){
  if(state.role!=="Kepala Sekolah"){
    $("main").innerHTML=head("Akun Pengguna","Menu ini khusus Kepala Sekolah.")
     +'<div class="card"><p>Persetujuan dan pengelolaan akun hanya bisa dilakukan Kepala Sekolah.</p></div>';return}
  var rows=(DB.users||[]).map(function(u,i){
    return "<tr><td><b>"+esc(u.nama||"-")+"</b><br>"+esc(u.email)+"</td><td>"+esc(u.role)
     +(u.rombelList&&u.rombelList.length?"<br><span class='mut'>"+esc(u.rombelList.join(", "))+"</span>":"")
     +(u.mapel?"<br><span class='mut'>"+esc(u.mapel)+"</span>":"")+"</td><td>"+esc(u.status)+"</td><td>"
     +(u.status!=="aktif"?'<button class="btn small" onclick="setUserStatus('+i+',\'aktif\')">Setujui</button> ':"")
     +(u.email!==me.email?'<button class="btn ghost" onclick="setUserStatus('+i+',\'nonaktif\')">Nonaktifkan</button>':"")
     +"</td></tr>"}).join("");
  $("main").innerHTML=head("Akun Pengguna","Kelola status pengguna. Semua peran langsung aktif tanpa persetujuan.")
   +'<div class="card"><table><thead><tr><th>Pengguna</th><th>Jenis Data</th><th>Status</th><th>Aksi</th></tr></thead><tbody>'
   +(rows||'<tr><td colspan="4">Belum ada pengguna.</td></tr>')+"</tbody></table>"
   +'<p class="mut">Semua peran (Guru Kelas, Guru Mapel, TU, Kepala Sekolah) langsung aktif setelah memilih jenis datanya, tanpa persetujuan.</p></div>';
};
window.setUserStatus=function(i,status){
  DB.users[i].status=status;collectDB();markDirty();go("akun");
  toast("Status "+DB.users[i].email+" menjadi "+status)};


/* ---------- ubah peran / kelas ---------- */
VIEWS.profil=function(){
  var roles=["Guru Kelas","Guru Mapel","TU","Kepala Sekolah"];
  var mapels=["Matematika","Bahasa Indonesia","IPAS","Pendidikan Pancasila","Pendidikan Agama dan Budi Pekerti","Bahasa Inggris","PJOK","Seni Budaya","Koding dan Kecerdasan Artifisial"];
  var myList=state.rombelList&&state.rombelList.length?state.rombelList:[state.rombel];
  var saya=findUser(me.email);
  var namaGuru=String((saya&&saya.nama)||state.nama||"").trim().slice(0,80);
  $("main").innerHTML=head("Profil Guru","Data akun yang sedang masuk.")
   +'<div class="card"><table><tbody>'
   +"<tr><th>Nama Guru</th><td>"+esc(namaGuru||"Belum diisi")+"</td></tr>"
   +"<tr><th>Email</th><td>"+esc(state.email||me.email)+"</td></tr>"
   +"<tr><th>Peran</th><td>"+esc(state.role)+"</td></tr>"
   +(fullAccess()?"<tr><th>Akses</th><td>Semua kelas dan semua menu</td></tr>":"<tr><th>Kelas</th><td>"+esc(myList.join(", "))+"</td></tr>")
   +(state.role==="Guru Mapel"?"<tr><th>Mata pelajaran</th><td>"+esc(state.mapel)+"</td></tr>":"")
   +"<tr><th>Sekolah</th><td>SD Bina Bangsa 01 — Yayasan Wilmar Bina Bangsa</td></tr>"
   +'</tbody></table></div>'
   +'<div class="card"><h3>Nama Lengkap Guru</h3>'
   +'<p class="mut">Tulis nama lengkap Anda sendiri. Nama ini tersimpan pada akun Anda, tampil di Profil Guru, dan ikut tercetak pada tanda tangan laporan PDF.</p>'
   +'<label class="f" for="namaGuruInput">Nama Lengkap Guru</label>'
   +'<input type="text" id="namaGuruInput" maxlength="80" autocomplete="name" placeholder="Tulis nama lengkap Anda" value="'+esc(namaGuru)+'">'
   +'<div class="result err" id="namaGuruErr" style="display:none"></div>'
   +'<button class="btn" onclick="simpanNamaGuru()">Simpan Nama Guru</button></div>'
   +'<div class="card"><h3>Ganti Email</h3>'
   +'<p class="mut">Masuk dengan email yang salah? Ketuk tombol ini untuk menghapus email teringat di perangkat ini, lalu masuk lagi dengan email guru Anda. Data aplikasi tidak hilang.</p>'
   +'<button class="btn ghost" onclick="gantiEmail()">Ganti Email</button></div>'
   +'<div class="card"><h3>Ubah Peran / Kelas</h3>'
   +'<p class="mut">Salah memilih kelas atau peran saat login? Perbaiki di sini. Email tetap sama dan data sekolah tidak hilang.</p>'
   +'<label class="f" for="ubahRole">Peran</label><select id="ubahRole" onchange="toggleUbahPeran()">'
   +roles.map(function(r){return '<option'+(r===state.role?" selected":"")+'>'+r+'</option>'}).join("")+'</select>'
   +'<div id="ubahRombelWrap"><label class="f" for="ubahRombel">Rombel yang diampu</label><select id="ubahRombel">'
   +KELAS.map(function(k){return '<option'+(k===state.rombel?" selected":"")+'>'+k+'</option>'}).join("")+'</select></div>'
   +'<div id="ubahMapelWrap"><label class="f" for="ubahMapel">Mata pelajaran</label><select id="ubahMapel">'
   +mapels.map(function(m){return '<option'+(m===state.mapel?" selected":"")+'>'+m+'</option>'}).join("")+'</select>'
   +'<label class="f">Rombel yang diajar (centang semua)</label><div>'
   +KELAS.map(function(k){return '<label style="display:inline-flex;gap:4px;align-items:center;margin:3px 8px 3px 0"><input type="checkbox" class="ubahRombelCheck" value="'+k+'"'+(myList.indexOf(k)>=0?" checked":"")+'> '+k+'</label>'}).join("")
   +'</div></div>'
   +'<div style="margin-top:14px"><button class="btn" onclick="simpanUbahPeran()">Simpan Perubahan Peran / Kelas</button></div>'
   +'<p class="mut" style="margin-top:10px">Perubahan peran langsung berlaku tanpa persetujuan.</p></div>';
  toggleUbahPeran();
};
window.toggleUbahPeran=function(){
  var r=$("ubahRole")?$("ubahRole").value:state.role;
  if($("ubahRombelWrap"))$("ubahRombelWrap").style.display=r==="Guru Kelas"?"block":"none";
  if($("ubahMapelWrap"))$("ubahMapelWrap").style.display=r==="Guru Mapel"?"block":"none";
};
window.simpanNamaGuru=function(){
  var u=findUser(me.email);
  var gagal=function(pesan){
    var e=$("namaGuruErr");
    if(e){e.textContent=pesan;e.style.display="block"}
    toast(pesan);
    if($("namaGuruInput"))$("namaGuruInput").focus();
  };
  if(!u){gagal("Data pengguna tidak ditemukan. Muat ulang halaman lalu masuk lagi.");return}
  var nama=String(($("namaGuruInput")&&$("namaGuruInput").value)||"")
    .trim().replace(/\s+/g," ").slice(0,80);
  if(!nama){gagal("Nama guru belum diisi. Tulis nama lengkap Anda dulu, lalu ketuk Simpan Nama Guru.");return}
  u.nama=nama;u.diubahPada=nowISO();
  state.nama=nama;me.name=nama;me.record=u;collectDB();
  var done=function(){refreshMeFromDB();go("profil");toast("Nama guru tersimpan: "+nama)};
  if(mode==="drive"){saveAll(true).then(done).catch(done)}else{saveLocal();done()}
};
window.simpanUbahPeran=function(){
  var u=findUser(me.email);if(!u){toast("Data pengguna tidak ditemukan");return}
  var role=$("ubahRole").value, rombelList=[];
  if(role==="Guru Kelas")rombelList=[$("ubahRombel").value];
  if(role==="Guru Mapel"){rombelList=Array.prototype.slice.call(document.querySelectorAll(".ubahRombelCheck:checked")).map(function(c){return c.value});
    if(!rombelList.length){toast("Centang minimal satu rombel yang diajar");return}}
  var status="aktif";
  var kepsekLain=(DB.users||[]).some(function(x){return x.email!==me.email&&x.role==="Kepala Sekolah"&&x.status==="aktif"});
  u.role=role;u.rombel=rombelList[0]||"";u.rombelList=rombelList;
  u.mapel=role==="Guru Mapel"?$("ubahMapel").value:"";u.status=status;u.diubahPada=nowISO();
  me.record=u;me.status=status;collectDB();
  var done=function(){refreshMeFromDB();buildNav();
    if(status!=="aktif"){$("app").style.display="none";$("login").style.display="grid";showWaiting();
      toast("Peran diubah, menunggu persetujuan Kepala Sekolah")}
    else{go("profil");toast("Peran/kelas berhasil diubah menjadi "+role+(rombelList.length?" • "+rombelList.join(", "):""))}};
  if(mode==="drive"){saveAll(true).then(done).catch(done)}else{saveLocal();done()}
};


/* ===== NILAI PER PERTEMUAN + PORTAL WALI MURID (satu akun satu anak) =====
   Data wali TIDAK memakai data-sekolah.json utuh. Guru menerbitkan snapshot
   terpisah per anak (data-wali-<NISN>.json) yang hanya berisi anak itu,
   lalu membagikannya ke email wali. Wali membuka snapshot itu (Google Picker
   bila API key terpasang, atau berkas unduhan dari Drive/WhatsApp) dan
   membuktikan NISN + kode penghubung dari guru. */
var waliMode=false, waliData=null;
var MAPEL_NILAI=["Matematika","Bahasa Indonesia","IPAS","Bahasa Inggris"];
/* ===== mata pelajaran nilai tambahan buatan guru =====
   DB.mapelTambahan: [{nama, kelas}] — kelas = rombel pemilik (mis. "5A")
   atau "*" untuk semua kelas (dibuat TU/Kepala Sekolah). Mapel bawaan
   tetap ada; mapel yang sudah punya nilai pertemuan selalu ikut tampil
   walaupun entri tambahannya terhapus, supaya nilai tidak hilang. */
function mapelTambahanList(){pastikanDB();return DB.mapelTambahan}
function inggrisDisembunyikan(kelas){
  /* Bahasa Inggris kelas 4-6 diurus guru mapel, jadi tidak tampil sebagai
     kolom bawaan rombel 4A-6D. Data nilai lama tidak dihapus; guru mapel
     bisa menambahkannya sendiri lewat Tambah Mata Pelajaran bila perlu. */
  return !!kelas&&"456".indexOf(String(kelas)[0])>-1;
}
function mapelNilaiUntuk(kelas){
  pastikanDB();
  var hasil=MAPEL_NILAI.filter(function(m){
    return !(m==="Bahasa Inggris"&&inggrisDisembunyikan(kelas))});
  DB.mapelTambahan.forEach(function(e){
    if(e&&e.nama&&(!kelas||e.kelas===kelas||e.kelas==="*")&&hasil.indexOf(e.nama)<0)hasil.push(e.nama)});
  DB.nilaiPertemuan.forEach(function(p){
    if(p&&p.mapel&&(!kelas||p.kelas===kelas)&&hasil.indexOf(p.mapel)<0
      &&!(p.mapel==="Bahasa Inggris"&&inggrisDisembunyikan(kelas)))hasil.push(p.mapel)});
  return hasil;
}
function semuaMapelNilai(){return mapelNilaiUntuk(null)}
function namaMapelSama(a,b){return String(a||"").trim().toLowerCase()===String(b||"").trim().toLowerCase()}
function tambahMapelNilai(nama,kelas){
  pastikanDB();
  nama=String(nama||"").trim().replace(/\s+/g," ");
  kelas=kelas||"*";
  if(!nama)return "Tulis nama mata pelajarannya dulu ya.";
  if(nama.length>60)return "Nama mata pelajaran terlalu panjang.";
  var ada=mapelNilaiUntuk(kelas==="*"?null:kelas).some(function(m){return namaMapelSama(m,nama)});
  if(ada)return "Mata pelajaran \""+nama+"\" sudah ada"+(kelas==="*"?"":" untuk kelas "+kelas)+".";
  DB.mapelTambahan.push({nama:nama,kelas:kelas,dibuatOleh:me?me.email:"",dibuatPada:nowISO()});
  collectDB();markDirty();
  return "";
}
function ubahNamaMapelNilai(idx,namaBaru){
  pastikanDB();
  var e=DB.mapelTambahan[idx];if(!e)return "Mata pelajaran tidak ditemukan.";
  namaBaru=String(namaBaru||"").trim().replace(/\s+/g," ");
  if(!namaBaru)return "Tulis nama mata pelajaran yang baru ya.";
  if(namaMapelSama(e.nama,namaBaru)){e.nama=namaBaru;collectDB();markDirty();return ""}
  var bentrok=mapelNilaiUntuk(e.kelas==="*"?null:e.kelas).some(function(m){return namaMapelSama(m,namaBaru)});
  if(bentrok)return "Mata pelajaran \""+namaBaru+"\" sudah ada.";
  var lama=e.nama;e.nama=namaBaru;
  DB.nilaiPertemuan.forEach(function(p){
    if(p.mapel===lama&&(e.kelas==="*"||p.kelas===e.kelas))p.mapel=namaBaru});
  siswa.forEach(function(s){
    if(s.nilai&&s.nilai[lama]!==undefined&&(e.kelas==="*"||s.kelas===e.kelas)){
      s.nilai[namaBaru]=s.nilai[lama];delete s.nilai[lama]}});
  collectDB();markDirty();
  return "";
}
function hapusMapelNilai(idx){
  pastikanDB();
  var e=DB.mapelTambahan[idx];if(!e)return "Mata pelajaran tidak ditemukan.";
  var adaNilai=DB.nilaiPertemuan.some(function(p){
    return p.mapel===e.nama&&(e.kelas==="*"||p.kelas===e.kelas)&&p.nilai&&Object.keys(p.nilai).length});
  if(adaNilai)return "Mata pelajaran \""+e.nama+"\" sudah ada nilainya, jadi tidak bisa dihapus supaya nilai siswa tidak hilang. Hapus dulu nilai pertemuannya di riwayat bila memang ingin menghapus mapel ini.";
  DB.mapelTambahan.splice(idx,1);
  collectDB();markDirty();
  return "";
}
window.tambahMapelDariForm=function(){
  var nama=$("mapelBaruNama")?$("mapelBaruNama").value:"";
  var kelas=$("mapelBaruKelas")?$("mapelBaruKelas").value:(fullAccess()?"*":state.rombel);
  var err=tambahMapelNilai(nama,kelas);
  if(err){toast(err);return}
  state.mapelMsg="Mata pelajaran \""+String(nama).trim()+"\" ditambahkan"+(kelas==="*"?" untuk semua kelas":" untuk kelas "+kelas)+". Sekarang bisa dipilih di Input Nilai Pertemuan di atas.";
  go("nilai");toast("Mata pelajaran ditambahkan");
};
window.ubahMapelTambahan=function(idx){
  pastikanDB();var e=DB.mapelTambahan[idx];if(!e)return;
  var baru=prompt("Ubah nama mata pelajaran \""+e.nama+"\" menjadi:",e.nama);
  if(baru===null)return;
  var err=ubahNamaMapelNilai(idx,baru);
  if(err){toast(err);return}
  state.mapelMsg="Nama mata pelajaran diubah menjadi \""+String(baru).trim()+"\". Nilai pertemuan yang sudah ada ikut berubah nama, tidak hilang.";
  go("nilai");toast("Nama mata pelajaran diubah");
};
window.hapusMapelTambahan=function(idx){
  pastikanDB();var e=DB.mapelTambahan[idx];if(!e)return;
  if(!confirm("Hapus mata pelajaran \""+e.nama+"\""+(e.kelas==="*"?" (semua kelas)":" (kelas "+e.kelas+")")+"?"))return;
  var err=hapusMapelNilai(idx);
  if(err){alert(err);return}
  state.mapelMsg="Mata pelajaran \""+e.nama+"\" dihapus.";
  go("nilai");toast("Mata pelajaran dihapus");
};
function kartuKelolaMapel(kelasAwal){
  pastikanDB();
  var kelasSaya=fullAccess()?KELAS:(state.rombelList&&state.rombelList.length?state.rombelList:[state.rombel]);
  var opsiKelas=(fullAccess()?'<option value="*">Semua kelas</option>':"")
    +kelasSaya.map(function(k){return '<option value="'+k+'"'+(k===kelasAwal?" selected":"")+">Kelas "+k+"</option>"}).join("");
  var terlihat=DB.mapelTambahan.map(function(e,idx){return{e:e,idx:idx}})
    .filter(function(x){return fullAccess()||x.e.kelas==="*"||kelasSaya.indexOf(x.e.kelas)>=0});
  var daftar=terlihat.map(function(x){
    var adaNilai=DB.nilaiPertemuan.some(function(p){return p.mapel===x.e.nama&&(x.e.kelas==="*"||p.kelas===x.e.kelas)&&p.nilai&&Object.keys(p.nilai).length});
    return "<tr><td><b>"+esc(x.e.nama)+"</b></td><td>"+(x.e.kelas==="*"?"Semua kelas":"Kelas "+esc(x.e.kelas))
     +"</td><td>"+(adaNilai?"sudah ada nilai":"belum ada nilai")+"</td>"
     +"<td style='white-space:nowrap'><button class='btn small ghost' onclick='ubahMapelTambahan("+x.idx+")'>Ubah Nama</button> "
     +"<button class='btn small ghost' onclick='hapusMapelTambahan("+x.idx+")'>Hapus</button></td></tr>";
  }).join("");
  return '<div class="card"><h3>Mata Pelajaran Nilai</h3>'
   +'<p class="mut">Mapel bawaan: Matematika, Bahasa Indonesia, IPAS, dan Bahasa Inggris khusus kelas 1–3 (kelas 4–6 Bahasa Inggris diurus guru mapel). Bila kelas Anda punya mapel lain (mis. PJOK, Seni, Mulok, Bahasa Arab), tambahkan sendiri di sini — langsung muncul sebagai pilihan nilai per pertemuan, rekap, format Excel, dan di Portal Wali Murid.</p>'
   +'<div class="grid g3"><div><label class="f">Nama mata pelajaran baru</label><input id="mapelBaruNama" placeholder="mis. PJOK"></div>'
   +'<div><label class="f">Untuk</label><select id="mapelBaruKelas">'+opsiKelas+'</select></div>'
   +'<div><label class="f">&nbsp;</label><button class="btn" onclick="tambahMapelDariForm()">+ Tambah Mata Pelajaran</button></div></div>'
   +(state.mapelMsg?'<div class="result ok">'+esc(state.mapelMsg)+"</div>":"")
   +(daftar?'<div class="tblwrap" style="margin-top:10px"><table><thead><tr><th>Mapel tambahan</th><th>Untuk</th><th>Status</th><th>Aksi</th></tr></thead><tbody>'+daftar+"</tbody></table></div>"
     :'<p class="mut">Belum ada mata pelajaran tambahan.</p>')
   +"</div>";
}
function pastikanDB(){
  DB.nilaiPertemuan=DB.nilaiPertemuan||[];DB.waliLinks=DB.waliLinks||[];DB.absenRiwayat=DB.absenRiwayat||[];DB.mapelTambahan=DB.mapelTambahan||[];
  pastikanSiswaAppDB();pastikanWaliAppDB();
  return DB;
}
function migrasiNilaiLama(){
  pastikanDB();
  if(DB.nilaiPertemuan.length)return 0;
  var dibuat=0;
  MAPEL_NILAI.forEach(function(m){
    var perKelas={};
    siswa.forEach(function(s){var v=s.nilai&&s.nilai[m];if(v>0){perKelas[s.kelas]=perKelas[s.kelas]||{};perKelas[s.kelas][s.nisn]=v}});
    Object.keys(perKelas).forEach(function(k){
      DB.nilaiPertemuan.push({id:"mig-"+k+"-"+m,kelas:k,mapel:m,pertemuan:1,tanggal:"",materi:"Nilai awal (data lama)",jenis:"Nilai awal",nilai:perKelas[k]});
      dibuat++;
    });
  });
  return dibuat;
}
function sinkronRataRata(){
  pastikanDB();
  siswa.forEach(function(s){
    s.nilai=s.nilai||{};
    semuaMapelNilai().forEach(function(m){
      var vs=DB.nilaiPertemuan.filter(function(p){return p.mapel===m&&p.nilai&&p.nilai[s.nisn]>0})
        .map(function(p){return p.nilai[s.nisn]});
      if(vs.length)s.nilai[m]=Math.round(vs.reduce(function(a,b){return a+b},0)/vs.length);
    });
  });
}
function pertemuanBerikut(kelas,mapel){
  pastikanDB();
  var maks=0;DB.nilaiPertemuan.forEach(function(p){if(p.kelas===kelas&&p.mapel===mapel&&p.pertemuan>maks)maks=p.pertemuan});
  return maks+1;
}
function simpanPertemuan(rec){
  pastikanDB();
  var i=DB.nilaiPertemuan.findIndex(function(p){return p.kelas===rec.kelas&&p.mapel===rec.mapel&&p.pertemuan===rec.pertemuan});
  if(i>-1)DB.nilaiPertemuan[i]=Object.assign({},DB.nilaiPertemuan[i],rec);
  else DB.nilaiPertemuan.push(rec);
  DB.nilaiPertemuan.sort(function(a,b){return a.kelas.localeCompare(b.kelas)||a.mapel.localeCompare(b.mapel)||a.pertemuan-b.pertemuan});
  sinkronRataRata();collectDB();markDirty();
}
function buatKodeWali(){
  var huruf="ABCDEFGHJKMNPQRSTUVWXYZ23456789",k="";
  for(var i=0;i<6;i++)k+=huruf[Math.floor(Math.random()*huruf.length)];
  return k;
}
function linkWali(nisn){pastikanDB();return DB.waliLinks.filter(function(l){return l.nisn===nisn})[0]||null}
function snapshotAnak(s,link){
  pastikanDB();
  var nama=s.nama;
  return {
    jenis:"data-wali-murid",versi:1,diterbitkanPada:nowISO(),
    sekolah:"SD Bina Bangsa 01",kkm:state.kkm,
    emailWali:(link.emailWali||"").toLowerCase(),nisn:s.nisn,kode:link.kode,
    mapelNilai:mapelNilaiUntuk(s.kelas),
    anak:{nama:s.nama,kelas:s.kelas,nisn:s.nisn,jk:s.jk,tglLahir:s.tglLahir||"",ortu:s.ortu||"",absen:s.absen},
    nilaiPertemuan:DB.nilaiPertemuan.filter(function(p){return p.kelas===s.kelas&&p.nilai&&p.nilai[s.nisn]!==undefined})
      .map(function(p){return{kelas:p.kelas,mapel:p.mapel,pertemuan:p.pertemuan,tanggal:p.tanggal,materi:p.materi,jenis:p.jenis,nilai:p.nilai[s.nisn]}}),
    absensi:DB.absenRiwayat.filter(function(a){return a.nisn===s.nisn}),
    absenHariIni:s.absen,
    catatan:catatan.filter(function(c){var cs=String(c.siswa||"");return cs===nama||cs===nama+" ("+s.kelas+")"}),
    tugas:tugas.filter(function(t){return t.kelas===s.kelas}),
    agenda:agenda.filter(function(a){return !/rapat guru/i.test(a.judul)}),
    pengumuman:pengumuman,
    les:("123".indexOf(s.kelas[0])>-1)?lesData().filter(function(r){return r[0]===nama}):[]
  };
}
function validasiSnapshot(snap,email,nisn,kode){
  if(!snap||snap.jenis!=="data-wali-murid")return "Berkas ini bukan file data wali murid. Pilih file data-wali-<NISN>.json dari guru.";
  if(String(snap.nisn)!==String(nisn).trim())return "NISN tidak cocok dengan file data anak ini.";
  if(String(snap.kode||"").toUpperCase()!==String(kode||"").trim().toUpperCase())return "Kode penghubung salah. Periksa kode dari guru kelas.";
  if(snap.emailWali&&email&&snap.emailWali!==String(email).trim().toLowerCase())
    return "File ini diterbitkan untuk email wali lain ("+snap.emailWali+"). Satu akun wali hanya untuk satu anak; masuk dengan email yang didaftarkan guru.";
  return "";
}
/* riwayat absensi dicatat saat guru mengetuk H/S/I/A */
document.addEventListener("click",function(ev){
  var b=ev.target.closest?ev.target.closest(".absen-btns button"):null;
  if(!b||!DB)return;
  setTimeout(function(){
    var g=b.closest(".absen-btns");if(!g)return;
    var s=siswa.find(function(x){return x.id==g.dataset.id});if(!s)return;
    pastikanDB();
    var tgl=new Date().toISOString().slice(0,10);
    var ada=DB.absenRiwayat.find(function(a){return a.tanggal===tgl&&a.nisn===s.nisn});
    if(ada)ada.status=s.absen;else DB.absenRiwayat.push({tanggal:tgl,kelas:s.kelas,nisn:s.nisn,status:s.absen});
    collectDB();
  },0);
},true);

/* ---------- menu guru: Akses Wali Murid ---------- */
MENUS.forEach(function(g){if(g.g==="Kelas & Komunikasi")g.items.push(["wali","👨‍👩‍👧","Akses Wali Murid"])});

/* ---------- Catatan Siswa: tambah + hapus catatan ---------- */
function catatanBolehDihapus(c){
  if(fullAccess())return true;
  var list=state.rombelList&&state.rombelList.length?state.rombelList:[state.rombel];
  var nama=String(c&&c.siswa||"");
  var m=nama.match(/\((\d[A-D])\)\s*$/);
  if(m)return list.indexOf(m[1])>=0;
  var cocok=siswa.filter(function(x){return x.nama===nama});
  if(!cocok.length)return true; /* catatan lama hanya nama, siswa sudah tidak ada */
  return cocok.some(function(x){return list.indexOf(x.kelas)>=0});
}
function simpanCatatan(){collectDB();if(mode==="drive")saveAll(true).catch(function(){});else saveLocal()}
window.hapusCatatan=function(i){
  var c=catatan[i];if(!c)return;
  if(!catatanBolehDihapus(c)){toast("Catatan ini di luar kelas Anda");return}
  var isi=String(c.isi||"");if(isi.length>80)isi=isi.slice(0,80)+"…";
  if(!confirm("Hapus catatan untuk "+c.siswa+"?\n\n\""+isi+"\"\n\nCatatan yang dihapus tidak bisa dikembalikan."))return;
  catatan.splice(i,1);simpanCatatan();VIEWS.catatan();toast("Catatan terhapus");
};
window.hapusSemuaCatatan=function(){
  var boleh=catatan.filter(catatanBolehDihapus);
  if(!boleh.length){toast("Tidak ada catatan yang bisa dihapus");return}
  var ketik=prompt("Hapus "+boleh.length+" catatan lama sekaligus?\n\nHanya catatan yang terhapus. Data siswa dan nilai TIDAK ikut terhapus.\n\nKetik HAPUS CATATAN untuk melanjutkan:");
  if(ketik===null)return;
  if(String(ketik).trim()!=="HAPUS CATATAN"){toast("Dibatalkan: tulisan tidak sama");return}
  catatan=catatan.filter(function(c){return !catatanBolehDihapus(c)});
  simpanCatatan();VIEWS.catatan();toast(boleh.length+" catatan lama terhapus");
};
VIEWS.catatan=function(){
  $("main").innerHTML=head("Catatan Siswa","Perkembangan, prestasi, dan hal penting tiap siswa.")
   +'<div class="card"><h3>Tambah catatan</h3><label class="f">Siswa</label><select id="cs">'
   +mySiswa().map(function(s){return "<option>"+esc(s.nama)+" ("+s.kelas+")</option>"}).join("")+'</select>'
   +'<label class="f">Catatan</label><textarea id="ci" placeholder="Tulis catatan tentang siswa ini…"></textarea>'
   +'<button class="btn small" id="cadd" style="margin-top:12px">Simpan Catatan</button></div>'
   +'<div class="card" style="margin-top:14px"><h3>Daftar Catatan</h3>'
   +'<p class="mut">Catatan lama dari data siswa sebelumnya bisa dihapus satu per satu, atau dibersihkan sekaligus. Hanya catatan yang terhapus, data siswa dan nilai tidak ikut terhapus.</p>'
   +'<button class="btn ghost" onclick="hapusSemuaCatatan()" style="margin-bottom:12px">🗑️ Hapus Semua Catatan Lama</button>'
   +'<ul class="clean" id="clist"></ul></div>';
  function render(){
    var el=$("clist");if(!el)return;
    if(!catatan.length){el.innerHTML='<li class="mut">Belum ada catatan.</li>';return}
    el.innerHTML=catatan.map(function(c,i){
      return "<li><b>"+esc(c.siswa)+"</b> <span class='mut'>• "+esc(c.tgl||"")+"</span><br>"+esc(c.isi)
       +(catatanBolehDihapus(c)?'<br><button class="btn small ghost" style="margin-top:8px" onclick="hapusCatatan('+i+')">🗑️ Hapus</button>':"")
       +"</li>"}).join("");
  }
  render();
  $("cadd").onclick=function(){var i=$("ci").value.trim();if(!i){toast("Tulis catatannya dulu ya");return}
    catatan.unshift({siswa:$("cs").value,isi:i,tgl:"Hari ini"});simpanCatatan();render();$("ci").value="";toast("Catatan tersimpan")};
};

VIEWS.wali=function(){
  pastikanDB();
  var ms=mySiswa().slice().sort(function(a,b){return a.kelas.localeCompare(b.kelas)||a.nama.localeCompare(b.nama)});
  var rows=ms.map(function(s){
    var l=linkWali(s.nisn)||{};
    return "<tr><td><b>"+esc(s.nama)+"</b><br><span class='mut'>Kelas "+esc(s.kelas)+" • NISN "+esc(s.nisn)+"</span></td>"
     +"<td>"+(l.kode?"<b>"+esc(l.kode)+"</b>":"<span class='mut'>belum dibuat</span>")+"</td>"
     +"<td><input type='email' id='waliEmail-"+esc(s.nisn)+"' placeholder='email.wali@gmail.com' value='"+esc(l.emailWali||"")+"' style='min-width:170px'></td>"
     +"<td>"+(l.diterbitkanPada?"Terbit "+esc(fmtTime(l.diterbitkanPada)):"<span class='mut'>belum terbit</span>")+"</td>"
     +"<td style='white-space:nowrap'><button class='btn small ghost' onclick=\"kodeWaliBaru('"+esc(s.nisn)+"')\">"+(l.kode?"Kode Baru":"Buat Kode")+"</button> "
     +"<button class='btn small' onclick=\"terbitkanWali('"+esc(s.nisn)+"')\">Terbitkan &amp; Bagikan</button> "
     +"<button class='btn small ghost' onclick=\"unduhSnapshotWali('"+esc(s.nisn)+"')\">Unduh File</button> "
     +"<button class='btn small ghost' onclick=\"salinUndanganWali('"+esc(s.nisn)+"')\">Salin WA</button></td></tr>";
  }).join("");
  $("main").innerHTML=head("Akses Wali Murid","Portal Wali Murid adalah alamat khusus orang tua, terpisah dari Aplikasi Guru. Orang tua masuk cukup dengan nama anak, kelas, dan NISN, dan hanya melihat data anaknya sendiri.")
   +kartuPortalWali()
   +'<div class="card"><h3>Cara lama (email + kode penghubung)</h3>'
   +'<p class="mut">Cara lama di bawah ini tetap bisa dipakai bila diperlukan. Untuk orang tua, cara yang dianjurkan sekarang adalah Portal Wali Murid di kartu atas: tanpa email, tanpa kode dari guru.</p>'
   +'<h4>Cara menghubungkan wali (cara lama)</h4><ol style="margin:6px 0 0;padding-left:20px;line-height:1.7">'
   +'<li>Ketuk <b>Buat Kode</b> pada baris siswa.</li>'
   +'<li>Isi <b>email pribadi wali</b> (satu email untuk satu anak; kakak-beradik memakai email berbeda).</li>'
   +'<li>Ketuk <b>Terbitkan &amp; Bagikan</b>: aplikasi membuat file data khusus anak itu dan membagikannya ke email wali. Ulangi tombol ini setiap ada nilai/absensi baru supaya data wali terbaru.</li>'
   +'<li>Ketuk <b>Salin WA</b> lalu kirim teks undangan berisi link, NISN, dan kode ke wali.</li></ol>'
   +'<p class="mut">File data bersama sekolah tidak pernah dibagikan ke wali. Yang dibagikan hanya file snapshot anaknya sendiri. Di APK/mode lokal, gunakan <b>Unduh File</b> lalu kirim berkasnya ke wali lewat WhatsApp.</p></div>'
   +'<div class="card"><div class="tblwrap"><table><thead><tr><th>Siswa</th><th>Kode</th><th>Email Wali</th><th>Status</th><th>Aksi</th></tr></thead><tbody>'
   +(rows||'<tr><td colspan="5">Belum ada siswa dalam akses Anda.</td></tr>')+"</tbody></table></div></div>";
};
function ambilLinkWali(nisn,buat){
  pastikanDB();
  var s=siswa.find(function(x){return x.nisn===nisn});if(!s)return null;
  var l=linkWali(nisn);
  if(!l){l={nisn:nisn,namaSiswa:s.nama,kelas:s.kelas,kode:"",emailWali:"",fileId:"",diterbitkanPada:""};DB.waliLinks.push(l)}
  if(buat&&!l.kode)l.kode=buatKodeWali();
  var inp=$("waliEmail-"+nisn);if(inp)l.emailWali=inp.value.trim().toLowerCase();
  l.namaSiswa=s.nama;l.kelas=s.kelas;
  return {s:s,l:l};
}
window.kodeWaliBaru=function(nisn){
  var r=ambilLinkWali(nisn,false);if(!r)return;
  r.l.kode=buatKodeWali();collectDB();markDirty();go("wali");
  toast("Kode penghubung "+r.s.nama+": "+r.l.kode+" — terbitkan ulang file anaknya agar kode baru berlaku");
};
window.unduhSnapshotWali=function(nisn){
  var r=ambilLinkWali(nisn,true);if(!r)return;
  collectDB();markDirty();
  saveBlob(new Blob([JSON.stringify(snapshotAnak(r.s,r.l),null,2)],{type:"application/json"}),"data-wali-"+nisn+".json");
  toast("File data "+r.s.nama+" diunduh. Kirim ke wali lewat WhatsApp.");
};
window.terbitkanWali=function(nisn){
  var r=ambilLinkWali(nisn,true);if(!r)return;
  if(!r.l.emailWali||r.l.emailWali.indexOf("@")<1){toast("Isi email wali dulu ya");return}
  if(mode!=="drive"||!token){
    toast("Mode lokal/APK: file anak diunduh, kirim ke wali lewat WhatsApp");
    window.unduhSnapshotWali(nisn);return;
  }
  var snap=snapshotAnak(r.s,r.l),name="data-wali-"+nisn+".json";
  toast("Menerbitkan file data "+r.s.nama+"…");
  var op=r.l.fileId?updateJsonFile(r.l.fileId,snap).then(function(){return{id:r.l.fileId}})
    :ensureFolder().then(function(fid){return createJsonFile(name,snap,[fid])});
  op.then(function(c){
    r.l.fileId=c.id||r.l.fileId;r.l.diterbitkanPada=nowISO();collectDB();markDirty();
    return api("drive/v3/files/"+r.l.fileId+"/permissions?sendNotificationEmail=true",{method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({type:"user",role:"reader",emailAddress:r.l.emailWali})});
  }).then(function(){go("wali");toast("File data "+r.s.nama+" terbit dan dibagikan ke "+r.l.emailWali)})
   .catch(function(e){toast("Gagal menerbitkan: "+e.message)});
};
window.salinUndanganWali=function(nisn){
  var r=ambilLinkWali(nisn,true);if(!r)return;
  collectDB();markDirty();
  var teks="Assalamualaikum Bapak/Ibu Wali Murid "+r.s.nama+" (Kelas "+r.s.kelas+").\n\n"
   +"Sekarang Bapak/Ibu bisa memantau perkembangan anak melalui Aplikasi Guru SD Bina Bangsa 01:\n"
   +"https://sdbinabangsa92-create.github.io/aplikasi-guru-sd-binabangsa-01/\n\n"
   +"Cara masuk:\n1. Buka link di Chrome, ketuk \"Masuk sebagai Wali Murid\".\n"
   +"2. Masuk dengan email pribadi Bapak/Ibu"+(r.l.emailWali?" ("+r.l.emailWali+")":"")+".\n"
   +"3. Isi NISN anak: "+nisn+"\n4. Isi kode penghubung: "+r.l.kode+"\n"
   +"5. Pilih file data anak yang dibagikan guru (data-wali-"+nisn+".json) dari Drive, atau berkas yang dikirim guru lewat WhatsApp.\n\n"
   +"Satu akun wali hanya untuk satu anak, jadi data yang terlihat hanya data anak Bapak/Ibu sendiri. Terima kasih.";
  if(navigator.clipboard&&navigator.clipboard.writeText)
    navigator.clipboard.writeText(teks).then(function(){toast("Teks undangan WhatsApp disalin")},function(){prompt("Salin teks undangan ini:",teks)});
  else prompt("Salin teks undangan ini:",teks);
};

/* ---------- nilai per pertemuan (guru) ---------- */
function nilaiRowsPertemuan(list){
  pastikanDB();
  var rows=[["Kelas","Mata Pelajaran","Pertemuan Ke","Tanggal","Materi","Jenis Penilaian","Nama Siswa","NISN","Nilai"]];
  DB.nilaiPertemuan.filter(function(p){return !list||list.some(function(s){return s.kelas===p.kelas})})
   .forEach(function(p){
     Object.keys(p.nilai||{}).forEach(function(nisn){
       var s=siswa.find(function(x){return x.nisn===nisn});
       rows.push([p.kelas,p.mapel,p.pertemuan,p.tanggal||"",p.materi||"",p.jenis||"",s?s.nama:"",nisn,p.nilai[nisn]]);
     });
   });
  return rows;
}
var origBuildDataset=buildDataset;
buildDataset=function(key){
  if(key==="nilai"){
    var rows=nilaiRowsPertemuan(mySiswa());
    return {title:"Data Nilai Per Pertemuan",sheets:[{name:"Nilai Per Pertemuan",rows:rows}],
      sections:[{h:"Nilai per pertemuan — "+scopeText(),table:rows}]};
  }
  return origBuildDataset(key);
};
window.templateNilai=function(kelas,mapel,pertemuan){
  mapel=mapel||"Matematika";pertemuan=pertemuan||pertemuanBerikut(kelas,mapel);
  var list=siswa.filter(function(x){return x.kelas===kelas}).slice().sort(function(a,b){return a.nama.localeCompare(b.nama)});
  var head=["Kelas","Mata Pelajaran","Pertemuan Ke","Tanggal","Materi","Jenis Penilaian","Nama Siswa","NISN","Nilai"];
  var rows=[["FORMAT IMPORT NILAI PER PERTEMUAN — KELAS "+kelas+" — "+mapel+" — PERTEMUAN "+pertemuan],
    ["Isi tanggal, materi, jenis penilaian, dan nilai tiap siswa (0-100). Satu berkas untuk satu pertemuan."],[],head]
    .concat(list.map(function(x){return [kelas,mapel,pertemuan,"","","",x.nama,x.nisn,""]}));
  var petunjuk=[["PETUNJUK"],["1","Satu berkas = satu pertemuan satu mata pelajaran."],["2","Jangan mengubah NISN."],
    ["3","Kolom nilai yang kosong tidak dicatat."],["4","Import kembali di menu Nilai & Analisis. Format lama (kolom Nilai per mata pelajaran) juga diterima dan menjadi pertemuan baru."]];
  downloadExcel([{name:"Format Nilai Pertemuan",rows:rows},{name:"Petunjuk",rows:petunjuk}],
    "Format-Nilai-Pertemuan-"+kelas+"-"+mapel.replace(/\s+/g,"-")+"-P"+pertemuan+".xlsx");
};
window.dlNilaiKelas=function(kelas){
  var rows=nilaiRowsPertemuan(siswa.filter(function(s){return s.kelas===kelas}));
  downloadExcel([{name:"Nilai Per Pertemuan",rows:rows}],"Data-Nilai-Per-Pertemuan-Kelas-"+kelas+"-"+stamp()+".xlsx");
};
window.importNilaiFile=function(file,kelasTujuan,done){
  readRows(file,function(err,rows){
    if(err){done({err:err});return}
    try{done(prosesImportPertemuan(rows,kelasTujuan))}catch(e){done({err:e.message})}
  });
};
function prosesImportPertemuan(rows,kelasTujuan){
  pastikanDB();
  var headIdx=-1;
  for(var i=0;i<Math.min(rows.length,8);i++){
    var gabung=rows[i].join(" ").toLowerCase();
    if(gabung.indexOf("nisn")>-1&&(gabung.indexOf("nilai")>-1)) {headIdx=i;break}
  }
  if(headIdx<0)throw new Error("Kolom nilai tidak ditemukan. Gunakan format nilai per pertemuan dari menu Nilai & Analisis.");
  var col={},mapelCol={};
  rows[headIdx].forEach(function(c,i){
    var h=String(c).toLowerCase().replace(/[^a-z]/g,"");
    if(h==="kelas"||h==="rombel")col.kelas=i;
    else if(h.indexOf("matapelajaran")>-1||h==="mapel")col.mapel=i;
    else if(h.indexOf("pertemuan")>-1)col.pertemuan=i;
    else if(h==="tanggal")col.tanggal=i;
    else if(h==="materi")col.materi=i;
    else if(h.indexOf("jenis")>-1)col.jenis=i;
    else if(h.indexOf("namasiswa")>-1||h==="nama")col.nama=i;
    else if(h.indexOf("nisn")>-1)col.nisn=i;
    else if(h==="nilai")col.nilai=i;
    semuaMapelNilai().forEach(function(m){if(h==="nilai"+m.toLowerCase().replace(/[^a-z]/g,""))mapelCol[m]=i});
  });
  function cell(r,k){return col[k]===undefined?"":String(r[col[k]]==null?"":r[col[k]]).trim()}
  var updated=0,notFound=0,skipLain=0,pertemuanDibuat={};
  for(var r=headIdx+1;r<rows.length;r++){
    var row=rows[r],nisn=cell(row,"nisn").replace(/\.0$/,""),nama=cell(row,"nama");
    if(!nisn&&!nama)continue;
    if(/^contoh/i.test(nama))continue;
    var s=nisn?siswa.find(function(x){return x.nisn===nisn}):null;
    if(!s&&nama)s=siswa.find(function(x){return x.nama.toLowerCase()===nama.toLowerCase()});
    if(!s){notFound++;continue}
    if(!fullAccess()&&s.kelas!==state.rombel&&state.role!=="Guru Mapel"){skipLain++;continue}
    var ada=false;
    if(col.nilai!==undefined&&col.mapel!==undefined){
      var v=parseFloat(cell(row,"nilai").replace(",","."));
      if(!isNaN(v)){
        var kelas=cell(row,"kelas").toUpperCase()||s.kelas,mapel=cell(row,"mapel");
        if(mapel&&mapelNilaiUntuk(kelas).indexOf(mapel)<0&&!DB.mapelTambahan.some(function(e){return e.nama===mapel&&e.kelas===kelas}))
          DB.mapelTambahan.push({nama:mapel,kelas:kelas,dibuatOleh:me?me.email:"",dibuatPada:nowISO()});
        var pert=parseInt(cell(row,"pertemuan"),10)||pertemuanBerikut(kelas,mapel);
        var key=kelas+"|"+mapel+"|"+pert;
        if(!pertemuanDibuat[key])pertemuanDibuat[key]={id:"p-"+Date.now()+"-"+key,kelas:kelas,mapel:mapel,pertemuan:pert,
          tanggal:cell(row,"tanggal"),materi:cell(row,"materi"),jenis:cell(row,"jenis")||"Penilaian",nilai:{}};
        pertemuanDibuat[key].nilai[s.nisn]=Math.max(0,Math.min(100,Math.round(v)));ada=true;
      }
    }else{
      /* format lama: kolom Nilai <Mapel> menjadi pertemuan baru */
      semuaMapelNilai().forEach(function(m){
        if(mapelCol[m]===undefined)return;
        var raw=String(row[mapelCol[m]]==null?"":row[mapelCol[m]]).trim();if(raw==="")return;
        var v2=parseFloat(raw.replace(",","."));if(isNaN(v2))return;
        var pert2=pertemuanBerikut(s.kelas,m),key2=s.kelas+"|"+m+"|"+pert2;
        if(!pertemuanDibuat[key2])pertemuanDibuat[key2]={id:"p-"+Date.now()+"-"+key2,kelas:s.kelas,mapel:m,pertemuan:pert2,
          tanggal:"",materi:"Import format lama",jenis:"Penilaian",nilai:{}};
        pertemuanDibuat[key2].nilai[s.nisn]=Math.max(0,Math.min(100,Math.round(v2)));ada=true;
      });
    }
    if(ada)updated++;
  }
  Object.keys(pertemuanDibuat).forEach(function(k){simpanPertemuan(pertemuanDibuat[k])});
  return {updated:updated,notFound:notFound,skipLain:skipLain,skipContoh:0,kelas:kelasTujuan,
    pertemuan:Object.keys(pertemuanDibuat).length};
}

/* ---------- daftar nilai per mata pelajaran (pantau) ---------- */
function kelasAksesNilai(){
  var list=kelasDiampuSiswa();
  return list.length?list:KELAS.slice(0,1);
}
function mapelAksesNilai(kelas){
  var daftar=mapelNilaiUntuk(kelas);
  if(state.role==="Guru Mapel"&&state.mapel){
    /* guru mapel hanya memantau mata pelajarannya sendiri, termasuk
       Bahasa Inggris kelas 4-6 yang memang diurus guru mapel */
    return [state.mapel];
  }
  return daftar;
}
function daftarNilaiPerMapel(kelas,mapel){
  pastikanDB();
  if(kelasAksesNilai().indexOf(kelas)<0)kelas=kelasAksesNilai()[0];
  var daftarMapel=mapelAksesNilai(kelas);
  if(daftarMapel.indexOf(mapel)<0)mapel=daftarMapel[0]||"Matematika";
  var records=DB.nilaiPertemuan.filter(function(x){
      return x.kelas===kelas&&x.mapel===mapel})
    .slice().sort(function(a,b){return a.pertemuan-b.pertemuan});
  var list=siswa.filter(function(x){return x.kelas===kelas})
    .slice().sort(function(a,b){return a.nama.localeCompare(b.nama)});
  var rows=[["No","Nama Siswa","NISN","Kelas","Mata Pelajaran"]
    .concat(records.map(function(x){return "Pertemuan "+x.pertemuan}))
    .concat(["Rata-rata","Keterangan"])];
  var data=list.map(function(st,i){
    var nilai=records.map(function(x){
      var v=x.nilai?x.nilai[st.nisn]:undefined;
      return (v===undefined||v===null||v==="")?"":v;});
    var terisi=nilai.filter(function(v){return v!==""&&Number(v)>0});
    var rata=terisi.length?Math.round(terisi.reduce(function(a,b){return a+Number(b)},0)/terisi.length):"";
    var ket=rata===""?"Belum ada nilai":(rata<state.kkm?"Di bawah KKM":"Tuntas");
    rows.push([i+1,st.nama,st.nisn,kelas,mapel].concat(nilai).concat([rata,ket]));
    return {siswa:st,nilai:nilai,rata:rata,keterangan:ket};
  });
  return {kelas:kelas,mapel:mapel,records:records,list:list,data:data,rows:rows};
}
function tabelDaftarNilaiPerMapel(kelas,mapel){
  var d=daftarNilaiPerMapel(kelas,mapel);
  function sel(v){
    var rendah=v!==""&&Number(v)>0&&Number(v)<state.kkm;
    return "<td"+(rendah?" style='background:#fff3cd;color:#7a5b00;font-weight:700' title='Di bawah KKM "+state.kkm+"'":"")+">"+(v===""?"—":esc(v))+"</td>";
  }
  var head="<tr><th>No</th><th>Nama Siswa</th><th>NISN</th>"
    +d.records.map(function(x){return "<th>Pertemuan "+x.pertemuan+"</th>"}).join("")
    +"<th>Rata-rata</th><th>Keterangan</th></tr>";
  var body=d.data.map(function(r,i){
    return "<tr><td>"+(i+1)+"</td><td><b>"+esc(r.siswa.nama)+"</b></td><td>"+esc(r.siswa.nisn)+"</td>"
      +r.nilai.map(sel).join("")+sel(r.rata)
      +"<td>"+(r.keterangan==="Di bawah KKM"?"<span class='badge'>Di bawah KKM</span>":esc(r.keterangan))+"</td></tr>";
  }).join("");
  return '<p class="mut" style="margin-top:0">Kelas <b>'+esc(d.kelas)+'</b> • <b>'+esc(d.mapel)+'</b> • '
    +d.list.length+' siswa • '+d.records.length+' pertemuan • KKM '+state.kkm
    +'. Nilai dan rata-rata di bawah KKM ditandai kuning. Daftar ini hanya untuk memantau, nilai tidak diubah dari sini.</p>'
    +'<div class="tblwrap"><table><thead>'+head+'</thead><tbody>'
    +(body||'<tr><td colspan="'+(5+d.records.length)+'">Belum ada siswa di kelas ini.</td></tr>')
    +"</tbody></table></div>"
    +(d.records.length?"":'<p class="mut">Belum ada nilai '+esc(d.mapel)+' untuk kelas '+esc(d.kelas)+'. Isi dulu lewat Input Nilai Pertemuan di bawah.</p>');
}
function kartuDaftarNilaiPerMapel(kelasAwal,mapelAwal){
  var kelasList=kelasAksesNilai();
  var kelas=kelasList.indexOf(state.daftarNilaiKelas)>=0?state.daftarNilaiKelas
    :(kelasList.indexOf(kelasAwal)>=0?kelasAwal:kelasList[0]);
  var mapelList=mapelAksesNilai(kelas);
  var mapel=mapelList.indexOf(state.daftarNilaiMapel)>=0?state.daftarNilaiMapel
    :(mapelList.indexOf(mapelAwal)>=0?mapelAwal:mapelList[0]);
  state.daftarNilaiKelas=kelas;state.daftarNilaiMapel=mapel;
  return '<div class="card"><h3>Daftar Nilai Per Mata Pelajaran</h3>'
   +'<p class="mut">Pantau daftar nilai satu mata pelajaran: pilih kelas dan mata pelajaran, '
   +'lalu lihat nilai tiap pertemuan dan rata-rata akhir tiap siswa.</p>'
   +'<div class="grid g3">'
   +'<div><label class="f">Kelas</label><select id="dnKelas">'
   +kelasList.map(function(k){return '<option value="'+esc(k)+'"'+(k===kelas?" selected":"")+">Kelas "+esc(k)+"</option>"}).join("")
   +'</select></div>'
   +'<div><label class="f">Mata pelajaran</label><select id="dnMapel">'
   +mapelList.map(function(m){return '<option value="'+esc(m)+'"'+(m===mapel?" selected":"")+">"+esc(m)+"</option>"}).join("")
   +'</select></div></div>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">'
   +'<button class="btn" style="font-size:1.08rem;padding:15px 20px;flex:1 1 240px" onclick="unduhDaftarNilaiPerMapel()">⬇️ Unduh Daftar Nilai Per Mapel</button>'
   +'<button class="btn ghost" style="font-size:1.08rem;padding:15px 20px;flex:1 1 200px" onclick="simpanPdfDaftarNilai()">🖨️ Simpan PDF Daftar Nilai</button>'
   +'</div><p class="mut">Tombol unduh di atas langsung mengunduh daftar nilai mata pelajaran dan kelas yang dipilih sebagai file Excel.</p>'
   +'<div id="dnTabel" style="margin-top:12px">'+tabelDaftarNilaiPerMapel(kelas,mapel)+'</div></div>';
}
window.unduhDaftarNilaiPerMapel=function(){
  var d=daftarNilaiPerMapel($("dnKelas")?$("dnKelas").value:state.daftarNilaiKelas,
    $("dnMapel")?$("dnMapel").value:state.daftarNilaiMapel);
  downloadExcel([{name:("Daftar Nilai "+d.mapel).slice(0,31),rows:d.rows}],
    "Daftar-Nilai-"+d.mapel.replace(/[^A-Za-z0-9]+/g,"-")+"-Kelas-"+d.kelas+"-"+stamp()+".xlsx");
};
window.simpanPdfDaftarNilai=function(){
  var d=daftarNilaiPerMapel($("dnKelas")?$("dnKelas").value:state.daftarNilaiKelas,
    $("dnMapel")?$("dnMapel").value:state.daftarNilaiMapel);
  bukaPdfLaporan("Daftar Nilai Per Mata Pelajaran",[
    {h:d.mapel+" — Kelas "+d.kelas,
     p:["KKM "+state.kkm+". Rata-rata dihitung dari nilai pertemuan yang terisi."],
     table:d.rows}]);
};
window.__daftarNilaiTest={daftarNilaiPerMapel:daftarNilaiPerMapel,
  mapelAksesNilai:mapelAksesNilai,kelasAksesNilai:kelasAksesNilai,
  tabelDaftarNilaiPerMapel:tabelDaftarNilaiPerMapel,
  kartuDaftarNilaiPerMapel:kartuDaftarNilaiPerMapel};

VIEWS.nilai=function(){
  pastikanDB();migrasiNilaiLama();sinkronRataRata();
  var kelasAwal=fullAccess()?state.rombel:(state.rombelList&&state.rombelList[0])||state.rombel;
  var mapelAwal=state.role==="Guru Mapel"?state.mapel:"Matematika";
  var ms=mySiswa();
  var kelasAnalisis=[];ms.forEach(function(s){if(kelasAnalisis.indexOf(s.kelas)<0)kelasAnalisis.push(s.kelas)});
  if(!kelasAnalisis.length)kelasAnalisis=[kelasAwal];
  var mapelAnalisis=[];kelasAnalisis.forEach(function(k){mapelNilaiUntuk(k).forEach(function(m){if(mapelAnalisis.indexOf(m)<0)mapelAnalisis.push(m)})});
  var analisis=mapelAnalisis.map(function(m){
    var vs=[];DB.nilaiPertemuan.filter(function(p){return p.mapel===m}).forEach(function(p){
      ms.forEach(function(s){if(p.nilai&&p.nilai[s.nisn]>0)vs.push(p.nilai[s.nisn])})});
    var rata=vs.length?Math.round(vs.reduce(function(a,b){return a+b},0)/vs.length):0;
    return '<div class="bar-row"><span>'+m+'</span><span class="bar"><i class="'+(rata>0&&rata<state.kkm?"low":"")+'" style="width:'+rata+'%"></i></span><b>'+(rata||"—")+'</b></div>';
  }).join("");
  var riwayat=DB.nilaiPertemuan.filter(function(p){return fullAccess()||ms.some(function(s){return s.kelas===p.kelas})})
    .slice().sort(function(a,b){return a.kelas.localeCompare(b.kelas)||a.mapel.localeCompare(b.mapel)||a.pertemuan-b.pertemuan})
    .map(function(p){
      var jml=Object.keys(p.nilai||{}).length;
      return "<tr><td>"+esc(p.kelas)+"</td><td>"+esc(p.mapel)+"</td><td>Pertemuan "+p.pertemuan+"</td><td>"+esc(p.tanggal||"-")
       +"</td><td>"+esc(p.materi||"-")+"</td><td>"+esc(p.jenis||"-")+"</td><td>"+jml+" siswa</td>"
       +"<td style='white-space:nowrap'><button class='btn small ghost' onclick=\"koreksiPertemuan('"+esc(p.kelas)+"','"+esc(p.mapel)+"',"+p.pertemuan+")\">Koreksi</button> "
       +"<button class='btn small ghost' onclick=\"hapusPertemuan('"+esc(p.kelas)+"','"+esc(p.mapel)+"',"+p.pertemuan+")\">Hapus</button></td></tr>";
    }).join("");
  $("main").innerHTML=head("Nilai & Analisis","Nilai dicatat per pertemuan, tidak diakumulasi menjadi satu. Orang tua melihat perkembangan nilai anaknya dari pertemuan ke pertemuan. Rata-rata hanya untuk analisis, remedial, dan rapor.")
   +kartuDaftarNilaiPerMapel(kelasAwal,mapelAwal)
   +'<div class="card"><h3>Input Nilai Pertemuan</h3><div class="grid g3">'
   +'<div><label class="f">Kelas</label><select id="npKelas">'+KELAS.map(function(k){return "<option"+(k===kelasAwal?" selected":"")+">"+k+"</option>"}).join("")+"</select></div>"
   +'<div><label class="f">Mata pelajaran</label><select id="npMapel">'+(function(){var daftar=mapelNilaiUntuk(kelasAwal);if(daftar.indexOf(mapelAwal)<0)daftar.push(mapelAwal);return daftar})().map(function(m){return "<option"+(m===mapelAwal?" selected":"")+">"+esc(m)+"</option>"}).join("")+"</select></div>"
   +'<div><label class="f">Pertemuan ke</label><input type="number" id="npPertemuan" min="1" value="'+pertemuanBerikut(kelasAwal,mapelAwal)+'"></div>'
   +'<div><label class="f">Tanggal</label><input type="date" id="npTanggal"></div>'
   +'<div><label class="f">Materi</label><input id="npMateri" placeholder="mis. Pecahan senilai"></div>'
   +'<div><label class="f">Jenis penilaian</label><select id="npJenis"><option>Latihan</option><option>Tugas</option><option>Ulangan Harian</option><option>PR</option><option>Proyek</option><option>Penilaian</option></select></div>'
   +'</div><div id="npSiswa" style="margin-top:12px"></div>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn" onclick="simpanNilaiPertemuan()">Simpan Nilai Pertemuan</button>'
   +'<button class="btn ghost" onclick="templateNilai(document.getElementById(\'npKelas\').value,document.getElementById(\'npMapel\').value,parseInt(document.getElementById(\'npPertemuan\').value,10))">Unduh Format Excel</button>'
   +'<button class="btn ghost" id="npImpBtn">Import Nilai Excel</button>'
   +'<button class="btn ghost" onclick="dlNilaiKelas(document.getElementById(\'npKelas\').value)">Unduh Nilai Per Pertemuan</button></div>'
   +'<div class="result '+(state.nilaiMsg?(state.nilaiErr?"err":"ok"):"")+'">'+esc(state.nilaiMsg)+"</div></div>"
   +kartuKelolaMapel(kelasAwal)
   +'<div class="card"><h3>Rata-rata per mata pelajaran (analisis)</h3>'+analisis+'<p class="mut">KKM '+state.kkm+'. Rata-rata dihitung dari seluruh pertemuan.</p></div>'
   +'<div class="card"><h3>Riwayat pertemuan</h3><div class="tblwrap"><table><thead><tr><th>Kelas</th><th>Mapel</th><th>Pertemuan</th><th>Tanggal</th><th>Materi</th><th>Jenis</th><th>Terisi</th><th>Aksi</th></tr></thead><tbody>'
   +(riwayat||'<tr><td colspan="8">Belum ada nilai pertemuan.</td></tr>')+"</tbody></table></div></div>";
  function renderSiswa(){
    var kelas=$("npKelas").value,mapel=$("npMapel").value,pert=parseInt($("npPertemuan").value,10)||1;
    var lama=DB.nilaiPertemuan.find(function(p){return p.kelas===kelas&&p.mapel===mapel&&p.pertemuan===pert});
    if(lama){if(!$("npMateri").value)$("npMateri").value=lama.materi||"";if(lama.tanggal)$("npTanggal").value=lama.tanggal;if(lama.jenis)$("npJenis").value=lama.jenis}
    var list=siswa.filter(function(s){return s.kelas===kelas}).slice().sort(function(a,b){return a.nama.localeCompare(b.nama)});
    $("npSiswa").innerHTML='<div class="tblwrap"><table><thead><tr><th>Nama Siswa</th><th>NISN</th><th>Nilai (0-100)</th></tr></thead><tbody>'
     +list.map(function(s){var v=lama&&lama.nilai?lama.nilai[s.nisn]:"";
       return "<tr><td><b>"+esc(s.nama)+"</b></td><td>"+esc(s.nisn)+"</td><td><input type='number' min='0' max='100' class='npNilai' data-nisn='"+esc(s.nisn)+"' value='"+(v===undefined?"":v)+"' style='width:90px'></td></tr>"}).join("")
     +"</tbody></table></div>"+(list.length?"":'<p class="mut">Belum ada siswa di kelas ini.</p>');
  }
  function segarkanMapel(){
    var dipilih=$("npMapel").value,daftar=mapelNilaiUntuk($("npKelas").value);
    if(state.role==="Guru Mapel"&&state.mapel&&daftar.indexOf(state.mapel)<0)daftar.push(state.mapel);
    $("npMapel").innerHTML=daftar.map(function(m){return "<option"+(m===dipilih?" selected":"")+">"+esc(m)+"</option>"}).join("");
  }
  function renderDaftarNilai(){
    var kelas=$("dnKelas").value;
    var daftar=mapelAksesNilai(kelas),dipilih=$("dnMapel").value;
    if(daftar.indexOf(dipilih)<0)dipilih=daftar[0];
    $("dnMapel").innerHTML=daftar.map(function(m){return '<option value="'+esc(m)+'"'+(m===dipilih?" selected":"")+">"+esc(m)+"</option>"}).join("");
    state.daftarNilaiKelas=kelas;state.daftarNilaiMapel=dipilih;
    $("dnTabel").innerHTML=tabelDaftarNilaiPerMapel(kelas,dipilih);
  }
  $("dnKelas").onchange=renderDaftarNilai;
  $("dnMapel").onchange=renderDaftarNilai;
  $("npKelas").onchange=function(){segarkanMapel();renderSiswa()};
  ["npMapel","npPertemuan"].forEach(function(id){$(id).onchange=renderSiswa});
  renderSiswa();
  $("npImpBtn").onclick=function(){
    var f=document.createElement("input");f.type="file";f.accept=".xlsx,.xls,.csv";
    f.onchange=function(){if(!f.files.length)return;
      window.importNilaiFile(f.files[0],$("npKelas").value,function(res){
        if(res.err){state.nilaiMsg=res.err;state.nilaiErr=true}
        else{state.nilaiMsg="Import selesai: "+res.updated+" siswa, "+res.pertemuan+" pertemuan dicatat."+(res.notFound?" "+res.notFound+" siswa tidak ditemukan.":"");state.nilaiErr=false}
        go("nilai");
      })};
    f.click();
  };
};
window.simpanNilaiPertemuan=function(){
  var kelas=$("npKelas").value,mapel=$("npMapel").value,pert=parseInt($("npPertemuan").value,10);
  if(!pert||pert<1){toast("Isi nomor pertemuan yang benar");return}
  var nilai={},jml=0;
  document.querySelectorAll(".npNilai").forEach(function(inp){
    if(inp.value==="")return;var v=parseFloat(inp.value);if(isNaN(v))return;
    nilai[inp.dataset.nisn]=Math.max(0,Math.min(100,Math.round(v)));jml++;
  });
  if(!jml){toast("Isi minimal satu nilai siswa");return}
  simpanPertemuan({id:"p-"+kelas+"-"+mapel+"-"+pert,kelas:kelas,mapel:mapel,pertemuan:pert,
    tanggal:$("npTanggal").value,materi:$("npMateri").value.trim(),jenis:$("npJenis").value,nilai:nilai});
  state.nilaiMsg="Nilai "+mapel+" kelas "+kelas+" pertemuan "+pert+" tersimpan ("+jml+" siswa). Portal Wali Murid diterbitkan ulang otomatis, jadi orang tua akan melihatnya tanpa Anda menekan tombol apa pun.";
  state.nilaiErr=false;go("nilai");toast("Nilai pertemuan tersimpan");
};
window.koreksiPertemuan=function(kelas,mapel,pert){
  go("nilai");
  setTimeout(function(){$("npKelas").value=kelas;$("npKelas").dispatchEvent(new Event("change"));
    if(!Array.prototype.some.call($("npMapel").options,function(o){return o.value===mapel})){
      var op=document.createElement("option");op.textContent=mapel;$("npMapel").appendChild(op)}
    $("npMapel").value=mapel;$("npPertemuan").value=pert;
    $("npPertemuan").dispatchEvent(new Event("change"));window.scrollTo(0,0)},50);
};
window.hapusPertemuan=function(kelas,mapel,pert){
  if(!confirm("Hapus nilai "+mapel+" kelas "+kelas+" pertemuan "+pert+"?"))return;
  DB.nilaiPertemuan=DB.nilaiPertemuan.filter(function(p){return !(p.kelas===kelas&&p.mapel===mapel&&p.pertemuan===pert)});
  sinkronRataRata();collectDB();markDirty();go("nilai");toast("Pertemuan dihapus");
};

/* ---------- portal wali murid ---------- */
var WALI_MENUS=[{g:"Portal Wali Murid",items:[
  ["waliBeranda","🏠","Beranda Anak"],["waliNilai","📊","Nilai & Perkembangan"],
  ["waliAbsen","✅","Absensi"],["waliTugas","📌","Tugas & PR"],
  ["waliCatatan","📝","Catatan Guru"],["waliLes","📖","Les Membaca"],
  ["waliAgenda","🗓️","Agenda & Pengumuman"],["waliProfil","👤","Profil Wali & Anak"]]}];
var origBuildNav=buildNav;
buildNav=function(){
  if(state.role!=="Wali Murid"){origBuildNav();return}
  var side=$("side");
  side.innerHTML=WALI_MENUS.map(function(g){return "<h4>"+g.g+"</h4>"+g.items.map(function(it){
    return '<button data-v="'+it[0]+'" class="'+(state.view===it[0]?"on":"")+'"><span>'+it[1]+"</span>"+it[2]+"</button>"}).join("")}).join("")
   +'<div class="note" style="margin:16px 4px">Portal wali hanya untuk melihat data anak Anda sendiri.</div>'
   +'<button class="btn ghost" style="width:calc(100% - 8px);margin:0 4px" onclick="logoutApp()">Keluar</button>';
  side.querySelectorAll("button[data-v]").forEach(function(b){b.onclick=function(){go(b.dataset.v);
    side.classList.remove("open");var sc=$("scrim");if(sc)sc.classList.remove("open")}});
};
function daftarMapelWali(){
  var hasil=(waliData.mapelNilai&&waliData.mapelNilai.length?waliData.mapelNilai.slice():MAPEL_NILAI.slice());
  (waliData.nilaiPertemuan||[]).forEach(function(p){
    if(p.mapel&&hasil.indexOf(p.mapel)<0
      &&!(p.mapel==="Bahasa Inggris"&&waliData.anak&&inggrisDisembunyikan(waliData.anak.kelas)
           &&!(waliData.mapelNilai||[]).some(function(m){return m==="Bahasa Inggris"})))
      hasil.push(p.mapel)});
  return hasil;
}
function nilaiAnakPerMapel(){
  var hasil={};
  daftarMapelWali().forEach(function(m){
    hasil[m]=(waliData.nilaiPertemuan||[]).filter(function(p){return p.mapel===m})
      .slice().sort(function(a,b){return a.pertemuan-b.pertemuan});
  });
  return hasil;
}
function grafikPertemuan(list){
  if(!list.length)return '<p class="mut">Belum ada nilai pertemuan.</p>';
  var w=320,h=110,pad=24;
  var titik=list.map(function(p,i){
    var x=list.length===1?w/2:pad+i*(w-2*pad)/(list.length-1);
    var y=h-pad-(p.nilai/100)*(h-2*pad);
    return [x,y,p];
  });
  var garis=titik.map(function(t){return t[0].toFixed(1)+","+t[1].toFixed(1)}).join(" ");
  return '<svg viewBox="0 0 '+w+" "+h+'" style="width:100%;max-width:520px;background:#f4faf5;border:1px solid var(--line);border-radius:12px" role="img" aria-label="Grafik nilai per pertemuan">'
   +'<line x1="'+pad+'" y1="'+(h-pad)+'" x2="'+(w-pad)+'" y2="'+(h-pad)+'" stroke="#b9d2bf"/>'
   +(list.length>1?'<polyline points="'+garis+'" fill="none" stroke="#0b5d3b" stroke-width="3" stroke-linejoin="round"/>':"")
   +titik.map(function(t){return '<circle cx="'+t[0]+'" cy="'+t[1]+'" r="5" fill="#0b5d3b"/><text x="'+t[0]+'" y="'+(t[1]-10)+'" text-anchor="middle" font-size="12" font-weight="700" fill="#073d27">'+t[2].nilai+'</text><text x="'+t[0]+'" y="'+(h-6)+'" text-anchor="middle" font-size="11" fill="#5c7263">P'+t[2].pertemuan+"</text>"}).join("")
   +"</svg>";
}
VIEWS.waliBeranda=function(){
  var a=waliData.anak,per=nilaiAnakPerMapel();
  var total=(waliData.nilaiPertemuan||[]).length;
  var terakhir=daftarMapelWali().map(function(m){var l=per[m];return [m,l.length?l[l.length-1]:null]});
  var ket={H:"Hadir",S:"Sakit",I:"Izin",A:"Alpa"};
  $("main").innerHTML=head("Beranda Anak","Perkembangan "+esc(a.nama)+" • Kelas "+esc(a.kelas)+" • NISN "+esc(a.nisn))
   +'<div class="grid g4">'
   +'<div class="card stat"><div class="n">'+total+'</div><div class="l">Pertemuan sudah dinilai</div></div>'
   +'<div class="card stat"><div class="n">'+esc(ket[waliData.absenHariIni]||"-")+'</div><div class="l">Kehadiran terakhir</div></div>'
   +'<div class="card stat"><div class="n">'+(waliData.tugas||[]).filter(function(t){return t.status!=="Selesai"}).length+'</div><div class="l">Tugas & PR berjalan</div></div>'
   +'<div class="card stat"><div class="n">'+esc(a.kelas)+'</div><div class="l">Kelas anak</div></div></div>'
   +'<div class="card"><h3>Nilai pertemuan terakhir per mata pelajaran</h3>'
   +terakhir.map(function(x){return '<div class="bar-row"><span>'+x[0]+'</span><span class="bar"><i class="'+(x[1]&&x[1].nilai<waliData.kkm?"low":"")+'" style="width:'+(x[1]?x[1].nilai:0)+'%"></i></span><b>'+(x[1]?x[1].nilai+" (P"+x[1].pertemuan+")":"—")+"</b></div>"}).join("")
   +'<p class="mut">Data diterbitkan guru pada '+esc(fmtTime(waliData.diterbitkanPada))+'. Nilai ditampilkan per pertemuan, bukan digabung menjadi satu.</p></div>'
   +'<div class="card"><h3>Catatan guru terbaru</h3>'+((waliData.catatan||[]).length
     ?'<ul class="clean">'+waliData.catatan.slice(0,3).map(function(c){return "<li>"+esc(c.isi)+"<br><span class='mut'>"+esc(c.tgl)+"</span></li>"}).join("")+"</ul>"
     :'<p class="mut">Belum ada catatan guru.</p>')+"</div>";
};
VIEWS.waliNilai=function(){
  var per=nilaiAnakPerMapel();
  $("main").innerHTML=head("Nilai & Perkembangan","Nilai "+esc(waliData.anak.nama)+" per pertemuan untuk tiap mata pelajaran.")
   +daftarMapelWali().map(function(m){
     var list=per[m];
     var awal=list.length?list[0].nilai:null,akhir=list.length?list[list.length-1].nilai:null;
     var beda=(awal!==null&&akhir!==null)?akhir-awal:0;
     var rows=list.map(function(p,i){
       var d=i===0?"—":(p.nilai-list[i-1].nilai>0?"▲ +"+(p.nilai-list[i-1].nilai):p.nilai-list[i-1].nilai<0?"▼ "+(p.nilai-list[i-1].nilai):"tetap");
       return "<tr><td>Pertemuan "+p.pertemuan+"</td><td>"+esc(p.tanggal||"-")+"</td><td>"+esc(p.materi||"-")+"</td><td>"+esc(p.jenis||"-")
        +"</td><td><b>"+p.nilai+"</b>"+(p.nilai<waliData.kkm?' <span class="pill warn">di bawah KKM</span>':"")+"</td><td>"+d+"</td></tr>";
     }).join("");
     return '<div class="card"><h3>'+m+'</h3>'
      +(list.length?'<p>Nilai pertemuan terakhir: <b>'+akhir+'</b> • Perkembangan sejak pertemuan pertama: <b>'+(beda>0?"naik +"+beda:beda<0?"turun "+beda:"tetap")+"</b></p>"+grafikPertemuan(list)
        :'<p class="mut">Belum ada nilai pertemuan untuk mata pelajaran ini.</p>')
      +'<div class="tblwrap"><table><thead><tr><th>Pertemuan</th><th>Tanggal</th><th>Materi</th><th>Jenis</th><th>Nilai</th><th>Perubahan</th></tr></thead><tbody>'
      +(rows||'<tr><td colspan="6">Belum ada data.</td></tr>')+"</tbody></table></div></div>";
   }).join("");
};
VIEWS.waliAbsen=function(){
  var ket={H:"Hadir",S:"Sakit",I:"Izin",A:"Alpa"};
  var rows=(waliData.absensi||[]).slice().sort(function(a,b){return b.tanggal.localeCompare(a.tanggal)})
    .map(function(a){return "<tr><td>"+esc(a.tanggal)+"</td><td>"+esc(ket[a.status]||a.status)+"</td></tr>"}).join("");
  $("main").innerHTML=head("Absensi","Kehadiran "+esc(waliData.anak.nama)+".")
   +'<div class="card"><p>Kehadiran terakhir: <b>'+esc(ket[waliData.absenHariIni]||"-")+'</b></p>'
   +'<div class="tblwrap"><table><thead><tr><th>Tanggal</th><th>Kehadiran</th></tr></thead><tbody>'
   +(rows||'<tr><td colspan="2">Riwayat absensi harian belum diterbitkan guru.</td></tr>')+"</tbody></table></div></div>";
};
VIEWS.waliTugas=function(){
  $("main").innerHTML=head("Tugas & PR","Tugas kelas "+esc(waliData.anak.kelas)+".")
   +'<div class="card">'+((waliData.tugas||[]).length?'<ul class="clean">'+waliData.tugas.map(function(t){
     return "<li><b>"+esc(t.judul)+"</b><br><span class='mut'>Tempo "+esc(t.tempo)+" • "+esc(t.status)+"</span></li>"}).join("")+"</ul>"
     :'<p class="mut">Belum ada tugas.</p>')+"</div>";
};
VIEWS.waliCatatan=function(){
  $("main").innerHTML=head("Catatan Guru","Catatan perkembangan "+esc(waliData.anak.nama)+".")
   +'<div class="card">'+((waliData.catatan||[]).length?'<ul class="clean">'+waliData.catatan.map(function(c){
     return "<li>"+esc(c.isi)+"<br><span class='mut'>"+esc(c.tgl)+"</span></li>"}).join("")+"</ul>"
     :'<p class="mut">Belum ada catatan guru.</p>')+"</div>";
};
VIEWS.waliLes=function(){
  $("main").innerHTML=head("Les Membaca","Perkembangan membaca kelas 1 sampai 3.")
   +'<div class="card">'+((waliData.les||[]).length
     ?'<div class="tblwrap"><table><thead><tr><th>Nama</th><th>Kelas</th><th>Tahap Membaca</th><th>Kemajuan</th></tr></thead><tbody>'
      +waliData.les.map(function(r){return "<tr><td>"+esc(r[0])+"</td><td>"+esc(r[1])+"</td><td>"+esc(r[2])+"</td><td>"+esc(r[3])+"</td></tr>"}).join("")
      +"</tbody></table></div>"
     :'<p class="mut">Les membaca khusus kelas 1–3, atau datanya belum diterbitkan guru.</p>')+"</div>";
};
VIEWS.waliAgenda=function(){
  $("main").innerHTML=head("Agenda & Pengumuman","Agenda sekolah dan pengumuman untuk wali murid.")
   +'<div class="card"><h3>Agenda</h3>'+((waliData.agenda||[]).length?'<ul class="clean">'+waliData.agenda.map(function(a){
     return "<li><b>"+esc(a.judul)+"</b><br><span class='mut'>"+esc(a.tgl)+" • "+esc(a.ket)+"</span></li>"}).join("")+"</ul>":'<p class="mut">Belum ada agenda.</p>')+"</div>"
   +'<div class="card"><h3>Pengumuman</h3>'+((waliData.pengumuman||[]).length?'<ul class="clean">'+waliData.pengumuman.map(function(p){
     return "<li><b>"+esc(p.judul)+"</b><br><span class='mut'>"+esc(p.isi)+"</span></li>"}).join("")+"</ul>":'<p class="mut">Belum ada pengumuman.</p>')+"</div>";
};
VIEWS.waliProfil=function(){
  var a=waliData.anak;
  $("main").innerHTML=head("Profil Wali & Anak","Satu akun wali hanya untuk satu anak.")
   +'<div class="card"><table><tbody>'
   +"<tr><th>Email wali</th><td>"+esc(me.email)+"</td></tr>"
   +"<tr><th>Nama anak</th><td>"+esc(a.nama)+"</td></tr>"
   +"<tr><th>Kelas</th><td>"+esc(a.kelas)+"</td></tr>"
   +"<tr><th>NISN</th><td>"+esc(a.nisn)+"</td></tr>"
   +"<tr><th>Sekolah</th><td>SD Bina Bangsa 01</td></tr>"
   +"<tr><th>Data diterbitkan</th><td>"+esc(fmtTime(waliData.diterbitkanPada))+"</td></tr>"
   +'</tbody></table><div style="margin-top:14px"><button class="btn ghost" onclick="logoutApp()">Keluar</button></div></div>';
};
function masukPortalWali(snap){
  waliData=snap;state.role="Wali Murid";state.rombel=snap.anak.kelas;state.email=me.email;
  try{localStorage.setItem("wali-snapshot-v1",JSON.stringify({email:me.email,snap:snap}))}catch(e){}
  $("login").style.display="none";$("app").style.display="block";
  var ul=$("userLine");if(ul)ul.textContent=me.email+" • Wali Murid • "+snap.anak.nama+" kelas "+snap.anak.kelas;
  setStatus("Data anak diterbitkan guru • "+fmtTime(snap.diterbitkanPada));
  buildNav();go("waliBeranda");toast("Selamat datang, Wali Murid "+snap.anak.nama);
}
function bukaSnapshotWali(snap){
  var nisn=$("waliNisn").value,kode=$("waliKode").value;
  var err=validasiSnapshot(snap,me.email,nisn,kode);
  if(err){toast(err);var m=$("waliMsg");if(m)m.textContent=err;return}
  masukPortalWali(snap);
}
window.startWali=function(){
  waliMode=true;
  if(CONFIGURED&&location.protocol.indexOf("http")===0){startGoogle();return}
  var e=(($("email")&&$("email").value)||"").trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)){toast("Isi email pribadi wali dulu di kolom email");if($("email"))$("email").focus();return}
  me={email:e,name:""};mode="local";tampilkanFormWali();
};
function tampilkanFormWali(){
  $("googleBox").style.display="none";
  ["noFileBox","roleBox","waitingBox"].forEach(function(id){if($(id))$(id).style.display="none"});
  $("waliBox").style.display="block";
  $("waliEmail").textContent=me.email;
  var simpan=null;try{simpan=JSON.parse(localStorage.getItem("wali-snapshot-v1")||"null")}catch(e){}
  var b=$("waliTersimpanBtn");
  if(b)b.style.display=(simpan&&simpan.email===me.email)?"block":"none";
}
window.waliDariBerkas=function(input){
  if(!input.files.length)return;
  var r=new FileReader();
  r.onload=function(){try{bukaSnapshotWali(JSON.parse(String(r.result)))}catch(e){toast("Berkas tidak bisa dibaca. Pilih file data-wali-<NISN>.json dari guru.")}};
  r.readAsText(input.files[0]);
};
window.waliDariTersimpan=function(){
  var simpan=null;try{simpan=JSON.parse(localStorage.getItem("wali-snapshot-v1")||"null")}catch(e){}
  if(!simpan){toast("Belum ada data anak tersimpan di perangkat ini");return}
  bukaSnapshotWali(simpan.snap);
};
window.waliDariDrive=function(){
  var nisn=$("waliNisn").value.trim();
  if(!nisn){toast("Isi NISN anak dulu");return}
  if(mode!=="drive"||!token){toast("Pilih berkas data anak dari perangkat ini");return}
  findFile("data-wali-"+nisn+".json","application/json").then(function(f){
    if(f)return downloadJson(f.id).then(bukaSnapshotWali);
    if(CFG.GOOGLE_API_KEY&&CFG.GOOGLE_APP_ID){pilihFileWaliPicker();return}
    var m=$("waliMsg");if(m)m.textContent="File data anak belum terlihat di Drive Anda. Unduh file data-wali-"+nisn+".json dari Drive/email guru, lalu pilih berkasnya dengan tombol di bawah.";
    toast("File data anak belum terlihat, pilih berkas unduhannya ya");
  }).catch(function(e){toast("Gagal membuka data anak: "+e.message)});
};
function pilihFileWaliPicker(){
  function open(){
    var view=new google.picker.DocsView(google.picker.ViewId.DOCS).setMimeTypes("application/json");
    new google.picker.PickerBuilder().setAppId(CFG.GOOGLE_APP_ID).setOAuthToken(token)
      .setDeveloperKey(CFG.GOOGLE_API_KEY).addView(view)
      .setCallback(function(data){
        if(data.action===google.picker.Action.PICKED&&data.docs&&data.docs[0])
          downloadJson(data.docs[0].id).then(bukaSnapshotWali)
            .catch(function(e){toast("Gagal membuka file pilihan: "+e.message)});
      }).build().setVisible(true);
  }
  if(window.google&&google.picker)open();
  else{var s=document.createElement("script");s.src="https://apis.google.com/js/api.js";
    s.onload=function(){gapi.load("picker",open)};document.head.appendChild(s)}
}

/*KIRIM-DRIVE-MULAI*/
/* ===== KIRIM DATA APK KE DRIVE SEKOLAH =====
   Login Google di dalam WebView APK diblokir Google, jadi pengiriman
   dilakukan bertahap dan manual (bukan sinkron otomatis):
   1) Di APK, guru menyiapkan file kiriman JSON berisi data ruang
      lingkupnya saja (kelas/mapel yang diampu; TU/Kepala Sekolah semua).
   2) Guru membuka versi web di Chrome, login Google, lalu menggabungkan
      file kiriman itu. Penggabungan per NISN/pertemuan, tidak menimpa
      data kelas lain. Data di HP tidak hilang. */
var WEB_SEKOLAH_URL="https://sdbinabangsa92-create.github.io/aplikasi-guru-sd-binabangsa-01/";
function kelasRuangLingkup(info){
  if(!info||info.role==="TU"||info.role==="Kepala Sekolah")return null; /* null = semua kelas */
  if(info.role==="Guru Mapel")return (info.rombelList&&info.rombelList.length)?info.rombelList.slice():[info.rombel];
  return [info.rombel];
}
function buatPaketKirim(db,info){
  db=db||{};info=info||{};
  var kelasList=kelasRuangLingkup(info);
  function diKelas(k){return !kelasList||kelasList.indexOf(k)>=0}
  var siswaKirim=(db.siswa||[]).filter(function(s){return diKelas(s.kelas)});
  var nisnSet={},namaSet={};
  siswaKirim.forEach(function(s){if(s.nisn)nisnSet[String(s.nisn)]=1;if(s.nama)namaSet[s.nama]=1});
  var mapelSaja=info.role==="Guru Mapel"?info.mapel:null;
  var nilaiKirim=(db.nilaiPertemuan||[]).filter(function(p){
    return diKelas(p.kelas)&&(!mapelSaja||p.mapel===mapelSaja)}).map(function(p){
    var nilai={};Object.keys(p.nilai||{}).forEach(function(n){
      if(!kelasList||nisnSet[String(n)])nilai[n]=p.nilai[n]});
    return Object.assign({},p,{nilai:nilai})});
  function sigList(list,saring){return (list||[]).filter(saring)}
  var data={
    siswa:siswaKirim,
    nilaiPertemuan:nilaiKirim,
    jurnal:sigList(db.jurnal,function(j){return diKelas(j.kelas)&&(!mapelSaja||j.mapel===mapelSaja)}),
    tugas:sigList(db.tugas,function(t){return diKelas(t.kelas)}),
    catatan:sigList(db.catatan,function(c){return !kelasList||namaSet[c.siswa]}),
    absenRiwayat:sigList(db.absenRiwayat,function(a){return !kelasList||nisnSet[String(a.nisn)]}),
    waliLinks:sigList(db.waliLinks,function(l){return !kelasList||nisnSet[String(l.nisn)]}),
    mapelTambahan:sigList(db.mapelTambahan,function(e){return e&&(e.kelas==="*"||diKelas(e.kelas))}),
    paketSoal:sigList(db.paketSoal,function(p){return !p.contoh&&(diKelas(p.kelas)||(info.email&&p.dibuatOleh===info.email))}),
    agenda:(db.agenda||[]).slice(),
    pengumuman:(db.pengumuman||[]).slice(),
    inventaris:kelasList?[]:(db.inventaris||[]).slice(),
    users:(db.users||[]).filter(function(u){return info.email&&u.email===info.email}),
    cepatPribadi:{}
  };
  if(info.email&&db.cepatPribadi&&db.cepatPribadi[info.email])
    data.cepatPribadi[info.email]=db.cepatPribadi[info.email].slice();
  if(!kelasList&&db.kkm)data.kkm=db.kkm;
  return{jenis:"paket-kirim-apk",versi:1,sekolah:"SD Bina Bangsa 01",
    dikirimPada:new Date().toISOString(),
    pengirim:{email:info.email||"",nama:info.nama||"",role:info.role||"",
      rombel:info.rombel||"",rombelList:info.rombelList||[],mapel:info.mapel||""},
    data:data};
}
function ringkasPaket(paket){
  var d=(paket&&paket.data)||{};
  return{siswa:(d.siswa||[]).length,nilai:(d.nilaiPertemuan||[]).length,
    jurnal:(d.jurnal||[]).length,tugas:(d.tugas||[]).length,
    absen:(d.absenRiwayat||[]).length,soal:(d.paketSoal||[]).length};
}
function gabungPaket(db,paket){
  if(!paket||paket.jenis!=="paket-kirim-apk"||!paket.data)
    throw new Error("File ini bukan file kiriman dari APK Aplikasi Guru SD Bina Bangsa 01.");
  var d=paket.data,hasil={siswaBaru:0,siswaDiperbarui:0,nilaiBaru:0,nilaiDiperbarui:0,lainBaru:0};
  ["siswa","nilaiPertemuan","jurnal","tugas","catatan","agenda","pengumuman",
   "inventaris","paketSoal","waliLinks","absenRiwayat","users","mapelTambahan"].forEach(function(k){
    if(!Array.isArray(db[k]))db[k]=[]});
  function kunciSiswa(s){
    if(s.nisn&&String(s.nisn)!=="-")return"nisn:"+String(s.nisn);
    return"nama:"+String(s.nama||"").toLowerCase()+"|"+String(s.kelas||"")}
  var petaSiswa={};db.siswa.forEach(function(s){petaSiswa[kunciSiswa(s)]=s});
  var maksId=db.siswa.reduce(function(m,s){return Math.max(m,s.id||0)},0);
  (d.siswa||[]).forEach(function(s){
    var ada=petaSiswa[kunciSiswa(s)];
    if(!ada){var salin=Object.assign({},s,{id:++maksId});db.siswa.push(salin);
      petaSiswa[kunciSiswa(salin)]=salin;hasil.siswaBaru++;return}
    Object.keys(s).forEach(function(k){
      if(k==="id"||k==="nilai")return;
      var v=s[k];
      if(v!==""&&v!==null&&v!==undefined)ada[k]=v});
    hasil.siswaDiperbarui++;
  });
  var petaNilai={};
  db.nilaiPertemuan.forEach(function(p){petaNilai[p.kelas+"|"+p.mapel+"|"+p.pertemuan]=p});
  (d.nilaiPertemuan||[]).forEach(function(p){
    var k=p.kelas+"|"+p.mapel+"|"+p.pertemuan,ada=petaNilai[k];
    if(!ada){db.nilaiPertemuan.push(JSON.parse(JSON.stringify(p)));
      petaNilai[k]=db.nilaiPertemuan[db.nilaiPertemuan.length-1];hasil.nilaiBaru++;return}
    ada.nilai=ada.nilai||{};
    Object.keys(p.nilai||{}).forEach(function(n){ada.nilai[n]=p.nilai[n]});
    ["tanggal","materi","jenis"].forEach(function(f){if(p[f])ada[f]=p[f]});
    hasil.nilaiDiperbarui++;
  });
  db.nilaiPertemuan.sort(function(a,b){
    return String(a.kelas).localeCompare(String(b.kelas))||
      String(a.mapel).localeCompare(String(b.mapel))||a.pertemuan-b.pertemuan});
  function gabungSig(kunci){
    var ada={};db[kunci].forEach(function(x){ada[JSON.stringify(x)]=1});
    (d[kunci]||[]).forEach(function(x){
      if(!ada[JSON.stringify(x)]){db[kunci].push(JSON.parse(JSON.stringify(x)));hasil.lainBaru++}})}
  ["jurnal","tugas","catatan","agenda","pengumuman","inventaris"].forEach(gabungSig);
  function gabungKunci(kunci,buatKunci){
    var peta={};db[kunci].forEach(function(x){peta[buatKunci(x)]=x});
    (d[kunci]||[]).forEach(function(x){
      var ada=peta[buatKunci(x)];
      if(!ada){db[kunci].push(JSON.parse(JSON.stringify(x)));hasil.lainBaru++;return}
      Object.keys(x).forEach(function(f){
        if(x[f]!==""&&x[f]!==null&&x[f]!==undefined)ada[f]=x[f]})})}
  gabungKunci("mapelTambahan",function(e){return String(e.kelas)+"|"+String(e.nama).toLowerCase()});
  gabungKunci("absenRiwayat",function(a){return a.tanggal+"|"+a.nisn});
  gabungKunci("waliLinks",function(l){return String(l.nisn)});
  gabungKunci("paketSoal",function(p){return String(p.id)});
  gabungKunci("users",function(u){return String(u.email||"").toLowerCase()});
  db.cepatPribadi=db.cepatPribadi||{};
  Object.keys(d.cepatPribadi||{}).forEach(function(email){
    var ada=db.cepatPribadi[email]||[];
    (d.cepatPribadi[email]||[]).forEach(function(c){
      if(ada.indexOf(c)<0){ada.push(c);hasil.lainBaru++}});
    db.cepatPribadi[email]=ada});
  if(d.kkm)db.kkm=d.kkm;
  db.updatedAt=new Date().toISOString();
  db.updatedBy=(paket.pengirim&&paket.pengirim.email)||db.updatedBy||"";
  return hasil;
}
function infoPengirim(){
  return{email:me?me.email:"",nama:me?(me.name||""):"",role:state.role,
    rombel:state.rombel,rombelList:state.rombelList||[state.rombel],mapel:state.mapel};
}
function kartuKirimDrive(){
  if(mode==="drive"&&!window.AndroidBridge){
    return '<div class="card"><h3>Gabungkan Data dari APK</h3>'
     +'<p class="mut">Guru yang mengisi data di APK menyiapkan <b>file kiriman</b> dari menu Data di APK-nya. '
     +'Pilih file kiriman itu di sini, datanya digabungkan ke data bersama sekolah lalu tersimpan ke Drive sekolah. '
     +'Penggabungan hanya menyentuh kelas/mapel pengirim, data kelas lain tidak tertimpa.</p>'
     +'<label class="f" for="fileKirimApk">File kiriman dari APK (kirim-drive-sekolah-….json)</label>'
     +'<input type="file" id="fileKirimApk" accept=".json,application/json" onchange="gabungDariApk(this)">'
     +'<p class="mut" id="gabungMsg"></p></div>';
  }
  var terakhir="";try{terakhir=localStorage.getItem("guru-bina-bangsa-01-kirim-terakhir")||""}catch(e){}
  return '<div class="card"><h3>Kirim ke Drive Sekolah</h3>'
   +'<p class="mut">Data di APK ini tersimpan di HP. Untuk mengirimnya ke Drive sekolah, ikuti 3 langkah ini. '
   +'Pengiriman dilakukan manual setiap kali ada data baru, bukan otomatis. Data di HP tidak hilang.</p>'
   +'<p class="mut"><b>Langkah 1.</b> Ketuk tombol ini, file kiriman berisi data kelas Anda saja tersimpan di folder Download.</p>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small" onclick="siapkanKirimDrive()">1. Siapkan File Kiriman</button>'
   +'<button class="btn ghost" onclick="bagikanKirimDrive()">Bagikan File Kiriman</button></div>'
   +'<p class="mut" id="kirimMsg">'+(terakhir?"File kiriman terakhir disiapkan: "+esc(terakhir):"")+'</p>'
   +'<p class="mut"><b>Langkah 2.</b> Ketuk tombol ini, versi web terbuka di Chrome. Masuk dengan akun Google Anda dan pilih peran/kelas seperti biasa.</p>'
   +'<button class="btn small" onclick="bukaWebSekolah()">2. Buka Versi Web di Chrome</button>'
   +'<p class="mut" style="margin-top:10px"><b>Langkah 3.</b> Di versi web, buka menu <b>Data &amp; Google Drive</b>, pada kartu '
   +'<b>Gabungkan Data dari APK</b> pilih file kiriman dari folder Download. Data Anda langsung tergabung dan tersimpan di Drive sekolah.</p>'
   +'<p class="mut">Alamat versi web: '+WEB_SEKOLAH_URL+'</p></div>';
}
function namaFileKirim(info){
  var tanda=(info.role==="TU"||info.role==="Kepala Sekolah")?"sekolah":
    (info.rombelList&&info.rombelList.length?info.rombelList.join("-"):info.rombel);
  return "kirim-drive-sekolah-"+String(tanda||"guru").replace(/[^a-zA-Z0-9-]+/g,"-")+"-"+stamp()+".json";
}
function siapkanPaketKirim(){
  collectDB();
  var info=infoPengirim(),paket=buatPaketKirim(DB,info);
  var nama=namaFileKirim(info),teks=JSON.stringify(paket,null,2);
  window._paketKirimTerakhir={nama:nama,teks:teks,paket:paket};
  return window._paketKirimTerakhir;
}
window.siapkanKirimDrive=function(){
  var siap=siapkanPaketKirim(),r=ringkasPaket(siap.paket);
  if(!confirm("Siapkan file kiriman ke Drive sekolah?\n\nIsinya data ruang lingkup Anda saja: "+
    r.siswa+" siswa, "+r.nilai+" pertemuan nilai, "+r.jurnal+" jurnal, "+r.tugas+" tugas.\n\n"+
    "File tersimpan di folder Download. Data di HP tidak hilang. Lanjutkan ke langkah 2 dan 3 untuk menggabungkannya di versi web."))return;
  saveBlob(new Blob([siap.teks],{type:"application/json"}),siap.nama);
  try{localStorage.setItem("guru-bina-bangsa-01-kirim-terakhir",siap.nama+" • "+fmtTime(nowISO()))}catch(e){}
  var m=$("kirimMsg");if(m)m.textContent="File kiriman tersimpan di folder Download: "+siap.nama+". Lanjut langkah 2.";
  toast("File kiriman siap: "+siap.nama);
};
window.bagikanKirimDrive=function(){
  var siap=window._paketKirimTerakhir||siapkanPaketKirim();
  if(window.AndroidBridge&&AndroidBridge.bagikanFile){
    AndroidBridge.bagikanFile(siap.nama,"application/json",
      btoa(unescape(encodeURIComponent(siap.teks))));
    return;
  }
  saveBlob(new Blob([siap.teks],{type:"application/json"}),siap.nama);
  toast("File kiriman diunduh: "+siap.nama+". Kirim berkas ini lewat WhatsApp/Drive bila perlu.");
};
window.bukaWebSekolah=function(){
  if(window.AndroidBridge&&AndroidBridge.bukaWeb){AndroidBridge.bukaWeb(WEB_SEKOLAH_URL);return}
  window.open(WEB_SEKOLAH_URL,"_blank");
};
window.gabungDariApk=function(input){
  var berkas=input&&input.files&&input.files[0];
  if(!berkas)return;
  var pembaca=new FileReader();
  pembaca.onload=function(){
    try{
      var paket=JSON.parse(String(pembaca.result||""));
      if(!paket||paket.jenis!=="paket-kirim-apk")throw new Error("File ini bukan file kiriman dari APK.");
      var r=ringkasPaket(paket),p=paket.pengirim||{};
      if(!confirm("Gabungkan data dari APK ke data bersama sekolah?\n\nPengirim: "+(p.email||"-")+
        " ("+(p.role||"-")+(p.rombel?" "+p.rombel:"")+")\nDisiapkan: "+fmtTime(paket.dikirimPada)+
        "\nIsi: "+r.siswa+" siswa, "+r.nilai+" pertemuan nilai, "+r.jurnal+" jurnal, "+r.tugas+" tugas.\n\n"+
        "Hanya data kelas/mapel pengirim yang digabungkan; data kelas lain tidak tertimpa.")){
        input.value="";return}
      var hasil=gabungPaket(DB,paket);
      applyDB();collectDB();
      if(typeof sinkronRataRata==="function")sinkronRataRata();
      var pesan="Penggabungan selesai: "+hasil.siswaBaru+" siswa baru, "+hasil.siswaDiperbarui+
        " siswa diperbarui, "+hasil.nilaiBaru+" pertemuan nilai baru, "+hasil.nilaiDiperbarui+
        " pertemuan diperbarui, "+hasil.lainBaru+" data lain baru.";
      var selesai=function(){go("drive");toast(pesan);
        var m=$("gabungMsg");if(m)m.textContent=pesan+" Tersimpan ke Drive sekolah."};
      if(mode==="drive")saveAll(true).then(selesai).catch(function(e){
        toast("Data tergabung tetapi gagal simpan ke Drive: "+e.message)});
      else{saveLocal();selesai()}
    }catch(e){toast("Gagal menggabungkan: "+e.message)}
    input.value="";
  };
  pembaca.readAsText(berkas);
};
/*KIRIM-DRIVE-SELESAI*/


/* ===== APLIKASI SISWA (guru menerbitkan dari Aplikasi Guru) =====
   Siswa TIDAK memakai kode kelas dan tidak ada login guru di Aplikasi
   Siswa. Siswa masuk dengan nama + kelas + NISN seperti di Data Siswa.
   Yang diterbitkan ke Drive hanya paket-siswa.json (anyone-with-link
   reader) berisi soal pilihan ganda lengkap + tugas yang diterbitkan
   dan hash PBKDF2 tiap siswa kelas itu — TANPA nama/NISN polos, tanpa
   nilai, absensi, atau isi data-sekolah.json. NISN bukan kata sandi
   rahasia: teman yang tahu nama+kelas+NISN siswa lain secara teori
   bisa masuk atas namanya, jadi hanya latihan/tugas biasa yang
   diterbitkan, bukan ulangan rahasia, dan guru memeriksa hasil yang
   masuk saat menggabungkannya di halaman ini. */
var SISWA_APP_ID="aplikasi-siswa-sd-bina-bangsa-01";
var HASIL_SISWA_ID="hasil-siswa-sd-bina-bangsa-01";
var PAKET_SISWA_NAME="paket-siswa.json";
var SISWA_URL="https://sdbinabangsa92-create.github.io/aplikasi-guru-sd-binabangsa-01/siswa.html";
var PAKET_ENDPOINT="https://script.google.com/macros/s/AKfycbweY57QRjJMlBQx6s_scZ7BQSfUUVkoxgmlyChpRsVVuAfDodqDywBZK2GmlZaQqJSo-g/exec";
var SISWA_ITER=120000;
var siswaAppState={msg:"",err:false,laporan:"",hasil:[],hasilMsg:"",hasilErr:false,
  ocrButir:[],ocrTeks:"",ocrMsg:"",ocrErr:false,ocrImgUrl:"",ocrJudul:"",ocrMapel:"",ocrKelas:"",ocrWaktu:"35 menit",sibuk:""};

function pastikanSiswaAppDB(){
  if(!DB)return DB;
  if(!DB.siswaApp||typeof DB.siswaApp!=="object"||Array.isArray(DB.siswaApp))DB.siswaApp={fileId:"",garamKelas:{},paketTerbit:null};
  if(typeof DB.siswaApp.fileId!=="string")DB.siswaApp.fileId=DB.siswaApp.fileId?String(DB.siswaApp.fileId):"";
  if(!DB.siswaApp.garamKelas||typeof DB.siswaApp.garamKelas!=="object"||Array.isArray(DB.siswaApp.garamKelas))DB.siswaApp.garamKelas={};
  /* keputusan Hairul: tidak ada kode kelas siswa */
  if(!DB.siswaApp.paketTerbit||typeof DB.siswaApp.paketTerbit!=="object"||Array.isArray(DB.siswaApp.paketTerbit))DB.siswaApp.paketTerbit=null;
  if("kelasKode" in DB.siswaApp)delete DB.siswaApp.kelasKode;
  if(!Array.isArray(DB.tugasPengumpulan))DB.tugasPengumpulan=[];
  return DB;
}
function kelasDiampuSiswa(){
  if(fullAccess())return KELAS.slice();
  var list=(state.rombelList&&state.rombelList.length)?state.rombelList:[state.rombel];
  return list.filter(function(k){return KELAS.indexOf(k)>=0});
}
function normalisasiNamaSiswa(nama){
  return String(nama||"").trim().replace(/\s+/g," ").toUpperCase();
}
function nisnAngka(nisn){return String(nisn==null?"":nisn).replace(/\D/g,"")}
function teksHashSiswa(nisn,nama,kelas){
  return nisnAngka(nisn)+"|"+normalisasiNamaSiswa(nama)+"|"+String(kelas||"").trim().replace(/\s+/g,"").toUpperCase();
}
function bytesKeHex(bytes){
  var out="";for(var i=0;i<bytes.length;i++)out+=("0"+bytes[i].toString(16)).slice(-2);return out;
}
function hexKeBytes(hex){
  hex=String(hex||"").trim().toLowerCase();
  if(!/^[0-9a-f]*$/.test(hex)||hex.length%2)throw new Error("Garam kelas tidak valid (bukan hex).");
  var out=new Uint8Array(hex.length/2);
  for(var i=0;i<out.length;i++)out[i]=parseInt(hex.substr(i*2,2),16);
  return out;
}
function buatGaramKelas(){
  if(!window.crypto||!crypto.getRandomValues)throw new Error("Peramban ini tidak mendukung pembuatan garam acak yang aman.");
  var b=new Uint8Array(16);crypto.getRandomValues(b);return bytesKeHex(b);
}
/* PBKDF2-HMAC-SHA256, garam = garamKelas (hex), kata sandi =
   "NISN|NAMA|KELAS" ternormalisasi, keluaran 256-bit hex.
   Implementasi Aplikasi Siswa harus memakai persis rumus ini. */
function hashSiswa(nisn,nama,kelas,garamHex,iter){
  if(!window.crypto||!crypto.subtle||!crypto.subtle.importKey)
    return Promise.reject(new Error("Peramban ini tidak mendukung WebCrypto (butuh HTTPS). Buka aplikasi dari link web resmi di Chrome."));
  var teks=teksHashSiswa(nisn,nama,kelas),salt;
  try{salt=hexKeBytes(garamHex)}catch(e){return Promise.reject(e)}
  return crypto.subtle.importKey("raw",new TextEncoder().encode(teks),"PBKDF2",false,["deriveBits"])
   .then(function(key){
     return crypto.subtle.deriveBits({name:"PBKDF2",salt:salt,iterations:iter||SISWA_ITER,hash:"SHA-256"},key,256);
   }).then(function(bits){return bytesKeHex(new Uint8Array(bits))});
}
function hashSemuaSiswa(daftar,kelas,garamHex,iter){
  /* beberapa sekaligus agar kelas besar tidak terlalu lama, tapi
     tidak membanjiri CPU HP guru */
  var hasil=new Array(daftar.length),i=0;
  function pekerja(){
    if(i>=daftar.length)return Promise.resolve();
    var idx=i++,s=daftar[idx];
    return hashSiswa(s.nisn,s.nama,kelas,garamHex,iter).then(function(h){hasil[idx]=h;return pekerja()});
  }
  var pekerjaList=[];for(var p=0;p<Math.min(6,daftar.length);p++)pekerjaList.push(pekerja());
  return Promise.all(pekerjaList).then(function(){return hasil});
}
function butirPGLengkap(b){
  if(!b)return false;
  if(b.tipe&&b.tipe!=="Pilihan Ganda")return false;
  if(!String(b.pertanyaan||"").trim())return false;
  if(!Array.isArray(b.pilihan)||b.pilihan.length<4)return false;
  for(var i=0;i<4;i++)if(!String(b.pilihan[i]==null?"":b.pilihan[i]).trim())return false;
  return /^[A-D]$/.test(String(b.kunci||"").trim().toUpperCase());
}
function salinButirTerbit(b){
  return{id:String(b.id||""),pertanyaan:String(b.pertanyaan||"").trim(),
    pilihan:[0,1,2,3].map(function(i){return String(b.pilihan[i]).trim()}),
    kunci:String(b.kunci).trim().toUpperCase(),
    pembahasan:String(b.pembahasan||""),
    skor:(b.skor===""||b.skor==null||isNaN(+b.skor))?10:+b.skor};
}
function idTugasSiswa(t){
  if(t&&t.id)return String(t.id);
  var dasar=String((t&&t.judul)||"")+"|"+String((t&&t.kelas)||"")+"|"+String((t&&t.tempo)||"");
  var h=5381;for(var i=0;i<dasar.length;i++)h=((h<<5)+h+dasar.charCodeAt(i))>>>0;
  return "tugas-"+h.toString(36);
}
function salinTugasTerbit(t){
  return{id:idTugasSiswa(t),judul:String(t.judul||""),kelas:String(t.kelas||""),
    mapel:String(t.mapel||""),tempo:String(t.tempo||""),
    isi:String(t.isi||t.keterangan||""),status:String(t.status||"Berlangsung")};
}
/* Membangun payload terbit dengan menggabung payload lama: kelas yang
   tidak diampu guru ini dipertahankan persis; untuk Guru Mapel, paket
   mapel lain di kelas yang sama juga dipertahankan. opts:
   {kelasList,paketList,tugasList,siswaList,garamKelas,oleh,
    diterbitkanPada,mapelSaja} — garamKelas dimutasi (garam baru /
   garam lama yang diadopsi) agar pemanggil menyimpannya ke DB. */
function bangunPayloadSiswa(payloadLama,opts){
  opts=opts||{};
  var kelasList=opts.kelasList||[],paketList=opts.paketList||[],
      tugasList=opts.tugasList||[],siswaList=opts.siswaList||[],
      garamKelas=opts.garamKelas||{};
  var lama=(payloadLama&&payloadLama.kelas&&typeof payloadLama.kelas==="object")
    ?JSON.parse(JSON.stringify(payloadLama.kelas)):{};
  var laporan={kelas:{},totalPaketDilewati:0,totalButirDilewati:0,kelasTanpaSiswa:[]};
  var rantai=Promise.resolve();
  kelasList.forEach(function(kelas){
    rantai=rantai.then(function(){
      var siswaKelas=siswaList.filter(function(s){
        return s&&s.kelas===kelas&&nisnAngka(s.nisn)&&normalisasiNamaSiswa(s.nama)});
      var siswaTanpaNisn=siswaList.filter(function(s){
        return s&&s.kelas===kelas&&!(nisnAngka(s.nisn)&&normalisasiNamaSiswa(s.nama))}).length;
      if(!garamKelas[kelas]&&lama[kelas]&&lama[kelas].garamKelas)
        garamKelas[kelas]=String(lama[kelas].garamKelas);
      if(!garamKelas[kelas])garamKelas[kelas]=buatGaramKelas();
      var paketKelas=[],dilewati=0,butirDilewati=0,sudahPaket={};
      paketList.filter(function(p){return p&&p.kelas===kelas}).forEach(function(p){
        var butir=(p.butir||[]).filter(butirPGLengkap).map(salinButirTerbit);
        butirDilewati+=(p.butir||[]).length-butir.length;
        if(!butir.length){dilewati++;return}
        var id=String(p.id||"");if(id&&sudahPaket[id])return;if(id)sudahPaket[id]=1;
        paketKelas.push({id:id,judul:String(p.judul||""),jenis:String(p.jenis||"Latihan"),
          kelas:String(p.kelas||kelas),mapel:String(p.mapel||""),
          waktu:String(p.waktu||""),petunjuk:String(p.petunjuk||""),butir:butir});
      });
      if(opts.mapelSaja&&lama[kelas]&&Array.isArray(lama[kelas].paket)){
        lama[kelas].paket.forEach(function(p){
          if(p&&p.mapel!==opts.mapelSaja&&!(p.id&&sudahPaket[p.id])){
            paketKelas.push(p);if(p.id)sudahPaket[p.id]=1;}});
      }
      var tugasKelas=[],sudahTugas={};
      tugasList.filter(function(t){return t&&t.kelas===kelas&&String(t.judul||"").trim()})
       .forEach(function(t){
         var salin=salinTugasTerbit(t);
         if(sudahTugas[salin.id])return;sudahTugas[salin.id]=1;tugasKelas.push(salin);});
      laporan.kelas[kelas]={siswa:siswaKelas.length,siswaTanpaNisn:siswaTanpaNisn,
        paket:paketKelas.length,paketDilewati:dilewati,butirDilewati:butirDilewati,
        tugas:tugasKelas.length};
      laporan.totalPaketDilewati+=dilewati;laporan.totalButirDilewati+=butirDilewati;
      if(!siswaKelas.length)laporan.kelasTanpaSiswa.push(kelas);
      return hashSemuaSiswa(siswaKelas,kelas,garamKelas[kelas],SISWA_ITER)
       .then(function(hashes){
         lama[kelas]={garamKelas:garamKelas[kelas],iter:SISWA_ITER,
           siswaHash:hashes,paket:paketKelas,tugas:tugasKelas};
       });
    });
  });
  return rantai.then(function(){
    return{payload:{app:SISWA_APP_ID,version:1,
      diterbitkanPada:opts.diterbitkanPada||nowISO(),oleh:opts.oleh||"",
      kelas:lama},laporan:laporan};
  });
}
function teksWaSiswa(kelas){
  return "Assalamualaikum Bapak/Ibu dan anak-anak kelas "+kelas+".\n\n"
   +"Latihan soal dan tugas kelas "+kelas+" sekarang bisa dikerjakan di Aplikasi Siswa SD Bina Bangsa 01:\n"
   +SISWA_URL+"\n\n"
   +"Cara masuk: buka alamat di atas, lalu isi nama lengkap, kelas "+kelas+", dan NISN anak seperti yang tercatat di data sekolah. Tidak ada link khusus per kelas, tidak ada kode kelas, dan anak tidak perlu menempel link apa pun. Bila lupa NISN, tanyakan kepada guru kelas.\n\n"
   +"Setelah selesai mengerjakan, anak mengetuk tombol Kirim Hasil ke Guru di Aplikasi Siswa. Hasil terkirim otomatis dan nilai terisi di Aplikasi Guru, tidak perlu mengirim file. Terima kasih.";
}
function salinTeksSiswa(teks,label){
  if(navigator.clipboard&&navigator.clipboard.writeText)
    navigator.clipboard.writeText(teks).then(function(){toast(label+" disalin")},
      function(){prompt("Salin "+label.toLowerCase()+" ini:",teks)});
  else prompt("Salin "+label.toLowerCase()+" ini:",teks);
}
/* ---------- gabungkan hasil siswa ---------- */
function cariSiswaHasil(hasil){
  var kelas=String((hasil&&hasil.kelas)||"").trim().toUpperCase();
  var nisn=nisnAngka(hasil&&hasil.nisn);
  var nama=normalisasiNamaSiswa(hasil&&hasil.nama);
  if(nisn){
    var cocok=siswa.filter(function(s){
      return nisnAngka(s.nisn)===nisn&&String(s.kelas||"").toUpperCase()===kelas});
    if(cocok.length)return{siswa:cocok[0],
      namaBeda:normalisasiNamaSiswa(cocok[0].nama)!==nama,alasan:""};
    var nisnLain=siswa.filter(function(s){return nisnAngka(s.nisn)===nisn});
    return{siswa:null,namaBeda:false,alasan:nisnLain.length
      ?"NISN ditemukan di kelas "+nisnLain[0].kelas+", bukan kelas "+(kelas||"?")+" seperti pada hasil"
      :"NISN tidak ditemukan di Data Siswa kelas "+(kelas||"?")};
  }
  if(!nama)return{siswa:null,namaBeda:false,alasan:"hasil tidak memuat NISN maupun nama"};
  var cocokNama=siswa.filter(function(s){
    return normalisasiNamaSiswa(s.nama)===nama&&String(s.kelas||"").toUpperCase()===kelas});
  if(cocokNama.length===1)return{siswa:cocokNama[0],namaBeda:false,alasan:""};
  if(cocokNama.length>1)return{siswa:null,namaBeda:false,
    alasan:"ada "+cocokNama.length+" siswa bernama sama di kelas "+kelas+" dan hasil tidak memuat NISN, jadi tidak bisa dipastikan"};
  return{siswa:null,namaBeda:false,
    alasan:"nama tidak ditemukan di Data Siswa kelas "+(kelas||"?")+" (hasil tanpa NISN)"};
}
function dalamAksesHasil(s){
  return fullAccess()||kelasDiampuSiswa().indexOf(s.kelas)>=0;
}
function buatPratinjauHasil(daftarHasil){
  return (daftarHasil||[]).map(function(h){
    var cari=cariSiswaHasil(h||{});
    var alasan=cari.alasan;
    if(cari.siswa&&!dalamAksesHasil(cari.siswa))
      alasan="siswa kelas "+cari.siswa.kelas+" di luar kelas yang Anda ampu";
    return{hasil:h,siswa:alasan?null:cari.siswa,namaBeda:!!cari.namaBeda,alasan:alasan};
  });
}
function nilaiDariLatihan(l){
  var v=(l&&l.nilai!==undefined&&l.nilai!==null&&l.nilai!=="")?parseFloat(l.nilai):NaN;
  if(isNaN(v)&&l&&+l.total>0)v=(+l.benar||0)/+l.total*100;
  if(isNaN(v))return null;
  return Math.max(0,Math.min(100,Math.round(v)));
}
/* Menggabungkan hasil ke DB (nilaiPertemuan + tugasPengumpulan).
   Tidak menyimpan sendiri; pemanggil menjalankan sinkronRataRata,
   collectDB, dan markDirty. Hasil/paket yang sama untuk siswa yang
   sama tidak menggandakan; yang terbaru (selesaiPada /
   dikumpulkanPada) menang. Siswa tak cocok dilewati, tidak dibuatkan
   siswa baru. */
function gabungkanHasilSiswa(daftarHasil){
  pastikanDB();
  var laporan={siswaCocok:0,nilaiMasuk:0,nilaiDiperbarui:0,nilaiDilewati:0,
    tugasMasuk:0,tugasDiperbarui:0,tugasDilewati:0,takCocok:[],namaBeda:[],catatan:[]};
  var pratinjau=buatPratinjauHasil(daftarHasil);
  /* urut lama -> baru agar hasil terbaru yang menang */
  var urut=pratinjau.slice().sort(function(a,b){
    return String((a.hasil&&a.hasil.dibuatPada)||"").localeCompare(String((b.hasil&&b.hasil.dibuatPada)||""))});
  urut.forEach(function(p){
    var h=p.hasil||{};
    if(!p.siswa){
      laporan.takCocok.push({nama:h.nama||"(tanpa nama)",kelas:h.kelas||"?",
        nisn:h.nisn||"",alasan:p.alasan||"tidak cocok"});
      return;
    }
    var s=p.siswa;laporan.siswaCocok++;
    if(p.namaBeda)laporan.namaBeda.push({namaHasil:h.nama||"",namaData:s.nama,kelas:s.kelas});
    (Array.isArray(h.latihan)?h.latihan:[]).slice()
     .sort(function(a,b){return String(a.selesaiPada||"").localeCompare(String(b.selesaiPada||""))})
     .forEach(function(l){
       if(!l||!l.paketId){laporan.nilaiDilewati++;
         laporan.catatan.push("Latihan tanpa paketId dari "+s.nama+" dilewati.");return}
       var mapel=String(l.mapel||"").trim()||"Latihan";
       if(state.role==="Guru Mapel"&&mapel!==state.mapel){laporan.nilaiDilewati++;
         laporan.catatan.push("Latihan "+mapel+" dari "+s.nama+" di luar mata pelajaran Anda, dilewati.");return}
       var nilai=nilaiDariLatihan(l);
       if(nilai===null){laporan.nilaiDilewati++;
         laporan.catatan.push("Latihan \""+(l.judul||l.paketId)+"\" dari "+s.nama+" tidak memuat nilai yang bisa dibaca, dilewati.");return}
       var id="siswa-"+l.paketId;
       var rec=DB.nilaiPertemuan.filter(function(x){return x.id===id&&x.kelas===s.kelas})[0];
       var selesai=String(l.selesaiPada||h.dibuatPada||"");
       if(!rec){
         rec={id:id,kelas:s.kelas,mapel:mapel,
           pertemuan:pertemuanBerikut(s.kelas,mapel),
           tanggal:selesai?selesai.slice(0,10):new Date().toISOString().slice(0,10),
           materi:String(l.judul||"Latihan Aplikasi Siswa"),
           jenis:"Latihan Aplikasi Siswa",nilai:{},aplikasiSiswaPada:{}};
         DB.nilaiPertemuan.push(rec);
       }
       rec.nilai=rec.nilai||{};rec.aplikasiSiswaPada=rec.aplikasiSiswaPada||{};
       var lamaPada=rec.aplikasiSiswaPada[s.nisn]||"";
       if(rec.nilai[s.nisn]!==undefined&&lamaPada&&selesai&&lamaPada>selesai){
         laporan.nilaiDilewati++;return; /* hasil lebih lama tidak menimpa yang terbaru */
       }
       var sudahAda=rec.nilai[s.nisn]!==undefined;
       if(sudahAda&&rec.nilai[s.nisn]===nilai&&lamaPada===selesai){laporan.nilaiDilewati++;return}
       rec.nilai[s.nisn]=nilai;rec.aplikasiSiswaPada[s.nisn]=selesai;
       if(l.judul)rec.materi=String(l.judul);
       rec.jenis="Latihan Aplikasi Siswa";if(!rec.mapel)rec.mapel=mapel;
       if(sudahAda)laporan.nilaiDiperbarui++;else laporan.nilaiMasuk++;
     });
    (Array.isArray(h.tugas)?h.tugas:[]).slice()
     .sort(function(a,b){return String(a.dikumpulkanPada||"").localeCompare(String(b.dikumpulkanPada||""))})
     .forEach(function(t){
       if(!t||!t.tugasId){laporan.tugasDilewati++;
         laporan.catatan.push("Pengumpulan tugas tanpa tugasId dari "+s.nama+" dilewati.");return}
       var id=String(t.tugasId)+"-"+s.nisn;
       var ada=DB.tugasPengumpulan.filter(function(x){return x.id===id})[0];
       var pada=String(t.dikumpulkanPada||h.dibuatPada||"");
       if(ada&&ada.dikumpulkanPada&&pada&&ada.dikumpulkanPada>pada){
         laporan.tugasDilewati++;return}
       var isi={id:id,tugasId:String(t.tugasId),judul:String(t.judul||""),
         kelas:String(t.kelas||s.kelas),nisn:s.nisn,nama:s.nama,
         jawaban:t.jawaban==null?"":String(t.jawaban),dikumpulkanPada:pada};
       if(ada){
         if(ada.jawaban===isi.jawaban&&ada.dikumpulkanPada===pada){laporan.tugasDilewati++;return}
         Object.keys(isi).forEach(function(k){ada[k]=isi[k]});
         laporan.tugasDiperbarui++;
       }else{DB.tugasPengumpulan.push(isi);laporan.tugasMasuk++}
     });
  });
  DB.nilaiPertemuan.sort(function(a,b){
    return String(a.kelas).localeCompare(String(b.kelas))||
      String(a.mapel).localeCompare(String(b.mapel))||a.pertemuan-b.pertemuan});
  DB.tugasPengumpulan.sort(function(a,b){
    return String(b.dikumpulkanPada||"").localeCompare(String(a.dikumpulkanPada||""))});
  return laporan;
}
function decodeKodeHasil(teks){
  teks=String(teks||"").trim();
  if(!teks)throw new Error("Kolom Kode Hasil masih kosong.");
  if(teks.charAt(0)==="{"||teks.charAt(0)==="[")return JSON.parse(teks);
  var b64=teks.replace(/^data:[^,]*,/,"").replace(/\s+/g,"")
    .replace(/-/g,"+").replace(/_/g,"/");
  while(b64.length%4)b64+="=";
  var bin;
  try{bin=atob(b64)}catch(e){throw new Error("Kode Hasil tidak bisa dibaca (bukan base64 yang benar). Minta siswa menyalin ulang seluruh kodenya.")}
  var bytes=new Uint8Array(bin.length);
  for(var i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  var json=new TextDecoder("utf-8").decode(bytes);
  try{return JSON.parse(json)}catch(e){
    throw new Error("Kode Hasil terbaca tetapi isinya bukan data hasil siswa. Minta siswa menyalin ulang seluruh kodenya.")}
}
function normalisasiDaftarHasil(data,sumber){
  var daftar=Array.isArray(data)?data:[data];
  daftar.forEach(function(h){
    if(!h||typeof h!=="object")
      throw new Error(sumber+" bukan file hasil siswa.");
    if(h.app&&h.app!==HASIL_SISWA_ID)
      throw new Error(sumber+" bukan file hasil Aplikasi Siswa (app: "+h.app+").");
    if(!h.nama&&!h.nisn)
      throw new Error(sumber+" tidak memuat nama/NISN siswa.");
  });
  return daftar;
}

/* ---------- parser teks soal (hasil OCR / tempelan) ---------- */
function bersihkanBarisSoal(baris){
  return String(baris||"").replace(/\*\*/g,"").replace(/__/g,"")
    .replace(/\s+/g," ").trim();
}
/* Memecah baris yang memuat pilihan sebaris, mis.
   "a. 12 b. 14 c. 16 d. 18" atau pertanyaan + pilihan sebaris.
   Mengembalikan {awal, pilihan:{A..}} atau null bila tidak ada
   penanda pilihan yang berurutan. */
function pecahPilihanSebaris(baris,hurufBerikut){
  var pola=/(?:^|\s)\(?([A-Da-d])\s*[.)\]:]\s*/g,m,temu=[];
  while((m=pola.exec(baris))!==null)
    temu.push({huruf:m[1].toUpperCase(),mulai:m.index,isiMulai:pola.lastIndex});
  if(!temu.length)return null;
  /* penanda harus berurutan mulai dari huruf yang diharapkan (atau A) */
  var mulaiDari=temu[0].huruf;
  if(mulaiDari!=="A"&&mulaiDari!==hurufBerikut)return null;
  for(var i=1;i<temu.length;i++)
    if(temu[i].huruf!==String.fromCharCode(temu[i-1].huruf.charCodeAt(0)+1))return null;
  if(temu.length===1&&temu[0].mulai>0&&mulaiDari!=="A")return null;
  var pilihan={};
  temu.forEach(function(t,i){
    var akhir=(i+1<temu.length)?temu[i+1].mulai:baris.length;
    pilihan[t.huruf]=baris.slice(t.isiMulai,akhir).trim();
  });
  return{awal:baris.slice(0,temu[0].mulai).trim(),pilihan:pilihan};
}
function parseTeksSoalGambar(teks){
  var barisList=String(teks||"").replace(/\r/g,"").split("\n");
  var hasil=[],kini=null,mode="pertanyaan",hurufKini=null;
  function mulaiSoal(awal){
    kini={pertanyaan:awal||"",pilihan:["","","",""],kunci:"",pembahasan:"",skor:10};
    hasil.push(kini);mode="pertanyaan";hurufKini=null;
  }
  function hurufBerikut(){
    if(!kini)return "A";
    for(var i=0;i<4;i++)if(!kini.pilihan[i])return "ABCD"[i];
    return null;
  }
  function tambahPilihan(pilihan){
    Object.keys(pilihan).forEach(function(h){
      kini.pilihan["ABCD".indexOf(h)]=pilihan[h];hurufKini=h;});
    mode="pilihan";
  }
  barisList.forEach(function(barisMentah){
    var baris=bersihkanBarisSoal(barisMentah);
    if(!baris)return;
    var kunciGlobal=baris.match(/^kunci(?:\s*jawaban)?\s*[:\-]?\s*((?:\d+\s*[.)]?\s*[A-Da-d][\s,;]*)+)$/i);
    if(kunciGlobal&&/\d/.test(kunciGlobal[1])&&hasil.length){
      var pasang=kunciGlobal[1].match(/(\d+)\s*[.)]?\s*([A-Da-d])/g)||[];
      pasang.forEach(function(p){
        var mm=p.match(/(\d+)\s*[.)]?\s*([A-Da-d])/);
        var soal=hasil[+mm[1]-1];if(soal)soal.kunci=mm[2].toUpperCase();});
      return;
    }
    var mKunci=baris.match(/^(?:kunci(?:\s*jawaban)?|jawaban(?:\s*benar)?)\s*[:\-]\s*\(?([A-Da-d])\b\.?\)?\s*(.*)$/i);
    if(mKunci&&kini){
      kini.kunci=mKunci[1].toUpperCase();mode="kunci";
      if(mKunci[2])kini.pembahasan=(kini.pembahasan?kini.pembahasan+" ":"")+mKunci[2];
      return;
    }
    var mPembahasan=baris.match(/^pembahasan\s*[:\-]\s*(.*)$/i);
    if(mPembahasan&&kini){
      kini.pembahasan=(kini.pembahasan?kini.pembahasan+" ":"")+mPembahasan[1];
      mode="pembahasan";return;
    }
    var mNomor=baris.match(/^(?:soal\s*)?(\d{1,3})(?:\s*[.)\]:]\s+|\s*\)\s*|\s+-\s+)(.*)$/i);
    if(mNomor){
      mulaiSoal("");
      baris=mNomor[2];
      if(!baris)return;
    }else if(!kini){
      mulaiSoal("");
    }
    var pecah=pecahPilihanSebaris(baris,hurufBerikut());
    if(pecah){
      if(pecah.awal){
        if(mode==="pilihan"&&hurufKini)
          kini.pilihan["ABCD".indexOf(hurufKini)]+=" "+pecah.awal;
        else kini.pertanyaan=(kini.pertanyaan?kini.pertanyaan+" ":"")+pecah.awal;
      }
      tambahPilihan(pecah.pilihan);
      return;
    }
    if(mode==="pilihan"&&hurufKini)
      kini.pilihan["ABCD".indexOf(hurufKini)]=
        (kini.pilihan["ABCD".indexOf(hurufKini)]+" "+baris).trim();
    else if(mode==="pembahasan"||mode==="kunci")
      kini.pembahasan=(kini.pembahasan?kini.pembahasan+" ":"")+baris;
    else kini.pertanyaan=(kini.pertanyaan?kini.pertanyaan+" ":"")+baris;
  });
  return hasil.filter(function(b){
    return b.pertanyaan||b.pilihan.some(function(p){return p})||b.kunci;
  }).map(function(b){
    b.pertanyaan=b.pertanyaan.trim();
    b.pilihan=b.pilihan.map(function(p){return String(p||"").trim()});
    b.pembahasan=b.pembahasan.trim();
    return b;
  });
}
function butirOcrLengkap(b){
  return !!(b&&String(b.pertanyaan||"").trim()&&
    b.pilihan&&b.pilihan.length>=4&&
    b.pilihan.slice(0,4).every(function(p){return String(p||"").trim()})&&
    /^[A-D]$/.test(String(b.kunci||"").toUpperCase()));
}
var CONTOH_TEKS_SOAL_OCR=
 "CONTOH TEKS SOAL (untuk menguji pembaca soal, bukan soal sungguhan)\n"
 +"1. Hasil dari 7 x 8 adalah ....\n"
 +"a. 54 b. 56 c. 63 d. 64\n"
 +"Kunci: B\n"
 +"2. Ibu kota Provinsi Jawa Barat adalah ....\n"
 +"A. Semarang\nB. Bandung\nC. Surabaya\nD. Yogyakarta\n"
 +"Kunci: B\nPembahasan: Bandung adalah ibu kota Jawa Barat.\n"
 +"3. Kata yang merupakan kata kerja adalah ....\n"
 +"a. meja\nb. berlari\nc. biru\nd. sekolah\n";
/* ---------- halaman Aplikasi Siswa ---------- */
MENUS.forEach(function(g){
  if(g.g==="Pembelajaran"&&!g.items.some(function(it){return it[0]==="siswaApp"}))
    g.items.push(["siswaApp","🎒","Aplikasi Siswa"]);});
function ringkasanKelasSiswa(kelas){
  var siswaKelas=siswa.filter(function(s){return s.kelas===kelas});
  var bisaMasuk=siswaKelas.filter(function(s){
    return nisnAngka(s.nisn)&&normalisasiNamaSiswa(s.nama)}).length;
  var paket=myPaketSoal().filter(function(p){return p.kelas===kelas});
  var siap=paket.filter(function(p){
    return (p.butir||[]).some(butirPGLengkap)}).length;
  var tugasKelas=myTugas().filter(function(t){
    return t.kelas===kelas&&String(t.judul||"").trim()}).length;
  return{siswa:siswaKelas.length,bisaMasuk:bisaMasuk,
    tanpaNisn:siswaKelas.length-bisaMasuk,
    paketSiap:siap,paketDilewati:paket.length-siap,tugas:tugasKelas};
}
function setSiswaAppMsg(msg,err,laporanHtml){
  siswaAppState.msg=msg||"";siswaAppState.err=!!err;
  if(laporanHtml!==undefined)siswaAppState.laporan=laporanHtml;
  var el=$("saTerbitMsg");
  if(el){el.className="result "+(err?"err":"ok");el.innerHTML=esc(siswaAppState.msg)
    +(siswaAppState.laporan?"<br>"+siswaAppState.laporan:"");}
}
function kartuTerbitSiswa(){
  pastikanDB();
  var kelasList=kelasDiampuSiswa();
  var rows=kelasList.map(function(kelas){
    var r=ringkasanKelasSiswa(kelas);
    return "<tr><td><b>"+esc(kelas)+"</b></td>"
     +"<td>"+r.bisaMasuk+" dari "+r.siswa+" siswa"
     +(r.tanpaNisn?"<br><span class='pill warn'>"+r.tanpaNisn+" belum ada NISN/nama</span>":"")
     +(r.bisaMasuk?"":"<br><span class='pill bad'>siswa belum bisa masuk</span>")+"</td>"
     +"<td>"+r.paketSiap+" paket siap"
     +(r.paketDilewati?"<br><span class='mut'>"+r.paketDilewati+" dilewati (belum ada pilihan ganda lengkap)</span>":"")+"</td>"
     +"<td>"+r.tugas+" tugas</td>"
     +"<td><button class='btn ghost' style='font-size:1rem;padding:12px 18px' onclick=\"salinWaSiswa('"+kelas+"')\">💬 Salin Teks WA Kelas "+esc(kelas)+"</button></td></tr>";
  }).join("");
  return '<div class="card"><h3>1. Terbitkan ke Aplikasi Siswa <span class="mut" style="font-size:.8rem">(versi terbit v26 — berhasil hanya sesudah terbukti di Aplikasi Siswa)</span></h3>'
   +'<p class="mut"><b>Satu alamat tetap untuk semua siswa:</b> <b>'+SISWA_URL+'</b>. Sesudah menerbitkan, ketuk <b>Salin Teks WA</b> pada kelas tujuan lalu kirim ke WhatsApp siswa/orang tua. Siswa membuka alamat tetap itu dan masuk dengan nama, kelas, dan NISN — <b>tidak ada link khusus per kelas dan siswa tidak menempel link apa pun</b>. Setiap guru menerbitkan ulang, alamat yang sama langsung memuat soal/tugas terbaru.</p>' 
   +'<p class="mut">Siswa masuk ke Aplikasi Siswa dengan <b>nama lengkap + kelas + NISN</b> seperti di Data Siswa — tidak ada kode kelas dan tidak ada login guru di sana. '
   +'Tombol di bawah menerbitkan paket pilihan ganda lengkap dan tugas kelas yang Anda ampu'
   +(state.role==="Guru Mapel"?" (mata pelajaran "+esc(state.mapel)+"; paket mapel lain di kelas yang sama tidak terhapus)":"")
   +' ke file <b>'+PAKET_SISWA_NAME+'</b> di Drive sekolah. Kelas guru lain yang sudah terbit tidak terhapus.</p>'
   +'<div class="result err" style="display:block"><b>Penting, baca dulu:</b> paket terbit hanya berisi soal latihan/tugas yang diterbitkan (kunci jawaban ikut untuk pembahasan sesudah siswa menjawab) dan hash siswa — daftar nama/NISN siswa, nilai, dan absensi <b>tidak ikut</b>. '
   +'Tetapi NISN bukan kata sandi rahasia: teman yang tahu nama, kelas, dan NISN siswa lain secara teori bisa masuk atas namanya. Karena itu <b>jangan terbitkan ulangan rahasia</b> ke Aplikasi Siswa; terbitkan latihan dan tugas biasa saja, dan periksa hasil yang masuk saat menggabungkannya di bawah.</div>'
   +'<div class="tblwrap" style="margin-top:12px"><table><thead><tr><th>Kelas</th><th>Siswa bisa masuk</th><th>Paket soal</th><th>Tugas</th><th>Teks WA</th></tr></thead><tbody>'
   +(rows||'<tr><td colspan="5">Tidak ada kelas dalam akses Anda.</td></tr>')
   +'</tbody></table></div>'
   +'<p class="mut">Siswa hanya bisa masuk bila nama dan NISN-nya sudah ada di Data Siswa kelas itu. Bila kolom siswa masih 0, isi dulu Data Siswa kelas tersebut, lalu terbitkan lagi. Setiap ada soal/tugas/data siswa baru, ketuk tombol terbitkan lagi agar Aplikasi Siswa terbaru.</p>'
   +(mode!=="drive"
     ?'<p class="mut"><b>Mode lokal/APK:</b> penerbitan langsung ke Drive hanya bisa dari versi web yang masuk dengan Google. Di sini Anda bisa mengunduh file paketnya sebagai cadangan.</p>':"")
   +'<button class="btn" style="font-size:1.1rem;padding:14px 22px" onclick="terbitkanSiswaApp()"'+(siswaAppState.sibuk==="terbit"?" disabled":"")+'>'
   +(siswaAppState.sibuk==="terbit"?"Menerbitkan…":"🚀 Terbitkan ke Aplikasi Siswa")+'</button>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">'
   +'<button class="btn ghost" onclick="unduhPaketSiswa()">Unduh '+PAKET_SISWA_NAME+' (cadangan)</button>'
   +'<button class="btn ghost" onclick="go(\'soal\')">Buat / Ubah Paket Soal</button>'
   +'<button class="btn ghost" onclick="go(\'tugas\')">Buat / Ubah Tugas</button></div>'
   +(siswaAppState.msg
     ?'<div id="saTerbitMsg" class="result '+(siswaAppState.err?"err":"ok")+'">'
       +esc(siswaAppState.msg)+(siswaAppState.laporan?"<br>"+siswaAppState.laporan:"")+"</div>"
     :'<div id="saTerbitMsg" class="result"></div>')
   +'</div>';
}
/* ---------- hasil siswa otomatis dari endpoint sekolah ----------
   Siswa mengetuk Kirim Hasil ke Guru; endpoint memeriksa identitas
   terhadap paket terbit, menghitung ulang nilai, dan menyimpan
   antrean privat di Drive sekolah. Di sini guru mengambil antrean
   itu dengan token Google-nya (diverifikasi server), menggabungkan
   yang cocok ke Nilai & Analisis + Pengumpulan Tugas, menyimpan,
   lalu menandai antrean yang sudah masuk agar tidak dobel. */
var antreanHasilState={sibuk:false,terakhir:0,msg:"",err:false};
function postEndpointHasil(payload){
  return fetch(PAKET_ENDPOINT,{method:"POST",
    headers:{"Content-Type":"text/plain;charset=utf-8"},
    body:JSON.stringify(payload)}).then(function(r){return r.json()});
}
window.ambilHasilOtomatis=function(manual){
  if(mode!=="drive"||!token||!me||state.role==="Wali Murid"){
    if(manual)toast("Hasil otomatis hanya bisa diambil dari versi web yang masuk dengan Google");
    return Promise.resolve(false);
  }
  if(antreanHasilState.sibuk)return Promise.resolve(false);
  var kini=Date.now();
  if(!manual&&kini-antreanHasilState.terakhir<60000)return Promise.resolve(false);
  antreanHasilState.sibuk=true;antreanHasilState.terakhir=kini;
  if(state.view==="siswaApp")go("siswaApp");
  return postEndpointHasil({aksi:"ambilHasil",tokenGoogle:token})
   .then(function(data){
     if(!data||!data.ok)
       throw new Error((data&&data.pesan)||"Antrean hasil tidak bisa diambil.");
     var antrean=Array.isArray(data.antrean)?data.antrean:[];
     if(!antrean.length){
       antreanHasilState.msg="Belum ada hasil siswa baru yang terkirim otomatis.";
       antreanHasilState.err=false;return false;
     }
     var pratinjau=buatPratinjauHasil(antrean);
     var cocok=pratinjau.filter(function(x){return x.siswa});
     var idsCocok=cocok.map(function(x){return x.hasil.id}).filter(Boolean);
     var laporan=gabungkanHasilSiswa(antrean);
     if(typeof sinkronRataRata==="function")sinkronRataRata();
     collectDB();
     var selesai=function(){
       antreanHasilState.msg="✅ Hasil otomatis masuk: "+laporan.siswaCocok
         +" siswa cocok, "+laporan.nilaiMasuk+" nilai baru, "
         +laporan.nilaiDiperbarui+" nilai diperbarui, "
         +laporan.tugasMasuk+" tugas masuk, "+laporan.tugasDiperbarui
         +" tugas diperbarui."
         +(laporan.takCocok.length?" "+laporan.takCocok.length
           +" hasil tidak cocok dengan Data Siswa/kelas Anda dan tetap di antrean.":"")
         +" Nilai sudah terisi di Nilai & Analisis. Portal Wali Murid diterbitkan ulang otomatis untuk orang tua.";
       antreanHasilState.err=false;
       toast("Hasil siswa otomatis masuk: "+laporan.nilaiMasuk+" nilai baru");
       if(state.view==="siswaApp"||state.view==="nilai")go(state.view);
       return true;
     };
     if(!idsCocok.length)return selesai();
     return saveAll(true).then(function(){
       return postEndpointHasil({aksi:"tandaiHasil",tokenGoogle:token,ids:idsCocok});
     }).then(selesai);
   })
   .catch(function(e){
     antreanHasilState.msg="Hasil otomatis belum bisa diambil: "+e.message
       +" Hasil siswa tetap aman di antrean sekolah; coba lagi nanti.";
     antreanHasilState.err=true;
     if(manual)toast(antreanHasilState.msg);
     if(state.view==="siswaApp")go("siswaApp");
     return false;
   })
   .then(function(hasil){
     antreanHasilState.sibuk=false;
     if(state.view==="siswaApp")go("siswaApp");
     return hasil;
   });
};
function kartuGabungHasil(){
  pastikanDB();
  var pratinjau=buatPratinjauHasil(siswaAppState.hasil);
  var rows=pratinjau.map(function(p){
    var h=p.hasil||{};
    var latihan=(Array.isArray(h.latihan)?h.latihan:[]).map(function(l){
      var v=nilaiDariLatihan(l);
      return esc(l.judul||l.paketId||"Latihan")+" — nilai <b>"+(v===null?"?":v)+"</b>"
        +(l.total?" ("+(+l.benar||0)+"/"+l.total+" benar)":"");}).join("<br>");
    var tugas=(Array.isArray(h.tugas)?h.tugas:[]).map(function(t){
      return esc(t.judul||t.tugasId||"Tugas");}).join("<br>");
    return "<tr><td><b>"+esc(h.nama||"(tanpa nama)")+"</b><br><span class='mut'>Kelas "
     +esc(h.kelas||"?")+(h.nisn?" • NISN "+esc(h.nisn):" • tanpa NISN")+"</span></td>"
     +"<td>"+(latihan||"<span class='mut'>tidak ada latihan</span>")+"</td>"
     +"<td>"+(tugas||"<span class='mut'>tidak ada tugas</span>")+"</td>"
     +"<td>"+(p.siswa
        ?"<span class='pill'>cocok: "+esc(p.siswa.nama)+" ("+esc(p.siswa.kelas)+")</span>"
         +(p.namaBeda?"<br><span class='pill warn'>nama pada hasil beda dari Data Siswa — periksa, NISN yang dipakai</span>":"")
        :"<span class='pill bad'>tidak cocok — akan dilewati</span><br><span class='mut'>"+esc(p.alasan)+"</span>")
     +"</td></tr>";
  }).join("");
  var cocok=pratinjau.filter(function(p){return p.siswa}).length;
  return '<div class="card" style="margin-top:14px"><h3>2. Hasil Siswa Otomatis</h3>'
   +'<p class="mut">Siswa cukup mengetuk <b>Kirim Hasil ke Guru</b> di Aplikasi Siswa. Hasil terkirim otomatis, lalu <b>terisi sendiri di sini dan di Nilai &amp; Analisis</b> saat Anda membuka Aplikasi Guru atau menu ini — tidak perlu siswa menyetor file/kode dan tidak perlu Anda mengunggah apa pun. Nilai dihitung ulang dari jawaban siswa, satu pertemuan per paket, hasil yang sama tidak menggandakan, nilai terbaru menang. Pengumpulan tugas tercatat di bawah.</p>'
   +'<button class="btn" style="font-size:1.05rem;padding:13px 20px" onclick="ambilHasilOtomatis(true)"'+(antreanHasilState.sibuk?" disabled":"")+'>'
   +(antreanHasilState.sibuk?"⏳ Mengambil hasil siswa…":"🔄 Ambil Hasil Siswa Sekarang")+'</button>'
   +(antreanHasilState.msg
     ?'<div class="result '+(antreanHasilState.err?"err":"ok")+'">'+esc(antreanHasilState.msg)+"</div>":"")
   +'<h4 style="margin:18px 0 6px">Cadangan manual (bila pengiriman otomatis gagal)</h4>'
   +'<p class="mut">Bila siswa terpaksa mengirim <b>Kode Hasil</b> atau <b>file hasil</b>, masukkan di sini. Siswa yang tidak cocok dengan Data Siswa dilaporkan dan dilewati — tidak dibuatkan siswa baru.</p>'
   +'<label class="f" for="saFileHasil">File hasil siswa (boleh memilih banyak file sekaligus)</label>'
   +'<input type="file" id="saFileHasil" accept=".json,application/json" multiple onchange="pilihHasilSiswa(this)">'
   +'<label class="f" for="saKodeHasil">Atau tempel Kode Hasil dari siswa</label>'
   +'<textarea id="saKodeHasil" placeholder="Tempel seluruh Kode Hasil di sini…" style="min-height:64px"></textarea>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">'
   +'<button class="btn small" onclick="tempelKodeHasil()">Baca Kode Hasil</button>'
   +(siswaAppState.hasil.length
     ?'<button class="btn ghost" onclick="batalPratinjauHasil()">Batalkan Pratinjau</button>':"")
   +'</div>'
   +(siswaAppState.hasilMsg
     ?'<div class="result '+(siswaAppState.hasilErr?"err":"ok")+'">'+esc(siswaAppState.hasilMsg)+"</div>":"")
   +(pratinjau.length
     ?'<h4 style="margin:16px 0 8px">Pratinjau: '+pratinjau.length+' hasil, '+cocok+' cocok dengan Data Siswa</h4>'
      +'<div class="tblwrap"><table><thead><tr><th>Siswa</th><th>Latihan &amp; nilai</th><th>Tugas terkumpul</th><th>Kecocokan</th></tr></thead><tbody>'
      +rows+'</tbody></table></div>'
      +'<button class="btn" onclick="gabungHasilSiswaDariPratinjau()"'+(cocok?"":" disabled")+'>Gabungkan Hasil yang Cocok</button>'
      +'<p class="mut">Sesudah digabung dan tersimpan, Portal Wali Murid diterbitkan ulang otomatis agar orang tua melihat nilai baru anaknya.</p>'
     :"")
   +'</div>';
}
function kartuPengumpulanTugas(){
  pastikanDB();
  var kelasList=kelasDiampuSiswa();
  var daftar=DB.tugasPengumpulan.filter(function(t){
    return fullAccess()||kelasList.indexOf(t.kelas)>=0}).slice(0,20);
  var rows=daftar.map(function(t){
    return "<tr><td><b>"+esc(t.nama||"")+"</b><br><span class='mut'>Kelas "+esc(t.kelas||"")
     +"</span></td><td>"+esc(t.judul||t.tugasId||"")+"</td>"
     +"<td>"+esc(fmtTime(t.dikumpulkanPada))+"</td>"
     +"<td><details><summary>Lihat jawaban</summary><div style='white-space:pre-wrap;margin-top:6px'>"
     +esc(t.jawaban||"(kosong)")+"</div></details></td></tr>";
  }).join("");
  return '<div class="card" style="margin-top:14px"><h3>Pengumpulan Tugas Terbaru</h3>'
   +(rows
     ?'<div class="tblwrap"><table><thead><tr><th>Siswa</th><th>Tugas</th><th>Dikumpulkan</th><th>Jawaban</th></tr></thead><tbody>'
       +rows+"</tbody></table></div>"
     :'<p class="mut">Belum ada pengumpulan tugas dari Aplikasi Siswa yang digabungkan.</p>')
   +'</div>';
}
function kartuUploadGambarSoal(){
  var kelasList=kelasDiampuSiswa();
  var kelasPilih=kelasList.indexOf(siswaAppState.ocrKelas)>=0
    ?siswaAppState.ocrKelas:(kelasList[0]||"");
  var mapelList=state.role==="Guru Mapel"?[state.mapel]
    :(typeof TP_ORDER!=="undefined"?TP_ORDER:
      ["Matematika","Bahasa Indonesia","IPAS","Pendidikan Pancasila","Bahasa Inggris","PJOK","Seni Budaya"]);
  var mapelPilih=mapelList.indexOf(siswaAppState.ocrMapel)>=0
    ?siswaAppState.ocrMapel:(state.role==="Guru Mapel"?state.mapel:"Matematika");
  var butirHtml=siswaAppState.ocrButir.map(function(b,i){
    var lengkap=butirOcrLengkap(b);
    return '<div style="border:1.5px solid '+(lengkap?"var(--line)":"#d9a400")
     +';background:'+(lengkap?"transparent":"#fff8e1")
     +';border-radius:14px;padding:12px;margin-top:12px">'
     +'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="flex:1">Soal '+(i+1)+'</b>'
     +(lengkap?'<span class="pill">lengkap</span>'
              :'<span class="pill warn">belum lengkap — lengkapi pertanyaan, 4 pilihan, dan kunci</span>')
     +'<button class="btn small ghost" onclick="hapusButirOcr('+i+')">Hapus Soal</button></div>'
     +'<label class="f">Pertanyaan</label><textarea data-ocr-q="'+i+'">'+esc(b.pertanyaan||"")+"</textarea>"
     +'<div class="grid g2">'+[0,1,2,3].map(function(j){
        return '<div><label class="f">Pilihan '+"ABCD"[j]+'</label>'
         +'<input type="text" data-ocr-p="'+i+"-"+j+'" value="'+esc((b.pilihan||[])[j]||"")+'"></div>';
      }).join("")+"</div>"
     +'<div class="grid g2"><div><label class="f">Kunci jawaban</label>'
     +'<select data-ocr-kunci="'+i+'"><option value=""'+(!b.kunci?" selected":"")+'>— belum diisi —</option>'
     +["A","B","C","D"].map(function(x){
        return "<option"+(x===b.kunci?" selected":"")+">"+x+"</option>"}).join("")
     +'</select></div>'
     +'<div><label class="f">Pembahasan (boleh kosong)</label>'
     +'<input type="text" data-ocr-bahas="'+i+'" value="'+esc(b.pembahasan||"")+'"></div></div>'
     +"</div>";
  }).join("");
  var lengkapCount=siswaAppState.ocrButir.filter(butirOcrLengkap).length;
  return '<div class="card" style="margin-top:14px"><h3>3. Upload Gambar Soal</h3>'
   +'<p class="mut">Foto atau pilih gambar lembar soal pilihan ganda, lalu ketuk <b>Baca Gambar Otomatis</b>. Hasil bacaan dipecah menjadi soal bernomor dengan pilihan A–D dan bisa Anda periksa/edit sebelum disimpan sebagai paket latihan. Pembacaan pertama kali mengunduh bahasa Indonesia+Inggris, jadi butuh internet dan bisa 1–2 menit; hasil OCR tidak selalu tepat, selalu periksa soal dan kuncinya.</p>'
   +'<label class="f" for="saGambarSoal">Gambar soal (foto / pilih dari galeri)</label>'
   +'<input type="file" id="saGambarSoal" accept="image/*" onchange="pilihGambarSoal(this)">'
   +(siswaAppState.ocrImgUrl
     ?'<div style="margin-top:10px"><img src="'+siswaAppState.ocrImgUrl+'" alt="Pratinjau gambar soal" style="max-width:100%;max-height:360px;border-radius:12px;border:1px solid var(--line)"></div>'
     :"")
   +'<button class="btn" onclick="bacaGambarSoal()"'+(siswaAppState.sibuk==="ocr"?" disabled":"")+'>'
   +(siswaAppState.sibuk==="ocr"?"Membaca gambar…":"📷 Baca Gambar Otomatis")+'</button>'
   +'<label class="f" for="saTeksSoal">Atau tempel teks soal di sini (bila OCR gagal / soal dari Word/WA)</label>'
   +'<textarea id="saTeksSoal" placeholder="1. Pertanyaan…&#10;a. … b. … c. … d. …&#10;Kunci: B" style="min-height:110px">'
   +esc(siswaAppState.ocrTeks||"")+"</textarea>"
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">'
   +'<button class="btn small" onclick="pecahTeksSoalOcr()">Pecah Teks Jadi Soal</button>'
   +'<button class="btn small ghost" onclick="contohTeksSoalOcr()">Pakai Contoh Teks Soal (untuk menguji)</button></div>'
   +(siswaAppState.ocrMsg
     ?'<div class="result '+(siswaAppState.ocrErr?"err":"ok")+'">'+esc(siswaAppState.ocrMsg)+"</div>":"")
   +(siswaAppState.ocrButir.length
     ?'<h4 style="margin:18px 0 0">Hasil pecahan: '+siswaAppState.ocrButir.length+' soal, '
       +lengkapCount+' lengkap</h4>'
       +'<p class="mut">Soal bertanda kuning belum lengkap dan tidak akan ikut terbit sampai dilengkapi.</p>'
       +butirHtml
       +'<div style="margin-top:12px"><button class="btn ghost" onclick="tambahButirOcr()">+ Tambah Soal</button></div>'
       +'<h4 style="margin:18px 0 0">Simpan sebagai paket latihan</h4>'
       +'<div class="grid g2">'
       +'<div><label class="f" for="saOcrJudul">Judul paket</label>'
       +'<input type="text" id="saOcrJudul" value="'+esc(siswaAppState.ocrJudul||"")+'" placeholder="Contoh: Latihan Matematika Bab 3"></div>'
       +'<div><label class="f">Jenis</label><input type="text" value="Latihan" disabled></div>'
       +'<div><label class="f" for="saOcrKelas">Kelas</label><select id="saOcrKelas">'
       +kelasList.map(function(k){
          return "<option"+(k===kelasPilih?" selected":"")+">"+k+"</option>"}).join("")
       +'</select></div>'
       +'<div><label class="f" for="saOcrMapel">Mata pelajaran</label><select id="saOcrMapel">'
       +mapelList.map(function(m){
          return "<option"+(m===mapelPilih?" selected":"")+">"+esc(m)+"</option>"}).join("")
       +'</select></div>'
       +'<div><label class="f" for="saOcrWaktu">Waktu pengerjaan</label>'
       +'<input type="text" id="saOcrWaktu" value="'+esc(siswaAppState.ocrWaktu||"35 menit")+'"></div>'
       +'</div>'
       +'<button class="btn" onclick="simpanPaketOcr()">💾 Simpan Paket Latihan</button>'
       +'<p class="mut">Sesudah tersimpan, ketuk <b>Terbitkan ke Aplikasi Siswa</b> di kartu 1 agar paket ini muncul di Aplikasi Siswa kelas tujuan.</p>'
     :"")
   +'</div>';
}
VIEWS.siswaApp=function(){
  pastikanDB();
  $("main").innerHTML=head("Aplikasi Siswa",
    "Guru membuat dan menerbitkan latihan/tugas dari sini; siswa mengerjakan di Aplikasi Siswa dengan nama, kelas, dan NISN. Nilai dan pengumpulan tugas kembali ke sini untuk digabungkan.")
   +kartuTerbitSiswa()+kartuGabungHasil()+kartuPengumpulanTugas()+kartuUploadGambarSoal();
};
/* ---------- aksi terbitkan ---------- */
function siapkanPayloadTerbit(abaikanLama){
  pastikanDB();
  var kelasList=kelasDiampuSiswa();
  if(!kelasList.length)return Promise.reject(new Error("Tidak ada kelas dalam akses Anda."));
  var ambilLama;
  if(abaikanLama)ambilLama=Promise.resolve(null);
  else if(PAKET_ENDPOINT){
    ambilLama=fetch(PAKET_ENDPOINT+"?segar=1",{cache:"no-store"}).then(function(r){return r.json()})
     .then(function(lama){return (lama&&lama.app===SISWA_APP_ID)?lama:null})
     .catch(function(){return null});
  }
  else if(DB.siswaApp.fileId){
    ambilLama=downloadJson(DB.siswaApp.fileId).then(function(lama){
      if(!lama||lama.app!==SISWA_APP_ID)
        throw new Error("File paket siswa yang tercatat bukan file Aplikasi Siswa, jadi penerbitan dibatalkan agar tidak menimpa file lain.");
      return lama;
    },function(e){
      throw new Error("Gagal membaca paket terbit sebelumnya ("+e.message+"). Penerbitan dibatalkan agar kelas guru lain tidak terhapus; periksa koneksi lalu coba lagi.");
    });
  }else{
    ambilLama=findFile(PAKET_SISWA_NAME,"application/json").then(function(f){
      if(!f)return null;
      return downloadJson(f.id).then(function(lama){
        if(lama&&lama.app===SISWA_APP_ID){DB.siswaApp.fileId=f.id;return lama}
        return null; /* file bernama sama tapi bukan milik aplikasi ini: buat baru */
      },function(){return null});
    });
  }
  return ambilLama.then(function(lama){
    return bangunPayloadSiswa(lama,{
      kelasList:kelasList,
      paketList:myPaketSoal(),
      tugasList:myTugas(),
      siswaList:siswa,
      garamKelas:DB.siswaApp.garamKelas,
      oleh:me?me.email:"",
      diterbitkanPada:nowISO(),
      mapelSaja:state.role==="Guru Mapel"?state.mapel:null});
  });
}
function laporanTerbitHtml(laporan){
  var baris=Object.keys(laporan.kelas).map(function(kelas){
    var r=laporan.kelas[kelas];
    return "Kelas <b>"+esc(kelas)+"</b>: "+r.siswa+" siswa bisa masuk, "
      +r.paket+" paket, "+r.tugas+" tugas"
      +(r.paketDilewati?", "+r.paketDilewati+" paket dilewati (belum ada pilihan ganda lengkap)":"")
      +(r.butirDilewati?", "+r.butirDilewati+" butir tidak lengkap tidak ikut":"")
      +(r.siswaTanpaNisn?", "+r.siswaTanpaNisn+" siswa belum ada NISN/nama":"")
      +(r.siswa?"":" — <b>siswa kelas ini belum bisa masuk sampai Data Siswa diisi (nama + NISN)</b>")
      +".";
  }).join("<br>");
  return baris;
}
var VERSI_TERBIT="v26";
function periksaEndpointTerbit(payload){
  /* Pesan Berhasil hanya boleh tampil sesudah endpoint tetap benar-benar
     mengembalikan paket yang baru diterbitkan ini (diterbitkanPada sama).
     Dicoba berkala sampai ~75 detik karena Drive/Apps Script bisa lambat. */
  var batas=Date.now()+75000,percobaan=0;
  function coba(){
    percobaan++;
    return fetch(PAKET_ENDPOINT+"?segar=1&cek="+Date.now(),{cache:"no-store"})
     .then(function(r){return r.json()})
     .then(function(isi){
       if(isi&&isi.app===SISWA_APP_ID&&isi.diterbitkanPada===payload.diterbitkanPada)return true;
       if(Date.now()<batas)return new Promise(function(res){setTimeout(res,5000)}).then(coba);
       return false;
     }).catch(function(){
       if(Date.now()<batas)return new Promise(function(res){setTimeout(res,5000)}).then(coba);
       return false;
     });
  }
  return coba();
}

/* Catat paket terbit ke FILE BERSAMA SEKOLAH yang dibaca endpoint,
   bukan hanya ke file yang kebetulan sedang dibuka guru. Bila file
   sekolah masih kosong sedangkan data guru berisi, seluruh data guru
   dimigrasikan ke file sekolah dan sesi ini beralih ke file sekolah.
   Paket juga disimpan di siswaApp.paketTerbit sebagai jalur cadangan
   endpoint bila file paket guru tidak bisa dibuka Apps Script. */
function catatPaketKeSekolah(payload){
  DB.siswaApp.paketTerbit=payload;
  collectDB();
  if(!CFG.SHARED_FILE_ID||driveFileId===CFG.SHARED_FILE_ID)return saveAll(true);
  return downloadJson(CFG.SHARED_FILE_ID).then(function(mentah){
    var bersama=Object.assign(emptyDB(),mentah||{});
    if(dbKosongInti(bersama)){
      return updateJsonFile(CFG.SHARED_FILE_ID,DB).then(function(res){
        driveFileId=CFG.SHARED_FILE_ID;lastModified=res.modifiedTime||nowISO();
        return saveAll(true);});
    }
    if(!bersama.siswaApp||typeof bersama.siswaApp!=="object")bersama.siswaApp={fileId:"",garamKelas:{},paketTerbit:null};
    bersama.siswaApp.fileId=DB.siswaApp.fileId;
    bersama.siswaApp.paketTerbit=payload;
    bersama.siswaApp.garamKelas=Object.assign({},bersama.siswaApp.garamKelas||{},DB.siswaApp.garamKelas||{});
    bersama.updatedAt=nowISO();bersama.updatedBy=me?me.email:"";
    return updateJsonFile(CFG.SHARED_FILE_ID,bersama).then(function(){return saveAll(true)});
  });
}
window.terbitkanSiswaApp=function(){
  if(siswaAppState.sibuk)return;
  if(mode!=="drive"||!token){
    setSiswaAppMsg("Penerbitan langsung ke Drive hanya bisa dari versi web Aplikasi Guru yang masuk dengan Google. Buka versi web di Chrome, masuk seperti biasa, lalu terbitkan dari menu Aplikasi Siswa. Di mode lokal/APK ini Anda bisa mengunduh file paketnya sebagai cadangan.",true,"");
    toast("Terbitkan dari versi web yang masuk dengan Google");
    go("siswaApp");return;
  }
  siswaAppState.sibuk="terbit";
  setSiswaAppMsg("Menerbitkan ke Aplikasi Siswa… menyiapkan hash siswa dan paket soal.",false,"");
  go("siswaApp");
  siapkanPayloadTerbit(false).then(function(hasil){
    /* Selalu buat file paket baru milik guru yang menerbitkan, lalu
       bagikan ke akun sekolah + anyone-reader dan catat ID-nya di data
       bersama. Endpoint akun sekolah mengikuti ID tercatat itu, jadi
       guru mana pun bisa menerbitkan tanpa file harus milik sekolah. */
    var simpan=ensureFolder().then(function(fid){
          return createJsonFile(PAKET_SISWA_NAME,hasil.payload,[fid])});
    return simpan.then(function(c){
      DB.siswaApp.fileId=c.id||DB.siswaApp.fileId;
      collectDB();
      var bagi=function(body){return api("drive/v3/files/"+DB.siswaApp.fileId+"/permissions",{method:"POST",
           headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})};
      return bagi({type:"anyone",role:"reader"})
       .then(function(){return bagi({type:"user",role:"reader",emailAddress:CFG.SCHOOL_EMAIL})})
       .then(function(){ /* buktikan izin anyone-reader benar terpasang, bukan gagal diam-diam */
         return api("drive/v3/files/"+DB.siswaApp.fileId+"/permissions?fields=permissions(type,role,emailAddress)")
          .then(function(r){
            var ada=(r.permissions||[]).some(function(x){return x.type==="anyone"&&x.role==="reader"});
            if(!ada)throw new Error("izin anyone-reader belum terpasang pada file paket");
          });})
       .then(function(){setSiswaAppMsg("Paket tersimpan, mencatat ke data bersama sekolah…",false,"");return catatPaketKeSekolah(hasil.payload)})
       .then(function(){setSiswaAppMsg("Tercatat. Memeriksa Aplikasi Siswa benar-benar menerima paket ini… (bisa sampai sekitar 1 menit)",false,"");
         return periksaEndpointTerbit(hasil.payload)})
       .then(function(terbukti){return{hasil:hasil,berbagiOk:true,terbukti:terbukti}},
             function(e){return{hasil:hasil,berbagiOk:false,berbagiErr:e}});
    });
  }).then(function(r){
    siswaAppState.sibuk="";
    if(r.berbagiOk&&r.terbukti){
      setSiswaAppMsg("Berhasil diterbitkan dan sudah terbukti muncul di Aplikasi Siswa ("+VERSI_TERBIT+", "+fmtTime(r.hasil.payload.diterbitkanPada)+"). Siswa membuka alamat tetap "+SISWA_URL+" lalu masuk dengan nama, kelas, dan NISN. Ketuk Salin Teks WA pada kelas tujuan di tabel di atas untuk membagikannya ke WhatsApp siswa/orang tua.",
        false,laporanTerbitHtml(r.hasil.laporan));
      toast("Terbit ke Aplikasi Siswa");
    }else if(r.berbagiOk){
      setSiswaAppMsg("Paket sudah tersimpan dan tercatat, tetapi Aplikasi Siswa BELUM terbukti menerimanya sesudah diperiksa sekitar 1 menit, jadi belum saya nyatakan berhasil. Tunggu sebentar lalu ketuk Terbitkan ke Aplikasi Siswa sekali lagi; soal/tugas tidak perlu dibuat ulang. ("+VERSI_TERBIT+")",
        true,laporanTerbitHtml(r.hasil.laporan));
      toast("Belum terbukti muncul di Aplikasi Siswa — coba terbitkan lagi");
    }else{
      setSiswaAppMsg("File paket sudah tersimpan di Drive, tetapi pengaturan berbaginya gagal ("+r.berbagiErr.message+"), jadi Aplikasi Siswa mungkin belum bisa memuatnya. Ketuk Terbitkan lagi untuk mencoba ulang.",
        true,laporanTerbitHtml(r.hasil.laporan));
      toast("Paket tersimpan, berbagi link gagal — coba terbitkan lagi");
    }
    go("siswaApp");
  }).catch(function(e){
    siswaAppState.sibuk="";
    setSiswaAppMsg("Gagal menerbitkan: "+e.message,true,"");
    toast("Gagal menerbitkan ke Aplikasi Siswa");
    go("siswaApp");
  });
};
window.unduhPaketSiswa=function(){
  if(siswaAppState.sibuk)return;
  siswaAppState.sibuk="terbit";
  setSiswaAppMsg("Menyiapkan file "+PAKET_SISWA_NAME+"…",false,"");
  siapkanPayloadTerbit(mode!=="drive"||!token).then(function(hasil){
    siswaAppState.sibuk="";
    collectDB();markDirty();
    saveBlob(new Blob([JSON.stringify(hasil.payload,null,2)],{type:"application/json"}),
      PAKET_SISWA_NAME);
    setSiswaAppMsg("File "+PAKET_SISWA_NAME+" diunduh sebagai cadangan. Agar siswa bisa membuka soalnya di alamat tetap Aplikasi Siswa, paket tetap harus diterbitkan ke Drive dari versi web (tombol Terbitkan).",
      false,laporanTerbitHtml(hasil.laporan));
    go("siswaApp");
  }).catch(function(e){
    siswaAppState.sibuk="";
    setSiswaAppMsg("Gagal menyiapkan file paket: "+e.message,true,"");
    go("siswaApp");
  });
};
window.salinWaSiswa=function(kelas){
  salinTeksSiswa(teksWaSiswa(kelas),"Teks WA Aplikasi Siswa kelas "+kelas);
};

/* ===== PORTAL WALI MURID (alamat khusus orang tua: wali.html) =====
   Orang tua TIDAK login ke Aplikasi Guru dan tidak memilih peran guru.
   Mereka membuka wali.html dan masuk cukup dengan nama anak + kelas +
   NISN seperti di Data Siswa — tanpa email, tanpa kode dari guru.
   Yang diterbitkan ke Drive hanya paket-wali.json (anyone-with-link
   reader + reader ke akun sekolah, sama seperti paket siswa) berisi,
   per anak: hash PBKDF2 nama|kelas|NISN dan snapshot HANYA anak itu
   (nilai per pertemuan, absensi, tugas, catatan, les membaca, agenda).
   Tidak ada daftar nama/NISN polos dan NISN anak tidak ditulis polos
   di snapshot. Endpoint server memeriksa hash dan mengembalikan hanya
   snapshot anak yang cocok; salah nama/kelas/NISN ditolak tanpa data.
   NISN bukan kata sandi rahasia: orang yang tahu nama, kelas, dan NISN
   seorang anak secara teori bisa melihat data anak itu, jadi alamat
   portal dan NISN jangan disebar ke umum. */
var WALI_APP_ID="portal-wali-murid-sd-bina-bangsa-01";
var PAKET_WALI_NAME="paket-wali.json";
var WALI_URL="https://sdbinabangsa92-create.github.io/aplikasi-guru-sd-binabangsa-01/wali.html";
var waliPortalState={msg:"",err:false,laporan:"",sibuk:"",
  otomatis:{status:"",waktu:"",anak:0,pesan:""}};
/* Penerbitan otomatis: guru tidak perlu menekan tombol. Berjalan di versi
   web login Google saat data selesai dimuat dan sesudah data tersimpan,
   dengan jeda agar simpan beruntun hanya menerbitkan sekali. */
var waliAuto={timer:null,sedang:false,perluLagi:false,abaikanSimpan:false,
  sidikTerbit:"",jedaMs:6000};

function pastikanWaliAppDB(){
  if(!DB)return DB;
  if(!DB.waliApp||typeof DB.waliApp!=="object"||Array.isArray(DB.waliApp))
    DB.waliApp={fileId:"",garamKelas:{},paketTerbit:null};
  if(typeof DB.waliApp.fileId!=="string")
    DB.waliApp.fileId=DB.waliApp.fileId?String(DB.waliApp.fileId):"";
  if(!DB.waliApp.garamKelas||typeof DB.waliApp.garamKelas!=="object"||Array.isArray(DB.waliApp.garamKelas))
    DB.waliApp.garamKelas={};
  if(!DB.waliApp.paketTerbit||typeof DB.waliApp.paketTerbit!=="object"||Array.isArray(DB.waliApp.paketTerbit))
    DB.waliApp.paketTerbit=null;
  return DB;
}
/* Snapshot satu anak untuk Portal Wali Murid: memakai snapshotAnak yang
   sama dengan portal lama, lalu membuang email wali, kode penghubung,
   NISN polos, dan data pribadi yang tidak perlu tampil ke orang tua. */
function snapshotPortalAnak(s){
  var snap=snapshotAnak(s,{emailWali:"",kode:""});
  delete snap.emailWali;delete snap.kode;delete snap.nisn;
  if(snap.anak){delete snap.anak.nisn;delete snap.anak.tglLahir;delete snap.anak.ortu}
  snap.absensi=(snap.absensi||[]).map(function(a){
    return{tanggal:a.tanggal,status:a.status}});
  snap.tugas=(snap.tugas||[]).map(function(t){
    return{judul:String(t.judul||""),kelas:String(t.kelas||s.kelas),
      mapel:String(t.mapel||""),tempo:String(t.tempo||""),
      isi:String(t.isi||t.keterangan||""),status:String(t.status||"Berlangsung")}});
  snap.les=(snap.les||[]).filter(function(r){
    return r[0]===s.nama&&r[1]===s.kelas});
  return snap;
}
/* Membangun payload paket wali dengan menggabung payload lama: entri
   anak kelas yang tidak diampu guru ini dipertahankan persis, kelas
   yang diampu dibangun ulang dari Data Siswa terbaru. opts:
   {kelasList,siswaList,garamKelas,oleh,diterbitkanPada,snapshotUntuk}
   — garamKelas dimutasi agar pemanggil menyimpannya ke DB. */
function bangunPayloadWali(payloadLama,opts){
  opts=opts||{};
  var kelasList=opts.kelasList||[],siswaList=opts.siswaList||[],
      garamKelas=opts.garamKelas||{};
  var snapshotUntuk=opts.snapshotUntuk||snapshotPortalAnak;
  var anakLama=(payloadLama&&Array.isArray(payloadLama.anak))
    ?JSON.parse(JSON.stringify(payloadLama.anak)):[];
  var entri=anakLama.filter(function(e){
    return e&&kelasList.indexOf(String(e.kelas||"").toUpperCase())<0});
  var laporan={kelas:{},totalAnak:0,kelasTanpaSiswa:[]};
  var rantai=Promise.resolve();
  kelasList.forEach(function(kelas){
    rantai=rantai.then(function(){
      var siswaKelas=siswaList.filter(function(s){
        return s&&s.kelas===kelas&&nisnAngka(s.nisn)&&normalisasiNamaSiswa(s.nama)});
      var tanpaNisn=siswaList.filter(function(s){
        return s&&s.kelas===kelas&&!(nisnAngka(s.nisn)&&normalisasiNamaSiswa(s.nama))}).length;
      if(!garamKelas[kelas]){
        var lamaKelas=anakLama.filter(function(e){
          return e&&String(e.kelas||"").toUpperCase()===kelas&&e.garam})[0];
        if(lamaKelas)garamKelas[kelas]=String(lamaKelas.garam);
      }
      if(!garamKelas[kelas])garamKelas[kelas]=buatGaramKelas();
      laporan.kelas[kelas]={anak:siswaKelas.length,tanpaNisn:tanpaNisn};
      if(!siswaKelas.length)laporan.kelasTanpaSiswa.push(kelas);
      return hashSemuaSiswa(siswaKelas,kelas,garamKelas[kelas],SISWA_ITER)
       .then(function(hashes){
         siswaKelas.forEach(function(s,i){
           entri.push({hash:hashes[i],garam:garamKelas[kelas],iter:SISWA_ITER,
             kelas:kelas,snapshot:snapshotUntuk(s)});
         });
       });
    });
  });
  return rantai.then(function(){
    entri.sort(function(a,b){
      return String(a.kelas).localeCompare(String(b.kelas))||
        String(a.snapshot&&a.snapshot.anak&&a.snapshot.anak.nama||"")
          .localeCompare(String(b.snapshot&&b.snapshot.anak&&b.snapshot.anak.nama||""))});
    laporan.totalAnak=entri.length;
    return{payload:{app:WALI_APP_ID,version:1,
      diterbitkanPada:opts.diterbitkanPada||nowISO(),oleh:opts.oleh||"",
      anak:entri},laporan:laporan};
  });
}
function teksWaWaliPortal(){
  return "Assalamualaikum Bapak/Ibu Wali Murid SD Bina Bangsa 01.\n\n"
   +"Sekarang Bapak/Ibu bisa memantau perkembangan anak (nilai per pertemuan, absensi, tugas, catatan guru, dan agenda) melalui Portal Wali Murid:\n"
   +WALI_URL+"\n\n"
   +"Cara masuk: buka alamat di atas, lalu isi nama lengkap anak, kelas anak, dan NISN anak seperti yang tercatat di data sekolah. Tidak perlu email dan tidak perlu kode dari guru. Bila lupa NISN, tanyakan kepada guru kelas.\n\n"
   +"Bapak/Ibu hanya bisa melihat data anak Bapak/Ibu sendiri. Bila nama, kelas, atau NISN yang dimasukkan salah, portal tidak bisa dibuka. Terima kasih.";
}
function setWaliPortalMsg(msg,err,laporanHtml){
  waliPortalState.msg=msg||"";waliPortalState.err=!!err;
  if(laporanHtml!==undefined)waliPortalState.laporan=laporanHtml;
  var el=$("waliPortalMsg");
  if(el){el.className="result "+(err?"err":"ok");el.innerHTML=esc(waliPortalState.msg)
    +(waliPortalState.laporan?"<br>"+waliPortalState.laporan:"");}
}
function kartuPortalWali(){
  pastikanDB();
  var kelasList=kelasDiampuSiswa();
  var rows=kelasList.map(function(kelas){
    var siswaKelas=siswa.filter(function(s){return s.kelas===kelas});
    var bisaMasuk=siswaKelas.filter(function(s){
      return nisnAngka(s.nisn)&&normalisasiNamaSiswa(s.nama)}).length;
    return "<tr><td><b>"+esc(kelas)+"</b></td>"
     +"<td>"+bisaMasuk+" dari "+siswaKelas.length+" anak bisa dibuka orang tuanya"
     +(bisaMasuk<siswaKelas.length?"<br><span class='pill warn'>"+(siswaKelas.length-bisaMasuk)+" belum ada NISN/nama</span>":"")
     +(bisaMasuk?"":"<br><span class='pill bad'>orang tua kelas ini belum bisa masuk</span>")+"</td></tr>";
  }).join("");
  var terbit=DB.waliApp.paketTerbit;
  return '<div class="card"><h3>👨‍👩‍👧 Portal Wali Murid (alamat khusus orang tua)</h3>'
   +'<p class="mut"><b>Satu alamat tetap khusus orang tua:</b> <b>'+WALI_URL+'</b>. '
   +'Alamat ini terpisah dari Aplikasi Guru, jadi orang tua tidak login sebagai guru dan tidak memilih peran guru. '
   +'Orang tua masuk cukup dengan <b>nama anak + kelas + NISN</b> — tanpa email, tanpa kode dari guru — '
   +'dan hanya melihat data anaknya sendiri. Salah nama/kelas/NISN tidak bisa masuk.</p>'
   +'<p class="mut"><b>Terbit otomatis:</b> di versi web yang masuk dengan Google, portal diterbitkan ulang sendiri '
   +'saat aplikasi selesai memuat data dan setiap data tersimpan berubah (nilai, absensi, tugas, catatan, data siswa). '
   +'Guru tidak perlu menekan tombol apa pun; asal nama, kelas, dan NISN anak benar, orang tua langsung bisa masuk. '
   +'Kelas guru lain yang sudah terbit tidak terhapus. Tombol di bawah hanya cadangan manual.</p>'
   +'<p class="mut" id="waliAutoStatus">'+esc(teksStatusWaliOtomatis())+'</p>'
   +(terbit&&terbit.diterbitkanPada
     ?'<p class="mut">Terakhir diterbitkan: <b>'+esc(fmtTime(terbit.diterbitkanPada))+'</b> • '
       +(Array.isArray(terbit.anak)?terbit.anak.length:0)+' anak dalam paket.</p>'
     :'<p class="mut">Portal belum pernah diterbitkan dari data ini. Di versi web login Google portal akan diterbitkan otomatis sesaat lagi.</p>')
   +'<div class="result err" style="display:block"><b>Penting, baca dulu:</b> NISN bukan kata sandi rahasia. '
   +'Orang yang tahu nama, kelas, dan NISN seorang anak secara teori bisa melihat data anak itu di portal. '
   +'Karena itu alamat portal cukup dibagikan ke orang tua siswa sekolah ini, dan NISN anak jangan disebar ke umum.</div>'
   +'<div class="tblwrap" style="margin-top:12px"><table><thead><tr><th>Kelas</th><th>Anak yang bisa dibuka orang tuanya</th></tr></thead><tbody>'
   +(rows||'<tr><td colspan="2">Tidak ada kelas dalam akses Anda.</td></tr>')
   +'</tbody></table></div>'
   +(mode!=="drive"
     ?'<p class="mut"><b>Mode lokal/APK:</b> tidak menerbitkan otomatis karena tidak masuk Google, dan data yang hanya ada di perangkat ini tidak terbaca portal. Buka versi web di Chrome dan masuk dengan Google agar portal terbit otomatis. Di sini Anda bisa mengunduh file paketnya sebagai cadangan.</p>':"")
   +'<button class="btn" style="font-size:1.1rem;padding:14px 22px" onclick="terbitkanPortalWali()"'
   +(waliPortalState.sibuk==="terbit"?" disabled":"")+'>'
   +(waliPortalState.sibuk==="terbit"?"Menerbitkan…":"🚀 Terbitkan Portal Wali Murid (manual)")+'</button>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">'
   +'<button class="btn ghost" style="font-size:1rem;padding:12px 18px" onclick="salinWaWaliPortal()">💬 Salin Teks WA Orang Tua</button>'
   +'<button class="btn ghost" onclick="unduhPaketWali()">Unduh '+PAKET_WALI_NAME+' (cadangan)</button></div>'
   +(waliPortalState.msg
     ?'<div id="waliPortalMsg" class="result '+(waliPortalState.err?"err":"ok")+'">'
       +esc(waliPortalState.msg)+(waliPortalState.laporan?"<br>"+waliPortalState.laporan:"")+"</div>"
     :'<div id="waliPortalMsg" class="result"></div>')
   +'</div>';
}
/* Paket wali lama untuk digabung: dari catatan data ini dulu, lalu file
   tercatat di Drive. GET publik endpoint tidak mengembalikan data wali,
   jadi paket lama tidak diambil dari endpoint. Bila paket lama tercatat
   tetapi tidak terbaca dan guru ini tidak mengampu semua kelas,
   penerbitan dibatalkan agar kelas guru lain tidak terhapus. */
function ambilPaketWaliLama(abaikanLama){
  pastikanDB();
  if(abaikanLama)return Promise.resolve(null);
  if(DB.waliApp.paketTerbit&&DB.waliApp.paketTerbit.app===WALI_APP_ID)
    return Promise.resolve(DB.waliApp.paketTerbit);
  if(DB.waliApp.fileId){
    return downloadJson(DB.waliApp.fileId).then(function(lama){
      if(lama&&lama.app===WALI_APP_ID)return lama;
      if(fullAccess())return null;
      throw new Error("File paket wali yang tercatat bukan file Portal Wali Murid, jadi penerbitan dibatalkan agar data kelas guru lain tidak terhapus.");
    },function(e){
      if(fullAccess())return null;
      throw new Error("Gagal membaca paket wali sebelumnya ("+e.message+"). Penerbitan dibatalkan agar kelas guru lain tidak terhapus; periksa koneksi lalu coba lagi.");
    });
  }
  return findFile(PAKET_WALI_NAME,"application/json").then(function(f){
    if(!f)return null;
    return downloadJson(f.id).then(function(lama){
      if(lama&&lama.app===WALI_APP_ID){DB.waliApp.fileId=f.id;return lama}
      return null; /* file bernama sama tapi bukan milik portal ini: buat baru */
    },function(){return null});
  });
}
function siapkanPayloadWali(abaikanLama){
  pastikanDB();
  var kelasList=kelasDiampuSiswa();
  if(!kelasList.length)return Promise.reject(new Error("Tidak ada kelas dalam akses Anda."));
  return ambilPaketWaliLama(abaikanLama).then(function(lama){
    return bangunPayloadWali(lama,{
      kelasList:kelasList,
      siswaList:siswa,
      garamKelas:DB.waliApp.garamKelas,
      oleh:me?me.email:"",
      diterbitkanPada:nowISO()});
  });
}
function laporanWaliHtml(laporan){
  var baris=Object.keys(laporan.kelas).map(function(kelas){
    var r=laporan.kelas[kelas];
    return "Kelas <b>"+esc(kelas)+"</b>: "+r.anak+" anak bisa dibuka orang tuanya"
      +(r.tanpaNisn?", "+r.tanpaNisn+" anak belum ada NISN/nama":"")
      +(r.anak?"":" — <b>orang tua kelas ini belum bisa masuk sampai Data Siswa diisi (nama + NISN)</b>")
      +".";
  }).join("<br>");
  return baris+"<br>Total paket: <b>"+laporan.totalAnak+" anak</b>.";
}
/* Pesan Berhasil hanya sesudah endpoint membuktikan paket wali baru
   benar-benar terbaca (diterbitkanPada sama + jumlah anak sama).
   Dicoba berkala sampai ~75 detik karena Drive/Apps Script bisa lambat. */
function periksaEndpointWali(payload){
  var batas=Date.now()+75000;
  function coba(){
    return fetch(PAKET_ENDPOINT,{method:"POST",
      headers:{"Content-Type":"text/plain;charset=utf-8"},
      body:JSON.stringify({aksi:"cekWaliTerbit"}),cache:"no-store"})
     .then(function(r){return r.json()})
     .then(function(isi){
       if(isi&&isi.ok&&isi.ada&&isi.diterbitkanPada===payload.diterbitkanPada
          &&isi.jumlahAnak===(payload.anak||[]).length)return true;
       if(Date.now()<batas)return new Promise(function(res){setTimeout(res,5000)}).then(coba);
       return false;
     }).catch(function(){
       if(Date.now()<batas)return new Promise(function(res){setTimeout(res,5000)}).then(coba);
       return false;
     });
  }
  return coba();
}
/* Catat paket wali ke FILE BERSAMA SEKOLAH yang dibaca endpoint, sama
   seperti paket siswa. Bila file sekolah masih kosong sedangkan data
   guru berisi, seluruh data guru dimigrasikan dan sesi beralih. */
function catatPaketWaliKeSekolah(payload){
  DB.waliApp.paketTerbit=payload;
  collectDB();
  if(!CFG.SHARED_FILE_ID||driveFileId===CFG.SHARED_FILE_ID)return saveAll(true);
  return downloadJson(CFG.SHARED_FILE_ID).then(function(mentah){
    var bersama=Object.assign(emptyDB(),mentah||{});
    if(dbKosongInti(bersama)){
      return updateJsonFile(CFG.SHARED_FILE_ID,DB).then(function(res){
        driveFileId=CFG.SHARED_FILE_ID;lastModified=res.modifiedTime||nowISO();
        return saveAll(true);});
    }
    if(!bersama.waliApp||typeof bersama.waliApp!=="object")
      bersama.waliApp={fileId:"",garamKelas:{},paketTerbit:null};
    bersama.waliApp.fileId=DB.waliApp.fileId;
    bersama.waliApp.paketTerbit=payload;
    bersama.waliApp.garamKelas=Object.assign({},bersama.waliApp.garamKelas||{},DB.waliApp.garamKelas||{});
    bersama.updatedAt=nowISO();bersama.updatedBy=me?me.email:"";
    return updateJsonFile(CFG.SHARED_FILE_ID,bersama).then(function(){return saveAll(true)});
  });
}
/* Sidik data yang tampil ke orang tua: untuk tahu data berubah atau tidak
   sesudah penerbitan, tanpa membandingkan paket (waktu terbit selalu beda). */
function sidikDataWali(){
  try{collectDB()}catch(e){}
  return JSON.stringify({siswa:DB.siswa,nilai:DB.nilaiPertemuan,
    absen:DB.absenRiwayat,catatan:DB.catatan,tugas:DB.tugas,
    agenda:DB.agenda,pengumuman:DB.pengumuman,kkm:DB.kkm,
    mapel:DB.mapelTambahan,pengumpulan:DB.tugasPengumpulan});
}
function teksStatusWaliOtomatis(){
  var o=waliPortalState.otomatis;
  if(mode!=="drive"||!token)
    return "Penerbitan otomatis: tidak berjalan di mode lokal/APK (tidak masuk Google).";
  if(o.status==="berhasil")
    return "Penerbitan otomatis: terakhir diterbitkan otomatis "+fmtTime(o.waktu)
      +" • "+o.anak+" anak dalam paket.";
  if(o.status==="gagal")
    return "Penerbitan otomatis: percobaan terakhir gagal ("+o.pesan
      +"). Akan dicoba lagi otomatis saat data tersimpan berikutnya.";
  if(o.status==="berjalan")return "Penerbitan otomatis: sedang menerbitkan di latar belakang…";
  if(o.status==="menunggu")return "Penerbitan otomatis: menunggu jeda, akan diterbitkan sendiri sesaat lagi.";
  return "Penerbitan otomatis: aktif di versi web login Google (saat data dimuat dan setiap data tersimpan).";
}
function setStatusWaliOtomatis(status,waktu,anak,pesan){
  waliPortalState.otomatis={status:status||"",waktu:waktu||"",
    anak:anak||0,pesan:pesan||""};
  var el=$("waliAutoStatus");
  if(el)el.textContent=teksStatusWaliOtomatis();
}
/* Inti penerbitan dipakai manual dan otomatis. otomatis=true: tanpa popup,
   tanpa pindah menu; hasil hanya dicatat di status kecil menu Akses Wali. */
function terbitkanPortalWaliInti(otomatis){
  var sidikAwal=sidikDataWali();
  return siapkanPayloadWali(false).then(function(hasil){
    var simpan;
    if(DB.waliApp.fileId){
      /* perbarui file paket yang sama agar Drive tidak penuh file baru;
         bila bukan milik guru ini/gagal, buat file baru seperti semula */
      simpan=updateJsonFile(DB.waliApp.fileId,hasil.payload)
        .then(function(c){return{id:DB.waliApp.fileId}})
        .catch(function(){return ensureFolder().then(function(fid){
          return createJsonFile(PAKET_WALI_NAME,hasil.payload,[fid])})});
    }else{
      simpan=ensureFolder().then(function(fid){
        return createJsonFile(PAKET_WALI_NAME,hasil.payload,[fid])});
    }
    return simpan.then(function(c){
      DB.waliApp.fileId=c.id||DB.waliApp.fileId;
      collectDB();
      var bagi=function(body){return api("drive/v3/files/"+DB.waliApp.fileId+"/permissions",{method:"POST",
           headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})};
      return bagi({type:"anyone",role:"reader"})
       .then(function(){return bagi({type:"user",role:"reader",emailAddress:CFG.SCHOOL_EMAIL})})
       .then(function(){
         return api("drive/v3/files/"+DB.waliApp.fileId+"/permissions?fields=permissions(type,role,emailAddress)")
          .then(function(r){
            var ada=(r.permissions||[]).some(function(x){return x.type==="anyone"&&x.role==="reader"});
            if(!ada)throw new Error("izin anyone-reader belum terpasang pada file paket wali");
          });})
       .then(function(){
         if(!otomatis)setWaliPortalMsg("Paket tersimpan, mencatat ke data bersama sekolah…",false,"");
         waliAuto.abaikanSimpan=true;
         return catatPaketWaliKeSekolah(hasil.payload)
           .then(function(){waliAuto.abaikanSimpan=false},
                 function(e){waliAuto.abaikanSimpan=false;throw e})})
       .then(function(){
         if(!otomatis)setWaliPortalMsg("Tercatat. Memeriksa Portal Wali Murid benar-benar menerima paket ini… (bisa sampai sekitar 1 menit)",false,"");
         return periksaEndpointWali(hasil.payload)})
       .then(function(terbukti){return{hasil:hasil,berbagiOk:true,terbukti:terbukti,sidik:sidikAwal}},
             function(e){return{hasil:hasil,berbagiOk:false,berbagiErr:e,sidik:sidikAwal}});
    });
  });
}
function jadwalTerbitWaliOtomatis(alasan){
  if(mode!=="drive"||!token||!DB||!me||state.role==="Wali Murid")return;
  if(waliAuto.abaikanSimpan)return; /* simpan dari penerbitan itu sendiri */
  if(waliAuto.sedang||waliPortalState.sibuk){waliAuto.perluLagi=true;return}
  clearTimeout(waliAuto.timer);
  setStatusWaliOtomatis("menunggu");
  /* muat pertama lebih cepat; simpan diberi jeda agar beruntun jadi sekali */
  var jeda=alasan==="muat"?1200:waliAuto.jedaMs;
  waliAuto.timer=setTimeout(function(){terbitkanWaliOtomatis()},jeda);
}
function terbitkanWaliOtomatis(){
  if(mode!=="drive"||!token||!DB||!me||state.role==="Wali Murid")return Promise.resolve(false);
  if(waliAuto.sedang||waliPortalState.sibuk){waliAuto.perluLagi=true;return Promise.resolve(false)}
  if(!kelasDiampuSiswa().length)return Promise.resolve(false);
  waliAuto.sedang=true;waliAuto.perluLagi=false;
  setStatusWaliOtomatis("berjalan");
  return terbitkanPortalWaliInti(true).then(function(r){
    waliAuto.sedang=false;
    if(r.berbagiOk&&r.terbukti){
      waliAuto.sidikTerbit=r.sidik;
      setStatusWaliOtomatis("berhasil",r.hasil.payload.diterbitkanPada,
        r.hasil.payload.anak.length,"");
    }else if(r.berbagiOk){
      setStatusWaliOtomatis("gagal","","","paket tersimpan tetapi belum terbukti terbaca portal");
    }else{
      setStatusWaliOtomatis("gagal","","",r.berbagiErr?r.berbagiErr.message:"berbagi file gagal");
    }
    /* data berubah lagi selama menerbitkan: terbitkan ulang sesudah jeda */
    if(waliAuto.perluLagi||sidikDataWali()!==r.sidik)jadwalTerbitWaliOtomatis("simpan");
    return r.berbagiOk&&r.terbukti;
  }).catch(function(e){
    waliAuto.sedang=false;
    setStatusWaliOtomatis("gagal","","",e.message);
    return false;
  });
}
window.terbitkanPortalWali=function(){
  if(waliPortalState.sibuk||waliAuto.sedang)return;
  if(mode!=="drive"||!token){
    setWaliPortalMsg("Penerbitan langsung ke Drive hanya bisa dari versi web Aplikasi Guru yang masuk dengan Google. Di versi web portal diterbitkan otomatis; tombol manual ini hanya cadangan. Di mode lokal/APK ini Anda bisa mengunduh file paketnya sebagai cadangan.",true,"");
    toast("Terbitkan dari versi web yang masuk dengan Google");
    go("wali");return;
  }
  clearTimeout(waliAuto.timer);
  waliPortalState.sibuk="terbit";
  setWaliPortalMsg("Menerbitkan Portal Wali Murid… menyiapkan data tiap anak.",false,"");
  go("wali");
  terbitkanPortalWaliInti(false).then(function(r){
    waliPortalState.sibuk="";
    if(r.berbagiOk&&r.terbukti){
      waliAuto.sidikTerbit=r.sidik;
      setStatusWaliOtomatis("berhasil",r.hasil.payload.diterbitkanPada,
        r.hasil.payload.anak.length,"");
      setWaliPortalMsg("Berhasil diterbitkan dan sudah terbukti terbaca di Portal Wali Murid ("+fmtTime(r.hasil.payload.diterbitkanPada)+", "+r.hasil.payload.anak.length+" anak). Orang tua membuka alamat tetap "+WALI_URL+" lalu masuk dengan nama anak, kelas, dan NISN. Ketuk Salin Teks WA Orang Tua untuk membagikannya ke WhatsApp orang tua. Sesudah ini portal diterbitkan ulang otomatis setiap data tersimpan.",
        false,laporanWaliHtml(r.hasil.laporan));
      toast("Terbit ke Portal Wali Murid");
    }else if(r.berbagiOk){
      setWaliPortalMsg("Paket sudah tersimpan dan tercatat, tetapi Portal Wali Murid BELUM terbukti menerimanya sesudah diperiksa sekitar 1 menit, jadi belum saya nyatakan berhasil. Tunggu sebentar lalu ketuk Terbitkan Portal Wali Murid (manual) sekali lagi; data anak tidak perlu dibuat ulang.",
        true,laporanWaliHtml(r.hasil.laporan));
      toast("Belum terbukti terbaca di Portal Wali Murid — coba terbitkan lagi");
    }else{
      setWaliPortalMsg("File paket sudah tersimpan di Drive, tetapi pengaturan berbaginya gagal ("+r.berbagiErr.message+"), jadi Portal Wali Murid mungkin belum bisa memuatnya. Ketuk Terbitkan lagi untuk mencoba ulang.",
        true,laporanWaliHtml(r.hasil.laporan));
      toast("Paket tersimpan, berbagi link gagal — coba terbitkan lagi");
    }
    go("wali");
    if(waliAuto.perluLagi||sidikDataWali()!==r.sidik)jadwalTerbitWaliOtomatis("simpan");
  }).catch(function(e){
    waliPortalState.sibuk="";
    setWaliPortalMsg("Gagal menerbitkan: "+e.message,true,"");
    toast("Gagal menerbitkan Portal Wali Murid");
    go("wali");
  });
};
window.unduhPaketWali=function(){
  if(waliPortalState.sibuk)return;
  waliPortalState.sibuk="terbit";
  setWaliPortalMsg("Menyiapkan file "+PAKET_WALI_NAME+"…",false,"");
  siapkanPayloadWali(mode!=="drive"||!token).then(function(hasil){
    waliPortalState.sibuk="";
    collectDB();markDirty();
    saveBlob(new Blob([JSON.stringify(hasil.payload,null,2)],{type:"application/json"}),
      PAKET_WALI_NAME);
    setWaliPortalMsg("File "+PAKET_WALI_NAME+" diunduh sebagai cadangan. Agar orang tua bisa membuka portalnya di alamat tetap, paket tetap harus diterbitkan ke Drive dari versi web (tombol Terbitkan Portal Wali Murid).",
      false,laporanWaliHtml(hasil.laporan));
    go("wali");
  }).catch(function(e){
    waliPortalState.sibuk="";
    setWaliPortalMsg("Gagal menyiapkan file paket: "+e.message,true,"");
    go("wali");
  });
};
window.salinWaWaliPortal=function(){
  salinTeksSiswa(teksWaWaliPortal(),"Teks WA Portal Wali Murid");
};
window.__portalWaliTest={bangunPayloadWali:bangunPayloadWali,jadwalTerbitWaliOtomatis:jadwalTerbitWaliOtomatis,terbitkanWaliOtomatis:terbitkanWaliOtomatis,teksStatusWaliOtomatis:teksStatusWaliOtomatis,waliAuto:waliAuto,
  snapshotPortalAnak:snapshotPortalAnak,teksWaWaliPortal:teksWaWaliPortal,
  kartuPortalWali:kartuPortalWali};


/* ---------- aksi gabungkan hasil ---------- */
function tambahHasilKePratinjau(daftar,sumber){
  siswaAppState.hasil=siswaAppState.hasil.concat(daftar);
  siswaAppState.hasilErr=false;
  siswaAppState.hasilMsg=daftar.length+" hasil dari "+sumber+" masuk pratinjau. Periksa kecocokannya, lalu ketuk Gabungkan Hasil yang Cocok.";
  go("siswaApp");
}
window.pilihHasilSiswa=function(input){
  var berkas=Array.prototype.slice.call((input&&input.files)||[]);
  if(!berkas.length)return;
  var semua=[],gagal=[];
  var rantai=Promise.resolve();
  berkas.forEach(function(file){
    rantai=rantai.then(function(){
      return new Promise(function(resolve){
        var pembaca=new FileReader();
        pembaca.onload=function(){
          try{
            semua=semua.concat(normalisasiDaftarHasil(
              JSON.parse(String(pembaca.result||"")),file.name));
          }catch(e){gagal.push(file.name+": "+e.message)}
          resolve();
        };
        pembaca.onerror=function(){gagal.push(file.name+": gagal dibaca");resolve()};
        pembaca.readAsText(file);
      });
    });
  });
  rantai.then(function(){
    if(semua.length)tambahHasilKePratinjau(semua,berkas.length+" file");
    if(gagal.length){
      siswaAppState.hasilErr=true;
      siswaAppState.hasilMsg=(semua.length?siswaAppState.hasilMsg+" ":"")
        +"Yang gagal: "+gagal.join(" ");
      go("siswaApp");
    }
    if(input)input.value="";
  });
};
window.tempelKodeHasil=function(){
  var teks=$("saKodeHasil")?$("saKodeHasil").value:"";
  try{
    var daftar=normalisasiDaftarHasil(decodeKodeHasil(teks),"Kode Hasil");
    tambahHasilKePratinjau(daftar,"Kode Hasil");
  }catch(e){
    siswaAppState.hasilErr=true;siswaAppState.hasilMsg=e.message;go("siswaApp");
  }
};
window.batalPratinjauHasil=function(){
  siswaAppState.hasil=[];siswaAppState.hasilMsg="";siswaAppState.hasilErr=false;
  go("siswaApp");
};
window.gabungHasilSiswaDariPratinjau=function(){
  if(!siswaAppState.hasil.length)return;
  var laporan=gabungkanHasilSiswa(siswaAppState.hasil);
  if(typeof sinkronRataRata==="function")sinkronRataRata();
  collectDB();markDirty();
  siswaAppState.hasil=[];
  var pesan="Penggabungan selesai: "+laporan.siswaCocok+" siswa cocok, "
    +laporan.nilaiMasuk+" nilai latihan baru masuk"
    +(laporan.nilaiDiperbarui?", "+laporan.nilaiDiperbarui+" nilai diperbarui (hasil terbaru)":"")
    +", "+laporan.tugasMasuk+" pengumpulan tugas baru"
    +(laporan.tugasDiperbarui?", "+laporan.tugasDiperbarui+" pengumpulan diperbarui":"")
    +".";
  if(laporan.nilaiDilewati||laporan.tugasDilewati)
    pesan+=" Dilewati: "+laporan.nilaiDilewati+" latihan, "+laporan.tugasDilewati
      +" tugas (hasil yang sama/lebih lama atau di luar akses).";
  if(laporan.takCocok.length)
    pesan+=" Tidak cocok dan dilewati: "+laporan.takCocok.map(function(t){
      return t.nama+" (kelas "+t.kelas+(t.nisn?", NISN "+t.nisn:"")+"): "+t.alasan;
    }).join("; ")+". Periksa Data Siswa, lalu gabungkan lagi hasil mereka.";
  if(laporan.namaBeda.length)
    pesan+=" Nama pada hasil beda dari Data Siswa (NISN yang dipakai, periksa): "
      +laporan.namaBeda.map(function(t){
        return "\""+t.namaHasil+"\" vs \""+t.namaData+"\" kelas "+t.kelas}).join("; ")+".";
  if(laporan.catatan.length)pesan+=" "+laporan.catatan.join(" ");
  pesan+=" Portal Wali Murid diterbitkan ulang otomatis agar orang tua melihat nilai baru.";
  siswaAppState.hasilErr=laporan.takCocok.length>0;
  siswaAppState.hasilMsg=pesan;
  go("siswaApp");
  toast("Hasil siswa digabungkan");
};

/* ---------- aksi upload gambar soal (OCR) ---------- */
var ocrFileSoal=null,tesseractJanji=null;
function syncOcrDariForm(){
  if($("saOcrJudul"))siswaAppState.ocrJudul=$("saOcrJudul").value;
  if($("saOcrKelas"))siswaAppState.ocrKelas=$("saOcrKelas").value;
  if($("saOcrMapel"))siswaAppState.ocrMapel=$("saOcrMapel").value;
  if($("saOcrWaktu"))siswaAppState.ocrWaktu=$("saOcrWaktu").value;
  if($("saTeksSoal"))siswaAppState.ocrTeks=$("saTeksSoal").value;
  siswaAppState.ocrButir.forEach(function(b,i){
    var q=document.querySelector('[data-ocr-q="'+i+'"]');
    if(q)b.pertanyaan=q.value;
    for(var j=0;j<4;j++){
      var p=document.querySelector('[data-ocr-p="'+i+"-"+j+'"]');
      if(p)b.pilihan[j]=p.value;
    }
    var k=document.querySelector('[data-ocr-kunci="'+i+'"]');
    if(k)b.kunci=k.value;
    var bahas=document.querySelector('[data-ocr-bahas="'+i+'"]');
    if(bahas)b.pembahasan=bahas.value;
  });
}
function setOcrMsg(msg,err){
  siswaAppState.ocrMsg=msg||"";siswaAppState.ocrErr=!!err;
}
window.pilihGambarSoal=function(input){
  var file=input&&input.files&&input.files[0];
  if(!file)return;
  syncOcrDariForm();
  ocrFileSoal=file;
  if(siswaAppState.ocrImgUrl)URL.revokeObjectURL(siswaAppState.ocrImgUrl);
  siswaAppState.ocrImgUrl=URL.createObjectURL(file);
  setOcrMsg("Gambar dipilih: "+file.name+". Ketuk Baca Gambar Otomatis.",false);
  go("siswaApp");
};
function muatTesseract(){
  if(window.Tesseract)return Promise.resolve(window.Tesseract);
  if(tesseractJanji)return tesseractJanji;
  tesseractJanji=new Promise(function(resolve,reject){
    var s=document.createElement("script");
    s.src="https://cdn.jsdelivr.net/npm/tesseract.js@5.0.5/dist/tesseract.min.js";
    s.onload=function(){
      if(window.Tesseract)resolve(window.Tesseract);
      else reject(new Error("Pustaka OCR termuat tetapi tidak bisa dipakai."))};
    s.onerror=function(){
      tesseractJanji=null;
      reject(new Error("Gagal mengunduh pustaka OCR. Periksa koneksi internet, atau tempel teks soalnya di kolom di bawah."))};
    document.head.appendChild(s);
  });
  return tesseractJanji;
}
window.bacaGambarSoal=function(){
  if(siswaAppState.sibuk)return;
  syncOcrDariForm();
  if(!ocrFileSoal){
    setOcrMsg("Pilih atau foto gambar soalnya dulu ya, lalu ketuk Baca Gambar Otomatis.",true);
    go("siswaApp");return;
  }
  siswaAppState.sibuk="ocr";
  setOcrMsg("Membaca gambar soal… pertama kali bisa 1–2 menit karena mengunduh bahasa Indonesia+Inggris. Jangan tutup halaman ini.",false);
  go("siswaApp");
  var catatanBahasa="";
  muatTesseract().then(function(Tesseract){
    return Tesseract.createWorker(["ind","eng"]).catch(function(){
      catatanBahasa=" Bahasa Indonesia OCR tidak tersedia, jadi dibaca dengan bahasa Inggris saja — periksa hasilnya lebih teliti.";
      return Tesseract.createWorker("eng");
    }).then(function(worker){
      return worker.recognize(ocrFileSoal).then(function(hasil){
        return worker.terminate().then(function(){return hasil});
      },function(e){
        return worker.terminate().then(function(){throw e});
      });
    });
  }).then(function(hasil){
    siswaAppState.sibuk="";
    var teks=(hasil&&hasil.data&&hasil.data.text)||"";
    siswaAppState.ocrTeks=teks;
    siswaAppState.ocrButir=parseTeksSoalGambar(teks);
    if(!siswaAppState.ocrButir.length){
      setOcrMsg("Gambar terbaca tetapi tidak ditemukan soal bernomor pilihan A–D. Coba foto lebih dekat, lurus, dan terang; atau perbaiki/tempel teks soalnya di kolom teks lalu ketuk Pecah Teks Jadi Soal."+catatanBahasa,true);
    }else{
      var belum=siswaAppState.ocrButir.filter(function(b){return !butirOcrLengkap(b)}).length;
      setOcrMsg("OCR selesai: "+siswaAppState.ocrButir.length+" soal terbaca"
        +(belum?", "+belum+" belum lengkap (bertanda kuning)":"")
        +". Periksa pertanyaan, pilihan, dan kunci tiap soal sebelum disimpan — OCR bisa salah membaca huruf/angka."+catatanBahasa,false);
    }
    go("siswaApp");
  }).catch(function(e){
    siswaAppState.sibuk="";
    setOcrMsg("OCR gagal: "+e.message+" Anda tetap bisa menempel teks soal di kolom di bawah lalu ketuk Pecah Teks Jadi Soal.",true);
    go("siswaApp");
  });
};
window.pecahTeksSoalOcr=function(){
  syncOcrDariForm();
  if(!String(siswaAppState.ocrTeks||"").trim()){
    setOcrMsg("Kolom teks soal masih kosong. Tempel teks soal bernomor dengan pilihan a–d, atau pakai contoh teks untuk menguji.",true);
    go("siswaApp");return;
  }
  siswaAppState.ocrButir=parseTeksSoalGambar(siswaAppState.ocrTeks);
  if(!siswaAppState.ocrButir.length){
    setOcrMsg("Tidak ditemukan soal pada teks itu. Format yang dikenali: soal bernomor (1. …), pilihan a. b. c. d. (sebaris atau beda baris), dan baris Kunci: B.",true);
  }else{
    var belum=siswaAppState.ocrButir.filter(function(b){return !butirOcrLengkap(b)}).length;
    setOcrMsg("Teks dipecah menjadi "+siswaAppState.ocrButir.length+" soal"
      +(belum?", "+belum+" belum lengkap (bertanda kuning)":"")
      +". Periksa dan lengkapi sebelum disimpan.",false);
  }
  go("siswaApp");
};
window.contohTeksSoalOcr=function(){
  syncOcrDariForm();
  siswaAppState.ocrTeks=CONTOH_TEKS_SOAL_OCR;
  siswaAppState.ocrButir=parseTeksSoalGambar(CONTOH_TEKS_SOAL_OCR);
  if(!siswaAppState.ocrJudul)siswaAppState.ocrJudul="Latihan Contoh (uji pembaca soal)";
  setOcrMsg("Ini contoh teks soal untuk menguji pembaca soal, bukan soal sungguhan. Soal nomor 3 sengaja tanpa kunci agar terlihat tanda kuningnya. Ganti dengan soal Anda sendiri sebelum menyimpan/menerbitkan.",false);
  go("siswaApp");
};
window.tambahButirOcr=function(){
  syncOcrDariForm();
  siswaAppState.ocrButir.push({pertanyaan:"",pilihan:["","","",""],kunci:"",pembahasan:"",skor:10});
  go("siswaApp");
};
window.hapusButirOcr=function(i){
  syncOcrDariForm();
  siswaAppState.ocrButir.splice(i,1);
  go("siswaApp");
};
window.simpanPaketOcr=function(){
  syncOcrDariForm();
  var judul=String(siswaAppState.ocrJudul||"").trim();
  var kelas=siswaAppState.ocrKelas||kelasDiampuSiswa()[0]||"";
  var mapel=state.role==="Guru Mapel"?state.mapel:(siswaAppState.ocrMapel||"Matematika");
  if(!judul){setOcrMsg("Isi judul paket latihannya dulu ya.",true);go("siswaApp");return}
  if(kelasDiampuSiswa().indexOf(kelas)<0){
    setOcrMsg("Kelas "+kelas+" di luar kelas yang Anda ampu.",true);go("siswaApp");return}
  var butir=siswaAppState.ocrButir.filter(function(b){
    return String(b.pertanyaan||"").trim()||
      (b.pilihan||[]).some(function(p){return String(p||"").trim()})});
  if(!butir.length){
    setOcrMsg("Belum ada soal yang bisa disimpan. Baca gambar atau pecah teks soalnya dulu.",true);
    go("siswaApp");return}
  var belum=butir.filter(function(b){return !butirOcrLengkap(b)}).length;
  if(belum&&!confirm(belum+" soal belum lengkap (pertanyaan/pilihan/kunci). Soal yang belum lengkap tidak akan ikut terbit ke Aplikasi Siswa. Tetap simpan paket ini?"))return;
  var paket={id:(typeof soalId==="function"?soalId():"soal-"+Date.now()+"-"+Math.floor(Math.random()*99999)),
    contoh:false,judul:judul,jenis:"Latihan",kelas:kelas,mapel:mapel,
    semester:"Ganjil",tanggal:"",waktu:String(siswaAppState.ocrWaktu||"35 menit"),
    petunjuk:"Berdoalah sebelum mengerjakan. Kerjakan soal yang mudah terlebih dahulu. Periksa kembali jawabanmu sebelum dikumpulkan.",
    tp:[],dibuatOleh:me?me.email:"",diubahPada:nowISO(),
    butir:butir.map(function(b){
      return{id:(typeof soalId==="function"?soalId():"soal-"+Date.now()+"-"+Math.floor(Math.random()*99999)),
        tipe:"Pilihan Ganda",pertanyaan:String(b.pertanyaan||"").trim(),
        pilihan:[0,1,2,3].map(function(j){return String((b.pilihan||[])[j]||"").trim()}),
        kunci:String(b.kunci||"").toUpperCase(),skor:10,tp:"",
        pembahasan:String(b.pembahasan||"").trim()};
    })};
  paketSoal.unshift(paket);
  collectDB();markDirty();
  siswaAppState.ocrButir=[];siswaAppState.ocrTeks="";siswaAppState.ocrJudul="";
  ocrFileSoal=null;
  if(siswaAppState.ocrImgUrl){URL.revokeObjectURL(siswaAppState.ocrImgUrl);siswaAppState.ocrImgUrl=""}
  setOcrMsg("",false);
  setSiswaAppMsg("Paket latihan \""+judul+"\" ("+butir.length+" soal, kelas "+kelas+", "+mapel+") tersimpan di bank soal. Ketuk Terbitkan ke Aplikasi Siswa di kartu ini agar muncul di Aplikasi Siswa kelas "+kelas+".",false,"");
  go("siswaApp");
  toast("Paket latihan tersimpan — terbitkan agar muncul di Aplikasi Siswa");
};
window.__siswaAppTest={hashSiswa:hashSiswa,teksHashSiswa:teksHashSiswa,
  bangunPayloadSiswa:bangunPayloadSiswa,parseTeksSoalGambar:parseTeksSoalGambar,
  gabungkanHasilSiswa:gabungkanHasilSiswa,buatPratinjauHasil:buatPratinjauHasil,
  decodeKodeHasil:decodeKodeHasil,butirPGLengkap:butirPGLengkap,
  idTugasSiswa:idTugasSiswa,teksWaSiswa:teksWaSiswa,
  pastikanSiswaAppDB:pastikanSiswaAppDB,emptyDB:emptyDB,
  applyDB:applyDB,collectDB:collectDB};
window.__waliTest={migrasiNilaiLama:migrasiNilaiLama,snapshotAnak:snapshotAnak,
  validasiSnapshot:validasiSnapshot,prosesImportPertemuan:prosesImportPertemuan,
  pertemuanBerikut:pertemuanBerikut,simpanPertemuan:simpanPertemuan,pastikanDB:pastikanDB,
  setDB:function(d){DB=d},getDB:function(){return DB},buatPaketKirim:buatPaketKirim,gabungPaket:gabungPaket,
  tambahMapelNilai:tambahMapelNilai,ubahNamaMapelNilai:ubahNamaMapelNilai,hapusMapelNilai:hapusMapelNilai,
  mapelNilaiUntuk:mapelNilaiUntuk,semuaMapelNilai:semuaMapelNilai,daftarMapelWali:daftarMapelWali,
  setWaliData:function(d){waliData=d},nilaiAnakPerMapel:nilaiAnakPerMapel};

/* ===== SIMPAN PDF / PRINT LAPORAN =====
   Semua laporan dibuka sebagai jendela print dengan kop SD Bina
   Bangsa 01. Di Chrome HP pilih tujuan "Simpan sebagai PDF" untuk
   menyimpan file PDF, atau pilih printer untuk langsung print. */
function tanggalIndoPdf(d){
  d=d||new Date();
  return d.toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"});
}
function tabelPdf(rows){
  if(!rows||!rows.length)return "<p>Belum ada data.</p>";
  return "<table>"+rows.map(function(r,i){
    return "<tr>"+(r||[]).map(function(c){
      return (i===0?"<th>":"<td>")+esc(c==null?"":c).replace(/\n/g,"<br>")+(i===0?"</th>":"</td>");
    }).join("")+"</tr>";
  }).join("")+"</table>";
}
function htmlPdfLaporan(judul,sections,meta){
  var isi=(sections||[]).map(function(sec){
    return (sec.h?"<h3>"+esc(sec.h)+"</h3>":"")
      +(sec.p||[]).map(function(t){
        return "<p>"+esc(t).replace(/\n/g,"<br>")+"</p>"}).join("")
      +(sec.table?tabelPdf(sec.table):"");
  }).join("");
  return "<!DOCTYPE html><html lang='id'><head><meta charset='utf-8'>"
   +"<meta name='viewport' content='width=device-width,initial-scale=1'>"
   +"<title>"+esc(judul)+" — SD Bina Bangsa 01</title><style>"
   +"@page{size:A4;margin:16mm 14mm 18mm;"
   +"@bottom-center{content:'SD Bina Bangsa 01 — Halaman ' counter(page) ' dari ' counter(pages);"
   +"font-family:Arial,sans-serif;font-size:9pt;color:#5c7263}}"
   +"body{font-family:Arial,Helvetica,sans-serif;color:#17301f;font-size:11pt;line-height:1.45;margin:0}"
   +".kop{text-align:center;border-bottom:3px double #0b5d3b;padding-bottom:10px;margin-bottom:14px}"
   +".kop .logo{display:inline-block;background:#c9971a;color:#fff;font-weight:800;"
   +"border-radius:50%;width:44px;height:44px;line-height:44px;font-size:15pt}"
   +".kop h1{font-size:17pt;color:#073d27;margin:4px 0 0;letter-spacing:.4px}"
   +".kop .motto{font-style:italic;color:#0b5d3b;margin:0}"
   +"h2{font-size:14pt;color:#073d27;text-align:center;margin:6px 0 2px}"
   +".meta{text-align:center;color:#5c7263;font-size:10pt;margin:0 0 14px}"
   +"h3{font-size:12pt;color:#073d27;margin:16px 0 6px;page-break-after:avoid}"
   +"p{margin:4px 0}"
   +"table{border-collapse:collapse;width:100%;margin:6px 0 12px;font-size:10pt}"
   +"th,td{border:1px solid #9db8a4;padding:5px 7px;text-align:left;vertical-align:top;word-break:break-word}"
   +"th{background:#dff0e2;color:#073d27}"
   +"tr{page-break-inside:avoid}thead{display:table-header-group}"
   +".ttd{margin-top:34px;text-align:right;page-break-inside:avoid}"
   +".ttd .ruang{height:64px}"
   +".petunjuk{background:#fff8e1;border:1px solid #d9a400;border-radius:10px;"
   +"padding:10px 14px;margin-bottom:14px;font-size:10.5pt}"
   +"@media print{.petunjuk{display:none}}"
   +"</style></head><body>"
   +"<div class='petunjuk'><b>Cara menyimpan PDF:</b> ketuk tombol "
   +"<b>Simpan PDF / Print</b> di bawah, lalu di Chrome pilih tujuan "
   +"<b>Simpan sebagai PDF</b> untuk menyimpan file, atau pilih printer "
   +"untuk langsung print. Kotak petunjuk ini tidak ikut tercetak."
   +"<div style='margin-top:10px'><button onclick='window.print()' "
   +"style='font-size:15pt;padding:12px 22px;background:#0b5d3b;color:#fff;"
   +"border:none;border-radius:12px;cursor:pointer'>🖨️ Simpan PDF / Print</button></div></div>"
   +"<div class='kop'><div class='logo'>SD</div>"
   +"<h1>SD BINA BANGSA 01</h1><p class='motto'>Excellent &amp; Trustworthy</p></div>"
   +"<h2>"+esc(judul)+"</h2>"
   +"<p class='meta'>"+esc(meta||"")+"</p>"
   +isi
   +"<div class='ttd'><p>"+tanggalIndoPdf()+"</p><p>Guru Kelas / Guru Mata Pelajaran,</p>"
   +"<div class='ruang'></div><p>( "+esc(String(state.nama||"").trim().slice(0,80)||"……………………………………")+" )</p></div>"
   +"</body></html>";
}
function bukaPdfLaporan(judul,sections){
  var meta=scopeText()+" • "+tanggalIndoPdf()
    +(state.email?" • "+state.email:"");
  var html=htmlPdfLaporan(judul,sections,meta);
  var w=window.open("","_blank");
  if(w&&w.document){
    w.document.open();w.document.write(html);w.document.close();
    toast("Laporan PDF dibuka — pilih Simpan sebagai PDF atau printer");
    return;
  }
  /* popup diblokir: unduh file HTML yang bisa dibuka lalu diprint */
  saveBlob(new Blob([html],{type:"text/html"}),
    judul.replace(/[^A-Za-z0-9]+/g,"-")+"-"+stamp()+".html");
  toast("Popup diblokir browser — laporan diunduh, buka file-nya lalu print/simpan PDF");
}
function datasetHasilSiswaPdf(){
  pastikanDB();
  var kelasList=kelasDiampuSiswa();
  var latihanRows=[["No","Nama Siswa","Kelas","NISN","Mata Pelajaran","Latihan","Tanggal","Nilai"]];
  var n=0;
  DB.nilaiPertemuan.filter(function(p){
      return p.jenis==="Latihan Aplikasi Siswa"
        &&(fullAccess()||kelasList.indexOf(p.kelas)>=0);})
   .forEach(function(p){
     Object.keys(p.nilai||{}).forEach(function(nisn){
       var s=siswa.find(function(x){return x.nisn===nisn});
       latihanRows.push([++n,s?s.nama:"",p.kelas,nisn,p.mapel,p.materi||"",
         p.tanggal||"",p.nilai[nisn]]);
     });
   });
  if(n===0)latihanRows.push(["","Belum ada hasil latihan Aplikasi Siswa yang digabungkan","","","","","",""]);
  var tugasRows=[["No","Nama Siswa","Kelas","NISN","Tugas","Dikumpulkan","Jawaban"]];
  var daftar=(DB.tugasPengumpulan||[]).filter(function(t){
    return fullAccess()||kelasList.indexOf(t.kelas)>=0;});
  daftar.forEach(function(t,i){
    tugasRows.push([i+1,t.nama||"",t.kelas||"",t.nisn||"",t.judul||"",
      String(t.dikumpulkanPada||"").slice(0,10),t.jawaban||""]);
  });
  if(!daftar.length)tugasRows.push(["","Belum ada pengumpulan tugas yang digabungkan","","","","",""]);
  return {title:"Hasil Pekerjaan Siswa — Aplikasi Siswa",
    sections:[
      {h:"Nilai latihan Aplikasi Siswa per siswa",table:latihanRows},
      {h:"Pengumpulan tugas siswa",table:tugasRows}]};
}
function datasetAbsenRiwayatPdf(){
  pastikanDB();
  var ket={H:"Hadir",S:"Sakit",I:"Izin",A:"Alpa"};
  var kelasList=kelasDiampuSiswa();
  var rows=[["Tanggal","Nama Siswa","Kelas","NISN","Kehadiran"]];
  (DB.absenRiwayat||[])
   .filter(function(a){return fullAccess()||kelasList.indexOf(a.kelas)>=0;})
   .slice().sort(function(a,b){
     return String(a.tanggal).localeCompare(String(b.tanggal))
       ||String(a.kelas).localeCompare(String(b.kelas));})
   .forEach(function(a){
     var s=siswa.find(function(x){return x.nisn===a.nisn});
     rows.push([a.tanggal||"",s?s.nama:"",a.kelas||"",a.nisn||"",
       ket[a.status]||a.status||""]);
   });
  var dasar=buildDataset("absen");
  var sections=dasar.sections.slice();
  if(rows.length>1)sections.push({h:"Riwayat absensi tercatat",table:rows});
  return {title:"Absen Kelas",sections:sections};
}
window.simpanPdfLaporan=function(key){
  try{
    var d;
    if(key==="hasilSiswa")d=datasetHasilSiswaPdf();
    else if(key==="absen")d=datasetAbsenRiwayatPdf();
    else d=buildDataset(key);
    bukaPdfLaporan(d.title,d.sections);
  }catch(e){toast("Gagal membuat laporan PDF: "+e.message)}
};
/* Tombol Simpan PDF besar di titik tindakan tiap menu laporan.
   Dibungkus di go() agar semua menu yang sudah ada kebagian tanpa
   mengubah satu per satu tampilannya. */
var PDF_MENU={
  dashboard:"dashboard",siswa:"siswa",absen:"absen",jurnal:"jurnal",
  catatan:"catatan",les:"les",nilai:"nilai",remedial:"remedial",
  tugas:"tugas",soal:"soal",agenda:"agenda",ortu:"ortu",cepat:"cepat",
  rekap:"rekap",surat:"surat",inventaris:"inventaris",
  pengumuman:"pengumuman",tujuan:"tujuan",profil:"profil",
  siswaApp:"hasilSiswa"
};
var PDF_LABEL={
  hasilSiswa:"Hasil Pekerjaan Siswa",absen:"Absen Kelas",
  jurnal:"Jurnal Kelas",les:"Jurnal Les Membaca",nilai:"Nilai Siswa",
  rekap:"Rekap per Semester",catatan:"Catatan Siswa",
  remedial:"Daftar Remedial"
};
function sisipkanTombolPdf(view){
  var key=PDF_MENU[view];
  if(view==="unduh")key="__semua__";
  if(!key)return;
  var main=$("main");
  if(!main||document.getElementById("pdfBar"))return;
  var label=PDF_LABEL[key]||"Laporan Ini";
  var bar=document.createElement("div");
  bar.id="pdfBar";bar.className="card";
  bar.style.cssText="display:flex;gap:10px;flex-wrap:wrap;align-items:center";
  if(key==="__semua__"){
    bar.innerHTML="<div style='width:100%'><b style='font-size:1.05rem'>🖨️ Simpan PDF / Print Laporan</b>"
      +"<p class='mut'>Semua laporan di bawah bisa disimpan sebagai PDF siap print. "
      +"Di Chrome pilih <b>Simpan sebagai PDF</b> untuk menyimpan file, atau pilih printer.</p>"
      +"<div style='display:flex;gap:8px;flex-wrap:wrap'>"
      +"<button class='btn' style='padding:12px 16px' onclick=\"simpanPdfLaporan('hasilSiswa')\">PDF Hasil Pekerjaan Siswa</button>"
      +DL_LIST.map(function(it){
          return "<button class='btn ghost' style='padding:12px 16px' "
            +"onclick=\"simpanPdfLaporan('"+it[0]+"')\">PDF "+esc(it[1])+"</button>";}).join("")
      +"</div></div>";
  }else{
    bar.innerHTML="<button class='btn' style='font-size:1.05rem;padding:13px 20px' "
      +"onclick=\"simpanPdfLaporan('"+key+"')\">🖨️ Simpan PDF — "+esc(label)+"</button>"
      +"<span class='mut'>Dibuka siap print; di Chrome pilih <b>Simpan sebagai PDF</b> "
      +"untuk menyimpan file, atau pilih printer.</span>";
  }
  var kepala=main.querySelector(".head, .page-head, h2, h1");
  if(kepala&&kepala.parentNode===main)main.insertBefore(bar,kepala.nextSibling);
  else main.insertBefore(bar,main.firstChild);
}
var goAsliPdf=go;
go=function(v){
  goAsliPdf(v);
  try{sisipkanTombolPdf(v)}catch(e){}
};
window.__pdfTest={htmlPdfLaporan:htmlPdfLaporan,
  datasetHasilSiswaPdf:datasetHasilSiswaPdf,
  datasetAbsenRiwayatPdf:datasetAbsenRiwayatPdf};


/* ---------- Hapus Siswa (siswa pindah) ----------
   Tombol Hapus pada tiap baris Data Siswa, hapus terpilih, dan
   Hapus Semua Data Siswa per kelas / semua kelas (TU & Kepala
   Sekolah). Data terkait siswa yang dihapus ikut dibersihkan:
   nilai per pertemuan, absensi, catatan, pengumpulan tugas/hasil
   Aplikasi Siswa, dan akses wali. Siswa lain, soal, dan tugas
   kelas tidak disentuh. Remedial otomatis mengikuti nilai. */
function kelasBolehHapusSiswa(){
  if(fullAccess())return KELAS.slice();
  if(state.role==="Guru Kelas")return [state.rombel];
  if(state.role==="Guru Mapel")
    return (state.rombelList&&state.rombelList.length?state.rombelList:[state.rombel]).slice();
  return [];
}
function bolehHapusSiswa(s){
  return !!s&&kelasBolehHapusSiswa().indexOf(s.kelas)>=0;
}
function hapusDataSiswa(daftar){
  pastikanDB();
  var target=(daftar||[]).filter(bolehHapusSiswa);
  if(!target.length)return 0;
  var kunci={},nisnSet={},namaKelas={};
  target.forEach(function(s){
    kunci[String(s.nisn)+"|"+s.kelas]=1;
    if(s.nisn)nisnSet[String(s.nisn)]=1;
    namaKelas[s.nama+" ("+s.kelas+")"]=1;
  });
  siswa=siswa.filter(function(s){return !kunci[String(s.nisn)+"|"+s.kelas]});
  DB.nilaiPertemuan=(DB.nilaiPertemuan||[]).map(function(p){
    if(p&&p.nilai){var n={};Object.keys(p.nilai).forEach(function(nisn){
      if(!nisnSet[String(nisn)])n[nisn]=p.nilai[nisn]});p.nilai=n;}
    if(p&&p.aplikasiSiswaPada){var a={};Object.keys(p.aplikasiSiswaPada).forEach(function(nisn){
      if(!nisnSet[String(nisn)])a[nisn]=p.aplikasiSiswaPada[nisn]});p.aplikasiSiswaPada=a;}
    return p;});
  DB.absenRiwayat=(DB.absenRiwayat||[]).filter(function(a){return !nisnSet[String(a.nisn)]});
  DB.waliLinks=(DB.waliLinks||[]).filter(function(l){return !nisnSet[String(l.nisn)]});
  DB.tugasPengumpulan=(DB.tugasPengumpulan||[]).filter(function(t){return !nisnSet[String(t.nisn)]});
  catatan=(catatan||[]).filter(function(c){
    if(namaKelas[c.siswa])return false;
    /* catatan lama hanya memuat nama: hapus hanya bila nama itu
       tidak lagi dimiliki siswa lain yang tersisa */
    return !(target.some(function(s){return s.nama===c.siswa})
      &&!siswa.some(function(s){return s.nama===c.siswa}));
  });
  collectDB();markDirty();
  return target.length;
}
function selesaiHapusSiswa(jumlah,label){
  var simpan=(typeof saveAll==="function")?saveAll(true):Promise.resolve();
  Promise.resolve(simpan).catch(function(){}).then(function(){
    go("siswa");
    toast(jumlah+" siswa dihapus ("+label+"). Terbitkan ulang Aplikasi Siswa dan Portal Wali Murid agar ikut terbaru.");
  });
}
window.hapusSatuSiswa=function(nisn,kelas){
  var s=siswa.filter(function(x){return String(x.nisn)===String(nisn)&&x.kelas===kelas})[0];
  if(!s){toast("Siswa tidak ditemukan, muat ulang halaman Data Siswa.");return}
  if(!bolehHapusSiswa(s)){toast("Anda tidak berhak menghapus siswa kelas "+s.kelas+".");return}
  var pesan="Hapus siswa ini?\n\nNama: "+s.nama+"\nKelas: "+s.kelas+"\nNISN: "+(s.nisn||"-")
    +"\n\nNilai per pertemuan, absensi, catatan, pengumpulan tugas, hasil Aplikasi Siswa, "
    +"dan akses wali siswa ini ikut terhapus. Siswa lain, soal, dan tugas kelas tidak terhapus. "
    +"Tindakan ini tidak bisa dibatalkan.";
  if(!confirm(pesan))return;
  if(!confirm("Yakin? "+s.nama+" (kelas "+s.kelas+", NISN "+(s.nisn||"-")+") akan dihapus permanen."))return;
  selesaiHapusSiswa(hapusDataSiswa([s]),s.nama);
};
window.hapusSiswaTerpilih=function(){
  var boxes=document.querySelectorAll(".pilihHapusSiswa:checked");
  var daftar=[];
  boxes.forEach(function(b){
    var p=b.value.split("|");
    var s=siswa.filter(function(x){return String(x.nisn)===p[0]&&x.kelas===p[1]})[0];
    if(s&&bolehHapusSiswa(s))daftar.push(s);
  });
  if(!daftar.length){toast("Centang dulu siswa yang mau dihapus.");return}
  var nama=daftar.map(function(s){return "- "+s.nama+" (kelas "+s.kelas+", NISN "+(s.nisn||"-")+")"}).join("\n");
  if(!confirm("Hapus "+daftar.length+" siswa terpilih?\n\n"+nama
    +"\n\nSemua data terkait mereka ikut terhapus dan tidak bisa dibatalkan."))return;
  if(!confirm("Yakin menghapus "+daftar.length+" siswa tersebut secara permanen?"))return;
  selesaiHapusSiswa(hapusDataSiswa(daftar),"terpilih");
};
window.hapusSemuaSiswaKelas=function(){
  var sel=$("hapusKelasPilihan");
  var kelas=sel?sel.value:"";
  if(kelasBolehHapusSiswa().indexOf(kelas)<0){toast("Anda tidak berhak menghapus siswa kelas "+kelas+".");return}
  var daftar=siswa.filter(function(s){return s.kelas===kelas});
  if(!daftar.length){toast("Kelas "+kelas+" sudah tidak punya data siswa.");return}
  if(!confirm("Hapus SEMUA "+daftar.length+" data siswa kelas "+kelas+"?\n\n"
    +"Nilai, absensi, catatan, pengumpulan tugas, hasil Aplikasi Siswa, dan akses wali mereka "
    +"ikut terhapus. Soal dan tugas kelas tetap ada. Tindakan ini tidak bisa dibatalkan."))return;
  var ketik=prompt("Untuk memastikan, ketik persis: HAPUS KELAS "+kelas);
  if(ketik!=="HAPUS KELAS "+kelas){toast("Penghapusan dibatalkan, tulisan konfirmasi tidak sama.");return}
  selesaiHapusSiswa(hapusDataSiswa(daftar),"kelas "+kelas);
};
window.hapusSemuaSiswaSekolah=function(){
  if(!fullAccess()){toast("Hanya TU dan Kepala Sekolah yang bisa menghapus semua data siswa satu sekolah.");return}
  var daftar=siswa.slice();
  if(!daftar.length){toast("Sudah tidak ada data siswa.");return}
  if(!confirm("Hapus SEMUA "+daftar.length+" data siswa dari SEMUA kelas (1A-6D)?\n\n"
    +"Nilai, absensi, catatan, pengumpulan tugas, hasil Aplikasi Siswa, dan akses wali semua siswa "
    +"ikut terhapus. Soal dan tugas kelas tetap ada. Tindakan ini tidak bisa dibatalkan."))return;
  var ketik=prompt("Untuk memastikan, ketik persis: HAPUS SEMUA SISWA");
  if(ketik!=="HAPUS SEMUA SISWA"){toast("Penghapusan dibatalkan, tulisan konfirmasi tidak sama.");return}
  selesaiHapusSiswa(hapusDataSiswa(daftar),"semua kelas");
};
function sisipkanHapusSiswa(){
  var main=$("main"),tb=$("tb");
  if(!main||!tb||document.getElementById("hapusSiswaBar"))return;
  var kelasList=kelasBolehHapusSiswa();
  if(!kelasList.length)return;
  var bar=document.createElement("div");
  bar.id="hapusSiswaBar";bar.className="card";
  bar.style.cssText="margin-bottom:14px;border:1px solid #e5b4b4";
  bar.innerHTML="<h3>🗑️ Hapus Siswa</h3>"
    +"<p class='mut'>Untuk siswa yang pindah: ketuk <b>Hapus</b> pada baris siswa, atau centang beberapa siswa lalu <b>Hapus Terpilih</b>. "
    +"Data terkait siswa yang dihapus (nilai, absensi, catatan, pengumpulan tugas, hasil Aplikasi Siswa, akses wali) ikut terhapus; siswa lain, soal, dan tugas kelas tidak terhapus.</p>"
    +"<div style='display:flex;gap:8px;flex-wrap:wrap;align-items:center'>"
    +"<button class='btn' style='background:#b3261e;padding:12px 16px' onclick='hapusSiswaTerpilih()'>🗑️ Hapus Terpilih</button>"
    +"<label class='f' style='margin:0'>Kelas <select id='hapusKelasPilihan'>"
    +kelasList.map(function(k){return "<option"+(k===state.rombel?" selected":"")+">"+k+"</option>"}).join("")
    +"</select></label>"
    +"<button class='btn ghost' style='color:#b3261e;border-color:#b3261e;padding:12px 16px' onclick='hapusSemuaSiswaKelas()'>Hapus Semua Data Siswa Kelas Ini</button>"
    +(fullAccess()
      ?"<button class='btn ghost' style='color:#b3261e;border-color:#b3261e;padding:12px 16px' onclick='hapusSemuaSiswaSekolah()'>Hapus Semua Data Siswa Semua Kelas</button>"
      :"")
    +"</div>";
  var tabelCard=tb.closest(".card");
  if(tabelCard&&tabelCard.parentNode===main)main.insertBefore(bar,tabelCard);
  else main.appendChild(bar);
  function pasangTombolBaris(){
    var head=main.querySelector("table thead tr");
    if(head&&!head.querySelector(".thHapusSiswa")){
      var th=document.createElement("th");th.className="thHapusSiswa";th.textContent="Hapus";
      head.appendChild(th);
    }
    tb.querySelectorAll("tr").forEach(function(tr){
      if(tr.dataset.hapusSiap)return;
      var sel=tr.querySelectorAll("td");
      if(sel.length<3)return;
      var nama=sel[0].textContent.trim(),kelas=sel[1].textContent.trim(),nisn=sel[2].textContent.trim();
      var s=siswa.filter(function(x){return x.nama===nama&&x.kelas===kelas&&String(x.nisn)===nisn})[0];
      tr.dataset.hapusSiap="1";
      var td=document.createElement("td");
      if(s&&bolehHapusSiswa(s)){
        td.innerHTML="<label style='display:inline-flex;gap:6px;align-items:center;margin-right:8px'>"
          +"<input type='checkbox' class='pilihHapusSiswa' value='"+esc(String(s.nisn))+"|"+esc(s.kelas)+"'> Pilih</label>"
          +"<button class='btn small' style='background:#b3261e;color:#fff' "
          +"onclick=\"hapusSatuSiswa('"+esc(String(s.nisn)).replace(/'/g,"\\'")+"','"+esc(s.kelas)+"')\">🗑️ Hapus</button>";
      }else{
        td.innerHTML="<span class='mut'>—</span>";
      }
      tr.appendChild(td);
    });
  }
  pasangTombolBaris();
  if(window.MutationObserver){
    var obs=new MutationObserver(function(){pasangTombolBaris()});
    obs.observe(tb,{childList:true});
  }
}
var goAsliHapus=go;
go=function(v){
  goAsliHapus(v);
  if(v==="siswa"){try{sisipkanHapusSiswa()}catch(e){}}
  if((v==="siswaApp"||v==="nilai")&&mode==="drive"&&state.role!=="Wali Murid")
    setTimeout(function(){if(window.ambilHasilOtomatis)ambilHasilOtomatis(false)},50);
};
window.__hapusSiswaTest={hapusDataSiswa:hapusDataSiswa,
  kelasBolehHapusSiswa:kelasBolehHapusSiswa,bolehHapusSiswa:bolehHapusSiswa};

/* ---------- inisialisasi tampilan login ---------- */
function init(){
  var warn=$("configWarn");
  if(!CONFIGURED&&warn)warn.style.display="block";
  var gb=$("googleBtn");if(gb)gb.onclick=startGoogle;
  var lb=$("localBtn");if(lb)lb.onclick=startLocal;
  var sb=$("submitRoleBtn");if(sb)sb.onclick=submitRole;
  var lo=$("logoutBtn");if(lo)lo.onclick=logoutApp;
  var rc=$("rombelChecks");
  if(rc)rc.innerHTML=KELAS.map(function(k){return '<label style="display:inline-flex;gap:4px;align-items:center;margin:3px 8px 3px 0"><input type="checkbox" class="rombelCheck" value="'+k+'"> '+k+"</label>"}).join("");
  document.querySelectorAll(".role").forEach(function(b){
    b.addEventListener("click",function(){
      var wrap=$("rombelChecksWrap");if(wrap)wrap.style.display=state.role==="Guru Mapel"?"block":"none";
      var rw=$("rombelWrap");if(rw)rw.style.display=state.role==="Guru Kelas"?"":"none";
      var mw=$("mapelWrap");if(mw)mw.style.display=state.role==="Guru Mapel"?"":"none";
    })});
  /* tombol instal PWA */
  var deferred=null;
  window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();deferred=e;
    var b=$("installBtn");if(b)b.style.display="inline-block"});
  var ib=$("installBtn");
  if(ib)ib.onclick=function(){if(deferred){deferred.prompt();deferred=null;ib.style.display="none"}
    else toast("Di Chrome HP: menu ⋮ → Instal aplikasi / Tambahkan ke layar utama")};
  if("serviceWorker" in navigator&&location.protocol.indexOf("http")===0){
    var adaPengendali=!!navigator.serviceWorker.controller,menyegarkan=false;
    navigator.serviceWorker.addEventListener("controllerchange",function(){
      /* Service worker baru mengambil alih: muat ulang sekali agar berkas
         aplikasi terbaru (mis. tombol fitur baru) langsung tampil. */
      if(adaPengendali&&!menyegarkan){menyegarkan=true;location.reload()}});
    navigator.serviceWorker.register("sw.js",{updateViaCache:"none"})
      .then(function(reg){return reg.update()}).catch(function(){})}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
