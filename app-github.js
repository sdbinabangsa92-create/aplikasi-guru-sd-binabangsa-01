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
function emptyDB(){return{version:1,updatedAt:nowISO(),updatedBy:"",kkm:75,users:[],siswa:[],jurnal:[],catatan:[],agenda:[],tugas:[],inventaris:[],pengumuman:[],paketSoal:[],cepatPribadi:{},contoh:false}}
function sampleDB(){var d=emptyDB();d.siswa=JSON.parse(JSON.stringify(SAMPLE.siswa));d.jurnal=SAMPLE.jurnal;d.catatan=SAMPLE.catatan;d.agenda=SAMPLE.agenda;d.tugas=SAMPLE.tugas;d.inventaris=SAMPLE.inventaris;d.pengumuman=SAMPLE.pengumuman;d.paketSoal=JSON.parse(JSON.stringify(SAMPLE.paketSoal));d.contoh=true;return d}
function applyDB(){
  siswa=DB.siswa||[];jurnal=DB.jurnal||[];catatan=DB.catatan||[];agenda=DB.agenda||[];
  tugas=DB.tugas||[];inventaris=DB.inventaris||[];pengumuman=DB.pengumuman||[];paketSoal=DB.paketSoal||[];
  state.kkm=DB.kkm||75;
  cepat=(DB.cepatPribadi&&me&&DB.cepatPribadi[me.email])||[];
}
function collectDB(){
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
  if(!DB||!me)return Promise.resolve();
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
document.addEventListener("click",function(){if(me&&DB)setTimeout(markDirty,350)},true);
document.addEventListener("change",function(){if(me&&DB)setTimeout(markDirty,350)},true);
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
  if(u.status!=="aktif"){showWaiting();return}
  enterApp();
}
window.submitRole=function(){
  var role=state.role;
  var rombelList=[];
  if(role==="Guru Kelas")rombelList=[$("rombel").value];
  if(role==="Guru Mapel"){rombelList=Array.prototype.slice.call(document.querySelectorAll(".rombelCheck:checked")).map(function(c){return c.value});
    if(!rombelList.length)rombelList=[$("rombel").value]}
  var status="aktif";
  if((role==="TU"||role==="Kepala Sekolah")&&hasKepsekAktif())status="menunggu";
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
         me={email:info.email,name:info.name||"",picture:info.picture||""};
         return findFile(DATA_NAME,"application/json");
       })
       .then(function(f){
         if(f){driveFileId=f.id;lastModified=f.modifiedTime;
           return downloadJson(f.id).then(function(data){DB=Object.assign(emptyDB(),data);applyDB();afterLogin()})}
         /* file bersama belum terlihat: bisa jadi Kepala Sekolah pertama, atau belum dibagikan */
         DB=sampleDB();applyDB();
         $("googleBox").style.display="none";$("noFileBox").style.display="block";
         $("noFileEmail").textContent=me.email;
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
window.startLocal=function(){
  var e=($("email").value||"").trim();
  if(e.indexOf("@")<1){toast("Tulis email pribadi yang benar untuk mode lokal");return}
  mode="local";me={email:e,name:""};
  DB=loadLocal()||sampleDB();applyDB();afterLogin();
};
window.logoutApp=function(){
  if(dirty)saveAll(false).catch(function(){});
  if(token&&window.google&&google.accounts)google.accounts.oauth2.revoke(token,function(){});
  token=null;me=null;DB=null;driveFileId=null;backupFileId=null;
  $("app").style.display="none";$("login").style.display="grid";
  $("googleBox").style.display="block";$("roleBox").style.display="none";
  $("waitingBox").style.display="none";$("noFileBox").style.display="none";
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
   :'<div class="card"><h3>File Data Bersama</h3><p class="mut">File data bersama dibagikan oleh Kepala Sekolah/TU ke email Anda.</p></div>';
  $("main").innerHTML=head("Data & Google Drive","Status penyimpanan dan cadangan data sekolah.")
   +'<div class="card"><h3>Status</h3><p id="driveStatusText">'+esc($("syncStatus")?$("syncStatus").textContent:"")+'</p>'
   +'<p class="mut">Mode: <b>'+(mode==="drive"?"Google Drive (data bersama)":"Lokal (perangkat ini saja)")+'</b>'
   +'<br>Terakhir tersimpan: '+fmtTime(lastSavedAt)+'<br>File bersama: '+DATA_NAME+(driveFileId?" (terhubung)":" (belum terhubung)")
   +(DB&&DB.contoh?'<br><b>Data saat ini masih data contoh.</b>':"")+'</p>'
   +'<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn small" onclick="saveAll(true)">Simpan Sekarang</button>'
   +'<button class="btn ghost" onclick="reloadFromDrive()">Muat Ulang dari Drive</button>'
   +'<button class="btn ghost" onclick="downloadBackupJson()">Unduh Cadangan JSON</button></div></div>'
   +shareBox
   +(fullAccess()?'<div class="card"><h3>Kosongkan Data Contoh</h3><p class="mut">Menghapus siswa dan catatan contoh, menyisakan akun pengguna dan pengaturan. Lakukan sebelum mengisi data asli.</p><button class="btn ghost" onclick="clearSample()">Kosongkan Data Contoh</button></div>':"");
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
  if(!confirm("Kosongkan semua data contoh? Akun pengguna tetap disimpan."))return;
  siswa=[];jurnal=[];catatan=[];tugas=[];inventaris=[];paketSoal=[];DB.contoh=false;collectDB();markDirty();go("drive");toast("Data contoh dikosongkan")};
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
  $("main").innerHTML=head("Akun Pengguna","Setujui TU/Kepala Sekolah yang menunggu dan kelola status pengguna.")
   +'<div class="card"><table><thead><tr><th>Pengguna</th><th>Jenis Data</th><th>Status</th><th>Aksi</th></tr></thead><tbody>'
   +(rows||'<tr><td colspan="4">Belum ada pengguna.</td></tr>')+"</tbody></table>"
   +'<p class="mut">Guru Kelas dan Guru Mapel langsung aktif setelah memilih jenis datanya. TU dan Kepala Sekolah berikutnya menunggu persetujuan di sini.</p></div>';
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
   +'<p class="mut" style="margin-top:10px">Catatan: berubah menjadi TU/Kepala Sekolah saat Kepala Sekolah aktif sudah ada akan menunggu persetujuan Kepala Sekolah, sama seperti pendaftaran baru.</p></div>';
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
  if((role==="TU"||role==="Kepala Sekolah")&&kepsekLain&&!(u.role==="Kepala Sekolah"&&u.status==="aktif"))status="menunggu";
  u.role=role;u.rombel=rombelList[0]||"";u.rombelList=rombelList;
  u.mapel=role==="Guru Mapel"?$("ubahMapel").value:"";u.status=status;u.diubahPada=nowISO();
  me.record=u;me.status=status;collectDB();
  var done=function(){refreshMeFromDB();buildNav();
    if(status!=="aktif"){$("app").style.display="none";$("login").style.display="grid";showWaiting();
      toast("Peran diubah, menunggu persetujuan Kepala Sekolah")}
    else{go("profil");toast("Peran/kelas berhasil diubah menjadi "+role+(rombelList.length?" • "+rombelList.join(", "):""))}};
  if(mode==="drive"){saveAll(true).then(done).catch(done)}else{saveLocal();done()}
};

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
