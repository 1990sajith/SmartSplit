// SmartSplit Secure Notes — versioned, authenticated encryption, no network.
export const FORMAT='SmartSplitSecureNotes';
export const ITERATIONS=600000;
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
const aad=enc.encode(FORMAT+':v1:PBKDF2-SHA256:AES-256-GCM');
const MAX_CIPHER=3400000;
const MAX_NOTES=200;
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const isb64=s=>typeof s==='string'&&s.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(s);
const rand=n=>crypto.getRandomValues(new Uint8Array(n));
export function validateEnvelope(e){
 if(!e||e.format!==FORMAT||e.version!==1||e.iterations!==ITERATIONS||e.kdf!=='PBKDF2-SHA256'||e.cipher!=='AES-256-GCM'||!isb64(e.salt)||e.salt.length!==24||!isb64(e.iv)||e.iv.length!==16||!isb64(e.data)||e.data.length>MAX_CIPHER||e.data.length<24||bytes(e.salt).length!==16||bytes(e.iv).length!==12)throw Error('Invalid or unsupported encrypted vault.');
 return {format:FORMAT,version:1,iterations:ITERATIONS,kdf:'PBKDF2-SHA256',cipher:'AES-256-GCM',salt:e.salt,iv:e.iv,data:e.data};
}
export function validateNotes(notes){
 if(!Array.isArray(notes)||notes.length>MAX_NOTES)throw Error('Invalid notes.');
 const seen=new Set(),fields={id:80,title:120,body:6000,username:500,password:1000,updated:40};
 for(const n of notes){if(!n||Object.entries(fields).some(([f,len])=>typeof n[f]!=='string'||n[f].length>len)||!n.id||!n.title.trim()||seen.has(n.id))throw Error('Invalid note.');seen.add(n.id);}
 return notes.map(n=>Object.fromEntries(Object.keys(fields).map(k=>[k,n[k]])));
}
export async function deriveVaultKey(passphrase,salt){
 if(typeof passphrase!=='string'||!passphrase.length||passphrase.length>1024)throw Error('Invalid master password.');
 const base=await crypto.subtle.importKey('raw',enc.encode(passphrase),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:ITERATIONS,hash:'SHA-256'},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function encryptNotes(key,salt,notes){
 const iv=rand(12),payload=enc.encode(JSON.stringify(validateNotes(notes)));
 try{const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,payload);return validateEnvelope({format:FORMAT,version:1,iterations:ITERATIONS,kdf:'PBKDF2-SHA256',cipher:'AES-256-GCM',salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(cipher))});}
 finally{payload.fill(0);}
}
export async function createVault(passphrase,notes=[]){
 if(passphrase.length<16||passphrase.length>1024)throw Error('Choose a master password of at least 16 characters.');
 const salt=rand(16),key=await deriveVaultKey(passphrase,salt);
 const envelope=await encryptNotes(key,salt,notes);return {key,salt,envelope};
}
export async function unlockVault(passphrase,input){
 const envelope=validateEnvelope(input),salt=bytes(envelope.salt),key=await deriveVaultKey(passphrase,salt);let raw;
 try{raw=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(envelope.iv),additionalData:aad,tagLength:128},key,bytes(envelope.data)));const notes=validateNotes(JSON.parse(dec.decode(raw)));return {key,salt,notes,envelope};}
 catch{throw Error('Unable to unlock. Check your master password and encrypted file.');}
 finally{raw?.fill(0);}
}
