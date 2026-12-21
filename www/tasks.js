import {numberTasks} from './task-numbering.js?v=85030';
import {mountTaskSheets} from './task-sheets.js?v=85030';
/* Private account task planner, with durable local cache and owner-only cloud sync. */
const statuses=['To do','In progress','Waiting','Completed','Cancelled'];
const priorities=['Urgent','High','Normal','Low'];
const categories=['Work','Personal','Study','Meeting','Other'];
const maxTasks=1000;
export const dayKey=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const active=t=>!['Completed','Cancelled'].includes(t.status);
const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const clean=(v,max=240)=>typeof v==='string'?v.trim().slice(0,max):'';
const date=v=>validDate(v)?v:'';
export function normalizeTask(t){
 if(!t||typeof t!=='object'||!clean(t.id,100)||!clean(t.title,160))return null;
 return {id:clean(t.id,100),title:clean(t.title,160),project:clean(t.project,120),owner:clean(t.owner,120),reference:clean(t.reference,160),category:categories.includes(t.category)?t.category:'Other',priority:priorities.includes(t.priority)?t.priority:'Normal',status:statuses.includes(t.status)?t.status:'To do',start:date(t.start),due:date(t.due),time:/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)?t.time:'',follow:date(t.follow),details:clean(t.details,4000),next:clean(t.next,1000),created:clean(t.created,40),updated:clean(t.updated,40),completed:date(t.completed),checklist:Array.isArray(t.checklist)?t.checklist.slice(0,30).map(x=>({text:clean(x?.text,200),done:x?.done===true})).filter(x=>x.text):[],history:Array.isArray(t.history)?t.history.slice(0,100).map(x=>({at:clean(x?.at,40),message:clean(x?.message,1200)})).filter(x=>x.message):[]};
}
export const taskFilters={
 all:()=>true,pending:active,today:(t,d)=>active(t)&&[t.start,t.due].includes(d),
 overdue:(t,d)=>active(t)&&!!t.due&&t.due<d,
 follow:(t,d)=>active(t)&&!!t.follow&&t.follow<=d,
 upcoming:(t,d)=>active(t)&&[t.due,t.start,t.follow].some(x=>x>d),
 completed:t=>t.status==='Completed',cancelled:t=>t.status==='Cancelled',
 waiting:t=>t.status==='Waiting',todo:t=>t.status==='To do',progress:t=>t.status==='In progress',day:(t,d)=>[t.start,t.due,t.follow,t.completed].includes(d)
};
export function taskStats(rows,d=dayKey()){return Object.fromEntries(Object.entries(taskFilters).map(([k,f])=>[k,rows.filter(t=>f(t,d)).length]));}
const fold=v=>String(v||'').trim().toLocaleLowerCase();
const valueKey=v=>fold(v)?'v:'+fold(v):'missing';
export const taskOwnerParts=t=>[...new Set(String(t.owner||'').split(/[,;/]/).map(x=>x.trim()).filter(Boolean))];
const nextDays=(day,n)=>{const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+n);return dayKey(d);};
export function filterTaskScope(rows,filters={},day=dayKey()){
 const {owner='',project='',category='',priority='',due='',follow='',from='',to='',search=''}=filters;
 const terms=fold(search).split(/\s+/).filter(Boolean),taskNumber=fold(search).match(/^task\s*0*(\d+)$/),end=nextDays(day,7);
 return rows.filter(t=>{
  if(owner){const parts=taskOwnerParts(t);if(owner==='missing'?parts.length:!parts.some(p=>valueKey(p)===owner))return false;}
  if(project&&valueKey(t.project)!==project)return false;
  if(category&&t.category!==category)return false;
  if(priority&&t.priority!==priority)return false;
  if(due==='overdue'&&!(active(t)&&t.due&&t.due<day))return false;
  if(due==='today'&&t.due!==day)return false;
  if(due==='week'&&!(t.due&&t.due>=day&&t.due<=end))return false;
  if(due==='upcoming'&&!(t.due&&t.due>day))return false;
  if(due==='missing'&&t.due)return false;
  if(follow==='due'&&!(active(t)&&t.follow&&t.follow<=day))return false;
  if(follow==='scheduled'&&!(t.follow&&t.follow>day))return false;
  if(follow==='missing'&&t.follow)return false;
  if(from&&(!t.due||t.due<from))return false;
  if(to&&(!t.due||t.due>to))return false;
  if(taskNumber){if(t.reportId!=='Task '+String(Number(taskNumber[1])).padStart(2,'0'))return false;}
  else if(terms.length){const haystack=fold([t.reportId,t.title,t.project,t.owner,t.reference,t.details,t.next,t.category,t.status,t.priority,t.start,t.due,t.follow,t.time,...(t.history||[]).map(x=>x.message),...(t.checklist||[]).map(x=>x.text)].join(' '));if(!terms.every(term=>haystack.includes(term)))return false;}
  return true;
 });
}
export function taskCSV(rows,day=dayKey()){
 const fields=['reportId','title','project','category','owner','reference','priority','status','start','due','time','follow','details','next','completed','created','updated','checklist','history'];
 const cell=v=>'"'+String(v??'').replace(/^([\s]*[=+\-@])/,"'$1").replace(/"/g,'""')+'"';
 return '\uFEFF'+[fields.map(k=>cell(k==='reportId'?'Task ID':k)).join(','),...numberTasks(rows,day).map(t=>fields.map(k=>cell(k==='history'?t.history.map(x=>x.at+' '+x.message).join('\n'):k==='checklist'?t.checklist.map(x=>(x.done?'[x] ':'[ ] ')+x.text).join('\n'):t[k])).join(','))].join('\r\n');
}
function el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}
function button(label,cls='',fn){const b=el('button',cls,label);b.type='button';b.onclick=fn;return b;}
const now=()=>new Date().toISOString();
const uidKey=uid=>'ssTasks:v1:'+uid;
const syncKey=uid=>'ssTasks:v2:'+uid;
const newId=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const labels={today:'Today',overdue:'Overdue',follow:'Follow-up due',pending:'Open tasks',waiting:'Waiting',completed:'Completed',all:'All tasks',upcoming:'Upcoming',cancelled:'Cancelled',todo:'To do',progress:'In progress',day:'Selected date'};
const fmt=d=>d?new Date(d+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'}):'Not set';
const shortDate=d=>d?new Date(d+'T12:00:00').toLocaleDateString(undefined,{day:'numeric',month:'short',...(d.slice(0,4)!==dayKey().slice(0,4)?{year:'numeric'}:{})}):'—';
const statusTone=t=>({'To do':'todo','In progress':'progress','Waiting':'waiting','Completed':'done','Cancelled':'cancelled'}[t.status]);
const log=(t,message)=>[{at:now(),message},...t.history].slice(0,100);
const stylesheet=`
#ssTasks{padding:14px!important;container-type:inline-size}
#ssTasks h2{margin:0;font-size:21px}#ssTasks h3{margin:10px 0 5px}
#ssTasks .task-head{display:flex;align-items:center;justify-content:space-between;gap:10px}
#ssTasks .task-head button{width:auto;white-space:nowrap;margin:0}
#ssTasks .task-head-actions{display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end} @container (max-width:420px){#ssTasks .task-head{align-items:flex-start;flex-direction:column}#ssTasks .task-head-actions{width:100%;justify-content:flex-start}#ssTasks .task-head-actions button{flex:1}}
#ssTasks .task-date{font-size:12px;opacity:.75;display:block;margin:3px 0 12px}
#ssTasks .task-metrics{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}
#ssTasks .task-metric{background:var(--ss-pale,#e7f4ef);color:var(--ss-accent,#087d62);border:1px solid transparent;border-radius:12px;display:flex;flex-direction:column;align-items:start;font-size:11px;padding:9px;margin:0;text-align:start;line-height:1.35}
#ssTasks .task-metric strong{font-size:22px;font-variant-numeric:tabular-nums}#ssTasks .task-metric[aria-pressed=true]{border-color:currentColor;box-shadow:inset 0 0 0 1px currentColor}
#ssTasks .task-metric[data-filter=overdue]{background:#fae5e3;color:#9c2921}#ssTasks .task-metric[data-filter=follow]{background:#fff0d8;color:#875700}#ssTasks .task-metric[data-filter=waiting]{background:#eae8f9;color:#524995}
#ssTasks .task-toolbar{display:grid;grid-template-columns:2fr 1fr;gap:7px;margin:12px 0 5px}
#ssTasks .task-toolbar input,#ssTasks .task-toolbar select{min-width:0;margin:0;font-size:14px}
#ssTasks .task-summary{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:10px 0}
#ssTasks .task-summary h3{margin:0}
#ssTasks .task-list{display:grid;gap:8px}
#ssTasks .task-card{border:1px solid var(--ss-border,#dce7e1);border-radius:12px;padding:12px;overflow-wrap:anywhere}
#ssTasks .task-card.task-late{border-inline-start:4px solid #c3473b}
#ssTasks .task-title{display:flex;gap:8px;align-items:start;justify-content:space-between}
#ssTasks .task-title strong{min-width:0;font-size:15px}
#ssTasks .task-chips{display:flex;gap:5px;flex-wrap:wrap;margin:7px 0}
#ssTasks .task-chip{font-size:11px;background:var(--ss-pale,#e7f4ef);color:var(--ss-accent,#087d62);padding:3px 7px;border-radius:6px}
#ssTasks .task-chip.alert{background:#fae5e3;color:#9c2921}#ssTasks .task-chip.warn{background:#fff0d8;color:#875700}
#ssTasks .task-meta{font-size:12px;line-height:1.55;opacity:.84;margin:5px 0}
#ssTasks .task-next{font-size:13px;margin:7px 0;white-space:pre-wrap}
#ssTasks .task-actions{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 0}
#ssTasks .task-actions button{width:auto;flex:1 1 auto;font-size:12px;min-height:40px;margin:0;padding:7px 10px}
#ssTasks .task-secondary{background:transparent;color:var(--ss-accent,#087d62);border:1px solid var(--ss-border,#b9cec4)}
#ssTasks .task-danger{background:transparent;color:#b42318;border:1px solid #b42318}
#ssTasks .task-editor{border:1px solid var(--ss-border,#c9d9d2);border-radius:14px;margin:12px 0;padding:12px;scroll-margin-top:95px}
#ssTasks .task-formgrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:5px 10px}
#ssTasks .task-formgrid label{min-width:0}#ssTasks .task-formgrid .wide{grid-column:1/-1}
#ssTasks input,#ssTasks select,#ssTasks textarea{width:100%;min-width:0;max-width:100%;font-size:16px}
#ssTasks textarea{resize:vertical;min-height:68px}
#ssTasks .task-check{display:flex;align-items:start;gap:8px;font-weight:400;margin:5px 0}
#ssTasks .task-check input{width:20px;height:20px;flex:none;padding:0;margin:1px 0}
#ssTasks .task-history{font-size:12px;white-space:pre-wrap;margin:6px 0}
#ssTasks .task-empty{border:1px dashed var(--ss-border,#cbd9d3);border-radius:12px;padding:24px;text-align:center}
#ssTasks .task-storage{margin-top:14px;font-size:12px}
#ssTasks .task-status{font-size:13px;min-height:18px;margin:8px 0;overflow-wrap:anywhere}
#ssTasks .task-status[data-error=true]{color:#b42318}
body.ssDark #ssTasks .task-secondary{color:#a7e5cf}
body.ssDark #ssTasks .task-danger,body.ssDark #ssTasks .task-status[data-error=true]{color:#fca5a5}
@container (min-width:620px){#ssTasks .task-metrics{grid-template-columns:repeat(6,minmax(0,1fr))}}

/* Compact register: one expandable row per task, no repeated action bars. */
#ssTasks .task-date{margin:2px 0 8px}
#ssTasks .task-metrics{gap:5px}
#ssTasks .task-metric{padding:6px 8px;min-height:44px;border-radius:9px}
#ssTasks .task-metric strong{font-size:18px}
#ssTasks .task-toolbar{gap:5px;margin:6px 0 4px}
#ssTasks .task-toolbar input,#ssTasks .task-toolbar select{min-height:40px;padding:6px 8px}
#ssTasks .task-status:empty{display:none}
#ssTasks .task-status:not(:empty){min-height:0;margin:6px 0 3px}
#ssTasks .task-summary{margin:8px 0 5px}
#ssTasks .task-list{display:block;border:1px solid var(--ss-border,#dce7e1);border-radius:10px;overflow:hidden}
#ssTasks .task-list:has(.task-empty){border:0}
#ssTasks .task-register-head,#ssTasks .task-register-row{display:grid;grid-template-columns:minmax(0,2.5fr) minmax(0,1.05fr) minmax(0,.7fr) minmax(0,1fr) minmax(0,1.2fr) 12px;gap:7px;align-items:center}
#ssTasks .task-register-head{background:var(--ss-pale,#e7f4ef);color:var(--ss-accent,#087d62);padding:7px 9px;font-size:10px;font-weight:700}
#ssTasks details.task-card{margin:0;padding:0;border:0;border-radius:0;border-bottom:1px solid var(--ss-border,#dce7e1)}
#ssTasks details.task-card:last-child{border-bottom:0}
#ssTasks details.task-card.task-late{box-shadow:inset 3px 0 #c3473b}
#ssTasks .task-register-row{cursor:pointer;list-style:none;min-height:48px;padding:7px 9px;line-height:1.25;font-size:12px;font-weight:400}
#ssTasks .task-register-row::-webkit-details-marker{display:none}
#ssTasks .task-register-row::marker{content:''}
#ssTasks .task-register-row:focus-visible{outline:2px solid var(--ss-accent,#087d62);outline-offset:-2px}
#ssTasks .task-register-row:hover,#ssTasks details[open]>.task-register-row{background:var(--ss-pale,#f4f8f6)}
#ssTasks .task-name{min-width:0;overflow-wrap:anywhere}
#ssTasks .task-name strong{display:block;font-size:12px;line-height:1.35}
#ssTasks .task-subtitle{display:block;opacity:.76;font-size:10px;font-weight:400;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ssTasks .task-chip{display:inline-block;font-size:10px;line-height:1.3;font-weight:600;padding:3px 6px;white-space:normal;overflow-wrap:anywhere}
#ssTasks .state-todo{background:#e9edf2;color:#46566b}
#ssTasks .state-progress{background:#dceafe;color:#174e9f}
#ssTasks .state-waiting{background:#ffedcc;color:#865100}
#ssTasks .state-done{background:#d9f2e3;color:#176548}
#ssTasks .state-cancelled{background:#eeeef0;color:#61636d}
#ssTasks .priority-urgent,#ssTasks .priority-high{background:#fae5e3;color:#9c2921}
#ssTasks .priority-low{background:#e9edf2;color:#46566b}
#ssTasks .task-owner,#ssTasks .task-dates{font-size:11px;min-width:0;overflow-wrap:anywhere}
#ssTasks .task-due,#ssTasks .task-follow{display:block;line-height:1.3}
#ssTasks .task-follow{font-size:10px;margin-top:3px;opacity:.82}
#ssTasks .task-due.alert{font-weight:700;color:#b42318}
#ssTasks .task-dates .warn{font-weight:600;color:#8a5800}
#ssTasks .task-chevron{font-size:20px;opacity:.65;line-height:1;text-align:center;transition:transform .15s}
#ssTasks details[open]>.task-register-row .task-chevron{transform:rotate(90deg)}
#ssTasks .task-expanded{border-top:1px solid var(--ss-border,#dce7e1);padding:10px 12px 12px;background:var(--ss-card,#fff)}
#ssTasks .task-inline-status{display:flex;align-items:center;gap:8px;font-size:12px;margin:6px 0}
#ssTasks .task-inline-status select{width:auto;max-width:65%;min-height:40px;padding:5px 8px;margin:0;font-size:14px}
#ssTasks .task-storage{margin-top:9px}
body.ssDark #ssTasks .task-expanded{background:transparent}
body.ssDark #ssTasks .task-due.alert{color:#fca5a5}
body.ssDark #ssTasks .task-dates .warn{color:#f8d28b}
@container (max-width:559px){
 #ssTasks .task-register-head{display:none}
 #ssTasks .task-register-row{grid-template-columns:minmax(0,1fr) minmax(0,88px) 12px;gap:3px 6px;padding:8px 9px;min-height:58px}
 #ssTasks .task-name{grid-area:1/1/2/2}
 #ssTasks .task-status-cell{grid-area:1/2/2/3;text-align:end}
 #ssTasks .task-chevron{grid-area:1/3/4/4;align-self:center}
 #ssTasks .task-owner{grid-area:2/1/3/2}
 #ssTasks .task-owner:not(:empty)::before{content:'Owner: ';opacity:.72}
 #ssTasks .task-prio-cell{grid-area:2/2/3/3;text-align:end}
 #ssTasks .task-dates{grid-area:3/1/4/3;display:flex;gap:6px;flex-wrap:wrap}
 #ssTasks .task-due::before{content:'Due: ';opacity:.78}
 #ssTasks .task-follow{margin:0}
}

#ssTasks .task-filter-pair{grid-template-columns:repeat(2,minmax(0,1fr))}
#ssTasks .task-filter-options{display:flex;align-items:flex-start;gap:6px;margin:5px 0 3px}
#ssTasks .task-advanced{flex:1;min-width:0;border:1px solid var(--ss-border,#dce7e1);border-radius:9px;padding:0 8px;margin:0}
#ssTasks .task-advanced summary{font-size:12px;line-height:38px;min-height:38px;cursor:pointer}
#ssTasks .task-advanced-count{font-size:11px;color:var(--ss-accent,#087d62)}
#ssTasks .task-reset{flex:none;width:auto;font-size:12px;min-height:40px;margin:0;padding:7px 10px;white-space:nowrap}
#ssTasks .task-reset:disabled{opacity:.45}
#ssTasks .task-range label{font-size:11px;margin:0;min-width:0}
#ssTasks .task-scope-note{display:block;font-size:11px;color:var(--ss-accent,#087d62);margin:4px 0}
#ssTasks .task-scope-note[hidden]{display:none}
@container (max-width:460px){#ssTasks .task-filter-options:has(.task-advanced[open]){display:block}#ssTasks .task-filter-options:has(.task-advanced[open]) .task-reset{margin-top:5px}#ssTasks .task-filter-pair select{font-size:12px}}

/* Filters belong to the register itself, not to a separate dashboard toolbar. */
#ssTasks .task-summary{margin:10px 0 5px;gap:6px;flex-wrap:wrap}
#ssTasks .task-register-tools{display:flex;align-items:center;gap:8px}
#ssTasks .task-register-tools .task-reset{font-size:11px;min-height:32px;padding:4px 8px;white-space:nowrap}
#ssTasks .task-register-shell{border:1px solid var(--ss-border,#dce7e1);border-radius:10px;overflow:visible}
#ssTasks .task-list,#ssTasks .task-list:has(.task-empty){border:0;border-radius:0 0 9px 9px;overflow:hidden}
#ssTasks .task-register-head{position:relative;z-index:4;border-radius:9px 9px 0 0;border-bottom:1px solid var(--ss-border,#dce7e1);gap:7px;padding:0 9px;min-height:34px}
#ssTasks .task-register-head .task-column-filter{position:relative;min-width:0;border:0;border-radius:0;padding:0;margin:0;background:transparent}
#ssTasks .task-column-filter>summary{display:flex;align-items:center;justify-content:space-between;gap:3px;list-style:none;min-height:36px;line-height:1.15;padding:4px 2px;font-size:11px;font-weight:700;cursor:pointer;overflow-wrap:anywhere}
#ssTasks .task-column-filter>summary::marker{content:''}
#ssTasks .task-column-filter>summary::-webkit-details-marker{display:none}
#ssTasks .task-column-filter>summary:focus-visible{outline:2px solid var(--ss-accent,#087d62);outline-offset:-2px;border-radius:4px}
#ssTasks .task-filter-arrow{flex:none;font-size:13px;line-height:1;opacity:.75}
#ssTasks .task-column-active>summary{color:var(--ss-accent,#087d62);box-shadow:inset 0 -2px currentColor}
#ssTasks .task-column-active .task-filter-arrow{opacity:1;font-weight:900}
#ssTasks .task-column-filter[open]>summary{background:var(--ss-card,#fff);border-radius:5px 5px 0 0}
#ssTasks .task-column-menu{position:absolute;top:100%;left:0;width:min(260px,75vw);padding:10px;z-index:12;background:var(--ss-card,#fff);color:var(--ss-text,#263d37);border:1px solid var(--ss-border,#cbd9d3);border-radius:8px;box-shadow:0 8px 24px #162f2926;box-sizing:border-box}
#ssTasks .task-column-menu label{display:block;margin:0 0 6px;font-size:12px;font-weight:600;color:inherit}
#ssTasks .task-column-menu label[hidden]{display:none}
#ssTasks .task-column-menu select,#ssTasks .task-column-menu input{width:100%;min-width:0;margin:3px 0 0;padding:7px 8px;min-height:36px;font-size:13px;font-weight:400}
#ssTasks .task-column-menu .task-column-done{min-height:32px;padding:5px 10px;font-size:12px;margin:2px 0 0;width:100%}
#ssTasks .task-menu-dates{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#ssTasks .task-menu-dates input{font-size:12px;padding:6px 2px}
#ssTasks .task-column-filter[data-column=owner] .task-column-menu,#ssTasks .task-column-filter[data-column=priority] .task-column-menu,#ssTasks .task-column-end .task-column-menu{left:auto;right:0}
body.ssDark #ssTasks .task-column-menu{background:#192b26;color:#e5eee9}
body.ssDark #ssTasks .task-column-filter[open]>summary{background:#192b26}
@container(max-width:559px){
 #ssTasks .task-register-head{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 6px;padding:0 8px}
 #ssTasks .task-register-head>span:last-child{display:none}
 #ssTasks .task-column-filter>summary{min-height:36px;font-size:11px}
 #ssTasks .task-column-filter[data-column=priority] .task-column-menu{left:auto;right:0}
 #ssTasks .task-column-filter[data-column=owner] .task-column-menu{left:0;right:auto}
 #ssTasks .task-column-filter[data-column=status] .task-column-menu,#ssTasks .task-column-end .task-column-menu{left:50%;right:auto;transform:translateX(-50%);width:min(245px,72vw)}
}

/* Visible quick search is part of the task register, not a hidden column menu. */
#ssTasks .task-summary .task-searchbox{position:relative;display:flex;align-items:center;flex:1 1 260px;max-width:520px;min-width:150px;margin-inline-end:auto;gap:0}
#ssTasks .task-searchbox input{box-sizing:border-box;width:100%;min-width:0;min-height:40px;margin:0;padding:8px 38px 8px 36px;padding-inline-start:36px;padding-inline-end:38px;border:1px solid var(--ss-border,#cbd9d3);border-radius:9px;font-size:14px;line-height:1.3}
#ssTasks .task-searchbox input::-webkit-search-cancel-button{-webkit-appearance:none}
#ssTasks .task-searchbox .task-search-icon{position:absolute;inset-inline-start:12px;top:50%;transform:translateY(-58%);width:12px;height:12px;border:1.8px solid currentColor;border-radius:50%;opacity:.65;pointer-events:none;box-sizing:border-box}
#ssTasks .task-searchbox .task-search-icon::after{content:'';position:absolute;width:6px;height:1.8px;background:currentColor;transform:rotate(45deg);transform-origin:left center;left:8px;top:8px;border-radius:1px}
#ssTasks .task-searchbox button.task-search-clear{position:absolute;inset-inline-end:4px;top:50%;transform:translateY(-50%);width:32px;height:32px;min-height:32px;margin:0;padding:0;color:inherit;background:transparent;border:0;font-size:21px;font-weight:500;border-radius:6px}
#ssTasks .task-searchbox button.task-search-clear:hover{background:var(--ss-pale,#e7f4ef)}
body.ssDark #ssTasks .task-searchbox button.task-search-clear:hover{background:#29443e}
#ssTasks .task-searchbox button.task-search-clear[hidden]{display:none!important}
@container(max-width:740px){#ssTasks .task-summary .task-searchbox{order:3;flex:1 1 100%;max-width:none;margin:3px 0 2px}#ssTasks .task-searchbox input{font-size:16px;min-height:44px}}

`;
export function mountTasks(root,{subscribe,verified,connectCloud,onCounts=()=>{}}){
 root.id='ssTasks';root.hidden=true;
 const style=el('style');style.textContent=stylesheet;document.head.append(style);
 root.innerHTML=`<div class="task-head"><h2>Tasks &amp; follow-ups</h2><div class="task-head-actions"><button type="button" class="task-secondary" data-act="excel">↓ Excel report</button><button type="button" data-act="new">+ Add task</button></div></div>
 <small class="task-date"></small><small class="task-sync" role="status" aria-live="polite"></small><div class="task-metrics" aria-label="Task dashboard"></div>
 <form class="task-editor" hidden><h3 class="task-form-title">Add task</h3><div class="task-formgrid">
 <label class="wide">Task title *<input name="title" required maxlength="160" placeholder="e.g. Follow up shop drawing approval"></label>
 <label>Project / area<input name="project" maxlength="120" placeholder="Project name"></label><label>Category<select name="category"></select></label>
 <label>Responsible person<input name="owner" maxlength="120" placeholder="Name / team"></label><label>Reference<input name="reference" maxlength="160" placeholder="RFI, drawing or email"></label>
 <label>Priority<select name="priority"></select></label><label>Status<select name="status"></select></label>
 <label>Task / start date<input name="start" type="date"></label><label>Due date<input name="due" type="date"></label>
 <label>Due time (optional)<input name="time" type="time"></label><label>Next follow-up<input name="follow" type="date"></label>
 <label class="wide">Details / pending issues<textarea name="details" maxlength="4000" placeholder="What needs to be done?"></textarea></label>
 <label class="wide">Next action<textarea name="next" maxlength="1000" placeholder="What will you do next?"></textarea></label>
 <label class="wide">Checklist (one item per line)<textarea name="checklist" maxlength="6000" placeholder="Check drawing&#10;Send to client&#10;Obtain approval"></textarea></label>
 <label class="wide">Update / follow-up note<textarea name="note" maxlength="1200" placeholder="Record today's progress or response"></textarea></label>
 </div><div class="task-actions"><button type="submit">Save task</button><button type="button" class="task-secondary" data-act="cancel">Cancel</button></div></form>
 <div class="task-status" role="status" aria-live="polite"></div>
 <div class="task-summary"><h3>Open tasks</h3><div class="task-searchbox"><span class="task-search-icon" aria-hidden="true"></span><input type="search" class="task-search-input" aria-label="Search task IDs, tasks, people, references and notes" placeholder="Search Task ID, people, references or notes…" autocomplete="off"><button type="button" class="task-search-clear" aria-label="Clear search" title="Clear search" hidden>×</button></div><div class="task-register-tools"><small class="task-count" aria-live="polite"></small><button type="button" class="task-secondary task-reset" data-act="reset-filters">Clear filters</button></div></div>
 <small class="task-scope-note" aria-live="polite" hidden></small>
 <div class="task-register-shell">
 <div class="task-register-head" aria-label="Task list column filters">
  <details class="task-column-filter" data-column="task">
   <summary>Task / project <span class="task-filter-arrow" aria-hidden="true">▾</span></summary>
   <div class="task-column-menu"><label>Project<select aria-label="Filter by project" class="task-project-filter"><option value="">All projects</option></select></label><label>Category<select aria-label="Filter category" class="task-category-filter"><option value="">All categories</option></select></label><button type="button" class="task-secondary task-column-done">Done</button></div>
  </details>
  <details class="task-column-filter" data-column="status">
   <summary>Status <span class="task-filter-arrow" aria-hidden="true">▾</span></summary>
   <div class="task-column-menu"><label>Task status<select aria-label="Filter tasks" class="task-filter"></select></label><label class="task-day" hidden>View tasks on date<input aria-label="Task date filter" type="date"></label><button type="button" class="task-secondary task-column-done">Done</button></div>
  </details>
  <details class="task-column-filter" data-column="priority">
   <summary>Priority <span class="task-filter-arrow" aria-hidden="true">▾</span></summary>
   <div class="task-column-menu"><label>Priority<select aria-label="Filter priority" class="task-priority"><option value="">All priorities</option></select></label><button type="button" class="task-secondary task-column-done">Done</button></div>
  </details>
  <details class="task-column-filter" data-column="owner">
   <summary>Responsible <span class="task-filter-arrow" aria-hidden="true">▾</span></summary>
   <div class="task-column-menu"><label>Responsible person<select aria-label="Filter by responsible person" class="task-owner-filter"><option value="">All responsible people</option></select></label><button type="button" class="task-secondary task-column-done">Done</button></div>
  </details>
  <details class="task-column-filter task-column-end" data-column="dates">
   <summary>Due / follow-up <span class="task-filter-arrow" aria-hidden="true">▾</span></summary>
   <div class="task-column-menu"><label>Due date<select aria-label="Filter due date" class="task-due-filter"><option value="">All due dates</option><option value="today">Due today</option><option value="overdue">Overdue (open)</option><option value="week">Due within 7 days</option><option value="upcoming">Upcoming due dates</option><option value="missing">No due date</option></select></label>
   <label>Follow-up date<select aria-label="Filter follow-up date" class="task-follow-filter"><option value="">All follow-ups</option><option value="due">Follow-up due</option><option value="scheduled">Future follow-ups</option><option value="missing">No follow-up date</option></select></label>
   <div class="task-menu-dates"><label>Due from<input type="date" class="task-due-from" aria-label="Due from"></label><label>Due to<input type="date" class="task-due-to" aria-label="Due to"></label></div>
   <label>Sort tasks<select aria-label="Sort tasks" class="task-sort"><option value="due">Due date</option><option value="priority">Priority</option><option value="updated">Last updated</option><option value="status">Status</option><option value="owner">Responsible person</option><option value="project">Project</option><option value="follow">Follow-up date</option></select></label><button type="button" class="task-secondary task-column-done">Done</button></div>
  </details>
  <span aria-hidden="true"></span>
 </div><div class="task-list"></div></div>
 <details class="task-storage"><summary>Backup &amp; export</summary><p>Tasks sync privately between devices signed in to the same account when cloud access is available. Unsynced changes stay on this device. Existing device tasks are imported without replacing existing cloud tasks. Optional Google Sheets monitoring is a separate export. Due and follow-up alerts appear here when you open SmartSplit.</p><div class="task-actions"><button type="button" class="task-secondary" data-act="csv">Export CSV (Excel)</button><button type="button" class="task-secondary" data-act="backup">Download backup</button><button type="button" class="task-secondary" data-act="restore">Restore backup</button></div><div class="task-sheets"></div><input type="file" accept=".json,application/json" hidden></details>`;
 const q=s=>root.querySelector(s),form=q('form'),fields=form.elements,metrics=q('.task-metrics'),list=q('.task-list'),filter=q('.task-filter'),priority=q('.task-priority'),search=q('.task-search-input'),clearSearch=q('.task-search-clear'),sort=q('.task-sort'),status=q('.task-status'),file=q('[type=file]'),dayInput=q('.task-day input'),ownerFilter=q('.task-owner-filter'),projectFilter=q('.task-project-filter'),categoryFilter=q('.task-category-filter'),dueFilter=q('.task-due-filter'),followFilter=q('.task-follow-filter'),fromFilter=q('.task-due-from'),toFilter=q('.task-due-to');dayInput.value=dayKey();
 const fill=(select,values)=>values.forEach(v=>select.add(new Option(v,v)));
 fill(fields.category,categories);fill(categoryFilter,categories);fill(fields.priority,priorities);fill(fields.status,statuses);fill(priority,priorities);
 for(const [value,label] of Object.entries(labels))filter.add(new Option(label,value));filter.value='pending';
 let uid=null,rows=[],editing=null,storageReady=false,pending=[],remote=new Map(),cloudSession=null,cloudStop=null,cloudReady=false,flushing=false,connecting=false,session=0,cloudLabel='Connecting…',editVersion=null;
 const syncLabel=(s)=>{cloudLabel=s;q('.task-sync').textContent=s;};
 const recordId=id=>'t_'+encodeURIComponent(id);
 const entry=(id,task,seed=false)=>({id,task,seed,token:newId()});
 const googleSheet=mountTaskSheets(q('.task-sheets'),{getTasks:()=>rows,canSync:()=>!!uid&&storageReady});
 const msg=(s,error=false)=>{status.textContent=s;status.dataset.error=String(error);};
 function persist(next,queue){
  if(!uid)return false;
  try{localStorage.setItem(syncKey(uid),JSON.stringify({rows:next,pending:queue}));rows=next;pending=queue;return true;}
  catch{msg('Could not save — device storage may be full or disabled. Export a backup.',true);return false;}
 }
 function read(){
  if(!uid)return false;
  try{
   const saved=localStorage.getItem(syncKey(uid));
   const state=saved?JSON.parse(saved):null;
   const parsed=state?state.rows:JSON.parse(localStorage.getItem(uidKey(uid))||'[]');
   if(!Array.isArray(parsed)||parsed.some(x=>!normalizeTask(x)))throw Error('Invalid saved tasks');
   const next=parsed.map(normalizeTask);
   const queue=state?state.pending:next.map(t=>entry(t.id,t,true));
   if(!Array.isArray(queue)||queue.some(x=>!x||typeof x.id!=='string'||typeof x.token!=='string'||(x.task!==null&&(!normalizeTask(x.task)||x.task.id!==x.id))))throw Error('Invalid pending changes');
   rows=next;pending=queue;
   storageReady=true;
   if(!saved&&!persist(next,queue))storageReady=false;
   return storageReady;
  }catch{storageReady=false;msg('Saved tasks cannot be read. Your stored data has not been overwritten.',true);return false;}
 }
 function merged(queue=pending){
  const m=new Map(remote);
  for(const p of queue){if(p.seed&&m.has(p.id))continue;m.set(p.id,p.task);}
  return [...m.values()].filter(Boolean);
 }
 function applyRemote(){
  if(!storageReady||!cloudReady)return;
  const next=merged();
  if(JSON.stringify(next)!==JSON.stringify(rows)){
   if(persist(next,pending)){render();googleSheet.changed();}
  }
 }
 async function flush(){
  if(!uid||!cloudReady||!cloudSession||!storageReady||flushing||!navigator.onLine)return;
  const run=session,api=cloudSession;flushing=true;
  try{
   while(run===session&&pending.length&&navigator.onLine){
    const p=pending[0],data={id:p.id,deleted:p.task===null,payload:p.task===null?'':JSON.stringify(p.task),token:p.token};
    syncLabel('Syncing · '+pending.length+' pending');
    const committed=await api.write(recordId(p.id),data,p.seed);
    if(run!==session)return;
    if(committed&&committed.id===p.id){
     if(committed.deleted)remote.set(p.id,null);
     else{const t=normalizeTask(JSON.parse(committed.payload));if(!t||t.id!==p.id)throw Error('Invalid cloud task');remote.set(p.id,t);}
    }
    const queue=pending.filter(x=>x.token!==p.token);
    if(!persist(merged(queue),queue)){syncLabel('Local backup unavailable · export your tasks');return;}
    render();googleSheet.changed();
   }
   if(run===session)syncLabel(pending.length?'Offline · '+pending.length+' pending':'Synced across your devices');
  }catch(e){if(run===session)syncLabel('Cloud sync unavailable · '+pending.length+' pending · saved on this device');}
  finally{if(run===session)flushing=false;}
 }
 async function startCloud(){
  if(!uid||!storageReady||!connectCloud||cloudSession||connecting)return;
  const run=session,account=uid;connecting=true;
  syncLabel('Connecting to private task sync…');
  try{
   const api=await connectCloud(account);if(run!==session)return;
   cloudSession=api;
   cloudStop=api.watch(snapshot=>{
    if(run!==session||snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;
    try{
     const m=new Map();
     for(const d of snapshot.docs){const v=d.data();if(typeof v.id!=='string'||d.id!==recordId(v.id))throw Error('Invalid cloud task ID');if(v.deleted===true)m.set(v.id,null);else{const t=normalizeTask(JSON.parse(v.payload));if(!t||t.id!==v.id)throw Error('Invalid cloud task');m.set(v.id,t);}}
     remote=m;cloudReady=true;applyRemote();
     syncLabel(pending.length?'Syncing · '+pending.length+' pending':'Synced across your devices');void flush();
    }catch{syncLabel('Cloud data could not be read · local tasks retained');}
   },()=>{if(run!==session)return;cloudReady=false;cloudSession=null;cloudStop=null;syncLabel('Cloud sync unavailable · tasks saved on this device');});
  }catch{if(run===session){cloudSession=null;syncLabel('Cloud sync unavailable · tasks saved on this device');}}finally{if(run===session)connecting=false;}
 }
 function save(next){
  if(!uid||!storageReady){msg('Task storage is unavailable. Sign in or reload and try again.',true);return false;}
  if(next.length>maxTasks&&next.length>rows.length){msg('Task limit reached. Export and remove older tasks first.',true);return false;}
  const before=new Map(rows.map(t=>[t.id,t])),after=new Map(next.map(t=>[t.id,t])),queue=new Map(pending.map(p=>[p.id,p]));
  for(const [id,t] of after)if(JSON.stringify(before.get(id))!==JSON.stringify(t))queue.set(id,entry(id,t));
  for(const id of before.keys())if(!after.has(id))queue.set(id,entry(id,null));
  if(!persist(next,[...queue.values()]))return false;
  render();googleSheet.changed();syncLabel('Saved on this device · '+pending.length+' pending');void flush();return true;
 }
 function commit(t){return save(rows.some(x=>x.id===t.id)?rows.map(x=>x.id===t.id?t:x):[t,...rows]);}
 const scopeControls=[ownerFilter,projectFilter,categoryFilter,priority,dueFilter,followFilter,fromFilter,toFilter,search];
 const columnFilters=[...root.querySelectorAll('.task-column-filter')];
 function closeColumnFilters(except=null){for(const d of columnFilters)if(d!==except)d.open=false;}
 for(const d of columnFilters){
  const trigger=d.querySelector('summary');
  trigger.addEventListener('click',()=>{if(!d.open)closeColumnFilters(d);});
  d.querySelector('.task-column-done').onclick=()=>{d.open=false;trigger.focus();};
  d.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();d.open=false;trigger.focus();}});
 }
 document.addEventListener('click',e=>{if(!columnFilters.some(d=>d.contains(e.target)))closeColumnFilters();});
 function scopeOptions(select,all,values,missingLabel){
  const previous=select.value,seen=new Map();
  for(const v of values){const k=valueKey(v);if(k!=='missing'&&!seen.has(k))seen.set(k,String(v).trim());}
  const options=[new Option(all,'')];if(values.some(v=>!fold(v)))options.push(new Option(missingLabel,'missing'));
  for(const [k,label] of [...seen].sort((a,b)=>a[1].localeCompare(b[1])))options.push(new Option(label,k));
  // Do not rebuild the menu while a user is interacting unless the list actually changed.
  if([...select.options].map(o=>o.value+'|'+o.text).join('\n')!==options.map(o=>o.value+'|'+o.text).join('\n'))select.replaceChildren(...options);
  select.value=options.some(o=>o.value===previous)?previous:'';
 }
 function updateScopeOptions(){scopeOptions(ownerFilter,'All responsible people',rows.flatMap(t=>taskOwnerParts(t).length?taskOwnerParts(t):['']),'Unassigned');scopeOptions(projectFilter,'All projects',rows.map(t=>t.project),'No project');}
 function currentScope(){return {owner:ownerFilter.value,project:projectFilter.value,category:categoryFilter.value,priority:priority.value,due:dueFilter.value,follow:followFilter.value,from:fromFilter.value,to:toFilter.value,search:search.value};}
 function resetScope(){for(const c of scopeControls)c.value='';filter.value='pending';sort.value='due';dayInput.value=dayKey();}
 q('[data-act=reset-filters]').onclick=()=>{resetScope();closeColumnFilters();render();};
 function setFilter(v){filter.value=v;closeColumnFilters();render();q('.task-summary').scrollIntoView({block:'nearest',behavior:'smooth'});}
 for(const k of ['today','overdue','follow','pending','waiting','completed']){
  const b=button('', 'task-metric',()=>setFilter(k));b.dataset.filter=k;b.append(el('span','',labels[k]),el('strong','','0'));metrics.append(b);
 }
 function closeEditor(){editing=null;editVersion=null;form.hidden=true;form.reset();}
 function openEditor(t){
  if(t)t=rows.find(x=>x.id===t.id)||t;
  if(!uid||!storageReady){msg('Task storage is unavailable.',true);return;}
  editing=t?.id||null;editVersion=t?JSON.stringify(t):null;form.reset();q('.task-form-title').textContent=t?'Edit task':'Add task';
  for(const k of ['title','project','category','owner','reference','priority','status','start','due','time','follow','details','next'])fields[k].value=t?.[k]??({category:'Work',priority:'Normal',status:'To do',start:dayKey(),due:dayKey()}[k]||'');
  fields.checklist.value=t?.checklist.map(x=>x.text).join('\n')||'';form.hidden=false;form.scrollIntoView({block:'start',behavior:'smooth'});fields.title.focus({preventScroll:true});
 }
 function patch(t,values,message){
  const current=rows.find(x=>x.id===t.id);if(!current)return;
  const next={...current,...values,updated:now(),history:log(current,message)};
  if(commit(next))msg(message);
 }
 function changeState(t,value){patch(t,{status:value,completed:value==='Completed'?dayKey():''},'Status changed to '+value);}
 function render(){
  const day=dayKey();updateScopeOptions();const scope=currentScope(),numbered=numberTasks(rows,day),scoped=filterTaskScope(numbered,scope,day),stats=taskStats(scoped,day),globalStats=taskStats(rows,day);
  onCounts({...globalStats,attention:rows.filter(t=>taskFilters.overdue(t,day)||taskFilters.follow(t,day)).length});q('.task-day').hidden=filter.value!=='day';
  const applied=scopeControls.filter(c=>c.value.trim()).length,summaryNote=q('.task-scope-note');
  clearSearch.hidden=!search.value;const activeColumns={task:!!(projectFilter.value||categoryFilter.value),status:filter.value!=='pending',priority:!!priority.value,owner:!!ownerFilter.value,dates:!!(dueFilter.value||followFilter.value||fromFilter.value||toFilter.value||sort.value!=='due')};
  for(const d of columnFilters){d.classList.toggle('task-column-active',activeColumns[d.dataset.column]);const label=d.querySelector('summary');label.title=activeColumns[d.dataset.column]?'Filter active — click to change':'Click to filter';}
  summaryNote.hidden=!applied;summaryNote.textContent=fromFilter.value&&toFilter.value&&fromFilter.value>toFilter.value?'Due from must be on or before due to.':applied?'Dashboard filtered to '+scoped.length+' of '+rows.length+' tasks.':'';
  q('[data-act=reset-filters]').disabled=!applied&&filter.value==='pending'&&sort.value==='due';
  q('.task-date').textContent=new Date().toLocaleDateString(undefined,{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · Private to your account. Task IDs follow report order and may change as tasks are updated.';
  for(const b of metrics.children){b.querySelector('strong').textContent=stats[b.dataset.filter];b.setAttribute('aria-pressed',String(filter.value===b.dataset.filter));}
  const visible=scoped.filter(t=>taskFilters[filter.value](t,filter.value==='day'?(dayInput.value||day):day));
  visible.sort((a,b)=>sort.value==='owner'?String(a.owner||'').localeCompare(String(b.owner||''))||(a.due||'9999').localeCompare(b.due||'9999'):sort.value==='project'?String(a.project||'').localeCompare(String(b.project||''))||(a.due||'9999').localeCompare(b.due||'9999'):sort.value==='follow'?(a.follow||'9999').localeCompare(b.follow||'9999')||(a.due||'9999').localeCompare(b.due||'9999'):sort.value==='status'?statuses.indexOf(a.status)-statuses.indexOf(b.status)||(a.due||'9999').localeCompare(b.due||'9999'):sort.value==='priority'?priorities.indexOf(a.priority)-priorities.indexOf(b.priority)||(a.due||'9999').localeCompare(b.due||'9999'):sort.value==='updated'?b.updated.localeCompare(a.updated):Number(a.reportId.slice(5))-Number(b.reportId.slice(5)));
  q('.task-summary h3').textContent=labels[filter.value];q('.task-count').textContent=visible.length===rows.length?visible.length+' '+(visible.length===1?'task':'tasks'):visible.length+' of '+rows.length+' tasks';const expanded=new Set([...list.querySelectorAll('details.task-card[open]')].map(n=>n.dataset.id));list.replaceChildren();
  if(!visible.length){list.append(el('div','task-empty',rows.length?'No matching tasks. Try a different filter.':'No tasks yet. Add your first daily task.'));return;}

  for(const t of visible){
   const late=taskFilters.overdue(t,day),follow=taskFilters.follow(t,day),card=el('details','task-card'+(late?' task-late':''));
   card.dataset.id=t.id;card.open=expanded.has(t.id);
   const row=el('summary','task-register-row');
   const title=el('span','task-name');title.append(el('strong','',t.reportId+' — '+t.title));if(t.project||t.reference)title.append(el('small','task-subtitle',[t.project,t.reference].filter(Boolean).join(' · ')));
   const state=el('span','task-status-cell');state.append(el('span','task-chip state-'+statusTone(t),t.status));
   const prio=el('span','task-prio-cell');prio.append(el('span','task-chip priority-'+t.priority.toLowerCase(),t.priority));
   const owner=el('span','task-owner',t.owner||'—');owner.title=t.owner||'No responsible person';
   const dates=el('span','task-dates');const due=el('span','task-due'+(late?' alert':active(t)&&t.due===day?' warn':''),shortDate(t.due)+(late?' · Overdue':active(t)&&t.due===day?' · Today':''));dates.append(due);
   if(t.follow){const f=el('small','task-follow'+(follow?' warn':''),'Follow-up: '+shortDate(t.follow));dates.append(f);}
   else if(t.time)dates.append(el('small','task-follow',t.time));
   const arrow=el('span','task-chevron','›');arrow.setAttribute('aria-hidden','true');
   row.append(title,state,prio,owner,dates,arrow);card.append(row);
   const more=el('div','task-expanded');
   more.append(el('p','task-meta',[t.category,t.project&&'Project: '+t.project,t.owner&&'Responsible: '+t.owner,t.reference&&'Ref: '+t.reference].filter(Boolean).join(' · ')),el('p','task-meta','Due: '+fmt(t.due)+(t.due&&t.time?' at '+t.time:'')+' · Follow-up: '+fmt(t.follow)));
   if(t.next)more.append(el('p','task-next','Next: '+t.next));
   const stateLabel=el('label','task-inline-status','Update status');const select=el('select');fill(select,statuses);select.value=t.status;select.setAttribute('aria-label','Change status for '+t.title);select.onchange=()=>{if(select.value==='Cancelled'&&!confirm('Cancel this task? It will remain in your history.')){select.value=t.status;return;}changeState(t,select.value);};stateLabel.append(select);more.append(stateLabel);
   const actions=el('div','task-actions');actions.append(button('Edit','task-secondary',()=>openEditor(t)));
   if(active(t)){actions.append(button('✓ Complete','',()=>changeState(t,'Completed')),button('Follow-up','task-secondary',()=>openEditor(t)));}
   else actions.append(button('Reopen','task-secondary',()=>changeState(t,'To do')));
   more.append(actions);
   if(t.checklist.length)more.append(el('h3','','Checklist · '+t.checklist.filter(x=>x.done).length+'/'+t.checklist.length));
   if(t.start)more.append(el('p','task-meta','Task date: '+fmt(t.start)));if(t.completed)more.append(el('p','task-meta','Completed: '+fmt(t.completed)));if(t.details)more.append(el('p','task-next',t.details));
   for(const [i,c] of t.checklist.entries()){const label=el('label','task-check'),cb=el('input');cb.type='checkbox';cb.checked=c.done;cb.disabled=!active(t);cb.onchange=()=>{const current=rows.find(x=>x.id===t.id);if(!current)return;const checklist=current.checklist.map((x,j)=>j===i?{...x,done:cb.checked}:x);patch(t,{checklist},(cb.checked?'Checked: ':'Unchecked: ')+c.text);const refreshed=[...list.children].find(n=>n.dataset.id===t.id);if(refreshed)refreshed.open=true;};label.append(cb,el('span','',c.text));more.append(label);}
   if(t.history.length){more.append(el('h3','','Follow-up history'));for(const h of t.history){const at=new Date(h.at);more.append(el('div','task-history',(Number.isNaN(+at)?h.at:at.toLocaleString())+' — '+h.message));}}
   const extra=el('div','task-actions');if(active(t))extra.append(button('Cancel task','task-secondary',()=>{if(confirm('Cancel this task? It will remain in your history.'))changeState(t,'Cancelled');}));extra.append(button('Delete permanently','task-danger',()=>{if(confirm('Permanently delete this task and its history?')){if(save(rows.filter(x=>x.id!==t.id)))msg('Task deleted.');}}));more.append(extra);card.append(more);list.append(card);
  }
 }
 form.onsubmit=e=>{
  e.preventDefault();if(!uid||!storageReady)return;
  const old=editing?rows.find(x=>x.id===editing):null;if(editing&&!old){msg('Task no longer exists.',true);return;}if(old&&editVersion!==JSON.stringify(old)&&!confirm('This task changed on another device while you were editing. Save your current changes over the newer version?'))return;
  const data=Object.fromEntries(new FormData(form));if(!data.title.trim()){msg('Enter a task title.',true);return;}
  if(data.start&&data.due&&data.due<data.start){msg('Due date must be on or after the task date.',true);return;}
  if(data.time&&!data.due){msg('Select a due date for the due time.',true);return;}
  const checklist=data.checklist.split(/\r?\n/).map(x=>x.trim()).filter(Boolean).slice(0,30).map(text=>({text,done:old?.checklist.find(x=>x.text===text)?.done||false}));
  let history=old?.history||[];const changes=old?['status','priority','start','due','follow','next'].filter(k=>old[k]!==data[k]).map(k=>k+': '+(data[k]||'Not set')):[];
  history=[{at:now(),message:(old?'Task updated'+(changes.length?' · '+changes.join(' · '):''):'Task created')+(data.note.trim()?' — '+data.note.trim():'')},...history].slice(0,100);
  const t=normalizeTask({...data,id:old?.id||newId(),checklist,history,created:old?.created||now(),updated:now(),completed:data.status==='Completed'?(old?.completed||dayKey()):''});
  if(t&&commit(t)){closeEditor();render();const visible=[...list.querySelectorAll('.task-card')].some(n=>n.dataset.id===t.id);msg((old?'Task updated.':'Task added.')+(visible?'':' Saved outside the current filters.'));}
 };
 q('[data-act=new]').onclick=()=>openEditor();q('[data-act=cancel]').onclick=()=>{closeEditor();msg('No changes saved.');};
 function resetSearch(){search.value='';render();search.focus();}clearSearch.onclick=resetSearch;search.addEventListener('keydown',e=>{if(e.key==='Escape'&&search.value){e.preventDefault();resetSearch();}});
 filter.onchange=sort.onchange=dayInput.onchange=render;for(const c of scopeControls){if(c===search)c.oninput=render;else c.onchange=render;}
 function download(content,name,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=el('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
 q('[data-act=excel]').onclick=async()=>{
  if(!uid||!storageReady){msg('Task storage is unavailable.',true);return;}
  const account=uid,b=q('[data-act=excel]');b.disabled=true;msg('Preparing Excel report…');
  try{const {createTaskWorkbook}=await import('./report-export.js?v=85031');if(uid!==account)throw Error('Your account changed. Please try again.');const today=dayKey();download(createTaskWorkbook(rows,today),'SmartSplit_Task_Report_'+today+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');msg('Excel report exported.');}catch(e){msg(e.message||'Could not export report.',true);}finally{b.disabled=false;}
 };
 q('[data-act=csv]').onclick=()=>{if(uid&&storageReady)download(taskCSV(rows),'SmartSplit_Tasks_'+dayKey()+'.csv','text/csv;charset=utf-8');};
 q('[data-act=backup]').onclick=()=>{if(uid&&storageReady)download(JSON.stringify({format:'SmartSplitTasks',version:1,tasks:rows},null,2),'SmartSplit_Tasks_Backup_'+dayKey()+'.json','application/json');};
 q('[data-act=restore]').onclick=()=>{if(uid&&storageReady)file.click();};
 file.onchange=async()=>{
  const f=file.files?.[0],account=uid;file.value='';if(!f||!account)return;
  try{if(f.size>10*1024*1024)throw Error('Backup too large');const backup=JSON.parse(await f.text());if(uid!==account)return;
   if(backup.format!=='SmartSplitTasks'||backup.version!==1||!Array.isArray(backup.tasks)||backup.tasks.length>maxTasks)throw Error('Invalid SmartSplit task backup');
   const imported=backup.tasks.map(normalizeTask);if(imported.some(x=>!x))throw Error('Invalid task data');
   const existing=new Map(rows.map(t=>[t.id,t]));for(const t of imported)if(!existing.has(t.id))existing.set(t.id,t);
   const count=existing.size-rows.length;if(!confirm('Restore '+count+' new tasks? Existing tasks with matching IDs will be kept.'))return;
   if(save([...existing.values()]))msg(count+' tasks restored.');
  }catch(e){msg(e.message||'Could not restore backup.',true);}
 };
 subscribe(u=>{const next=verified(u)?u.uid:null;if(next===uid)return;++session;cloudStop?.();cloudStop=null;cloudSession=null;cloudReady=false;flushing=false;connecting=false;remote=new Map();pending=[];uid=next;rows=[];storageReady=false;closeEditor();msg('');resetScope();closeColumnFilters();syncLabel(uid?'Loading tasks…':'');if(uid)read();googleSheet.account(uid);render();if(uid)void startCloud();});
 window.addEventListener('storage',e=>{if(uid&&e.key===syncKey(uid)&&e.newValue){if(read()){render();googleSheet.changed();void flush();}}});
 function refresh(){if(uid){render();if(!cloudSession)void startCloud();else void flush();}}
 window.addEventListener('online',refresh);
 window.addEventListener('offline',()=>{if(uid)syncLabel('Offline · changes stay on this device');});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
 setInterval(()=>{if(uid&&!document.hidden){if(!cloudSession)void startCloud();else void flush();}},30000);
 return {refresh};
}
