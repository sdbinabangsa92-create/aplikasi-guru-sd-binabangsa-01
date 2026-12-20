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
var SAMPLE={siswa:siswa,jurnal:jurnal,catatan:catatan,agenda:agenda,tugas:tugas,inventaris:inventaris,pengumuman:pengumuman,paketSoal:paketSoal,cepat:cepat.slice()};

function $(id){return document.getElementById(id)}
function nowISO(){return new Date().toISOString()}
function fmtTime(iso){if(!iso)return"belum pernah";try{return new Date(iso).toLocaleString("id-ID",{dateStyle:"medium",timeStyle:"short"})}catch(e){return iso}}
function setStatus(t){var e=$("syncStatus");if(e)e.textContent=t;var e2=$("driveStatusText");if(e2)e2.textContent=t}
function emptyDB(){return{version:1,updatedAt:nowISO(),updatedBy:"",kkm:75,users:[],siswa:[],jurnal:[],catatan:[],agenda:[],tugas:[],inventaris:[],pengumuman:[],paketSoal:[],cepatPribadi:{},nilaiPertemuan:[],waliLinks:[],absenRiwayat:[],mapelTambahan:[],contoh:false,dataBersih:2}}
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
  siswa=DB.siswa||[];jurnal=DB.jurnal||[];catatan=DB.catatan||[];agenda=DB.agenda||[];
  tugas=DB.tugas||[];inventaris=DB.inventaris||[];pengumuman=DB.pengumuman||[];paketSoal=DB.paketSoal||[];
  state.kkm=DB.kkm||75;
  cepat=(DB.cepatPribadi&&me&&DB.cepatPribadi[me.email])||[];
  if(_dibuangContoh&&me)setTimeout(function(){markDirty()},600);
}
function collectDB(){
  DB.nilaiPertemuan=DB.nilaiPertemuan||[];DB.waliLinks=DB.waliLinks||[];DB.absenRiwayat=DB.absenRiwayat||[];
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
function markDirty(){dirty=true;setStatus(mode==="drive"?"Perubahan belum tersimpan ke Drive…":"Mode lokal — tersimpan di perangkat ini");
  clearTimeout(saveTimer);saveTimer=setTimeout(function(){saveAll(false)},2500)}
function saveAll(manual){
  if(!DB||!me||state.role==="Wali Murid")return Promise.resolve();
  collectDB();
  if(mode!=="drive"){saveLocal();dirty=false;lastSavedAt=nowISO();setStatus("Mode lokal — tersimpan di perangkat ini "+fmtTime(lastSavedAt));return Promise.resolve()}
  if(saving)return Promise.resolve();saving=true;setStatus("Menyimpan ke Google Drive…");
  var pre=driveFileId?fileMeta(driveFileId):Promise.resolve(null);
  return pre.then(function(meta){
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
      driveFileId=res.id||driveFileId;lastModified=res.modifiedTime||nowISO();lastSavedAt=nowISO();dirty=false;saving=false;
      setStatus("Tersimpan di Google Drive • "+fmtTime(lastSavedAt));
      if(manual)toast("Data tersimpan ke Google Drive");
      return backupPribadi();
    });
  }).catch(function(err){saving=false;setStatus("Gagal simpan ke Drive — cadangan lokal disimpan");
    saveLocal();toast("Gagal menyimpan ke Drive: "+err.message);throw err});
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
  state.mapel=u.mapel||state.mapel;me.status=u.status;me.record=u;
  var ul=$("userLine");if(ul)ul.textContent=me.email+" • "+state.role+(fullAccess()?" • akses semua":state.role==="Guru Mapel"?" • "+state.mapel+" ("+state.rombelList.join(", ")+")":" • kelas "+state.rombel);
}
function enterApp(){
  if(typeof migrasiNilaiLama==="function"){migrasiNilaiLama();sinkronRataRata()}
  $("login").style.display="none";$("app").style.display="block";
  refreshMeFromDB();buildNav();go("dashboard");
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
         return findFile(DATA_NAME,"application/json");
       })
       .then(function(f){
         if(waliMode)return;
         if(!f&&CFG.SHARED_FILE_ID){
           /* akses otomatis tanpa persetujuan: file bersama sekolah dibuka
              lewat link (siapa saja yang punya link bisa mengubah), ID-nya
              terpasang di config, guru langsung terhubung begitu login */
           driveFileId=CFG.SHARED_FILE_ID;
           return Promise.all([downloadJson(driveFileId),fileMeta(driveFileId)])
             .then(function(r){DB=Object.assign(emptyDB(),r[0]);lastModified=r[1].modifiedTime;applyDB();afterLogin()})
             .catch(function(){driveFileId=null;DB=sampleDB();applyDB();
               $("googleBox").style.display="none";$("noFileBox").style.display="block";
               $("noFileEmail").textContent=me.email;siapkanFormPermintaan();});
         }
         if(f){driveFileId=f.id;lastModified=f.modifiedTime;
           return downloadJson(f.id).then(function(data){DB=Object.assign(emptyDB(),data);applyDB();afterLogin()})}
         /* file bersama belum terlihat: bisa jadi Kepala Sekolah pertama, atau belum dibagikan */
         DB=sampleDB();applyDB();
         $("googleBox").style.display="none";$("noFileBox").style.display="block";
         $("noFileEmail").textContent=me.email;siapkanFormPermintaan();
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
  $("main").innerHTML=head("Profil Guru","Data akun yang sedang masuk.")
   +'<div class="card"><table><tbody>'
   +"<tr><th>Email</th><td>"+esc(state.email||me.email)+"</td></tr>"
   +"<tr><th>Peran</th><td>"+esc(state.role)+"</td></tr>"
   +(fullAccess()?"<tr><th>Akses</th><td>Semua kelas dan semua menu</td></tr>":"<tr><th>Kelas</th><td>"+esc(myList.join(", "))+"</td></tr>")
   +(state.role==="Guru Mapel"?"<tr><th>Mata pelajaran</th><td>"+esc(state.mapel)+"</td></tr>":"")
   +"<tr><th>Sekolah</th><td>SD Bina Bangsa 01 — Yayasan Wilmar Bina Bangsa</td></tr>"
   +'</tbody></table></div>'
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
    catatan:catatan.filter(function(c){return String(c.siswa).indexOf(nama)===0}),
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
  $("main").innerHTML=head("Akses Wali Murid","Satu akun wali murid hanya untuk satu anak. Wali masuk dengan email pribadi + NISN anak + kode penghubung dari guru, dan hanya melihat data anaknya sendiri.")
   +'<div class="card"><h3>Cara menghubungkan wali</h3><ol style="margin:6px 0 0;padding-left:20px;line-height:1.7">'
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
  state.nilaiMsg="Nilai "+mapel+" kelas "+kelas+" pertemuan "+pert+" tersimpan ("+jml+" siswa). Terbitkan ulang file wali di menu Akses Wali Murid agar orang tua melihatnya.";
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


window.__waliTest={migrasiNilaiLama:migrasiNilaiLama,snapshotAnak:snapshotAnak,
  validasiSnapshot:validasiSnapshot,prosesImportPertemuan:prosesImportPertemuan,
  pertemuanBerikut:pertemuanBerikut,simpanPertemuan:simpanPertemuan,pastikanDB:pastikanDB,
  setDB:function(d){DB=d},getDB:function(){return DB},buatPaketKirim:buatPaketKirim,gabungPaket:gabungPaket,
  tambahMapelNilai:tambahMapelNilai,ubahNamaMapelNilai:ubahNamaMapelNilai,hapusMapelNilai:hapusMapelNilai,
  mapelNilaiUntuk:mapelNilaiUntuk,semuaMapelNilai:semuaMapelNilai,daftarMapelWali:daftarMapelWali,
  setWaliData:function(d){waliData=d},nilaiAnakPerMapel:nilaiAnakPerMapel};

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
    })});
  /* tombol instal PWA */
  var deferred=null;
  window.addEventListener("beforeinstallprompt",function(e){e.preventDefault();deferred=e;
    var b=$("installBtn");if(b)b.style.display="inline-block"});
  var ib=$("installBtn");
  if(ib)ib.onclick=function(){if(deferred){deferred.prompt();deferred=null;ib.style.display="none"}
    else toast("Di Chrome HP: menu ⋮ → Instal aplikasi / Tambahkan ke layar utama")};
  if("serviceWorker" in navigator&&location.protocol.indexOf("http")===0){
    navigator.serviceWorker.register("sw.js").catch(function(){})}
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
