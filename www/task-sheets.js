/* Optional one-way Google Sheets monitoring. OAuth tokens stay in memory. */
const SCOPE='https://www.googleapis.com/auth/drive.file';
const API='https://sheets.googleapis.com/v4/spreadsheets';
const CLIENT=/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/;
const ID=/^[A-Za-z0-9_-]{10,}$/;
const key=uid=>'ssTaskSheets:v1:'+uid;
const specs=[
 {id:100,title:'Dashboard',widths:[230,100,130,150,145,155,160]},
 {id:101,title:'Task register',widths:[130,360,135,180,125,115,120,120,120,100,120,180,140,350,350,120,180,180]},
 {id:102,title:'Workload',widths:[220,100,100,110,110,110,110,130,110]},
 {id:103,title:'Follow-up history',widths:[130,330,170,200,460]},
 {id:104,title:'Checklists',widths:[130,330,100,420,120]}
];
const active=t=>!['Completed','Cancelled'].includes(t.status);
const stateList=['To do','In progress','Waiting','Completed','Cancelled'];
const priorityList=['Urgent','High','Normal','Low'];
const dateKey=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const count=(a,f)=>a.filter(f).length;
export function sheetSnapshot(tasks,day=dateKey(),stamp=new Date().toISOString()){
 const late=t=>active(t)&&!!t.due&&t.due<day, due=t=>active(t)&&t.due===day, follow=t=>active(t)&&!!t.follow&&t.follow<=day;
 const open=tasks.filter(active),rows=tasks.slice().sort((a,b)=>Number(active(b))-Number(active(a))||Number(late(b))-Number(late(a))||Number(follow(b))-Number(follow(a))||priorityList.indexOf(a.priority)-priorityList.indexOf(b.priority)||(a.due||'9999').localeCompare(b.due||'9999')||String(a.title).localeCompare(String(b.title)));
 const schedule=t=>!active(t)?t.status:late(t)?'Overdue':due(t)?'Due today':!t.due?'No due date':'Upcoming';
 const group=field=>[...new Set(rows.map(t=>t[field]||'Not assigned'))].map(label=>{const r=rows.filter(t=>(t[field]||'Not assigned')===label),o=r.filter(active);return [label,r.length,o.length,count(o,t=>t.status==='To do'),count(o,t=>t.status==='In progress'),count(o,t=>t.status==='Waiting'),count(o,late),count(o,follow),count(r,t=>t.status==='Completed')];}).sort((a,b)=>b[2]-a[2]||a[0].localeCompare(b[0]));
 const dashboard=[['SmartSplit live task dashboard'],['Last successful update (UTC)',stamp],['Report date',day],['Metric','Count','Status','Count','Open priority','Count'],['Total tasks',tasks.length,stateList[0],count(tasks,t=>t.status===stateList[0]),priorityList[0],count(open,t=>t.priority===priorityList[0])],['Open tasks',open.length,stateList[1],count(tasks,t=>t.status===stateList[1]),priorityList[1],count(open,t=>t.priority===priorityList[1])],['Due today',count(open,due),stateList[2],count(tasks,t=>t.status===stateList[2]),priorityList[2],count(open,t=>t.priority===priorityList[2])],['Overdue',count(open,late),stateList[3],count(tasks,t=>t.status===stateList[3]),priorityList[3],count(open,t=>t.priority===priorityList[3])],['Follow-up due',count(open,follow),stateList[4],count(tasks,t=>t.status===stateList[4])],['No follow-up date',count(open,t=>!t.follow)],[],['Open tasks (first 30 by urgency and due date)'],['Task','Status','Priority','Responsible','Project','Due','Follow-up'],...rows.filter(active).slice(0,30).map(t=>[t.title,t.status,t.priority,t.owner,t.project,t.due,t.follow])];
 if(!open.length)dashboard.push(['No open tasks']);
 dashboard.push([],['SmartSplit is the source of truth. These managed tabs are replaced on sync. Use Task register for all records.']);
 const register=[['Task ID','Task / description','Project','Responsible','Status','Priority','Start','Due','Follow-up','Due time','Schedule','Reference','Category','Next action','Details / pending issues','Completed','Created UTC','Updated UTC'],...rows.map(t=>[t.id,t.title,t.project,t.owner,t.status,t.priority,t.start,t.due,t.follow,t.time,schedule(t),t.reference,t.category,t.next,t.details,t.completed,t.created,t.updated])];
 const groupHeader=['Responsible / project','Total','Open','To do','In progress','Waiting','Overdue','Follow-up due','Completed'];
 const ownerGroups=group('owner'),projectGroups=group('project');
 const workload=[['Workload by responsible person'],groupHeader,...ownerGroups,[],['Workload by project'],groupHeader,...projectGroups];
 const history=[['Task ID','Task','Responsible','Recorded at (UTC)','Update or follow-up note'],...rows.flatMap(t=>(t.history||[]).map(h=>[t.id,t.title,t.owner,h.at,h.message]))];
 const checklist=[['Task ID','Task','Item','Checklist item','Status'],...rows.flatMap(t=>(t.checklist||[]).map((c,i)=>[t.id,t.title,i+1,c.text,c.done?'Completed':'Open']))];
 return [
  {...specs[0],rows:dashboard,headers:[0,3,11,12],freeze:3},
  {...specs[1],rows:register,headers:[0],freeze:1},
  {...specs[2],rows:workload,headers:[0,1,ownerGroups.length+3,ownerGroups.length+4],freeze:2},
  {...specs[3],rows:history,headers:[0],freeze:1},
  {...specs[4],rows:checklist,headers:[0],freeze:1}
 ];
}
const teal={red:.09,green:.30,blue:.27},white={red:1,green:1,blue:1};
const colors={'To do':[.91,.93,.95],'In progress':[.86,.91,1],Waiting:[1,.94,.80],Completed:[.85,.95,.89],Cancelled:[.93,.93,.94],Urgent:[.98,.86,.84],High:[1,.94,.81],Overdue:[.98,.86,.84],'Due today':[1,.94,.81]};
function cell(v,head){
 const color=Object.hasOwn(colors,v)?colors[v]:null,format=head?{backgroundColor:teal,textFormat:{foregroundColor:white,bold:true},wrapStrategy:'WRAP'}:{wrapStrategy:'WRAP',verticalAlignment:'MIDDLE',...(color?{backgroundColor:{red:color[0],green:color[1],blue:color[2]},textFormat:{bold:true}}:{})};
 const value=v===null||v===undefined||v===''?{}:typeof v==='number'?{userEnteredValue:{numberValue:v}}:{userEnteredValue:{stringValue:String(v)}};
 return {...value,userEnteredFormat:format};
}
export function buildBatch(snapshot){
 const requests=[];
 for(const s of snapshot){
  const nr=Math.max(20,s.rows.length),nc=s.widths.length,range={sheetId:s.id,startRowIndex:0,endRowIndex:nr,startColumnIndex:0,endColumnIndex:nc};
  requests.push({updateSheetProperties:{properties:{sheetId:s.id,gridProperties:{rowCount:nr,columnCount:nc,frozenRowCount:s.freeze,hideGridlines:true}},fields:'gridProperties.rowCount,gridProperties.columnCount,gridProperties.frozenRowCount,gridProperties.hideGridlines'}});
  // All owned tabs are replaced in one atomic operation. String values are never parsed as formulas.
  requests.push({updateCells:{range,rows:s.rows.map((row,i)=>({values:Array.from({length:nc},(_,j)=>cell(row[j],s.headers.includes(i)))})),fields:'userEnteredValue,userEnteredFormat'}});
  s.widths.forEach((pixelSize,i)=>requests.push({updateDimensionProperties:{range:{sheetId:s.id,dimension:'COLUMNS',startIndex:i,endIndex:i+1},properties:{pixelSize},fields:'pixelSize'}}));
  requests.push({autoResizeDimensions:{dimensions:{sheetId:s.id,dimension:'ROWS',startIndex:0,endIndex:Math.max(1,s.rows.length)}}});
 }
 return {requests};
}
const sheetUrl=id=>'https://docs.google.com/spreadsheets/d/'+encodeURIComponent(id)+'/edit#gid=100';
let gisPromise;
function loadGIS(){
 if(window.google?.accounts?.oauth2)return Promise.resolve();
 if(!gisPromise)gisPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';script.async=true;script.onload=()=>window.google?.accounts?.oauth2?resolve():reject(Error('Google authorization did not load.'));script.onerror=()=>{script.remove();reject(Error('Could not load Google authorization. Check your connection.'));};document.head.append(script);
 }).catch(e=>{gisPromise=null;throw e;});
 return gisPromise;
}
export function mountTaskSheets(root,{getTasks,canSync}){
 root.innerHTML=`<div class="task-actions"><button type="button" class="task-secondary" data-gs="setup">Open in Google Sheets</button></div>
 <div data-gs="panel" hidden style="border:1px solid #cbd9d3;border-radius:10px;padding:10px;margin:8px 0">
 <h3 style="margin:0 0 6px">Live Google Sheets monitoring</h3><p style="font-size:12px">Connect a Google account to create a private monitoring workbook. This is a one-way mirror of tasks on this device. The managed tabs are replaced whenever SmartSplit syncs. Do not edit or add data to those tabs; use separate tabs for your own notes.</p>
 <label style="font-size:12px">Google OAuth web client ID<input data-gs="client" type="text" autocomplete="off" spellcheck="false" placeholder="…apps.googleusercontent.com"></label>
 <details><summary>First-time Google setup</summary><ol style="font-size:12px"><li>Open <a href="https://console.cloud.google.com/apis/library/sheets.googleapis.com" target="_blank" rel="noopener noreferrer">Google Cloud</a>, create a project and enable the Google Sheets API.</li><li>Configure Google Auth Platform branding and audience (add your Google account as a test user if the app is in testing). Add the <code>https://www.googleapis.com/auth/drive.file</code> scope.</li><li>Create a <a href="https://console.cloud.google.com/auth/clients" target="_blank" rel="noopener noreferrer">Web application OAuth client</a>. Add <code>https://1990sajith.github.io</code> as an authorized JavaScript origin.</li><li>Copy only the client ID above, not a client secret. Authorize your Google account.</li></ol></details>
 <div class="task-actions"><button type="button" data-gs="connect">Connect Google account</button><button type="button" class="task-secondary" data-gs="sync" disabled>Sync now</button><button type="button" class="task-secondary" data-gs="disconnect" disabled>Disconnect</button><button type="button" class="task-secondary" data-gs="forget" disabled>Unlink sheet</button></div>
 <p data-gs="status" role="status" aria-live="polite" style="font-size:12px;overflow-wrap:anywhere"></p><a data-gs="link" target="_blank" rel="noopener noreferrer" hidden>Open live spreadsheet ↗</a><p style="font-size:11px">Automatic sync works while SmartSplit is open and Google authorization is valid. Reconnect after reload or token expiry. Disconnect does not delete the spreadsheet.</p></div>`;
 const q=n=>root.querySelector('[data-gs="'+n+'"]'),panel=q('panel'),connect=q('connect'),syncButton=q('sync'),disconnect=q('disconnect'),client=q('client'),link=q('link'),status=q('status');
 let uid=null,config={},access='',expires=0,epoch=0,timer=null,expiryTimer=null,busy=false,dirty=false,abort=null,authorizing=false;
 const authorized=()=>!!access&&Date.now()<expires;
 function readConfig(){try{const c=JSON.parse(localStorage.getItem(key(uid))||'{}');return {clientId:CLIENT.test(c.clientId||'')?c.clientId:'',spreadsheetId:ID.test(c.spreadsheetId||'')?c.spreadsheetId:'',lastSync:typeof c.lastSync==='string'?c.lastSync:''};}catch{return {};}}
 function persist(){if(uid)localStorage.setItem(key(uid),JSON.stringify(config));}
 function show(message){status.textContent=message;link.hidden=!config.spreadsheetId;if(config.spreadsheetId)link.href=sheetUrl(config.spreadsheetId);else link.removeAttribute('href');syncButton.disabled=!authorized()||busy;connect.disabled=busy||authorizing||authorized()||!uid;disconnect.disabled=!uid||(!authorized()&&!authorizing);client.disabled=authorized()||busy||authorizing||!!config.spreadsheetId;q('forget').disabled=!uid||busy||authorizing||!config.spreadsheetId;}
 function stop(){epoch++;clearTimeout(timer);clearTimeout(expiryTimer);abort?.abort();abort=null;access='';expires=0;busy=false;dirty=false;authorizing=false;}
 function account(next){if(next===uid)return;stop();uid=next||null;config=uid?readConfig():{};client.value=config.clientId||'';panel.hidden=true;show(config.spreadsheetId?'Saved spreadsheet. Reconnect to resume live updates.'+(config.lastSync?' Last sync: '+new Date(config.lastSync).toLocaleString():''):'Not connected.');}
 async function api(path='',method='GET',body,signal){
  const r=await fetch(API+path,{method,headers:{Authorization:'Bearer '+access,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal,cache:'no-store'});
  if(!r.ok){const e=Error(r.status===401?'Google authorization expired. Reconnect to resume.':r.status===403?'Google denied access. Check API setup, selected account and consent.':r.status===404?'The saved spreadsheet is unavailable. Reconnect with its original Google account.':r.status===429?'Google sync limit reached. Try again shortly.':'Google Sheets update failed ('+r.status+').');e.status=r.status;throw e;}
  return r.json();
 }
 function schedule(){dirty=true;if(!authorized()||!uid||!canSync()||busy)return;clearTimeout(timer);timer=setTimeout(run,1200);}
 async function run(){
  if(!uid||!authorized()||busy||!canSync())return;
  const tokenEpoch=epoch,owner=uid;busy=true;dirty=false;abort=new AbortController();const signal=abort.signal;show('Syncing tasks to Google Sheets…');
  const current=()=>tokenEpoch===epoch&&owner===uid&&!signal.aborted;
  try{
   if(!config.spreadsheetId){
    const created=await api('','POST',{properties:{title:'SmartSplit – Live task monitor'},sheets:specs.map(s=>({properties:{sheetId:s.id,title:s.title,gridProperties:{rowCount:20,columnCount:s.widths.length}}}))},signal);
    if(!current())return;if(!ID.test(created.spreadsheetId||''))throw Error('Google did not return a spreadsheet ID.');config.spreadsheetId=created.spreadsheetId;persist();
   }
   const meta=await api('/'+encodeURIComponent(config.spreadsheetId)+'?fields=sheets(properties(sheetId,title))','GET',null,signal);
   if(!current())return;
   if(!specs.every(s=>meta.sheets?.some(v=>v.properties?.sheetId===s.id&&v.properties?.title===s.title)))throw Error('Managed spreadsheet tabs were renamed or removed. Restore their original names before syncing.');
   const stamp=new Date().toISOString(),snapshot=sheetSnapshot(getTasks(),dateKey(),stamp),batch=buildBatch(snapshot);
   if(JSON.stringify(batch).length>8_000_000)throw Error('Task history is too large for a single live update. Export the full Excel report instead.');
   await api('/'+encodeURIComponent(config.spreadsheetId)+':batchUpdate','POST',batch,signal);
   if(!current())return;config.lastSync=stamp;persist();show('Live sheet updated: '+new Date(stamp).toLocaleString());
  }catch(e){
   if(!current())return;if(e.status===401){access='';expires=0;}show(e.message||'Unable to sync. Your local tasks remain saved.');
  }finally{
   if(current()){busy=false;abort=null;show(status.textContent);if(dirty&&authorized())schedule();}
  }
 }
 q('setup').onclick=()=>{panel.hidden=!panel.hidden;if(!panel.hidden){loadGIS().catch(e=>show(e.message));if(config.spreadsheetId)show(authorized()?'Live connection active. '+(config.lastSync?'Last sync: '+new Date(config.lastSync).toLocaleString():''):'Open the saved spreadsheet or reconnect to resume sync.');}};
 connect.onclick=()=>{
  if(!uid||busy||authorizing||authorized())return;const cid=client.value.trim();
  if(!CLIENT.test(cid)){show('Enter a valid Google OAuth web client ID from your Google Cloud project.');return;}
  if(!window.google?.accounts?.oauth2){show('Loading Google authorization. Click Connect again when ready.');loadGIS().then(()=>show('Google authorization ready. Click Connect again.')).catch(e=>show(e.message));return;}
  if(config.spreadsheetId&&config.clientId!==cid){show('Disconnect the saved spreadsheet before changing the OAuth client ID.');return;}
  const session=++epoch,owner=uid;authorizing=true;show('Choose your Google account and grant access.');
  const valid=()=>session===epoch&&owner===uid;
  const finishError=e=>{if(!valid())return;authorizing=false;show(e||'Google authorization cancelled.');};
  try{
   const tc=window.google.accounts.oauth2.initTokenClient({client_id:cid,scope:SCOPE,include_granted_scopes:false,callback:r=>{
    if(!valid())return;authorizing=false;
    if(r.error||!r.access_token||!window.google.accounts.oauth2.hasGrantedAllScopes(r,SCOPE)){show('Google authorization was not granted.');return;}
    access=r.access_token;expires=Date.now()+Math.max(0,Number(r.expires_in||0)-30)*1000;if(!authorized()){access='';show('Google authorization expired. Try again.');return;}
    config.clientId=cid;try{persist();}catch{access='';show('Could not save the connection on this device.');return;}
    clearTimeout(expiryTimer);expiryTimer=setTimeout(()=>{if(valid()){access='';expires=0;show('Google authorization expired. Reconnect to resume.');}},Math.max(0,expires-Date.now()));show('Google connected. Preparing the live workbook…');run();
   },error_callback:e=>finishError(e.type==='popup_closed'?'Google sign-in was cancelled.':'Google sign-in could not open. Allow pop-ups and try again.')});
   tc.requestAccessToken({prompt:'select_account'});
  }catch(e){finishError(e.message);}
 };
 syncButton.onclick=()=>{clearTimeout(timer);run();};
 disconnect.onclick=()=>{
  if(!uid||!confirm('Disconnect Google Sheets? Your existing spreadsheet will remain in Google Drive, but will no longer update.'))return;
  stop();show('Disconnected. Reconnect to update the same spreadsheet. The Google spreadsheet was not deleted.');
 };
 q('forget').onclick=()=>{if(!uid||busy||!config.spreadsheetId||!confirm('Unlink this monitoring spreadsheet? It will remain in Google Drive. A new workbook will be created next time you connect.'))return;stop();config={clientId:client.value.trim()};try{persist();show('Sheet unlinked. Connect to create a new monitoring workbook.');}catch{show('Could not clear the saved connection. Reload and try again.');}};
 window.addEventListener('online',()=>{if(authorized()&&uid&&canSync())schedule();});
 return {account,changed:schedule};
}
