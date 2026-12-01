export const UNTIS_HOST = 'bbs-buxtehude.webuntis.com';
export const UNTIS_SCHOOL = 'bbs-buxtehude';
const SUBJECTS = {ENL1:'Englisch', MAL3:'Mathe', BRC:'BRC', VWL:'VWL', BIN:'Informatik', BIO:'Biologie', SPA:'Spanisch', DEU1:'Deutsch'};

export class InputError extends Error {}

export function validateInput(input) {
  if (!input || typeof input !== 'object') throw new InputError('Bitte die Zugangsfelder ausfüllen.');
  let credentials;
  if (input.method === 'qr') {
    if (typeof input.qr !== 'string' || input.qr.length > 8192) throw new InputError('Bitte einen gültigen Untis-Mobile-QR-Code auswählen.');
    let url;
    try { url = new URL(input.qr); } catch { throw new InputError('Das Bild enthält keinen gültigen Untis-Mobile-Code.'); }
    if (url.protocol !== 'untis:' || url.hostname !== 'setschool') throw new InputError('Das ist kein Untis-Mobile-Einrichtungscode.');
    const host = url.searchParams.get('url');
    if (host !== UNTIS_HOST) throw new InputError('Der Code gehört nicht zum geöffneten Untis-Server der BBS Buxtehude.');
    const school = url.searchParams.get('school');
    const username = url.searchParams.get('user');
    const secret = url.searchParams.get('key');
    if (!secret || !/^[A-Z2-7]+=*$/i.test(secret) || secret.length > 512) throw new InputError('Der Untis-Mobile-Schlüssel fehlt oder ist ungültig.');
    credentials = {method:'qr', school, username, secret};
  } else if (input.method === 'password') {
    if (typeof input.password !== 'string' || !input.password || input.password.length > 4096) throw new InputError('Bitte dein Untis-Passwort eingeben.');
    credentials = {method:'password', school:input.school, username:input.username, password:input.password};
  } else throw new InputError('Bitte eine Anmeldemethode auswählen.');
  for (const [field,label] of [['school','Schulbezeichnung'],['username','Benutzername']]) {
    const value = credentials[field];
    if (typeof value !== 'string' || !value.trim() || value.length > 180 || /[\u0000-\u001f\u007f]/.test(value)) throw new InputError(`${label} fehlt oder ist ungültig.`);
    credentials[field] = value.trim();
  }
  // The public school directory distinguishes the display name from the API login name.
  const schoolAlias=credentials.school.toLowerCase().replace(/[–—]/g,'-').replace(/\s+/g,' ');
  if ([UNTIS_SCHOOL,'bbs buxtehude','bbs - buxtehude'].includes(schoolAlias)) credentials.school=UNTIS_SCHOOL;
  else throw new InputError('Dieser lokale Test ist für BBS Buxtehude eingerichtet. Bitte die vorbelegte Schule verwenden.');
  const from = isoDate(input.from), to = isoDate(input.to);
  if (!from || !to || from > to || (Date.parse(to)-Date.parse(from))/86400000 > 370) throw new InputError('Bitte einen gültigen Zeitraum von höchstens einem Schuljahr auswählen.');
  return {credentials, from, to};
}

export function isoDate(value) {
  const s = String(value ?? '');
  const match = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(s);
  if (!match) return null;
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  const ms = Date.parse(date+'T12:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === date ? date : null;
}
export function untisTime(value) {
  const s = String(value ?? '');
  const normalized = /^\d{1,4}$/.test(s) ? s.padStart(4,'0').replace(/^(\d{2})(\d{2})$/,'$1:$2') : s;
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(normalized) || normalized === '24:00' ? normalized : null;
}
function timetableTime(value,day) {
  if(typeof value!=='string')return null;
  if(/^\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value))return untisTime(value.slice(0,5));
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value))return null;
  if(/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)){
    const instant=new Date(value);if(!Number.isFinite(instant.getTime()))return null;
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(instant).map(p=>[p.type,p.value]));
    return `${parts.year}-${parts.month}-${parts.day}`===day?untisTime(`${parts.hour}:${parts.minute}`):null;
  }
  return value.slice(0,10)===day?untisTime(value.slice(11,16)):null;
}
function safeText(value, max=200) { return typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,max).trim() : ''; }
function subjectCode(value) {
  const s = safeText(value,100);
  const direct = Object.keys(SUBJECTS).find(code => new RegExp(`(^|[^A-Z0-9])${code}([^A-Z0-9]|$)`).test(s.toUpperCase()));
  if (direct) return direct;
  return Object.entries(SUBJECTS).find(([,name])=>name.toLowerCase()===s.toLowerCase())?.[0] || s;
}

