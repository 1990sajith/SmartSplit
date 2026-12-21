/* Sequential display IDs for one complete task snapshot. Source IDs remain immutable. */
export function numberTasks(tasks,day){
 const priorities=['Urgent','High','Normal','Low'];
 const active=t=>!['Completed','Cancelled'].includes(t.status);
 const late=t=>active(t)&&!!t.due&&t.due<day;
 const follow=t=>active(t)&&!!t.follow&&t.follow<=day;
 const order=(a,b)=>Number(active(b))-Number(active(a))||Number(late(b))-Number(late(a))||Number(follow(b))-Number(follow(a))||priorities.indexOf(a.priority)-priorities.indexOf(b.priority)||(a.due||'9999').localeCompare(b.due||'9999')||String(a.title).localeCompare(String(b.title))||String(a.id).localeCompare(String(b.id));
 return tasks.slice().sort(order).map((t,i)=>({...t,reportId:'Task '+String(i+1).padStart(2,'0')}));
}
