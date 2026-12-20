import {createVault,unlockVault,encryptNotes,validateEnvelope,validateNotes} from './notes-crypto.js?v=85026';
const $=id=>document.getElementById(id), SESSION='ssSecureNotesAccount',PREFIX='ssSecureNotes:v1:',IDLE=5*60*1000;
let account='',storageKey='',raw=null,restoreEnvelope=null,key=null,salt=null,notes=[],editing=null,epoch=0,busy=false,idleTimer=null;
const setMsg=(message='',error=false)=>{$('message').textContent=message;$('message').dataset.error=String(error);};
const available=()=>!!key;
function getStored(){return localStorage.getItem(storageKey);}
function setBusy(value){busy=value;for(const id of ['access-action','restore','cancel-restore','backup-locked','save-note','delete-note','copy-note','copy-all','backup','new-note','cancel-edit'])$(id).disabled=value;}
function unavailable(message){$('unavailable-text').textContent=message;$('unavailable').hidden=false;$('locked').hidden=true;$('workspace').hidden=true;$('lock').hidden=true;$('vault-state').textContent='Unavailable';}
function refreshLocked(){
 $('workspace').hidden=true;$('locked').hidden=false;$('lock').hidden=true;$('vault-state').textContent='Locked';
 const creating=raw===null&&!restoreEnvelope;
 $('access-title').textContent=restoreEnvelope?'Unlock encrypted backup':creating?'Create your secure vault':'Unlock your vault';
 $('access-description').textContent=restoreEnvelope?'Enter the original master password to decrypt and restore this backup.':creating?'Choose a strong master password (at least 16 characters) to encrypt your notes. Use a unique passphrase.':'Enter your master password to access your encrypted notes.';
 $('access-action').textContent=restoreEnvelope?'Restore vault':creating?'Create vault':'Unlock';
 $('confirm-row').hidden=!creating;$('confirm-master').required=creating;$('master').minLength=creating?16:1;
 $('restore').hidden=raw!==null||!!restoreEnvelope;$('cancel-restore').hidden=!restoreEnvelope;$('backup-locked').hidden=raw===null;
}
function concealPassword(){$('note-password').type='password';$('reveal').textContent='Show';$('reveal').setAttribute('aria-pressed','false');}
function clearEditor(){editing=null;$('note-form').reset();concealPassword();$('credential-fields').open=false;$('editor').hidden=true;$('copy-note').hidden=true;$('delete-note').hidden=true;}
function clearMaster(){ $('master').value='';$('confirm-master').value='';}
function resetIdle(){clearTimeout(idleTimer);if(key)idleTimer=setTimeout(()=>lock('Vault locked after 5 minutes of inactivity.'),IDLE);}
function lock(message='Vault locked.'){
 epoch++;key=null;salt=null;notes=[];restoreEnvelope=null;clearTimeout(idleTimer);clearMaster();clearEditor();$('search').value='';$('note-list').replaceChildren();$('count').textContent='';$('restore-file').value='';setBusy(false);
 try{raw=getStored();refreshLocked();setMsg(message);}catch{unavailable('Device storage is unavailable.');}
}
function showVault(result){key=result.key;salt=result.salt;notes=result.notes??[];restoreEnvelope=null;clearMaster();$('locked').hidden=true;$('workspace').hidden=false;$('lock').hidden=false;$('vault-state').textContent='Unlocked';render();resetIdle();}
function run(fn){
 if(busy)return;
 const generation=epoch;setBusy(true);
 Promise.resolve().then(()=>fn(generation)).catch(e=>{if(epoch===generation)setMsg(e?.message||'Operation failed.',true);}).finally(()=>{if(epoch===generation){setBusy(false);renderButtons();}});
}
function ensureGeneration(g){if(epoch!==g||document.visibilityState==='hidden')throw Error('Vault was locked. Try again.');}
async function persist(envelope,g,expected){
 const write=()=>{ensureGeneration(g);if(getStored()!==expected)throw Error('Vault changed in another window. Lock and reopen it before saving.');const next=JSON.stringify(validateEnvelope(envelope));localStorage.setItem(storageKey,next);raw=next;};
 if(navigator.locks?.request)await navigator.locks.request(storageKey,{mode:'exclusive'},write);else write();
}
function renderButtons(){if(!key)return;$('copy-all').disabled=busy||notes.length===0;$('new-note').disabled=busy||notes.length>=200;}
function render(){
 if(!key)return;const query=$('search').value.trim().toLocaleLowerCase(),list=$('note-list');list.replaceChildren();
 const visible=notes.filter(n=>!query||[n.title,n.body,n.username].some(v=>v.toLocaleLowerCase().includes(query))).sort((a,b)=>b.updated.localeCompare(a.updated));
 $('count').textContent=query?visible.length+' of '+notes.length:'('+notes.length+')';
 if(!visible.length){const p=document.createElement('div');p.className='empty';p.textContent=query?'No matching notes.':'No notes yet. Add your first note.';list.append(p);}
 for(const n of visible){const b=document.createElement('button');b.type='button';b.className='note-row';b.setAttribute('aria-pressed',String(editing===n.id));const title=document.createElement('span'),date=document.createElement('span');title.className='note-title';title.textContent=n.title;date.className='note-date';const d=new Date(n.updated);date.textContent=Number.isNaN(+d)?'':d.toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'});b.append(title,date);b.onclick=()=>openEditor(n);list.append(b);}
 renderButtons();
}
function dirty(){
 if($('editor').hidden)return false;const n=notes.find(x=>x.id===editing);
 return ['title','body','username','password'].some(f=>$('note-'+f).value!==(n?.[f]||''));
}
function mayClose(){return !dirty()||confirm('Discard unsaved changes to this note?');}
function openEditor(n){
 if(!available()||busy||!mayClose())return;clearEditor();editing=n?.id??null;$('editor-title').textContent=n?'Edit note':'Add note';
 for(const f of ['title','body','username','password'])$('note-'+f).value=n?.[f]||'';
 $('credential-fields').open=!!(n?.username||n?.password);$('copy-note').hidden=!n;$('delete-note').hidden=!n;$('editor').hidden=false;render();$('note-title').focus({preventScroll:true});$('editor').scrollIntoView({block:'nearest'});
}
function copyText(n){return [n.title,n.username?'Username: '+n.username:'',n.password?'Password: '+n.password:'',n.body].filter(Boolean).join('\n');}
async function copyNotes(selected,g){
 if(!selected.length)return;
 if(!navigator.clipboard?.writeText)throw Error('Clipboard access is unavailable in this browser.');
 // Clipboard is deliberately plaintext; never copy without confirmation.
 if(!confirm('Copy '+(selected.length===1?'this note':'all '+selected.length+' notes')+' as plain text, including any usernames and passwords? Clipboard history and other apps may retain this information.'))return;
 ensureGeneration(g);await navigator.clipboard.writeText(selected.map(copyText).join('\n\n--------------------\n\n'));ensureGeneration(g);setMsg('Copied. Clear your clipboard and clipboard history after use.');resetIdle();
}
function downloadBackup(){
 try{if(!raw)throw Error('No encrypted vault to back up.');const envelope=validateEnvelope(JSON.parse(raw));const url=URL.createObjectURL(new Blob([JSON.stringify(envelope,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='SmartSplit_Secure_Notes_Backup_'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);setMsg('Encrypted backup downloaded. You still need your master password.');}
 catch(e){setMsg(e.message||'Unable to download backup.',true);}
}
function initialize(){
 try{account=sessionStorage.getItem(SESSION)||'';if(!account||account.length>256){unavailable('Open Secure Notes from the signed-in SmartSplit navigation menu.');return;}if(!globalThis.isSecureContext||!globalThis.crypto?.subtle){unavailable('This browser does not support secure encryption in the current context.');return;}storageKey=PREFIX+account;raw=getStored();refreshLocked();}
 catch{unavailable('Device storage is unavailable. Please check browser storage permissions.');}
}
$('access-form').addEventListener('submit',e=>{e.preventDefault();if(busy||!storageKey)return;
 const master=$('master').value,confirmation=$('confirm-master').value,expected=raw,backup=restoreEnvelope;clearMaster();
 run(async g=>{
  if(expected===null&&!backup){if(master!==confirmation)throw Error('Master passwords do not match.');const result=await createVault(master);ensureGeneration(g);await persist(result.envelope,g,null);ensureGeneration(g);showVault(result);setMsg('Encrypted vault created. Download an encrypted backup after adding notes.');}
  else {const envelope=backup??validateEnvelope(JSON.parse(expected));const result=await unlockVault(master,envelope);ensureGeneration(g);if(backup)await persist(result.envelope,g,null);else if(getStored()!==expected)throw Error('Vault changed in another window. Reopen this page.');ensureGeneration(g);showVault(result);setMsg(backup?'Encrypted backup restored.':'Vault unlocked.');}
 });
});
$('lock').onclick=()=>lock();
$('search').oninput=render;
$('new-note').onclick=()=>openEditor(null);
$('cancel-edit').onclick=()=>{if(mayClose()){clearEditor();render();}};
$('reveal').onclick=()=>{const show=$('note-password').type==='password';$('note-password').type=show?'text':'password';$('reveal').textContent=show?'Hide':'Show';$('reveal').setAttribute('aria-pressed',String(show));};
$('note-form').addEventListener('submit',e=>{
 e.preventDefault();if(!available()||busy)return;const title=$('note-title').value.trim();if(!title){setMsg('Enter a title.',true);return;}
 const n={id:editing||crypto.randomUUID(),title,body:$('note-body').value,username:$('note-username').value,password:$('note-password').value,updated:new Date().toISOString()};
 const next=editing?notes.map(old=>old.id===editing?n:old):[n,...notes],expected=raw;
 run(async g=>{const envelope=await encryptNotes(key,salt,validateNotes(next));ensureGeneration(g);await persist(envelope,g,expected);ensureGeneration(g);notes=next;clearEditor();render();setMsg('Note saved securely.');resetIdle();});
});
$('delete-note').onclick=()=>{if(!available()||busy||!editing||!confirm('Permanently delete this note from your vault?'))return;
 const next=notes.filter(n=>n.id!==editing),expected=raw;run(async g=>{const envelope=await encryptNotes(key,salt,next);ensureGeneration(g);await persist(envelope,g,expected);ensureGeneration(g);notes=next;clearEditor();render();setMsg('Note deleted. Previous backups may still contain it.');resetIdle();});
};
$('copy-note').onclick=()=>{const n=notes.find(x=>x.id===editing);if(n){if(dirty()){setMsg('Save your changes before copying this note.',true);return;}run(g=>copyNotes([n],g));}};
$('copy-all').onclick=()=>{if(available())run(g=>copyNotes(notes,g));};
$('backup').onclick=$('backup-locked').onclick=downloadBackup;
$('restore').onclick=()=>{if(raw===null&&!busy)$('restore-file').click();};
$('cancel-restore').onclick=()=>{restoreEnvelope=null;clearMaster();refreshLocked();setMsg('Restore cancelled.');};
$('restore-file').onchange=()=>{const f=$('restore-file').files?.[0];$('restore-file').value='';if(!f||raw!==null)return;run(async g=>{if(f.size>3500000)throw Error('Encrypted backup is too large.');const parsed=validateEnvelope(JSON.parse(await f.text()));ensureGeneration(g);if(getStored()!==null)throw Error('An existing vault was found; it will not be overwritten.');restoreEnvelope=parsed;refreshLocked();setMsg('Backup selected. Enter its master password to restore.');});};
for(const event of ['pointerdown','keydown','input'])document.addEventListener(event,()=>{if(key)resetIdle();},{passive:true});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&storageKey)lock('Vault locked when you switched away.');});
window.addEventListener('pagehide',()=>{if(storageKey)lock('Vault locked.');});
window.addEventListener('storage',e=>{if(storageKey&&(e.key===storageKey||e.key===null))lock('Vault changed in another window. Unlock again.');});
initialize();
