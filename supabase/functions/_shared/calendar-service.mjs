import {normalizeTimetableExams} from './untis-core.mjs';

const SCHOOL='bbs-buxtehude', UNTIS='https://bbs-buxtehude.webuntis.com';
const ALLOWED_ORIGINS=new Set(['https://schafermax809-arch.github.io','http://127.0.0.1:49382']);
export function berlinDate(now=new Date()){
  return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
}
function addDays(date,days){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10);}
export function syncRange(snapshot,now=new Date()){
  const today=berlinDate(now),year=Number(today.slice(0,4))-(Number(today.slice(5,7))<8?1:0);
  return {from:snapshot?.synced_at?addDays(today,-14):`${year}-08-01`,to:addDays(today,42)};
}
export function mergeSnapshot(oldExams,freshExams,days){
  const authoritative=new Set(days.filter(d=>['REGULAR','NO_DATA'].includes(d.status)).map(d=>d.date));
  if(!authoritative.size)throw new Error('inaccessible-range');
  const kept=(Array.isArray(oldExams)?oldExams:[]).filter(e=>!authoritative.has(e.date));
  const exams=[...kept,...freshExams.map(e=>({...e,id:e.sourceIds?.length?'untis:'+e.sourceIds.join('.'):['slot',e.date,e.code,e.start].join(':')}))];
  const unique=new Map(exams.map(e=>[e.id,e]));
  return [...unique.values()].sort((a,b)=>(a.date+a.start+a.code).localeCompare(b.date+b.start+b.code));
}

export async function fetchPersonalExams({username,password,from,to,fetchImpl=fetch}){
  let session=null,cookie='',stage='login';
  async function request(path,{method='GET',body,params,headers={}}={}){
    const url=new URL(path,UNTIS);
    if(url.origin!==UNTIS||!url.pathname.startsWith('/WebUntis/'))throw new Error('destination');
    if(params)for(const [key,value]of Object.entries(params))url.searchParams.set(key,String(value));
    const response=await fetchImpl(url,{method,headers:{Accept:'application/json','X-Requested-With':'XMLHttpRequest',...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{}),...headers},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000),redirect:'error'});
    if(!response.ok){const error=new Error('upstream');error.status=response.status;error.stage=stage;throw error;}
    const text=await response.text();
    try{return JSON.parse(text);}catch{if(path==='/WebUntis/api/token/new'&&/^[A-Za-z0-9_.-]+$/.test(text))return text;throw new Error('upstream-format');}
  }
  const rpc=(method,params)=>request('/WebUntis/jsonrpc.do',{method:'POST',params:{school:SCHOOL},body:{id:'weiter-calendar',jsonrpc:'2.0',method,params}});
  try{
    const login=await rpc('authenticate',{user:username,password,client:'weiter-calendar'});
    session=login.result;
    if(!session||!Number.isSafeInteger(session.personId)||session.personId<=0||session.personType!==5||typeof session.sessionId!=='string'||!/^[A-Za-z0-9._-]{8,256}$/.test(session.sessionId))throw new Error('login-failed');
    cookie=`JSESSIONID=${session.sessionId}; schoolname=_${btoa(SCHOOL)}`;
    stage='timetable';
    const token=await request('/WebUntis/api/token/new');
    if(typeof token!=='string'||!token)throw new Error('token');
    const headers={Authorization:`Bearer ${token}`};
    const app=await request('/WebUntis/api/rest/view/v1/app/data',{headers});
    if(String(app?.tenant?.id)!=='2062500'||!Number.isSafeInteger(app?.currentSchoolYear?.id))throw new Error('metadata');
    headers['Tenant-Id']=String(app.tenant.id);headers['X-Webuntis-Api-School-Year-Id']=String(app.currentSchoolYear.id);
    const grid=await request('/WebUntis/api/rest/view/v1/timetable/grid',{headers,params:{timetableType:'MY_TIMETABLE'}});
    if(!Number.isSafeInteger(grid?.studentFormat)||grid.studentFormat<=0)throw new Error('format');
    const days=[];
    for(let start=from;start<=to;){
      const end=[addDays(start,6),to].sort()[0];
      const result=await request('/WebUntis/api/rest/view/v1/timetable/entries',{headers,params:{start,end,format:grid.studentFormat,resourceType:'STUDENT',resources:session.personId,periodTypes:'',timetableType:'MY_TIMETABLE',layout:'START_TIME'}});
      if(!Array.isArray(result?.days)||result.errors?.length)throw new Error('timetable-format');
      days.push(...result.days);start=addDays(end,1);
    }
    const normalized=normalizeTimetableExams(days,session.personId,from,to);
    if(normalized.counts.invalid)throw new Error('exam-format');
    // Keep only date/status metadata; no roster, teacher data or session can leave this client.
    return {...normalized,days:days.map(d=>({date:d.date,status:d.status}))};
  }finally{
    if(cookie){try{await rpc('logout',{});}catch{}}
    session=null;cookie='';
  }
}

