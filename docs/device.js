/* A non-exportable signing key in IndexedDB binds the 30-day session to the browser. */
window.agc171Device=(()=>{
 const utf8=new TextEncoder(),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
 const keyName='agc171-device-v1';
 let memory=null,opening=null;
 function open(){if(!opening)opening=new Promise((resolve,reject)=>{const q=indexedDB.open(keyName,1);q.onupgradeneeded=()=>q.result.createObjectStore('session');q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(Error('Gerätespeicher nicht verfügbar. Safari nicht im Privatmodus verwenden.'))});return opening}
 async function read(){if(memory)return memory;const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction('session','readonly'),q=t.objectStore('session').get('current');q.onsuccess=()=>{memory=q.result||null;resolve(memory)};q.onerror=()=>reject(Error('Gerätespeicher konnte nicht gelesen werden.'))})}
 async function write(v){const db=await open();await new Promise((resolve,reject)=>{const t=db.transaction('session','readwrite');if(v)t.objectStore('session').put(v,'current');else t.objectStore('session').delete('current');t.oncomplete=resolve;t.onerror=t.onabort=()=>reject(Error('Gerätesitzung konnte nicht gespeichert werden.'))});memory=v}
 async function clear(){memory=null;try{await write(null)}catch{}}
 function endpoint(){const raw=window.AGC171_API;if(!raw)throw Error('Supabase ist noch nicht verbunden. Zuerst config.js einrichten.');const u=new URL(raw);if(u.protocol!=='https:'||!u.pathname.endsWith('/functions/v1/agc171')||u.search||u.hash)throw Error('Ungültige Supabase-API-Adresse.');return u.href}
 async function call(action,data={}){
  const payload=JSON.stringify(data);let e={action,payload},pair=null;
  if(action==='login'){
   if(!window.isSecureContext||!crypto.subtle)throw Error('HTTPS und ein aktueller Safari/Chrome sind erforderlich.');
   await open();const previous=await read();pair=previous?.pair||await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
   e.payload=JSON.stringify({...data,publicKey:await crypto.subtle.exportKey('jwk',pair.publicKey)});
  }else{
   const v=await read();if(!v||v.expiresAt<=Date.now()){await clear();throw Object.assign(Error('Bitte anmelden.'),{status:401})}
   e={action,payload,sid:v.sid,ts:Date.now(),nonce:b64(crypto.getRandomValues(new Uint8Array(16)))};
   e.sig=b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},v.pair.privateKey,utf8.encode(JSON.stringify(['agc171',e.action,e.sid,e.ts,e.nonce,e.payload]))));
  }
  const resp=await fetch(endpoint(),{method:'POST',credentials:'omit',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(e)});
  let o;try{o=await resp.json()}catch{throw Error('Ungültige Serverantwort.')}
  if(!resp.ok){if(resp.status===401&&action!=='login')await clear();throw Object.assign(Error(o.error||'Serverfehler'),{status:resp.status})}
  if(action==='login'){await write({sid:o.sid,pair,expiresAt:o.session.expiresAt});delete o.sid}
  if(action==='logout')await clear();return o;
 }
 return {call,clear};
})();
