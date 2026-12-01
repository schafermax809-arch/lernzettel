export function localDate(now=new Date()) {return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
export function monthGrid(year,month){
  const first=new Date(Date.UTC(year,month,1,12));const offset=(first.getUTCDay()+6)%7;
  return Array.from({length:42},(_,i)=>{const d=new Date(Date.UTC(year,month,1-offset+i,12));return {date:d.toISOString().slice(0,10),day:d.getUTCDate(),inMonth:d.getUTCMonth()===month};});
}
export function moveMonth(year,month,step){const d=new Date(Date.UTC(year,month+step,1,12));return {year:d.getUTCFullYear(),month:d.getUTCMonth()};}
export function shiftDate(date,days){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
export function calendarWeek(date){
  const d=new Date(date+'T12:00:00Z'),offset=(d.getUTCDay()+6)%7;
  const monday=shiftDate(date,-offset),thursday=new Date(shiftDate(monday,3)+'T12:00:00Z'),year=thursday.getUTCFullYear();
  const firstThursday=new Date(Date.UTC(year,0,4,12));firstThursday.setUTCDate(firstThursday.getUTCDate()+3-(firstThursday.getUTCDay()+6)%7);
  return {monday,year,number:1+Math.round((thursday-firstThursday)/604800000),days:Array.from({length:7},(_,i)=>shiftDate(monday,i))};
}
export function timeMinutes(value){if(value==='24:00')return 1440;return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):null;}
export function weekLayout(exams,date){
  const week=calendarWeek(date),visible=exams.filter(e=>week.days.includes(e.date)&&timeMinutes(e.start)!==null&&timeMinutes(e.end)>timeMinutes(e.start));
  const weekend=visible.some(e=>week.days.slice(5).includes(e.date)),days=week.days.slice(0,weekend?7:5);
  const start=Math.min(480,...visible.map(e=>Math.floor(timeMinutes(e.start)/60)*60)),end=Math.max(960,...visible.map(e=>Math.ceil(timeMinutes(e.end)/60)*60));
  const events=[];
  for(const day of days){
    const ordered=visible.filter(e=>e.date===day).sort((a,b)=>timeMinutes(a.start)-timeMinutes(b.start)||timeMinutes(b.end)-timeMinutes(a.end));
    let cluster=[],until=-1;
    function flush(){
      const laneEnds=[];
      for(const exam of cluster){let lane=laneEnds.findIndex(t=>t<=timeMinutes(exam.start));if(lane<0)lane=laneEnds.length;laneEnds[lane]=timeMinutes(exam.end);events.push({exam,lane,cluster});}
      for(const item of events.filter(item=>item.cluster===cluster)){item.lanes=laneEnds.length;item.top=(timeMinutes(item.exam.start)-start)/(end-start)*100;item.height=(timeMinutes(item.exam.end)-timeMinutes(item.exam.start))/(end-start)*100;delete item.cluster;}
      cluster=[];
    }
    for(const exam of ordered){if(cluster.length&&timeMinutes(exam.start)>=until)flush();cluster.push(exam);until=Math.max(cluster.length===1?-1:until,timeMinutes(exam.end));}
    if(cluster.length)flush();
  }
  return {...week,days,start,end,events};
}
export function examId(exam){return exam.id||(exam.sourceIds?.length?'untis:'+exam.sourceIds.join('.'):['slot',exam.date,exam.code,exam.start].join(':'));}
export function proposedSite(exam,exams,sites){
  const candidates=sites.filter(s=>s.subject===exam.subject);
  if(!candidates.length)return null;
  if(/vorabi/i.test(exam.title||''))return candidates.find(s=>/vorabi/i.test([s.title,s.kicker,s.description].join(' ')))||null;
  const explicit=/(?:klausur\s*(?:nr\.?\s*)?|kl[._\s]*|nr[._\s]*)(\d+)/i.exec(exam.title||'');
  const ordered=exams.filter(e=>e.subject===exam.subject).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
  const ordinal=explicit?Number(explicit[1]):ordered.findIndex(e=>examId(e)===examId(exam))+1;
  const exact=candidates.find(s=>s.examNo===ordinal);
  if(exact)return exact;
  if(candidates.length===1){
    // A single Spanish trainer currently prepares the second exam, not the old first one.
    if(exam.subject==='Spanisch'&&ordinal!==2)return null;
    return candidates[0];
  }
  return null;
}
export function linkState(exam,links,exams,sites){
  const saved=links.get(examId(exam));
  if(saved&&saved.status==='ready'&&sites.some(s=>s.id===saved.site_id))return {status:'ready',label:'Lernseite vorhanden',site:sites.find(s=>s.id===saved.site_id)};
  if(saved&&saved.status==='working')return {status:'working',label:'In Arbeit',site:sites.find(s=>s.id===saved.site_id)||null};
  if(saved)return {status:'missing',label:'Lernseite fehlt',site:null};
  const site=proposedSite(exam,exams,sites);
  return site?{status:'review',label:'Zuordnung prüfen',site}:{status:'missing',label:'Lernseite fehlt',site:null};
}