export function createCalendarHandler({env,createClient,fetchImpl=fetch,now=()=>new Date(),callerMode='user'}){
  const url=env('SUPABASE_URL');
  function serviceKey(){
    try{const modern=JSON.parse(env('SUPABASE_SECRET_KEYS')||'{}').default;if(modern)return modern;}catch{}
    return env('SUPABASE_SECRET_KEY')||env('SUPABASE_SERVICE_ROLE_KEY')||'';
  }
  return async request=>{
    const origin=request.headers.get('origin');
    const cors={...(origin&&ALLOWED_ORIGINS.has(origin)?{'Access-Control-Allow-Origin':origin,Vary:'Origin'}:{}),'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
    const reply=(status,data)=>Response.json(data,{status,headers:{...cors,'Cache-Control':'no-store'}});
    if(origin&&!ALLOWED_ORIGINS.has(origin))return reply(403,{error:'origin',message:'Diese Website ist nicht für den Kalender freigegeben.'});
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    if(request.method!=='POST')return reply(405,{error:'method'});
    if(Number(request.headers.get('content-length'))>20000)return reply(413,{error:'size'});
    let body;
    try{const text=await request.text();if(text.length>20000)return reply(413,{error:'size'});body=JSON.parse(text);}catch{return reply(400,{error:'json'});}
    if(!['status','sync'].includes(body?.action))return reply(400,{error:'action'});
    if(!url||!serviceKey())return reply(503,{error:'configuration',message:'Der Kalenderdienst ist noch nicht vollständig eingerichtet.'});
    const admin=createClient(url,serviceKey(),{auth:{persistSession:false,autoRefreshToken:false}});
    const configured=Boolean(env('UNTIS_USERNAME')&&env('UNTIS_PASSWORD'));
    const cronToken=request.headers.get('x-weiter-cron');
    if(callerMode==='user'&&cronToken)return reply(403,{error:'cron'});
    if(callerMode==='cron'&&(!cronToken||body.action!=='sync'))return reply(403,{error:'cron'});
    let owner;
    try{
      if(cronToken){
        if(!/^[a-f0-9]{64}$/.test(cronToken))return reply(403,{error:'cron'});
        const check=await admin.rpc('weiter_check_calendar_cron',{p_token:cronToken});
        if(check.error||check.data!==true)return reply(403,{error:'cron'});
        if(body.action!=='sync')return reply(400,{error:'action'});
        const access=await admin.from('weiter_calendar_access').select('user_id').limit(2);
        if(access.error)throw new Error('database');
        if(access.data.length!==1)return reply(200,{pendingActivation:true});
        owner=access.data[0].user_id;
      }else{
        const bearer=request.headers.get('authorization')||'';
        if(!bearer.startsWith('Bearer '))return reply(401,{error:'login',message:'Bitte im Kalender anmelden.'});
        const identity=await admin.auth.getUser(bearer.slice(7));
        const user=identity.data?.user;
        if(identity.error||!user?.email_confirmed_at||!user?.id||!user?.email)return reply(401,{error:'login',message:'Bitte anmelden und deine E-Mail-Adresse bestätigen.'});
        const access=await admin.rpc('weiter_register_calendar_owner',{p_user:user.id,p_email:user.email});
        if(access.error)throw new Error('database');
        if(access.data!==true)return reply(403,{error:'owner',message:'Dieser private Kalender ist für ein anderes Konto eingerichtet.'});
        owner=user.id;
      }
      const readSnapshot=async()=>{
        const result=await admin.from('weiter_exam_snapshot').select('exams,synced_at,attempted_at,last_error,sync_note').eq('owner_id',owner).single();
        if(result.error)throw new Error('database');return result.data;
      };
      let snapshot=await readSnapshot();
      if(body.action==='sync'){
        if(!configured)return reply(428,{error:'untis-configuration',message:'Der Kalender ist bereit. Der Untis-Zugang muss noch im geschützten Dienst hinterlegt werden.'});
        const lease=await admin.rpc('weiter_begin_calendar_sync',{p_owner:owner});
        if(lease.error)throw new Error('database');
        if(!lease.data)return reply(200,callerMode==='cron'?{pending:true}:{snapshot,configured,notice:'Ein Abruf läuft bereits oder wurde gerade abgeschlossen. Bitte kurz warten.'});
        try{
          const range=syncRange(snapshot,now());
          const fresh=await fetchPersonalExams({username:env('UNTIS_USERNAME'),password:env('UNTIS_PASSWORD'),...range,fetchImpl});
          const exams=mergeSnapshot(snapshot.exams,fresh.exams,fresh.days);
          const note=fresh.counts.unavailableDays?'Einzelne Tage waren in Untis nicht freigegeben. Für diese Tage bleibt der bisherige Stand erhalten.':null;
          const finish=await admin.rpc('weiter_finish_calendar_sync',{p_owner:owner,p_lease:lease.data,p_exams:exams,p_error:null,p_note:note});
          if(finish.error||finish.data!==true)throw new Error('save');
        }catch(error){
          const message=error.stage==='login'||error.message==='login-failed'?'Die Untis-Anmeldung ist fehlgeschlagen. Zugang im geschützten Dienst prüfen.':'Untis konnte nicht vollständig aktualisiert werden. Der letzte geprüfte Stand bleibt erhalten.';
          await admin.rpc('weiter_finish_calendar_sync',{p_owner:owner,p_lease:lease.data,p_exams:null,p_error:message});
        }
        snapshot=await readSnapshot();
      }
      if(callerMode==='cron')return reply(200,{ok:!snapshot.last_error,syncedAt:snapshot.synced_at});
      const links=await admin.from('weiter_exam_links').select('exam_id,site_id,status,updated_at').eq('owner_id',owner);
      if(links.error)throw new Error('database');
      return reply(200,{snapshot,links:links.data,configured});
    }catch{return reply(503,{error:'database',message:'Der Kalenderdienst ist noch nicht erreichbar. Deine gespeicherten Termine werden nicht ersetzt.'});}
  };
}
