const {chromium}=require('playwright');const fs=require('fs');
const path=require('path');const NM=path.join(__dirname,'node_modules/firebase/');
const AUTH='http://127.0.0.1:9099', FS='http://127.0.0.1:8080/v1/projects/demo-tes/databases/(default)/documents';
const post=(u,b,h={})=>fetch(u,{method:'POST',headers:{'Content-Type':'application/json',...h},body:JSON.stringify(b)}).then(r=>r.json());
(async()=>{
  // akun kasir@tes.app (terdaftar) & asing@tes.app (tidak) dibuat seed-akun.cjs
  let html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
  html=html.replace('projectId:"ISI_PROJECT"','projectId:"demo-tes"').replace('apiKey:"ISI_API_KEY"','apiKey:"fake-key"')
    .replace('db=firebase.firestore();','db=firebase.firestore();db.useEmulator("127.0.0.1",8080);firebase.auth().useEmulator("http://127.0.0.1:9099",{disableWarnings:true});');
  fs.writeFileSync(path.join(__dirname,'tmp-template.html'),html);
  const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:844}});
  await p.route('https://www.gstatic.com/**',r=>{const f=r.request().url().split('/').pop();r.fulfill({path:NM+f,contentType:'application/javascript'});});
  p.on('pageerror',e=>console.log('ERR',e.message));p.on('dialog',d=>d.accept());
  await p.goto('file://'+path.join(__dirname,'tmp-template.html'));await p.waitForTimeout(2500);
  console.log('layar login muncul:',await p.isVisible('#layarLogin'));
  await p.screenshot({path:path.join(__dirname,'tmp-login.png')});
  await p.fill('#lgEmail','kasir@tes.app');await p.fill('#lgPass','salah');await p.click('#lgBtn');await p.waitForTimeout(1500);
  console.log('password salah ->',await p.textContent('#lgErr'));
  await p.fill('#lgPass','rahasia123');await p.fill('#lgEmail','asing@tes.app');await p.click('#lgBtn');await p.waitForTimeout(2000);
  console.log('akun asing ->',await p.textContent('#lgErr'));
  await p.evaluate(()=>firebase.auth().signOut());await p.waitForTimeout(1000);
  await p.fill('#lgEmail','kasir@tes.app');await p.fill('#lgPass','rahasia123');await p.click('#lgBtn');await p.waitForTimeout(3000);
  console.log('kasir terdaftar, layar login hilang:',!(await p.isVisible('#layarLogin').catch(()=>false)));
  // transaksi lewat alur kasir asli
  await p.evaluate(()=>{halaman='kasir';render();});await p.waitForTimeout(300);
  await p.evaluate(()=>{const pr=produk.find(x=>x.aktif);dbSet("transaksi","TES1",{id:"TES1",waktu:new Date().toISOString(),total:10000,metode:"Cash",items:[]});
    alertOwner("tes","tes alert");dbSet("absen","AB1",{id:"AB1",waktu:new Date().toISOString(),nama:"Rina",tipe:"opening",foto:""});
    const r=ref("absen").doc("AB1");});
  await p.waitForTimeout(2500);
  const cek=async path=>(await fetch(FS+path,{headers:{Authorization:'Bearer owner'}})).status;
  console.log('transaksi masuk server:',await cek('/toko/c1/transaksi/TES1'));
  console.log('config tersimpan? (render awal)',await cek('/config/app'));
  const al=await (await fetch(FS+'/toko/c1/alert',{headers:{Authorization:'Bearer owner'}})).json();
  console.log('alert masuk:',(al.documents||[]).length);
  // coba batalin & ubah nominal dari HP (harus ditolak)
  const hasil=await p.evaluate(async()=>{try{await ref("transaksi").doc("TES1").update({total:1});return "LOLOS (buruk)";}catch(e){return "ditolak: "+e.code;}});
  console.log('ubah nominal:',hasil);
  // kasir coba simpan pengaturan owner -> ditolak di layar, config di server tetap kosong
  const dialogs=[];p.on('dialog',d=>dialogs.push(d.message()));
  await p.evaluate(()=>{KONFIG.pin="0000";simpanKonfig();});await p.waitForTimeout(1500);
  const pinServer=async()=>{const r=await fetch(FS+'/config/app',{headers:{Authorization:'Bearer owner'}});if(r.status!==200)return '(belum ada)';const j=await r.json();return j.fields&&j.fields.pin?j.fields.pin.stringValue:'(kosong)';};
  console.log('kasir simpan PIN ->',dialogs.some(m=>/akun OWNER/.test(m))?'ditolak di layar':'TIDAK ditolak', '| PIN di server:',await pinServer());
  await p.goto('file://'+path.join(__dirname,'tmp-template.html'));await p.waitForTimeout(2500);
  // owner login: menu awal diunggah ke cloud (cloud masih kosong)
  await p.evaluate(()=>firebase.auth().signOut());await p.waitForTimeout(1000);
  await p.fill('#lgEmail','owner@tes.app');await p.fill('#lgPass','rahasia123');await p.click('#lgBtn');await p.waitForTimeout(3000);
  console.log('owner login, peran:',await p.evaluate(()=>PERAN));

  console.log('  tawaran unggah menu awal muncul:',await p.isVisible('button:has-text("Migrasikan sekarang")'));
  const tombol='button:has-text("Migrasikan sekarang")';
  if(await p.isVisible(tombol)){await p.click(tombol);await p.waitForTimeout(4000);}
  await p.waitForTimeout(2500);
  const pr=await (await fetch(FS+'/produk',{headers:{Authorization:'Bearer owner'}})).json();
  console.log('menu awal masuk cloud:',(pr.documents||[]).length,'produk');
  // owner set PIN lewat form asli
  await p.evaluate(()=>bukaPengaturanOwner());await p.waitForTimeout(300);
  await p.fill('#pinBaru','4321');await p.fill('#pinUlang','4321');
  await p.evaluate(()=>simpanPinBaru(false));await p.waitForTimeout(2500);
  const pinSrv=await pinServer();
  console.log('owner simpan PIN -> PIN di server berupa hash:',/^h1\$/.test(pinSrv)&&!pinSrv.includes('4321'));
  await p.waitForTimeout(1500);
  console.log('PIN benar/salah dicocokkan:',await p.evaluate(async()=>[await cocokPin("4321",KONFIG.pin),await cocokPin("1234",KONFIG.pin)]));
  // keluar akun: data usaha di HP ikut dihapus, layar login muncul lagi
  await p.evaluate(()=>{keluarAkun();});await p.waitForTimeout(5000);
  // setelah reload, app cuma bikin ulang menu bawaan template (produk_, versiData_), data usaha lain harus hilang
  const sisa=await p.evaluate(()=>Object.keys(localStorage).filter(k=>(k.includes(NAMA_TOKO)||k==='cabang_aktif')&&!/^(produk|versiData)_/.test(k)));
  console.log('keluar akun -> sisa data usaha di HP:',sisa,'| layar login:',await p.isVisible('#layarLogin'));
  await p.evaluate(()=>{halaman='absen';render();});await p.waitForTimeout(400);await p.screenshot({path:path.join(__dirname,'tmp-absen.png')});
  await b.close();
})().catch(e=>{console.error(e);process.exit(1)});
