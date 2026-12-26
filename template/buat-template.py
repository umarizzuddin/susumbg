#!/usr/bin/env python3
"""
Bikin 2 file dari index.html Susu Rakyat (yang di root repo, TIDAK diubah):

  template/index.html  -> aplikasi klien: wajib login, notif Telegram/WA, isian klien di 1 blok
  demo/index.html      -> versi demo buat calon klien: data palsu, tanpa Firebase, ga nyentuh data asli

Kalau index.html Susu Rakyat di-update, cukup jalankan lagi:
    python3 template/buat-template.py
Kalau ada tambalan yang gagal (teks aslinya berubah), script berhenti dan nyebutin tambalan mana.
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
asli = (ROOT / "index.html").read_text(encoding="utf-8")


def ganti(src, lama, baru, nama, jumlah=1):
    n = src.count(lama)
    if n != jumlah:
        sys.exit(f"Tambalan '{nama}' gagal: teks asli ketemu {n}x (harusnya {jumlah}x). Cek perubahan di index.html.")
    return src.replace(lama, baru)


# ---------------------------------------------------------------------------
# Blok isian per klien (yang diubah izzu tiap bikin aplikasi baru)
# ---------------------------------------------------------------------------
BLOK_KLIEN = r'''/* ==========================================================================
   =========== ISIAN PER KLIEN (cuma bagian ini yang diubah) ================
   Lihat template/CHECKLIST-KLIEN-BARU.md
   ========================================================================== */
const KLIEN={
  nama:"Nama Usaha",            /* nama di header & laporan */
  warna:"#16a34a",              /* warna utama (hex) */
  warna2:"#2563eb",             /* warna kedua */
  logo:"",                      /* kosong = huruf pertama nama. Bisa isi data:image/png;base64,... */
  demo:false,                   /* true = mode demo (data palsu, tanpa Firebase) */
  /* Firebase Console -> Project settings -> Your apps -> Web app -> Config */
  firebase:{apiKey:"ISI_API_KEY",authDomain:"ISI_PROJECT.firebaseapp.com",projectId:"ISI_PROJECT",
    storageBucket:"ISI_PROJECT.firebasestorage.app",messagingSenderId:"ISI",appId:"ISI"}
};
'''


def bersama(src, demo):
    """Tambalan yang dipakai template DAN demo."""
    # 1) Blok KLIEN di awal script utama
    src = ganti(src, "<script>\n/* ==========================================================================\n   ============== UBAH DI SINI",
                "<script>\n" + BLOK_KLIEN + "/* ==========================================================================\n   ============== UBAH DI SINI",
                "blok KLIEN")
    # 2) Nama, warna, logo dari KLIEN
    src = ganti(src, 'const NAMA_TOKO="Susu Rakyat";', "const NAMA_TOKO=KLIEN.nama;", "nama toko")
    src = ganti(src, 'const HIJAU="#16a34a", BIRU="#2563eb";', "const HIJAU=KLIEN.warna, BIRU=KLIEN.warna2;", "warna")
    src = ganti(src, 'toko:"Susu Rakyat"}', 'toko:KLIEN.nama}', "toko c1")
    src = ganti(src, 'toko:"Susu Rakyat C2"}', 'toko:KLIEN.nama+" C2"}', "toko c2")
    src = ganti(src, 'toko:"Susu Rakyat C3"}', 'toko:KLIEN.nama+" C3"}', "toko c3")
    src = ganti(src, '("Susu Rakyat "+kd.toUpperCase())', '(KLIEN.nama+" "+kd.toUpperCase())', "toko extra")
    src = ganti(src, 'localStorage.getItem("konfig_Susu Rakyat")', 'localStorage.getItem("konfig_"+KLIEN.nama)', "kunci konfig")
    src = ganti(src, '<b id="judul">Susu Rakyat</b>', '<b id="judul"></b>', "judul header")
    src = ganti(src, "<title>Susu Rakyat</title>", "<title>Aplikasi Kasir</title>", "title")
    src = ganti(src, 'document.getElementById("lg").textContent=NAMA_TOKO[0]||"S";',
                'document.getElementById("lg").textContent=NAMA_TOKO[0]||"S";\n'
                'if(KLIEN.logo)document.getElementById("lg").innerHTML=`<img src="${KLIEN.logo}" style="width:100%;height:100%;object-fit:cover;border-radius:10px">`;',
                "logo")
    # 3) Foto absen yang sudah dihapus otomatis (lebih dari 30 hari) -> tampil placeholder, bukan gambar rusak
    src = ganti(src, '<img src="${a.foto}" onclick="lihatFotoAbsen(\'${a.id}\')" style="width:54px;height:54px;border-radius:12px;object-fit:cover;flex-shrink:0;cursor:pointer">',
                '${a.foto?`<img src="${a.foto}" onclick="lihatFotoAbsen(\'${a.id}\')" style="width:54px;height:54px;border-radius:12px;object-fit:cover;flex-shrink:0;cursor:pointer">`:`<div title="Foto sudah dihapus otomatis" style="width:54px;height:54px;border-radius:12px;background:#f1f5f9;display:grid;place-items:center;font-size:20px;flex-shrink:0">\\u{1F4F7}</div>`}',
                "placeholder foto kartu")
    src = ganti(src, '<img src="${a.foto}" style="width:100%;border-radius:14px">',
                '${a.foto?`<img src="${a.foto}" style="width:100%;border-radius:14px">`:`<div class="kosong">Foto absen lebih dari 30 hari sudah dihapus otomatis biar hemat penyimpanan.</div>`}',
                "placeholder foto besar")
    # 4) Teks notif: Telegram / WA
    src = ganti(src, "Alert WA belum aktif. Isi di ⚙️ Pengaturan → Alert WA Owner", "Notif owner belum aktif. Isi di ⚙️ Pengaturan → Notif Owner", "teks notif belum aktif")
    src = ganti(src, "\\u{1F6A8} Alert WA Owner (anti-curang)</b>", "\\u{1F6A8} Notif Owner (anti-curang)</b>", "judul pengaturan notif")
    src = ganti(src, "Notif otomatis ke WA kalau", "Notif otomatis ke Telegram (gratis) / WA kalau", "deskripsi notif")
    src = ganti(src, "<span>URL relay Apps Script (Fonnte)</span>", "<span>URL relay Apps Script (Telegram / WA)</span>", "label relay")
    src = ganti(src, "<span>ID grup WA manajemen (dari Apps Script → lihatGrup)</span>", "<span>ID grup WA (cuma kalau pakai Fonnte, opsional)</span>", "label grup")
    src = ganti(src, "<span>No. WA owner (opsional, ikut dikirimi juga)</span>", "<span>No. WA owner (cuma kalau pakai Fonnte, opsional)</span>", "label wa")
    src = ganti(src, "Tes terkirim. Cek WA dalam 1–2 menit.\\nKalau ga masuk: cek nomor & API key CallMeBot.",
                "Tes terkirim. Cek Telegram / WA dalam 1–2 menit.\\nKalau ga masuk: cek URL relay & setting bot di Apps Script.", "teks tes")
    return src


# ---------------------------------------------------------------------------
# TEMPLATE KLIEN: wajib login + relay pakai token
# ---------------------------------------------------------------------------
def template(src):
    src = bersama(src, demo=False)
    src = ganti(src, '<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>',
                '<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>\n'
                '<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js"></script>',
                "script auth")
    # Menu contoh ringan (menu asli Susu Rakyat + fotonya ga ikut ke klien). Ganti menu klien di sini atau lewat app.
    src = re.sub(r'^const PRODUK_AWAL=\[.*\];$', MENU_CONTOH, src, count=1, flags=re.M)
    if "MENU KLIEN" not in src:
        sys.exit("Tambalan 'PRODUK_AWAL' gagal.")
    src = ganti(src, 'const DATA_VERSI="v2-menu-asli";', 'const DATA_VERSI="klien-v1";', "DATA_VERSI")
    # Config Firebase dari KLIEN
    src = re.sub(r'const firebaseConfig=\{apiKey:"[^"]*",[^}]*\};', "const firebaseConfig=KLIEN.firebase;", src, count=1)
    if "const firebaseConfig=KLIEN.firebase;" not in src:
        sys.exit("Tambalan 'firebaseConfig' gagal.")
    src = ganti(src, "  firebase.initializeApp(firebaseConfig);\n  db=firebase.firestore();",
                "  if(KLIEN.demo)throw new Error(\"mode demo\");\n  firebase.initializeApp(firebaseConfig);\n  db=firebase.firestore();",
                "init firebase")
    # Relay: kirim token login, biar URL relay ga bisa dipakai orang luar buat spam
    src = ganti(src,
                'fetch(a.relay,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({pesan})}).catch(e=>console.warn("relay WA",e));',
                'tokenLogin().then(token=>fetch(a.relay,{method:"POST",mode:"no-cors",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({pesan,token})})).catch(e=>console.warn("relay WA",e));',
                "relay token")
    # Cabang bawaan cuma 1 (c1). Cabang lain ditambah owner lewat app (Kelola Cabang) -> otomatis ikut dipantau Apps Script.
    # Dulu c1-c3 ditulis mati: klien 1 outlet dapat alert "belum absen" palsu untuk cabang hantu tiap hari.
    src, n = re.subn(r'const CABANG_DASAR=\{.*?\n\};',
                     'const CABANG_DASAR={\n  c1:{nama:"Cabang 1 (Pusat)", toko:KLIEN.nama}\n};', src, count=1, flags=re.S)
    if n != 1:
        sys.exit("Tambalan 'CABANG_DASAR' gagal.")
    # Peran owner/kasir: yang cuma boleh owner langsung dikasih tahu di layar (rules juga nolak dari server)
    for fn in ["function simpanForm(id){", "function hapusProduk(id){", "function ubahModalUkuranProduk(id,ukuranNama,v){",
               "function hapusKeluar(id){", "function hapusAbsen(id){", "function bukaPengaturanOwner(){"]:
        src = ganti(src, fn, fn + "if(!bolehOwner())return;", "guard owner " + fn)
    src = ganti(src, "function simpanKonfig(){", "function simpanKonfig(){if(!bolehOwner(true))return;", "guard simpanKonfig")
    # Kalau HP ini sempat login kasir duluan, menu lokal ikut kosong (sinkron dari cloud kosong).
    # Owner yang login pertama kali tetap dapat menu awal dari PRODUK_AWAL untuk diunggah.
    src = ganti(src, '    const snap=await ref("produk").limit(1).get();\n',
                '    const snap=await ref("produk").limit(1).get();\n'
                '    if(snap.empty&&PERAN==="owner"&&!produk.length){produk=PRODUK_AWAL.map(p=>({id:uid(),aktif:true,...p}));simpanProduk();}\n',
                "menu awal owner")
    # Aplikasi klien baru ga punya data lama: unggah awal cukup menu + pengaturan.
    # (Transaksi selalu langsung masuk cloud; mengunggah ulang transaksi lama ditolak rules karena dianggap "ubah transaksi".)
    src = ganti(src, 'const semua=[...produk.map(x=>["produk",x]),...transaksi.map(x=>["transaksi",x]),...pengeluaran.map(x=>["pengeluaran",x])];',
                'const semua=[...produk.map(x=>["produk",x])];', "unggah awal cuma menu")
    # Project klien baru (cloud masih kosong): menu awal cuma bisa diunggah akun owner
    src = ganti(src, "    if(snap.empty&&produk.length){\n",
                "    if(snap.empty&&produk.length&&PERAN!==\"owner\"){\n"
                "      alert(\"Menu belum disiapkan di cloud. Login sekali pakai akun OWNER dulu, baru HP kasir bisa dipakai.\");mulaiSync();\n"
                "    }else if(snap.empty&&produk.length){\n", "migrasi cuma owner")
    # HP kasir tanpa PIN tetap lihat menu Pengaturan (biar tombol keluar akun kelihatan)
    src = ganti(src, "  if(!KONFIG.pin){bukaPengaturanOwner();return;}", "  if(!KONFIG.pin&&PERAN===\"owner\"){bukaPengaturanOwner();return;}", "menu pengaturan kasir")
    src = tambal_pin_dan_absen(src)
    # Tombol keluar akun di menu Pengaturan
    src = ganti(src, 'onclick="bersihkanMemoriHP()">\\u{1F9F9} Bersihkan memori HP</button>\n    <button class="btn btn-g" style="margin-top:8px" onclick="tutupModal()">Tutup</button></div>`);\n}\nfunction bukaPengaturanOwner(){',
                'onclick="bersihkanMemoriHP()">\\u{1F9F9} Bersihkan memori HP</button>\n    <button class="btn btn-g" style="margin-top:8px" onclick="tutupModal();keluarAkun()">\\u{1F6AA} Keluar akun (${esc(emailLogin())} \\u00B7 ${PERAN})</button>\n    <button class="btn btn-g" style="margin-top:8px" onclick="tutupModal()">Tutup</button></div>`);\n}\nfunction bukaPengaturanOwner(){',
                "tombol keluar akun")
    # Startup: sync baru jalan setelah login
    src = ganti(src, "gambarLabelCabang();\nrender();\ncekMigrasi();\n",
                "gambarLabelCabang();\nrender();\nmulaiSetelahLogin(cekMigrasi);\n", "startup")
    src = ganti(src, "</script>\n</body>", LOGIN_JS + "</script>\n</body>", "kode login")
    return src


MENU_CONTOH = """/* MENU KLIEN: ganti dari formulir data klien. foto boleh kosong (pakai ikon emoji). */
const PRODUK_AWAL=[
  {"nama":"Menu 1","kategori":"Minuman","harga":10000,"modal":5000,"stok":100,"minStok":20,"ikon":"\U0001F964","foto":null},
  {"nama":"Menu 2","kategori":"Minuman","harga":12000,"modal":6000,"stok":100,"minStok":20,"ikon":"\U0001F9CB","foto":null},
  {"nama":"Menu 3","kategori":"Makanan","harga":15000,"modal":8000,"stok":50,"minStok":10,"ikon":"\U0001F35E","foto":null}
];"""


PIN_CABANG_LAMA = """function simpanPinCabang(){
  const mapMasuk={},mapOwner={};
  for(const kode of Object.keys(CABANG)){
    const a=(document.getElementById("pinCb_"+kode).value||"").trim();
    const b=(document.getElementById("pinOw_"+kode).value||"").trim();
    if(a){ if(!/^\\d{4,8}$/.test(a)){alert("PIN masuk "+CABANG[kode].nama+" harus 4-8 digit angka");return;} mapMasuk[kode]=a; }
    if(b){ if(!/^\\d{4,8}$/.test(b)){alert("PIN Produk & Laporan "+CABANG[kode].nama+" harus 4-8 digit angka");return;} mapOwner[kode]=b; }
  }"""
PIN_CABANG_BARU = """async function simpanPinCabang(){
  const lamaM=KONFIG.pinCabang||{},lamaO=KONFIG.pinOwner||{},mapMasuk={},mapOwner={};
  for(const kode of Object.keys(CABANG)){
    const a=(document.getElementById("pinCb_"+kode).value||"").trim();
    const b=(document.getElementById("pinOw_"+kode).value||"").trim();
    if(a&&a!=="0"&&!/^\\d{4,8}$/.test(a)){alert("PIN masuk "+CABANG[kode].nama+" harus 4-8 digit angka (0 = hapus)");return;}
    if(b&&b!=="0"&&!/^\\d{4,8}$/.test(b)){alert("PIN Produk & Laporan "+CABANG[kode].nama+" harus 4-8 digit angka (0 = hapus)");return;}
    if(a==="0"){}else if(a)mapMasuk[kode]=await hashPin(a);else if(lamaM[kode])mapMasuk[kode]=lamaM[kode];
    if(b==="0"){}else if(b)mapOwner[kode]=await hashPin(b);else if(lamaO[kode])mapOwner[kode]=lamaO[kode];
  }"""


def tambal_pin_dan_absen(src):
    """PIN disimpan sebagai hash + absen offline dikasih tanda (temuan QA 21 Des S1 & S2)."""
    src = ganti(src, 'function cekMaster(){\n  const el=document.getElementById("pinMst");if(!el)return;\n  if(el.value===KONFIG.pin){',
                'async function cekMaster(){\n  const el=document.getElementById("pinMst");if(!el)return;\n  if(await cocokPin(el.value,KONFIG.pin)){', "hash cekMaster")
    src = ganti(src, "function cekPinCabang(){", "async function cekPinCabang(){", "hash cekPinCabang async")
    src = ganti(src, "  if(el.value===benar||(KONFIG.pin&&el.value===KONFIG.pin)){",
                "  if(await cocokPin(el.value,benar)||(KONFIG.pin&&await cocokPin(el.value,KONFIG.pin))){", "hash cekPinCabang")
    src = ganti(src, 'function cekPin(){\n  const el=document.getElementById("pinInput");if(!el)return;\n  if(el.value===pinOwnerCabang()||(KONFIG.pin&&el.value===KONFIG.pin)){',
                'async function cekPin(){\n  const el=document.getElementById("pinInput");if(!el)return;\n  if(await cocokPin(el.value,pinOwnerCabang())||(KONFIG.pin&&await cocokPin(el.value,KONFIG.pin))){', "hash cekPin")
    src = ganti(src, "function simpanPinBaru(ada){", "async function simpanPinBaru(ada){", "hash simpanPinBaru async")
    src = ganti(src, 'if(ada&&document.getElementById("pinLama").value!==KONFIG.pin){',
                'if(ada&&!(await cocokPin(document.getElementById("pinLama").value,KONFIG.pin))){', "hash pin lama")
    src = ganti(src, "  KONFIG.pin=baru;simpanKonfig();", "  KONFIG.pin=await hashPin(baru);simpanKonfig();", "hash pin baru")
    src = ganti(src, 'id="pinCb_${kode}" value="${(KONFIG.pinCabang||{})[kode]||""}" placeholder="kosong"',
                'id="pinCb_${kode}" value="" placeholder="${(KONFIG.pinCabang||{})[kode]?"\\u2022\\u2022\\u2022\\u2022":"kosong"}"', "hash input pinCb")
    src = ganti(src, 'id="pinOw_${kode}" value="${(KONFIG.pinOwner||{})[kode]||""}" placeholder="ikut utama"',
                'id="pinOw_${kode}" value="" placeholder="${(KONFIG.pinOwner||{})[kode]?"\\u2022\\u2022\\u2022\\u2022":"ikut utama"}"', "hash input pinOw")
    src = ganti(src, "Tiap cabang bisa punya PIN sendiri. Kosongkan kalau tidak dipakai.",
                "Tiap cabang bisa punya PIN sendiri. \\u2022\\u2022\\u2022\\u2022 = sudah ada PIN. Biarkan kosong = tidak diubah, ketik 0 = hapus PIN.",
                "hash keterangan pin cabang")
    src = ganti(src, PIN_CABANG_LAMA, PIN_CABANG_BARU, "hash simpanPinCabang")
    # Absen waktu HP offline: kasih tanda. Apps Script juga bandingin jam absen dengan jam data masuk server.
    src = ganti(src, "  const flag=[],kirim=[];\n", '  const flag=[],kirim=[];\n  if(!navigator.onLine)flag.push("Absen offline");\n', "tanda absen offline")
    return src


LOGIN_JS = r'''
/* ==========================================================================
   LOGIN (template klien). Data cuma bisa dibuka akun yang terdaftar di /akses.
   HP kasir cukup login SEKALI, setelah itu ingat terus (sampai "Keluar akun").
   ========================================================================== */
let PERAN=localStorage.getItem("peran_login_"+NAMA_TOKO)||"kasir";
function emailLogin(){try{const u=firebase.auth().currentUser;return u?u.email:"-";}catch(e){return "-";}}
/* Pengaturan, menu/harga, hapus absen/pengeluaran = cuma akun owner (dikunci juga di rules) */
function bolehOwner(muatUlang){
  if(!db||PERAN==="owner")return true;
  alert("\u{1F512} Bagian ini cuma bisa diubah dari HP yang login pakai akun OWNER.\n\nHP ini login sebagai kasir ("+emailLogin()+").");
  if(muatUlang)setTimeout(()=>location.reload(),300);
  return false;
}
function tokenLogin(){
  try{const u=firebase.auth().currentUser;return u?u.getIdToken():Promise.resolve("");}catch(e){return Promise.resolve("");}
}
function mulaiSetelahLogin(lanjut){
  if(!db){lanjut();return;}
  firebase.auth().onAuthStateChanged(async u=>{
    if(!u){stopSync();layarLogin();return;}
    try{
      const a=await db.collection("akses").doc(u.uid).get({source:"server"}).catch(()=>db.collection("akses").doc(u.uid).get());
      if(!a.exists){layarLogin("Akun ini belum didaftarkan untuk "+esc(NAMA_TOKO)+". Hubungi admin aplikasi.");return;}
      PERAN=a.get("peran")==="owner"?"owner":"kasir";localStorage.setItem("peran_login_"+NAMA_TOKO,PERAN);
      const cb=a.get("cabang");
      if(Array.isArray(cb)&&cb.length&&!cb.includes(CB)&&CABANG[cb[0]]&&PERAN!=="owner")terapkanCabang(cb[0]);
    }catch(e){
      /* offline & belum pernah cek: tetap lanjut pakai data di HP, sync nyusul */
      console.warn("cek akses",e);
    }
    const m=document.getElementById("layarLogin");if(m)m.remove();
    lanjut();   /* tiap ganti akun dicek ulang (mis. owner login pertama di HP kasir -> unggah menu awal) */
  });
}
function layarLogin(pesan){
  let m=document.getElementById("layarLogin");
  if(!m){m=document.createElement("div");m.id="layarLogin";
    m.style.cssText="position:fixed;inset:0;background:#f1f5f9;z-index:99;display:grid;place-items:center;padding:16px";
    document.body.appendChild(m);}
  m.innerHTML=`<div class="sheet" style="max-width:340px">
    <div style="text-align:center;margin-bottom:12px"><div style="width:54px;height:54px;border-radius:16px;background:var(--hijau);color:#fff;display:grid;place-items:center;font-size:24px;font-weight:800;margin:0 auto 8px">${esc(NAMA_TOKO[0]||"A")}</div>
      <b style="font-size:18px">${esc(NAMA_TOKO)}</b><div style="font-size:12px;color:#64748b">Masuk sekali, HP ini akan ingat terus</div></div>
    <label><span>Email akun</span><input id="lgEmail" type="email" autocomplete="username" placeholder="mis. kasir@namausaha.app"></label>
    <label><span>Password</span><input id="lgPass" type="password" autocomplete="current-password" onkeydown="if(event.key==='Enter')masukAkun()"></label>
    <div id="lgErr" style="color:#ef4444;font-size:12px;min-height:16px;margin-bottom:6px">${pesan||""}</div>
    <button class="btn btn-h" id="lgBtn" onclick="masukAkun()">Masuk</button></div>`;
}
async function masukAkun(){
  const e=document.getElementById("lgEmail").value.trim(),p=document.getElementById("lgPass").value;
  const err=document.getElementById("lgErr"),b=document.getElementById("lgBtn");
  if(!e||!p){err.textContent="Isi email & password dulu.";return;}
  b.disabled=true;b.textContent="Masuk...";
  try{await firebase.auth().signInWithEmailAndPassword(e,p);}
  catch(x){
    const k=x&&x.code||"";
    err.textContent=/network/.test(k)?"Ga ada internet. Login pertama butuh internet.":
      /too-many/.test(k)?"Terlalu banyak percobaan. Tunggu beberapa menit.":"Email atau password salah.";
    b.disabled=false;b.textContent="Masuk";
  }
}
/* Keluar akun = hapus juga semua data usaha ini dari HP (biar HP yang dipinjam/dijual ga nyimpen data).
   Data di cloud aman. Kalau masih ada data yang belum terkirim (offline), dikasih peringatan dulu. */
async function keluarAkun(){
  if(!confirm("Keluar dari akun di HP ini?\n\nSemua data usaha di HP ini ikut dihapus (data di cloud aman).\nNanti harus login lagi pakai email & password."))return;
  const terkirim=await Promise.race([db.waitForPendingWrites().then(()=>true),new Promise(r=>setTimeout(()=>r(false),8000))]);
  if(!terkirim&&!confirm("\u26A0\uFE0F Masih ada data yang BELUM terkirim ke cloud (HP offline?).\nKalau keluar sekarang, data itu HILANG.\n\nSambungkan internet dulu (disarankan), atau tetap keluar?"))return;
  stopSync();
  try{await firebase.auth().signOut();}catch(e){}
  for(let i=localStorage.length-1;i>=0;i--){const kk=localStorage.key(i);
    if(kk&&(kk.includes(NAMA_TOKO)||kk==="cabang_aktif"||kk==="migrasi_cabang_v1"||kk.startsWith("absen_nama_")||kk.startsWith("pinok_")))localStorage.removeItem(kk);}
  try{await db.terminate();await db.clearPersistence();}catch(e){console.warn("hapus cache cloud",e);}
  location.reload();
}

/* PIN disimpan sebagai "h1$salt$hash" (PBKDF2-SHA256), bukan angka asli. PIN lama (angka biasa)
   tetap bisa dipakai sampai diganti. Jujur: PIN 4-8 angka tetap bisa ditebak pakai program kalau
   orangnya niat. Hash bikin PIN ga kelihatan langsung; pengaman data yang asli tetap login + peran. */
const PIN_ITER=50000;
const keHex=b=>[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("");
async function hashPin(pin,salt){
  salt=salt||keHex(crypto.getRandomValues(new Uint8Array(8)));
  const k=await crypto.subtle.importKey("raw",new TextEncoder().encode(String(pin)),"PBKDF2",false,["deriveBits"]);
  const b=await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:PIN_ITER,hash:"SHA-256"},k,256);
  return "h1$"+salt+"$"+keHex(b);
}
async function cocokPin(input,simpan){
  if(!simpan||!input)return false;
  simpan=String(simpan);
  if(!simpan.startsWith("h1$"))return input===simpan;
  return (await hashPin(input,simpan.split("$")[1]))===simpan;
}
'''


# ---------------------------------------------------------------------------
# DEMO: tanpa Firebase sama sekali + data contoh + notif ditampilkan di layar
# ---------------------------------------------------------------------------
def demo(src):
    src = bersama(src, demo=True)
    src = ganti(src, 'demo:false,                   /* true', 'demo:true,                    /* true', "flag demo")
    src = ganti(src, 'nama:"Nama Usaha",', 'nama:"Susu Rakyat Demo",', "nama demo")
    # Modal (HPP) asli Susu Rakyat jangan ikut tayang di demo publik: ganti angka contoh (45% harga)
    m = re.search(r'^const PRODUK_AWAL=(\[.*\]);$', src, flags=re.M)
    if not m:
        sys.exit("Tambalan 'modal demo' gagal.")
    import json as _json
    menu = _json.loads(m.group(1))
    for x in menu:
        x["modal"] = int(round(x.get("harga", 0) * 0.45 / 100.0) * 100)
    src = src[:m.start()] + "const PRODUK_AWAL=" + _json.dumps(menu, ensure_ascii=False) + ";" + src[m.end():]
    t = re.search(r'const TOPPING_AWAL=\[.*?\n\];', src, flags=re.S)
    if not t:
        sys.exit("Tambalan 'modal topping demo' gagal.")
    blok = re.sub(r'harga:(\d+), modal:\d+', lambda x: f'harga:{x.group(1)}, modal:{int(x.group(1))*4//10}', t.group(0))
    src = src[:t.start()] + blok + src[t.end():]
    # Buang Firebase sepenuhnya: ga ada koneksi ke project mana pun
    src = ganti(src, '<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>\n'
                     '<script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>\n', "", "script firebase")
    src = re.sub(r'const firebaseConfig=\{apiKey:"[^"]*",[^}]*\};', "const firebaseConfig=null; /* DEMO: tanpa Firebase */", src, count=1)
    if "const firebaseConfig=null;" not in src:
        sys.exit("Tambalan 'firebaseConfig demo' gagal.")
    src = ganti(src, "  firebase.initializeApp(firebaseConfig);\n  db=firebase.firestore();",
                "  throw new Error(\"mode demo\");", "init demo")
    # Notif owner: tampilkan di layar (biar calon klien lihat contohnya)
    src = ganti(src, "function waAktif(){const a=cfgAnti();return !!(a.relay||(a.wa&&a.apikey));}",
                "function waAktif(){return true;}", "waAktif demo")
    src = ganti(src, "function kirimWAOwner(teks){\n", "function kirimWAOwner(teks){\n  if(KLIEN.demo){notifDemo(teks);return true;}\n", "kirim demo")
    # Kunci "storage" demo sendiri, biar ga campur sama data asli kalau dibuka di HP yang sama
    src = ganti(src, "gambarLabelCabang();\nrender();\ncekMigrasi();\n",
                "gambarLabelCabang();\nisiDataDemo();\nrender();\ncekMigrasi();\n", "startup demo")
    src = ganti(src, "</script>\n</body>", DEMO_JS + "</script>\n</body>", "kode demo")
    src = ganti(src, '  if(!db){el.textContent="\\u{1F4F4} Lokal";return;}', '  if(!db){el.textContent="\\u{1F3AE} DEMO";return;}', "status demo")
    return src


DEMO_JS = r'''
/* ==========================================================================
   MODE DEMO: data contoh palsu, disimpan cuma di HP ini, ga terhubung ke server.
   ========================================================================== */
function notifDemo(teks){
  const n=document.createElement("div");
  n.style.cssText="position:fixed;top:10px;left:10px;right:10px;max-width:420px;margin:0 auto;background:#0f172a;color:#fff;border-radius:14px;padding:10px 12px;z-index:100;font-size:12px;box-shadow:0 8px 24px rgba(0,0,0,.3);white-space:pre-line";
  n.innerHTML=`<div style="opacity:.7;margin-bottom:3px">\u{1F4F2} Contoh notif yang masuk ke HP owner</div>${esc(String(teks).slice(0,400))}`;
  n.onclick=()=>n.remove();document.body.appendChild(n);setTimeout(()=>n.remove(),7000);
}
function isiDataDemo(){
  if(localStorage.getItem("demo_terisi_v1"))return;
  try{
    const met=["Cash","Cash","Cash","QRIS","QRIS","GoFood","GrabFood","ShopeeFood"];
    const kasir=["Rina","Dimas","Sari"];
    const ak=produk.filter(x=>x.aktif);if(!ak.length)return;
    let seed=7;const r=()=>{seed=(seed*9301+49297)%233280;return seed/233280;};
    const now=new Date(),arr=[];
    for(let d=13;d>=0;d--){const n=d===0?Math.max(5,(now.getHours()-9)*4):30+Math.floor(r()*30);
      for(let i=0;i<n;i++){const w=new Date(now);w.setDate(now.getDate()-d);
        const jam=10+Math.floor(r()*(d===0?Math.max(1,now.getHours()-10):11));w.setHours(jam,Math.floor(r()*60),0,0);
        if(w>now)w.setTime(now.getTime()-60000*(i+1));
        const pr=ak[Math.floor(r()*ak.length)],q=1+Math.floor(r()*2);
        const it={produkId:pr.id,nama:pr.nama,ukuran:(UKURAN[0]||{}).nama||"Reguler",toppings:[],harga:pr.harga,modal:pr.modal||0,qty:q};
        arr.push({id:"DEMO"+d+"_"+i,waktu:w.toISOString(),items:[it],catatan:"",subtotal:pr.harga*q,diskonNom:0,diskonPersen:0,pajak:0,
          total:pr.harga*q,laba:(pr.harga-(pr.modal||0))*q,metode:met[Math.floor(r()*met.length)],gratis:false,nilaiGratis:0,
          kasir:kasir[Math.floor(r()*3)],versi:APP_VERSI});}}
    arr.sort((a,b)=>b.waktu<a.waktu?-1:1);
    if(arr[3]){arr[3].batal=true;arr[3].alasanBatal="Pelanggan batal";arr[3].waktuBatal=arr[3].waktu;arr[3].olehBatal="Dimas";}
    transaksi=arr;simpanTrx();
    const W=new Date().toISOString();
    pengeluaran=[{id:"DK1",waktu:W,detail:"Susu segar 5L",jumlah:1,harga:60000,total:60000,metode:"Cash"},
      {id:"DK2",waktu:W,detail:"Gelas cup 16oz",jumlah:1,harga:45000,total:45000,metode:"Transfer"},
      {id:"DK3",waktu:W,detail:"Gula pasir 1kg",jumlah:1,harga:17000,total:17000,metode:"Cash"},
      {id:"DK4",waktu:W,detail:"Es batu",jumlah:2,harga:5000,total:10000,metode:"Cash"}];
    simpanKeluar();
    const cv=document.createElement("canvas");cv.width=120;cv.height=120;const g=cv.getContext("2d");
    const gr=g.createLinearGradient(0,0,0,120);gr.addColorStop(0,"#cbd5e1");gr.addColorStop(1,"#64748b");g.fillStyle=gr;g.fillRect(0,0,120,120);
    g.fillStyle="#f1f5f9";g.beginPath();g.arc(60,48,22,0,7);g.fill();g.beginPath();g.ellipse(60,118,40,36,0,0,7);g.fill();
    const FOTO=cv.toDataURL("image/jpeg");const at=(h,m)=>{const d=new Date(now);d.setHours(h,m,0,0);return d.toISOString();};
    absen=[{id:"DABS2",nama:"Dimas",tipe:"opening",waktu:at(9,12),foto:FOTO,cabang:CB,namaCabang:CABANG[CB].nama,lokasi:{lat:-6.2,lng:106.8,akurasi:12},jarak:8,flag:["Opening telat 12 mnt"],versi:"2.3",hariKerja:tglStr(now)},
      {id:"DABS1",nama:"Rina",tipe:"opening",waktu:at(8,55),foto:FOTO,cabang:CB,namaCabang:CABANG[CB].nama,lokasi:{lat:-6.2,lng:106.8,akurasi:10},jarak:5,flag:[],versi:"2.3",hariKerja:tglStr(now)}];
    simpanAbsen();
    alertList=[{id:"DA1",jenis:"telat",teks:"\u23F0 OPENING TELAT\nDimas absen opening jam 09:12, jadwal 09:00.",waktu:at(9,12),cabang:CB,oleh:"Dimas"},
      {id:"DA2",jenis:"batal",teks:"\u274C TRANSAKSI DIBATALKAN\nAlasan: Pelanggan batal. Oleh Dimas.",waktu:arr[3]?arr[3].waktu:W,cabang:CB,oleh:"Dimas"}];
    localStorage.setItem("demo_terisi_v1","1");
  }catch(e){console.warn("isi demo",e);}
  setTimeout(()=>{const b=document.createElement("div");
    b.style.cssText="background:#fef3c7;color:#92400e;font-size:12px;text-align:center;padding:6px 10px";
    b.innerHTML="\u{1F3AE} <b>Mode DEMO</b>: semua data di sini contoh, cuma tersimpan di HP ini. Coba bebas, ga ada yang rusak. <a href='#' onclick='resetDemo();return false' style='color:#92400e'>Ulang dari awal</a>";
    const h=document.querySelector("header");h&&h.after(b);},50);
}
function resetDemo(){
  if(!confirm("Hapus semua data demo dan isi ulang data contoh?"))return;
  /* cuma hapus data demo (aplikasi lain di domain yang sama jangan sampai kehapus) */
  for(let i=localStorage.length-1;i>=0;i--){const kk=localStorage.key(i);if(kk&&(kk.includes(NAMA_TOKO)||kk.startsWith("demo_")))localStorage.removeItem(kk);}
  location.reload();
}
'''

(ROOT / "template").mkdir(exist_ok=True)
(ROOT / "demo").mkdir(exist_ok=True)
(ROOT / "template" / "index.html").write_text(template(asli), encoding="utf-8")
(ROOT / "demo" / "index.html").write_text(demo(asli), encoding="utf-8")
print("OK: template/index.html & demo/index.html dibuat dari index.html")
