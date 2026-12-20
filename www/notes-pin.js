// Optional quick unlock. The PIN is never a standalone encryption key.
// Each PIN maps to a different WebAuthn PRF input, requiring a verified
// authenticator operation to obtain the high-entropy wrapping key.
const ENC=new TextEncoder(),DEC=new TextDecoder('utf-8',{fatal:true});
const FORMAT='SmartSplitDevicePIN',AAD=ENC.encode(FORMAT+':v1:WebAuthn-PRF:AES-256-GCM');
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const b64=b=>btoa(String.fromCharCode(...b));
const unpack=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const validB64=s=>typeof s==='string'&&s.length%4===0&&/^[A-Za-z0-9+/]*={0,2}$/.test(s);
export function validatePIN(pin){if(!/^[0-9]{6}$/.test(pin))throw Error('Enter exactly 6 digits.');return pin;}
export function validatePinRecord(r){
 if(!r||r.format!==FORMAT||r.version!==1||!validB64(r.credential)||r.credential.length<4||r.credential.length>2048||!validB64(r.salt)||r.salt.length!==44||!validB64(r.iv)||r.iv.length!==16||!validB64(r.vaultSalt)||r.vaultSalt.length!==24||!validB64(r.wrapped)||r.wrapped.length<24||r.wrapped.length>6000||unpack(r.salt).length!==32||unpack(r.iv).length!==12||unpack(r.vaultSalt).length!==16)throw Error('Invalid device PIN record.');
 return {format:FORMAT,version:1,credential:r.credential,salt:r.salt,iv:r.iv,vaultSalt:r.vaultSalt,wrapped:r.wrapped,generated:r.generated===true};
}
export async function pinInput(salt,pin){
 validatePIN(pin);if(!(salt instanceof Uint8Array)||salt.length!==32)throw Error('Invalid device PIN salt.');
 const prefix=ENC.encode(FORMAT+':v1:'),p=ENC.encode(pin),input=new Uint8Array(prefix.length+salt.length+p.length);
 input.set(prefix);input.set(salt,prefix.length);input.set(p,prefix.length+salt.length);
 try{return new Uint8Array(await crypto.subtle.digest('SHA-256',input));}finally{input.fill(0);p.fill(0);}
}
async function wrapKey(prf,salt){
 if(!(prf instanceof Uint8Array)||prf.length!==32)throw Error('Device authentication does not support protected PIN unlock.');
 const base=await crypto.subtle.importKey('raw',prf,'HKDF',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info:AAD},base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function wrapMaster(master,prf,salt,credential,vaultSalt,pin,generated=false){
 validatePIN(pin);
 if(typeof master!=='string'||!master.length||master.length>1024)throw Error('Invalid master password.');
 const k=await wrapKey(prf,salt),iv=random(12),payload=ENC.encode(master);
 try{const wrapped=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:AAD,tagLength:128},k,payload);return validatePinRecord({format:FORMAT,version:1,credential:b64(credential),salt:b64(salt),iv:b64(iv),vaultSalt,wrapped:b64(new Uint8Array(wrapped)),generated});}
 finally{payload.fill(0);}
}
export async function unwrapMaster(record,prf){
 const r=validatePinRecord(record),k=await wrapKey(prf,unpack(r.salt));let payload;
 try{payload=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(r.iv),additionalData:AAD,tagLength:128},k,unpack(r.wrapped)));return DEC.decode(payload);}
 catch{throw Error('Incorrect PIN or device verification failed. You can use your master password instead.');}
 finally{payload?.fill(0);}
}
function same(a,b){return a.length===b.length&&a.every((v,i)=>v===b[i]);}
async function devicePRF(credential,input,signal){
 const assertion=await navigator.credentials.get({publicKey:{challenge:random(32),rpId:location.hostname,allowCredentials:[{type:'public-key',id:credential}],userVerification:'required',timeout:60000,extensions:{prf:{eval:{first:input}}}},signal});
 if(!assertion||!same(new Uint8Array(assertion.rawId),credential))throw Error('Unexpected device credential.');
 const data=new Uint8Array(assertion.response.authenticatorData);
 if(data.length<37||(data[32]&5)!==5)throw Error('Device verification was not confirmed.');
 const first=assertion.getClientExtensionResults()?.prf?.results?.first;
 if(!first||first.byteLength!==32)throw Error('This device does not support protected PIN encryption. Continue using your master password.');
 return new Uint8Array(first);
}
export const canUseDevicePIN=()=>typeof PublicKeyCredential!=='undefined'&&!!navigator.credentials?.create&&!!navigator.credentials?.get;
export async function enrollDevicePIN(master,pin,vaultSalt,signal,generated=false){
 validatePIN(pin);if(!canUseDevicePIN())throw Error('Device authentication is not available in this browser.');
 const salt=random(32),input=await pinInput(salt,pin);
 const registration=await navigator.credentials.create({publicKey:{challenge:random(32),rp:{name:'SmartSplit Secure Notes',id:location.hostname},user:{id:random(32),name:'SmartSplit Secure Notes',displayName:'Secure Notes PIN'},pubKeyCredParams:[{type:'public-key',alg:-7},{type:'public-key',alg:-257}],authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'preferred',userVerification:'required'},attestation:'none',timeout:60000,extensions:{prf:{}}},signal});
 if(!registration)throw Error('Device registration was cancelled.');
 if(registration.getClientExtensionResults()?.prf?.enabled!==true)throw Error('Your device does not support protected PIN encryption. Master-password access is unchanged.');
 const credential=new Uint8Array(registration.rawId);
 const prf=await devicePRF(credential,input,signal);
 try{return await wrapMaster(master,prf,salt,credential,vaultSalt,pin,generated);}finally{prf.fill(0);input.fill(0);}
}
export async function unlockDevicePIN(record,pin,signal){
 const r=validatePinRecord(record);validatePIN(pin);
 if(!canUseDevicePIN())throw Error('Device authentication is unavailable. Use your master password.');
 const input=await pinInput(unpack(r.salt),pin);
 const prf=await devicePRF(unpack(r.credential),input,signal);
 try{return await unwrapMaster(r,prf);}finally{prf.fill(0);input.fill(0);}
}
