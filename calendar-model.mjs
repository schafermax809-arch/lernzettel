export function localDate(now=new Date()) {return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
export function monthGrid(year,month){
  const first=new Date(Date.UTC(year,month,1,12));const offset=(first.getUTCDay()+6)%7;
  return Array.from({length:42},(_,i)=>{const d=new Date(Date.UTC(year,month,1-offset+i,12));return {date:d.toISOString().slice(0,10),day:d.getUTCDate(),inMonth:d.getUTCMonth()===month};});
}
export function moveMonth(year,month,step){const d=new Date(Date.UTC(year,month+step,1,12));return {year:d.getUTCFullYear(),month:d.getUTCMonth()};}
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