// Only assigned students or previously confirmed exact reference slots can establish personal scope.
// An unscoped class exam is never silently presented as the user's own exam.
export function normalizePersonalExams(raw, personId, reference, from, to) {
  if (!Array.isArray(raw)) throw new Error('schema');
  const selected=[], unknown=[], counts={returned:raw.length,otherStudents:0,unscoped:0,invalid:0};
  for (const item of raw) {
    if (!item || typeof item !== 'object') {counts.invalid++; continue;}
    const date=isoDate(item.examDate), start=untisTime(item.startTime), end=untisTime(item.endTime), code=subjectCode(item.subject);
    if (!date || date<from || date>to || !start || !end || start>=end || !code) {counts.invalid++;continue;}
    const assigned = Array.isArray(item.assignedStudents) ? item.assignedStudents : [];
    const assignedIds = assigned.map(x=>Number(x?.id)).filter(Number.isSafeInteger);
    let scope;
    if (assignedIds.length) {
      if (!assignedIds.includes(personId)) {counts.otherStudents++;continue;}
      scope='student-assignment';
    } else {
      const known = reference.some(r=>r.date===date && r.code===code && r.start<=start && r.end>=end);
      if (!known) {counts.unscoped++;unknown.push({date,start,end,code,subject:SUBJECTS[code]||code});continue;}
      scope='manual-reference';
    }
    selected.push({date,start,end,code,subject:SUBJECTS[code]||code,title:safeText(item.name)||safeText(item.text)||'Klausur',rooms:Array.isArray(item.rooms)?item.rooms.map(x=>safeText(x,40)).filter(Boolean):[],scope});
  }
  selected.sort((a,b)=>(a.date+a.code+a.start).localeCompare(b.date+b.code+b.start));
  return {exams:mergeExamBlocks(selected),counts,unscoped:unknown};
}

function mergeExamBlocks(selected) {
  selected.sort((a,b)=>(a.date+a.code+a.start).localeCompare(b.date+b.code+b.start));
  const exams=[];
  for (const e of selected) {
    const previous=exams.at(-1);
    // Merge only contiguous/overlapping blocks of the same named exam.
    if (previous && previous.date===e.date && previous.code===e.code && previous.title===e.title && e.start<=previous.end) {
      previous.end=[previous.end,e.end].sort().at(-1);
      previous.rooms=[...new Set([...previous.rooms,...e.rooms])]; previous.blocks++;
      previous.sourceIds=[...new Set([...(previous.sourceIds||[]),...(e.sourceIds||[])])].sort((a,b)=>a-b);
      if (e.scope==='manual-reference') previous.scope='manual-reference';
    } else exams.push({...e,blocks:1});
  }
  return exams;
}

// EXAM is the semantic source of the yellow timetable markers. Only the authenticated
// student's own resource may establish ownership, never an arbitrary class timetable.
export function normalizeTimetableExams(days, personId, from, to) {
  if(!Array.isArray(days))throw new Error('schema');
  const selected=[],seen=new Set();
  const counts={returned:0,otherStudents:0,unscoped:0,invalid:0,unavailableDays:0};
  for(const day of days){
    if(day?.resourceType!=='STUDENT'||Number(day.resource?.id)!==personId)throw new Error('unexpected-student-scope');
    const date=isoDate(day.date);
    if(!date||date<from||date>to)continue;
    if(['NOT_ALLOWED','NOT_ALLOWED_FOR_RESOURCE'].includes(day.status)){counts.unavailableDays++;continue;}
    if(!Array.isArray(day.gridEntries)||!Array.isArray(day.dayEntries))throw new Error('schema');
    for(const entry of [...day.dayEntries,...day.gridEntries]){
      if(entry.type!=='EXAM'||/CANCEL|DELET/i.test(entry.status||''))continue;
      const start=timetableTime(entry.duration?.start,date),end=timetableTime(entry.duration?.end,date);
      // The positions, rather than a resource's change-type field, identify subject and room.
      const subject=Array.isArray(entry.position2)?entry.position2.map(p=>p?.current).find(Boolean):null;
      const code=subjectCode(subject?.shortName||subject?.displayName||subject?.longName);
      if(!start||!end||start>=end||!code){counts.invalid++;continue;}
      const title=safeText(entry.lessonText)||safeText(entry.lessonInfo)||'Klausur';
      const identity=JSON.stringify([date,start,end,code,entry.ids||[],title]);
      if(seen.has(identity))continue;seen.add(identity);counts.returned++;
      const rooms=(Array.isArray(entry.position3)?entry.position3:[]).map(p=>p?.current).filter(Boolean).map(p=>safeText(p.shortName||p.displayName,40)).filter(Boolean);
      selected.push({date,start,end,code,subject:SUBJECTS[code]||code,title,rooms,scope:'personal-timetable',sourceIds:Array.isArray(entry.ids)?entry.ids.filter(Number.isSafeInteger):[]});
    }
  }
  return {exams:mergeExamBlocks(selected),counts,unscoped:[]};
}

