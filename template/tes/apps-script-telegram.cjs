// Tes: penjaga cekSemua harus kirim alert lewat Telegram walau tujuan WA di app kosong,
// cuma untuk cabang yang ada (template: c1), dan ga dobel kalau dipanggil 2x.
const {execFileSync}=require('child_process');const fs=require('fs');const path=require('path');
const file=process.argv[2]||path.join(__dirname,'../apps-script/penjaga.gs');
let src=fs.readFileSync(file,'utf8').replace('https://firestore.googleapis.com','http://127.0.0.1:8080').replace('"ISI_PROJECT_ID"','"demo-tes"');
const tg=[];
global.UrlFetchApp={fetch(url,o={}){
  if(url.includes('api.telegram.org')){tg.push(JSON.parse(o.payload));return {getResponseCode:()=>200,getContentText:()=>'{"ok":true}'};}
  const args=['-s','-w','\n%{http_code}','-X',(o.method||'get').toUpperCase(),url];
  for(const [k,v] of Object.entries(o.headers||{}))args.push('-H',k+': '+v);
  if(o.payload){args.push('-H','Content-Type: '+(o.contentType||'application/json'),'--data-binary',o.payload);}
  const out=execFileSync('curl',args).toString();const i=out.lastIndexOf('\n');
  return {getResponseCode:()=>Number(out.slice(i+1)),getContentText:()=>out.slice(0,i)};}};
global.ScriptApp={getOAuthToken:()=>'owner'};
const props={TELEGRAM_TOKEN:'tok',TELEGRAM_CHAT_ID:'111'};
global.PropertiesService={getScriptProperties:()=>({getProperty:k=>props[k]||null})};
const cache={};global.CacheService={getScriptCache:()=>({get:k=>cache[k]||null,put:(k,v)=>cache[k]=v})};
global.Logger={log:(...a)=>console.log('  [log]',...a)};global.console.error=(...a)=>console.log('  [err]',...a);
const wib=d=>new Date(d.getTime()+7*3600000).toISOString();
global.Utilities={formatDate:(d,tz,f)=>f==='HH:mm'?wib(d).slice(11,16):f==='yyyy-MM-dd'?wib(d).slice(0,10):wib(d)};
global.ContentService={createTextOutput:t=>t};
const G={};new Function('G',src+';Object.assign(G,{cekSemua});')(G);
const FS='http://127.0.0.1:8080/v1/projects/demo-tes/databases/(default)/documents';
const hhmm=ms=>wib(new Date(Date.now()+ms)).slice(11,16);
// Jadwal: buka 60 menit lalu, tutup 2 jam lagi. Tujuan WA (anti.grup / anti.wa) SENGAJA kosong. Belum ada absen opening.
const body={fields:{anti:{mapValue:{fields:{}}},jadwal:{mapValue:{fields:{_default:{mapValue:{fields:{buka:{stringValue:hhmm(-3600000)},tutup:{stringValue:hhmm(7200000)},pantau:{booleanValue:true}}}}}}}}};
execFileSync('curl',['-s','-X','PATCH',FS+'/config/app','-H','Authorization: Bearer owner','-H','Content-Type: application/json','--data-binary',JSON.stringify(body)]);
G.cekSemua();
const n1=tg.length;console.log('  alert Telegram terkirim:',n1,tg.map(x=>x.text.split('\n')[1]));
G.cekSemua();   // dipanggil lagi 10 menit kemudian: jangan kirim dobel
const n2=tg.length;
const ok=n1===1&&n2===1&&/Cabang 1/.test(tg[0].text);
console.log(ok?'LULUS: alert jalan dengan Telegram saja, 1x untuk 1 cabang (tanpa cabang hantu), ga dobel'
  :'GAGAL: harusnya 1 alert (dapat '+n1+', setelah dipanggil lagi '+n2+')');process.exitCode=ok?0:1;
