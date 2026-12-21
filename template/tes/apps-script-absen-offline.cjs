// Tes: absen yang jamnya jauh lebih awal dari jam masuk server (jam HP dimundurin / offline) -> alert ke owner.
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
// Jadwal: buka 60 menit lalu. Absen opening TERCATAT 30 menit lalu (jam HP), tapi baru masuk server sekarang
// (createTime emulator = sekarang) -> harus ada alert "baru masuk". Absen normal (jam sekarang) -> ga ada alert.
const body={fields:{anti:{mapValue:{fields:{}}},jadwal:{mapValue:{fields:{_default:{mapValue:{fields:{buka:{stringValue:hhmm(-3600000)},tutup:{stringValue:hhmm(7200000)},pantau:{booleanValue:true}}}}}}}}};
execFileSync('curl',['-s','-X','PATCH',FS+'/config/app','-H','Authorization: Bearer owner','-H','Content-Type: application/json','--data-binary',JSON.stringify(body)]);
const absen=(id,menitLalu)=>execFileSync('curl',['-s','-X','PATCH',FS+'/toko/c1/absen/'+id,'-H','Authorization: Bearer owner','-H','Content-Type: application/json','--data-binary',
  JSON.stringify({fields:{tipe:{stringValue:'opening'},nama:{stringValue:id==='mundur'?'Dimas':'Rina'},waktu:{stringValue:new Date(Date.now()-menitLalu*60000).toISOString()}}})]);
absen('mundur',30);absen('normal',0);
G.cekSemua();G.cekSemua();
const ofl=tg.filter(x=>/BARU MASUK/.test(x.text));
console.log('  alert:',tg.map(x=>x.text.split('\n')[1]));
const ok=ofl.length===1&&/Dimas/.test(ofl[0].text)&&!tg.some(x=>/BELUM ADA ABSEN/.test(x.text));
console.log(ok?'LULUS: absen dengan jam HP mundur 30 menit ketahuan (1x), absen normal aman':'GAGAL: alert absen offline salah');process.exitCode=ok?0:1;
