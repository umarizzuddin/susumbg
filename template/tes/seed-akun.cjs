const AUTH='http://127.0.0.1:9099',FS='http://127.0.0.1:8080/v1/projects/demo-tes/databases/(default)/documents';
const post=(u,b,h={})=>fetch(u,{method:'POST',headers:{'Content-Type':'application/json',...h},body:JSON.stringify(b)}).then(r=>r.json());
(async()=>{const k=await post(AUTH+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x',{email:'kasir@tes.app',password:'rahasia123'});
await post(AUTH+'/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x',{email:'asing@tes.app',password:'rahasia123'});
await fetch(FS+'/akses?documentId='+k.localId,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},body:JSON.stringify({fields:{peran:{stringValue:'kasir'}}})});})();