export function privateTimetableSnapshot(days,personId,from,to){
  const projectPosition=list=>(Array.isArray(list)?list:[]).filter(p=>p?.current).map(p=>({current:{shortName:safeText(p.current.shortName,100),displayName:safeText(p.current.displayName,100),longName:safeText(p.current.longName,100)}}));
  const project=list=>(Array.isArray(list)?list:[]).filter(e=>e.type==='EXAM').map(e=>({type:'EXAM',status:safeText(e.status,40),ids:Array.isArray(e.ids)?e.ids.filter(Number.isSafeInteger):[],duration:{start:safeText(e.duration?.start,60),end:safeText(e.duration?.end,60)},position2:projectPosition(e.position2),position3:projectPosition(e.position3),lessonText:safeText(e.lessonText),lessonInfo:safeText(e.lessonInfo)}));
  const ownDays=days.map(day=>{
    if(day?.resourceType!=='STUDENT'||Number(day.resource?.id)!==personId)throw new Error('unexpected-student-scope');
    return {date:day.date,resourceType:'STUDENT',resource:{id:1},status:day.status,dayEntries:project(day.dayEntries),gridEntries:project(day.gridEntries)};
  });
  return {schemaVersion:1,source:'personal-timetable',from,to,fetchedAt:new Date().toISOString(),verifiedPersonalResource:true,days:ownDays};
}

export function compareWithReference(exams, reference, from, to) {
  const expected=reference.filter(r=>r.date>=from&&r.date<=to);
  const matched=[], missing=[], changed=[];
  for (const r of expected) {
    const candidates=exams.filter(e=>e.date===r.date&&e.code===r.code);
    const exact=candidates.find(e=>e.start===r.start&&e.end===r.end);
    if (exact) matched.push({date:r.date,subject:r.subject});
    else if (candidates.length) changed.push({date:r.date,subject:r.subject,expected:`${r.start}–${r.end}`,actual:candidates.map(e=>`${e.start}–${e.end}`).join(', ')});
    else missing.push({date:r.date,subject:r.subject,start:r.start,end:r.end});
  }
  return {expected:expected.length,matched,missing,changed};
}

export function safeFailure(error,stage) {
  const status=Number(error?.response?.status);
  const rawCode=String(error?.response?.data?.error?.code ?? error?.code ?? '');
  const code=/^(?:-?\d{1,6}|ETIMEDOUT|ECONNABORTED|ENOTFOUND|ECONNRESET|CERT_[A-Z_]+)$/.test(rawCode)?rawCode:null;
  const message = stage==='login'
    ? 'Die Anmeldung wurde nicht bestätigt. Bitte Schulbezeichnung und Zugang prüfen. Bei Schul-SSO oder Zwei-Faktor-Anmeldung kann die Untis-Mobile-Freigabe erforderlich sein.'
    : stage==='identity'
      ? 'Die Anmeldung war möglich, aber das Konto wurde nicht eindeutig als persönliches Schülerkonto erkannt. Es wurden keine Prüfungen angezeigt.'
      : stage==='timetable'
        ? 'Die Anmeldung war möglich, der Abruf deines persönlichen Stundenplans hat jedoch nicht funktioniert. Die Schnittstelle hat die Anfrage abgelehnt oder unerwartete Daten geliefert.'
        : 'Die Anmeldung war möglich, der Prüfungsabruf hat jedoch nicht funktioniert. Fehlende Berechtigungen oder eine geänderte Schnittstelle sind mögliche Ursachen.';
  return {ok:false,stage,message,status:Number.isInteger(status)&&status>=400&&status<600?status:null,code};
}
