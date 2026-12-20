/* SmartSplit offline XLSX export. No third-party requests or user data leave the device. */
const enc=new TextEncoder();
const xml=v=>String(v??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
const col=n=>{let s='';for(;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
const crcTable=Uint32Array.from({length:256},(_,i)=>{for(let n=0;n<8;n++)i=(i&1?0xEDB88320:0)^(i>>>1);return i>>>0;});
function crc32(bytes){let c=0xFFFFFFFF;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
function zip(files){
  const chunks=[],directory=[];let offset=0,centralSize=0;
  for(const [name,text] of Object.entries(files)){
    const n=enc.encode(name),data=enc.encode(text),crc=crc32(data),local=new Uint8Array(30+n.length),c=new Uint8Array(46+n.length),l=new DataView(local.buffer),d=new DataView(c.buffer);
    l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x800,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,n.length,true);local.set(n,30);
    d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x800,true);d.setUint16(14,33,true);d.setUint32(16,crc,true);d.setUint32(20,data.length,true);d.setUint32(24,data.length,true);d.setUint16(28,n.length,true);d.setUint32(42,offset,true);c.set(n,46);
    chunks.push(local,data);directory.push(c);offset+=local.length+data.length;centralSize+=c.length;
  }
  const end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,directory.length,true);e.setUint16(10,directory.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
  const bytes=new Uint8Array(offset+centralSize+22);let p=0;for(const a of [...chunks,...directory,end]){bytes.set(a,p);p+=a.length;}return bytes;
}
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main',REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships',PKG='http://schemas.openxmlformats.org/package/2006/relationships';
const header='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const font=(color,bold=false,size=10)=>'<font>'+ (bold?'<b/>':'')+'<sz val="'+size+'"/><color rgb="FF'+color+'"/><name val="Helvetica Neue"/><family val="2"/></font>';
const solid=c=>'<fill><patternFill patternType="solid"><fgColor rgb="FF'+c+'"/><bgColor indexed="64"/></patternFill></fill>';
function styles(){
  const fonts=[font('213B39'),font('174B45',true,14),font('FFFFFF',true),font('174B45',true),font('923B32',true),font('80591A',true),font('526966'),font('FFFFFF',true,14),font('12695C',true)];
  const fills=['<fill><patternFill patternType="none"/></fill>','<fill><patternFill patternType="gray125"/></fill>',...['174B45','E4F3EF','FBE9E6','FFF1D7','F2F7F6','E9EAF9','D5EDEC'].map(solid)];
  const style=(f=0,fill=0,num=0,align='left',wrap=false,border=0)=>'<xf numFmtId="'+num+'" fontId="'+f+'" fillId="'+fill+'" borderId="'+border+'" xfId="0" applyFont="1" applyFill="1" applyNumberFormat="1" applyAlignment="1" applyBorder="1"><alignment horizontal="'+align+'" vertical="center"'+(wrap?' wrapText="1"':'')+'/></xf>';
  const xfs=[
    style(),style(1,0,0,'left',false,1),style(6,0,0,'left',true),style(2,2),style(3,3),style(3,3,164,'right'),style(4,4,164,'right'),style(2,2,0,'center',true),style(0,6,0,'left',true),style(0,0,164,'right'),style(0,6,164,'right'),style(5,5,0,'center'),style(4,4,0,'center'),style(3,3,0,'center'),style(6,6,0,'center'),style(0,0,165,'center'),style(6,0,0,'left',true),style(8,0,0,'left'),style(7,2,164,'right'),style(6,6,0,'right'),style(3,8,0,'left'),style(0,6,165,'center'),style(3,7,164,'right'),style(0,0,0,'left',true),style(3,3,0,'right'),style(3,7,0,'left'),style(4,4,0,'left'),style(2,2,0,'left',true)
  ];
  return header+'<styleSheet xmlns="'+NS+'"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00;[Red](#,##0.00);0.00"/><numFmt numFmtId="165" formatCode="dd-mmm-yyyy"/></numFmts><fonts count="'+fonts.length+'">'+fonts.join('')+'</fonts><fills count="'+fills.length+'">'+fills.join('')+'</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF9FC8C0"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+xfs.length+'">'+xfs.join('')+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
}
const cell=(v,s=0,f)=>({v,s,f});
function sheet(name,widths){return {name,widths,rows:new Map(),merges:[],links:[],freeze:0,filter:null};}
function put(sh,r,c,v,s=0,f){if(!sh.rows.has(r))sh.rows.set(r,{cells:new Map(),height:14});sh.rows.get(r).cells.set(c,cell(v,s,f));}
function height(sh,r,h){if(!sh.rows.has(r))sh.rows.set(r,{cells:new Map(),height:h});else sh.rows.get(r).height=h;}
function merge(sh,r,c1,c2,v,s=0,f){for(let c=c1;c<=c2;c++)put(sh,r,c,c===c1?v:null,s,c===c1?f:undefined);if(c2>c1)sh.merges.push(col(c1)+r+':'+col(c2)+r);}
function title(sh,caption,last,sub){merge(sh,2,2,last,caption,1);height(sh,2,25);merge(sh,3,2,last,sub,2);height(sh,3,23);}
function band(sh,r,end,label){merge(sh,r,2,end,label,3);height(sh,r,23);}
function dateValue(v){if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)){const d=Date.parse(v+'T00:00:00Z');if(Number.isFinite(d))return d/86400000+25569;}return v;}
function statusStyle(s){return /overdue/i.test(s)?12:/pending|estimated|loading/i.test(s)?11:/paid|received|completed|outstanding/i.test(s)?13:/cancel|unavailable|not set/i.test(s)?14:0;}
function table(sh,records,headers,withSection=false){
  const offset=withSection?0:1,first=2,last=first+headers.length-1;
  headers.forEach((h,i)=>put(sh,5,first+i,h,7));height(sh,5,25);sh.freeze=5;
  records.forEach((r,i)=>{
    const n=i+6,fields=r.slice(offset),alt=i%2===1;
    fields.forEach((v,j)=>{let st=alt?8:23,typed=v;const src=j+offset;if(src===1){typed=dateValue(v);if(typeof typed==='number')st=alt?21:15;}if(src===5)st=statusStyle(v)||st;if(src===6){st=alt?10:9;typed=typeof v==='number'&&Number.isFinite(v)?v:null;}put(sh,n,first+j,typed,st);});
    height(sh,n,Math.max(20,Math.min(60,14*Math.ceil(Math.max(String(r[3]||'').length/36,String(r[4]||'').length/28,String(r[7]||'').length/60,1)))));
  });
  if(records.length)sh.filter='B5:'+col(last)+(records.length+5);else{merge(sh,6,2,last,'No records in this export.',16);height(sh,6,22);}
}
function xmlSheet(sh){
  const cellXml=(r,c,x)=>{const a=col(c)+r,attr=' r="'+a+'" s="'+x.s+'"';if(x.f&&typeof x.v==='number')return '<c'+attr+'><f>'+xml(x.f)+'</f><v>'+x.v+'</v></c>';if(typeof x.v==='number'&&Number.isFinite(x.v))return '<c'+attr+'><v>'+x.v+'</v></c>';if(x.v===null||x.v===undefined||x.v==='')return '<c'+attr+'/>';return '<c'+attr+' t="inlineStr"><is><t xml:space="preserve">'+xml(x.v)+'</t></is></c>';};
  const rows=[...sh.rows].sort((a,b)=>a[0]-b[0]).map(([r,row])=>'<row r="'+r+'" ht="'+row.height+'" customHeight="1">'+[...row.cells].sort((a,b)=>a[0]-b[0]).map(([c,x])=>cellXml(r,c,x)).join('')+'</row>').join('');
  const cols=sh.widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('');
  return header+'<worksheet xmlns="'+NS+'"><sheetViews><sheetView showGridLines="0" workbookViewId="0">'+(sh.freeze?'<pane ySplit="'+sh.freeze+'" topLeftCell="A'+(sh.freeze+1)+'" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="B'+(sh.freeze+1)+'" sqref="B'+(sh.freeze+1)+'"/>':'<selection activeCell="B2" sqref="B2"/>')+'</sheetView></sheetViews><sheetFormatPr defaultRowHeight="14"/><cols>'+cols+'</cols><sheetData>'+rows+'</sheetData>'+(sh.filter?'<autoFilter ref="'+sh.filter+'"/>':'')+(sh.merges.length?'<mergeCells count="'+sh.merges.length+'">'+sh.merges.map(m=>'<mergeCell ref="'+m+'"/>').join('')+'</mergeCells>':'')+(sh.links.length?'<hyperlinks>'+sh.links.map(([ref,to])=>'<hyperlink ref="'+ref+'" location="'+xml(to)+'"/>').join('')+'</hyperlinks>':'')+'<pageMargins left="0.25" right="0.25" top="0.25" bottom="0.25" header="0.1" footer="0.1"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>';
}
const general=['Date / month','Currency','Description','Category / reference','Status','Amount','Notes'];
const detailWidths=[2,19,12,37,30,17,18,66];
const groupsForDetail=[
 ['Transactions',['Personal transactions'],['Date','Currency','Description','Category','Type','Amount','Notes']],
 ['Planned settlements',['Planned settlements'],['Due date','Currency','Payment','Reference','Status','Amount','Notes']],
 ['Expected funds',['Expected funds from friends'],['Expected date','Currency','Friend / source','Reference','Status','Amount','Notes']],
 ['Budget and spending',['Budget plans','Category spending'],['Section',...general],true],
 ['Group receivables',['Group receivables','Group receivable totals'],['Section',...general],true],
 ['Payment reminders',['Payment reminders'],['Due date','Currency','Reminder','Reference','Status','Amount','Notes']],
 ['Report information',['Report information'],general]
];
export function createSmartWorkbook(input){
  const records=input.slice(1),report=records.filter(r=>r[0]==='Report information'),summary=records.filter(r=>r[0]==='Dashboard summary'),month=report.find(r=>r[3]==='Selected budget month')?.[1]||summary[0]?.[1]||'',currency=summary[0]?.[2]||report[0]?.[2]||'';
  const dashboard=sheet('Dashboard',[2,21,21,21,21,21,26]);
  const sumSheet=sheet('Financial summary',detailWidths);
  title(sumSheet,'Financial summary',8,'Selected month: '+month+' | Reporting currency: '+currency);
  table(sumSheet,summary,general);
  const map=new Map(summary.map((r,i)=>[r[3],{row:i+6,value:r[6],status:r[5]}]));
  const source=(key,sign=1)=>{const x=map.get(key);return typeof x?.value==='number'&&Number.isFinite(x.value)?{v:x.value*sign,f:(sign===-1?'-':'')+"'Financial summary'!G"+x.row}:{v:x?.status||(key==='Budget left'?'Not set':'Unavailable')};};
  const link=(r,c1,c2,key,s,sign=1)=>{const x=source(key,sign);merge(dashboard,r,c1,c2,x.v,typeof x.v==='number'?s:19,x.f);};
  title(dashboard,'SmartSplit | Financial dashboard',7,'Budget month: '+month+'    Reporting currency: '+currency+'    Exported: '+(report[0]?.[1]||'Unavailable'));
  band(dashboard,5,7,'Projected monthly balance ('+currency+')');
  link(6,2,7,'Projected monthly balance',18);height(dashboard,6,29);
  merge(dashboard,7,2,7,'Expected receipts due this month are forecast amounts. Foreign-currency totals use estimated FX.',16);height(dashboard,7,22);
  function kpi(row,c,key,label,style=5){merge(dashboard,row,c,c+1,label,style===6?26:style===22?25:4);height(dashboard,row,21);link(row+1,c,c+1,key,style);height(dashboard,row+1,24);}
  kpi(9,2,'Income','Actual income');kpi(9,4,'Spent','Actual spending',6);kpi(9,6,'Net income','Actual net income',22);
  kpi(12,2,'Planned settlements','Payments due this month',6);kpi(12,4,'Expected funds due this month','Expected receipts this month');kpi(12,6,'Expected funds from friends','All expected receipts');
  kpi(15,2,'Budget left','Budget remaining',22);kpi(15,4,'Today’s spending','Today’s spending',6);kpi(15,6,'Group money to receive','Group receivables');
  const outstanding=records.filter(r=>['Planned settlements','Expected funds from friends'].includes(r[0])&&['pending','overdue'].includes(String(r[5]).toLowerCase()));const pay=outstanding.filter(r=>r[0]==='Planned settlements'),receipts=outstanding.filter(r=>r[0]==='Expected funds from friends');merge(dashboard,17,2,7,'Pending payments: '+pay.length+' ('+pay.filter(r=>r[5]==='overdue').length+' overdue). Expected receipts: '+receipts.length+' ('+receipts.filter(r=>r[5]==='overdue').length+' overdue).',16);height(dashboard,17,20);
  band(dashboard,18,7,'Monthly cash flow calculation ('+currency+')');
  const bridge=[['Actual net income','Net income',1],['Less: payments due this month','Planned settlements',-1],['Less: earlier overdue payments','Earlier overdue settlements',-1],['Add: expected receipts this month','Expected funds due this month',1],['Projected monthly balance','Projected monthly balance',1]];
  bridge.forEach(([label,key,sign],i)=>{const n=19+i,total=i===4;merge(dashboard,n,2,5,label,total?20:(i%2?8:23));link(n,6,7,key,total?5:9,sign);height(dashboard,n,total?23:20);});
  band(dashboard,25,7,'Outstanding funds and payments by original currency');
  ['Currency','Pending payments','Overdue payments','Expected receipts','Overdue receipts','Group receivables'].forEach((v,i)=>put(dashboard,26,i+2,v,7));height(dashboard,26,29);
  const pending=outstanding;
  const shared=records.filter(r=>r[0]==='Group receivable totals'&&typeof r[6]==='number');
  const currencies=[...new Set([...pending,...shared].map(r=>r[2]).filter(Boolean))].sort();
  const total=(list,condition)=>list.filter(condition).reduce((n,r)=>n+(typeof r[6]==='number'?r[6]:0),0);
  currencies.forEach((c,i)=>{const n=27+i;put(dashboard,n,2,c,i%2?8:23);const same=pending.filter(r=>r[2]===c),planned=r=>r[0]==='Planned settlements',expected=r=>r[0]==='Expected funds from friends',over=r=>r[5]==='overdue';[total(same,planned),total(same,r=>planned(r)&&over(r)),total(same,expected),total(same,r=>expected(r)&&over(r)),map.has('Group money to receive')?total(shared,r=>r[2]===c):null].forEach((v,j)=>put(dashboard,n,j+3,v,i%2?10:9));height(dashboard,n,20);});
  if(!currencies.length){merge(dashboard,27,2,7,'No outstanding records in the loaded data.',16);}
  let n=28+Math.max(currencies.length,1);merge(dashboard,n++,2,7,'Overdue amounts are included in the pending totals. Different currencies are not added together.',16);height(dashboard,n-1,20);
  if(!report.some(r=>r[3]==='Expected funds storage'&&String(r[7]).startsWith('Device only'))){merge(dashboard,n++,2,7,'Expected funds may be incomplete: see Report information.',26);height(dashboard,n-1,20);}
  band(dashboard,++n,7,'Upcoming and overdue records');n++;
  ['Due date','Type','Name / description','Currency','Amount','Status'].forEach((v,i)=>put(dashboard,n,i+2,v,7));height(dashboard,n++,23);
  const due=[...pending].sort((a,b)=>String(a[1]).localeCompare(String(b[1])));
  for(const r of due.slice(0,12)){put(dashboard,n,2,dateValue(r[1]),15);put(dashboard,n,3,r[0]==='Planned settlements'?'Payment':'Receipt');put(dashboard,n,4,r[3],23);put(dashboard,n,5,r[2]);put(dashboard,n,6,r[6],9);put(dashboard,n,7,r[5],statusStyle(r[5]));height(dashboard,n++,24);}
  if(!due.length){merge(dashboard,n++,2,7,'No pending records in the loaded data.',16);}
  if(due.length>12){merge(dashboard,n++,2,7,'Showing the next 12 records. See the detailed tabs for all '+due.length+' pending records.',16);height(dashboard,n-1,20);}
  band(dashboard,++n,7,'Detailed report tabs');n++;
  for(const name of ['Financial summary',...groupsForDetail.map(x=>x[0])]){merge(dashboard,n,2,7,name+' – open worksheet',17);dashboard.links.push(['B'+n,"'"+name.replaceAll("'","''")+"'!B2"]);height(dashboard,n++,20);}
  const tabs=[dashboard,sumSheet];
  for(const [name,sections,headers,withSection] of groupsForDetail){const sh=sheet(name,withSection?[2,24,...detailWidths.slice(1)]:detailWidths);title(sh,name,withSection?9:8,'Report period: '+month+' | All dates and original currencies in this detail tab');table(sh,records.filter(r=>sections.includes(r[0])),headers,!!withSection);tabs.push(sh);}
  return packageWorkbook(tabs);
}
function packageWorkbook(tabs){
  const types=header+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+tabs.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>';
  const files={'[Content_Types].xml':types,'_rels/.rels':header+'<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>','xl/workbook.xml':header+'<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><bookViews><workbookView activeTab="0"/></bookViews><sheets>'+tabs.map((t,i)=>'<sheet name="'+xml(t.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets><calcPr calcMode="autoNoTable" iterate="1" iterateCount="100" iterateDelta="0.001"/></workbook>','xl/_rels/workbook.xml.rels':header+'<Relationships xmlns="'+PKG+'">'+tabs.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(tabs.length+1)+'" Type="'+REL+'/styles" Target="styles.xml"/></Relationships>','xl/styles.xml':styles()};
  tabs.forEach((t,i)=>files['xl/worksheets/sheet'+(i+1)+'.xml']=xmlSheet(t));
  return zip(files);
}

/* Daily task workbook. Receives only the signed-in account's locally loaded tasks. */
export function createTaskWorkbook(tasks,asOf,exportedAt=new Date().toISOString()){
 const statuses=['To do','In progress','Waiting','Completed','Cancelled'],priorities=['Urgent','High','Normal','Low'];
 const active=t=>!['Completed','Cancelled'].includes(t.status);
 const pending=tasks.filter(active),due=t=>active(t)&&!!t.due&&t.due===asOf,late=t=>active(t)&&!!t.due&&t.due<asOf,follow=t=>active(t)&&!!t.follow&&t.follow<=asOf;
 const count=f=>tasks.filter(f).length, st=s=>s==='Completed'?13:s==='Cancelled'?14:s==='Waiting'?11:s==='In progress'?25:0,pr=s=>s==='Urgent'?12:s==='High'?11:0;
 const schedule=t=>!active(t)?t.status:late(t)?'Overdue':due(t)?'Due today':!t.due?'No due date':'Upcoming';
 const order=(a,b)=>Number(active(b))-Number(active(a))||Number(late(b))-Number(late(a))||Number(follow(b))-Number(follow(a))||priorities.indexOf(a.priority)-priorities.indexOf(b.priority)||(a.due||'9999').localeCompare(b.due||'9999')||String(a.title).localeCompare(String(b.title));
 const rows=tasks.slice().sort(order).map((t,i)=>({...t,reportId:'T-'+String(i+1).padStart(3,'0')}));
 const dashboard=sheet('Dashboard',[2,15,46,17,15,22,17,17]);
 const register=sheet('Task register',[2,12,52,18,22,17,14,16,16,16,17,48,23,15,12,16,55,28,28]);
 const owners=sheet('Workload',[2,30,17,15,15,16,16,17,17,17]);
 const history=sheet('Follow-up history',[2,12,50,22,28,90]);
 const checklist=sheet('Checklists',[2,12,50,16,65,17]);
 const tabs=[dashboard,register,owners,history,checklist];
 const head=(sh,r,h)=>{h.forEach((v,i)=>put(sh,r,i+2,v,7));height(sh,r,28);};
 const info=(sh,name,last,sub)=>title(sh,name,last,sub);
 const putRow=(sh,r,values,styles=[],h=22)=>{values.forEach((v,i)=>put(sh,r,i+2,v,styles[i]??(r%2===0?8:23)));height(sh,r,h);};
 const detail=(sh,headers,records,heights)=>{head(sh,5,headers);sh.freeze=5;if(records.length){records.forEach((v,i)=>putRow(sh,6+i,v.values,v.styles,heights?.(v)||v.height||22));sh.filter='B5:'+col(headers.length+1)+(5+records.length);}else{merge(sh,6,2,headers.length+1,'No records in this export.',16);height(sh,6,22);}};
 const styleDate=(d)=>d?15:23;
 const wrapped=(s,width)=>Math.max(1,String(s||'').split('\n').reduce((n,x)=>n+Math.max(1,Math.ceil(x.length/width)),0));
 const titleHeight=t=>Math.max(23,15*wrapped(t.title,49));
 const reportDate=dateValue(asOf);
 info(register,'SmartSplit task register',19,'Task register | All tasks as of '+asOf+' | Source: SmartSplit device export');
 const records=rows.map(t=>({values:[t.reportId,t.title,t.project,t.owner,t.status,t.priority,dateValue(t.start),dateValue(t.due),dateValue(t.follow),schedule(t),t.next,t.reference,t.category,t.time,dateValue(t.completed),t.details,t.created,t.updated],styles:[17,23,23,23,st(t.status)||23,pr(t.priority)||23,styleDate(t.start),styleDate(t.due),styleDate(t.follow),late(t)?12:due(t)?11:st(t.status)||23,23,23,23,23,styleDate(t.completed),23,23,23],height:Math.max(titleHeight(t),15*wrapped(t.next,45),15*wrapped(t.details,52))}));
 detail(register,['Task ID','Task / description','Project','Responsible','Status','Priority','Start date','Due date','Follow-up date','Schedule','Next action','Reference','Category','Due time','Completed date','Details / pending issues','Created (UTC)','Updated (UTC)'],records);
 info(owners,'Responsible person and project workload',10,'Workload | Names are grouped exactly as entered | Complete and cancelled tasks retained in totals');
 const groupRecords=(key)=>[...new Set(rows.map(x=>x[key]||'Not assigned'))].sort().map(label=>{const group=rows.filter(x=>(x[key]||'Not assigned')===label);const open=group.filter(active);return [label,group.length,open.length,open.filter(x=>x.status==='To do').length,open.filter(x=>x.status==='In progress').length,open.filter(x=>x.status==='Waiting').length,open.filter(late).length,open.filter(follow).length,group.filter(x=>x.status==='Completed').length];}).sort((a,b)=>b[2]-a[2]||a[0].localeCompare(b[0]));
 const groupHead=['Responsible / project','Total','Open','To do','In progress','Waiting','Overdue','Follow-up due','Completed'];
 band(owners,5,10,'By responsible person');head(owners,6,groupHead);let gr=7;
 for(const row of groupRecords('owner'))putRow(owners,gr++,row,[23,24,24,24,24,24,row[6]?12:24,row[7]?11:24,24],22);
 band(owners,gr+1,10,'By project');head(owners,gr+2,groupHead);gr+=3;
 for(const row of groupRecords('project'))putRow(owners,gr++,row,[23,24,24,24,24,24,row[6]?12:24,row[7]?11:24,24],22);owners.freeze=6;
 info(history,'Task follow-up history',6,'Follow-up history | All recorded notes and status changes, newest first per task');
 detail(history,['Task ID','Task / description','Responsible','Recorded at (UTC)','Update or follow-up note'],rows.flatMap(t=>(t.history||[]).map(h=>({values:[t.reportId,t.title,t.owner,h.at,h.message],styles:[17,23,23,23,23],height:Math.max(titleHeight(t),15*wrapped(h.message,87))}))));
 info(checklist,'Task checklists',6,'Checklists | Individual items and completion status');
 detail(checklist,['Task ID','Task / description','Item no.','Checklist item','Status'],rows.flatMap(t=>(t.checklist||[]).map((c,i)=>({values:[t.reportId,t.title,i+1,c.text,c.done?'Completed':'Open'],styles:[17,23,24,23,c.done?13:11],height:Math.max(titleHeight(t),15*wrapped(c.text,62))}))));
 info(dashboard,'SmartSplit task and follow-up dashboard',8,'Dashboard | Report date: '+asOf+' | All tasks on this device, not only the current filter');
 const kpi=(r,first,last,label,n,style=20)=>{merge(dashboard,r,first,last,label,style);merge(dashboard,r+1,first,last,n,style===26?12:13);height(dashboard,r,20);height(dashboard,r+1,25);};
 kpi(5,2,3,'Total tasks',tasks.length);kpi(5,4,5,'Open tasks',pending.length);kpi(5,6,8,'Completed',count(t=>t.status==='Completed'));
 kpi(8,2,3,'Due today',count(due),25);kpi(8,4,5,'Overdue',count(late),26);kpi(8,6,8,'Follow-up due',count(follow),25);
 band(dashboard,11,8,'Task status and priority');head(dashboard,12,['Status','Count','Priority','Open count','Schedule / follow-up','','Count']);merge(dashboard,12,6,7,'Schedule / follow-up',7);
 const statusLabels=statuses.map(x=>[x,count(t=>t.status===x)]);
 const other=[['Due in next 7 days',count(t=>active(t)&&!!t.due&&t.due>asOf&&dateValue(t.due)<=reportDate+7)],['No due date',count(t=>active(t)&&!t.due)],['No follow-up date',count(t=>active(t)&&!t.follow)],['Follow-up scheduled',count(t=>active(t)&&!!t.follow)],['Completed rate',tasks.length?count(t=>t.status==='Completed')/tasks.length:0]];
 for(let i=0;i<5;i++){const r=13+i,[ss,n]=statusLabels[i];put(dashboard,r,2,ss,st(ss)||23);put(dashboard,r,3,n,24);if(i<4){put(dashboard,r,4,priorities[i],pr(priorities[i])||23);put(dashboard,r,5,count(t=>active(t)&&t.priority===priorities[i]),24);}merge(dashboard,r,6,7,other[i][0],23);put(dashboard,r,8,i===4?(tasks.length?Math.round(other[i][1]*100)+'%':'N/A'):other[i][1],24);height(dashboard,r,20);}
 band(dashboard,19,8,'Open tasks requiring attention');head(dashboard,20,['Task ID','Task / description','Status','Priority','Responsible','Due date','Follow-up date']);
 let dr=21;for(const t of rows.filter(active).slice(0,20)){putRow(dashboard,dr++,[t.reportId,t.title,t.status,t.priority,t.owner,dateValue(t.due),dateValue(t.follow)],[17,23,st(t.status)||23,pr(t.priority)||23,23,styleDate(t.due),styleDate(t.follow)],Math.max(23,15*wrapped(t.title,42),15*wrapped(t.owner,20)));}
 if(dr===21){merge(dashboard,dr++,2,8,'No open tasks.',16);}
 if(pending.length>20){merge(dashboard,dr++,2,8,'Showing first 20 open tasks by urgency and due date. See Task register for all '+pending.length+'.',16);height(dashboard,dr-1,24);}
 band(dashboard,++dr,8,'Workload by responsible person');head(dashboard,++dr,['Responsible','Total tasks','Open','To do','In progress','Overdue','Follow-up due']);dr++;
 const workload=groupRecords('owner');for(const v of workload.slice(0,15)){putRow(dashboard,dr++,[v[0],v[1],v[2],v[3],v[4],v[6],v[7]],[23,24,24,24,24,v[6]?12:24,v[7]?11:24],22);}
 if(workload.length>15){merge(dashboard,dr++,2,8,'See Workload for all responsible people and projects.',16);}
 band(dashboard,++dr,8,'Detailed worksheets');dr++;
 for(const sh of tabs.slice(1)){merge(dashboard,dr,2,8,sh.name+' – open worksheet',17);dashboard.links.push(['B'+dr,"'"+sh.name+"'!B2"]);height(dashboard,dr++,21);}
 merge(dashboard,dr++,2,8,'Snapshot exported '+exportedAt+' (UTC). Follow-up counts include dates on or before the report date; missing dates are shown separately.',16);height(dashboard,dr-1,28);
 return packageWorkbook(tabs);
}
