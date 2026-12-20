// Mock Apps Script di Node, nembak emulator
const {execFileSync}=require('child_process');const fs=require('fs');const crypto=require('crypto');
let src=fs.readFileSync(require('path').join(__dirname,'../apps-script/penjaga.gs'),'utf8')
 .replace('https://firestore.googleapis.com','http://127.0.0.1:8080')
 .replace('https://identitytoolkit.googleapis.com','http://127.0.0.1:9099/identitytoolkit.googleapis.com')
 .replace('"ISI_PROJECT_ID"','"demo-tes"');
const tg=[];
global.UrlFetchApp={fetch(url,o={}){
  if(url.includes('api.telegram.org')){tg.push(JSON.parse(o.payload));return {getResponseCode:()=>200,getContentText:()=>'{"ok":true}'};}
  const args=['-s','-w','\n%{http_code}','-X',(o.method||'get').toUpperCase(),url];
  for(const [k,v] of Object.entries(o.headers||{}))args.push('-H',k+': '+v);
  if(o.payload){args.push('-H','Content-Type: '+(o.contentType||'application/json'),'--data-binary',o.payload);}
  const out=execFileSync('curl',args).toString();const i=out.lastIndexOf('\n');
  return {getResponseCode:()=>Number(out.slice(i+1)),getContentText:()=>out.slice(0,i)};}};
global.ScriptApp={getOAuthToken:()=> 'owner'};
const props={TELEGRAM_TOKEN:'tok',TELEGRAM_CHAT_ID:'111,222'};
global.PropertiesService={getScriptProperties:()=>({getProperty:k=>props[k]||null})};
const cache={};global.CacheService={getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>cache[k]=v})};
global.Logger={log:(...a)=>console.log('  [log]',...a)};
global.Utilities={DigestAlgorithm:{SHA_256:1},computeDigest:(a,s)=>[...crypto.createHash('sha256').update(s).digest()],base64EncodeWebSafe:b=>Buffer.from(b).toString('base64url'),
  formatDate:(d,tz,f)=>d.toISOString()};
global.ContentService={createTextOutput:t=>t};
const G={};new Function('G',src+';Object.assign(G,{hapusFotoLama,hapusFotoLamaSemua,doPost,kirimWA,tokenSah});')(G);
const FS='http://127.0.0.1:8080/v1/projects/demo-tes/databases/(default)/documents';
const req=(m,u,b)=>{const a=['-s','-X',m,u,'-H','Authorization: Bearer owner','-H','Content-Type: application/json'];if(b)a.push('--data-binary',JSON.stringify(b));return JSON.parse(execFileSync('curl',a).toString()||'{}');};
const hari=n=>new Date(Date.now()-n*86400000).toISOString();
// seed
req('PATCH',FS+'/config/app',{fields:{anti:{mapValue:{fields:{}}}}});
for(const [id,h] of [['lama40',40],['lama33',33],['baru5',5],['kuno400',400]])
  req('PATCH',FS+'/toko/c1/absen/'+id,{fields:{waktu:{stringValue:hari(h)},nama:{stringValue:'Rina'},foto:{stringValue:'data:image/jpeg;base64,AAAA'}}});
console.log('1) hapusFotoLama (jendela 30-37 hari)');G.hapusFotoLama();
const ada=id=>{const d=req('GET',FS+'/toko/c1/absen/'+id);return {foto:!!d.fields.foto,nama:d.fields.nama&&d.fields.nama.stringValue,dihapus:!!d.fields.fotoDihapus};};
for(const id of ['lama40','lama33','baru5','kuno400'])console.log('  ',id,ada(id));
console.log('2) hapusFotoLamaSemua');G.hapusFotoLamaSemua();
for(const id of ['lama40','lama33','baru5','kuno400'])console.log('  ',id,ada(id));
console.log('3) relay: tanpa token / token palsu / token kasir terdaftar');
G.doPost({postData:{contents:JSON.stringify({pesan:'spam'})}});
G.doPost({postData:{contents:JSON.stringify({pesan:'spam',token:'palsu'})}});
const sign=JSON.parse(execFileSync('curl',['-s','-X','POST','http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x','-H','Content-Type: application/json','--data-binary',JSON.stringify({email:'kasir@tes.app',password:'rahasia123',returnSecureToken:true})]).toString());
G.doPost({postData:{contents:JSON.stringify({pesan:'*Tes* dari HP kasir',token:sign.idToken})}});
const asing=JSON.parse(execFileSync('curl',['-s','-X','POST','http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x','-H','Content-Type: application/json','--data-binary',JSON.stringify({email:'asing@tes.app',password:'rahasia123',returnSecureToken:true})]).toString());
G.doPost({postData:{contents:JSON.stringify({pesan:'spam dari akun asing',token:asing.idToken})}});
console.log('  pesan telegram terkirim:',JSON.stringify(tg));
