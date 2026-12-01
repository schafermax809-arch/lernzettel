import test from 'node:test';import assert from'node:assert/strict';
import {monthGrid,moveMonth,proposedSite,linkState}from'../calendar-model.mjs';
import {normalizeTimetableExams}from'../supabase/functions/_shared/untis-core.mjs';
import {mergeSnapshot,syncRange,fetchPersonalExams,createCalendarHandler}from'../supabase/functions/_shared/calendar-service.mjs';
test('calendar uses Monday-based cells across leap days and year changes',()=>{
  const cells=monthGrid(2028,1);assert.equal(cells.length,42);assert.equal(new Date(cells[0].date+'T12:00Z').getUTCDay(),1);assert.ok(cells.some(d=>d.date==='2028-02-29'&&d.inMonth));assert.deepEqual(moveMonth(2026,11,1),{year:2027,month:0});
});
test('site suggestions remain pending until explicitly confirmed',()=>{
  const exam={id:'a',subject:'Mathe',date:'2026-03-23',start:'08:00',title:'Klausur 1'};const sites=[{id:'m1',subject:'Mathe',examNo:1},{id:'m2',subject:'Mathe',examNo:2}];
  assert.equal(proposedSite(exam,[exam],sites).id,'m1');assert.equal(linkState(exam,new Map(),[exam],sites).status,'review');
  assert.equal(linkState(exam,new Map([['a',{status:'ready',site_id:'m1'}]]),[exam],sites).status,'ready');
  const spanish={...exam,subject:'Spanisch',title:'Kl. 1'};assert.equal(proposedSite(spanish,[spanish],[{id:'s',subject:'Spanisch'}]),null);
});
test('snapshot replacement removes cancellations, preserves inaccessible days and preserves stable moved IDs',()=>{
  const old=[{id:'untis:1',date:'2026-03-23',code:'MAL3',start:'08:00'},{id:'untis:2',date:'2026-03-24',code:'SPA',start:'08:00'}];
  const days=[{date:'2026-03-23',status:'REGULAR'},{date:'2026-03-24',status:'NOT_ALLOWED'}];
  assert.deepEqual(mergeSnapshot(old,[],days).map(e=>e.id),['untis:2']);
  assert.equal(mergeSnapshot(old,[{date:'2026-03-25',code:'MAL3',start:'09:00',sourceIds:[1]}],[{date:'2026-03-25',status:'REGULAR'}]).filter(e=>e.id==='untis:1').length,1);
  assert.throws(()=>mergeSnapshot(old,[],[]),/inaccessible/);
});
test('initial sync reads the school year while subsequent syncs retain archive outside rolling window',()=>{
  assert.deepEqual(syncRange({},new Date('2026-12-01T10:00Z')),{from:'2026-08-01',to:'2027-01-12'});
  assert.equal(syncRange({synced_at:'x'},new Date('2026-12-01T10:00Z')).from,'2026-11-17');
});
test('personal parser handles ISO timestamps and never retains teacher or student lists',()=>{
  const entry={ids:[7],type:'EXAM',status:'REGULAR',duration:{start:'2026-03-23T08:00:00',end:'2026-03-23T09:30:00'},position2:[{current:{shortName:'MAL3',type:'REGULAR'}}],position1:[{current:{shortName:'private-teacher'}}],assignedStudents:[{name:'private-name'}],lessonText:'Klausur'};
  const result=normalizeTimetableExams([{date:'2026-03-23',resourceType:'STUDENT',resource:{id:42},status:'REGULAR',gridEntries:[entry],dayEntries:[entry]}],42,'2026-03-23','2026-03-23');
  assert.equal(result.exams.length,1);assert.equal(result.exams[0].start,'08:00');assert.ok(!JSON.stringify(result).includes('private-'));
  assert.throws(()=>normalizeTimetableExams([{date:'2026-03-23',resourceType:'STUDENT',resource:{id:7}}],42,'2026-03-23','2026-03-23'),/scope/);
});
function upstream({failEntries=false}={}){
  const calls=[];
  const fetchImpl=async(url,init)=>{
    calls.push({url:new URL(url),init});const path=new URL(url).pathname;
    if(path.endsWith('/jsonrpc.do')){const body=JSON.parse(init.body);return Response.json(body.method==='authenticate'?{result:{sessionId:'dummy-session-123',personId:42,personType:5}}:{result:true});}
    if(path.endsWith('/token/new'))return new Response('mock.jwt.token');
    if(path.endsWith('/app/data'))return Response.json({tenant:{id:'2062500'},currentSchoolYear:{id:1}});
    if(path.endsWith('/grid'))return Response.json({studentFormat:7});
    if(path.endsWith('/entries')){
      assert.equal(new URL(url).searchParams.get('resources'),'42');assert.equal(new URL(url).searchParams.get('format'),'7');
      if(failEntries)return new Response('must-never-be-forwarded',{status:403});
      return Response.json({errors:[],days:[{date:'2026-03-23',resourceType:'STUDENT',resource:{id:42},status:'REGULAR',dayEntries:[],gridEntries:[{type:'EXAM',status:'REGULAR',ids:[7],duration:{start:'2026-03-23T08:00:00',end:'2026-03-23T09:30:00'},position2:[{current:{shortName:'MAL3'}}],lessonText:'Klausur'}]}]});
    }throw new Error('unexpected');
  };return {calls,fetchImpl};
}
test('server uses only the school host, own student resource, and logs out on errors',async()=>{
  const good=upstream();const result=await fetchPersonalExams({username:'example',password:'test-secret',from:'2026-03-23',to:'2026-03-23',fetchImpl:good.fetchImpl});assert.equal(result.exams.length,1);assert.ok(good.calls.every(c=>c.url.origin==='https://bbs-buxtehude.webuntis.com'));assert.equal(JSON.parse(good.calls.at(-1).init.body).method,'logout');
  assert.ok(!JSON.stringify(result).includes('test-secret'));
  const bad=upstream({failEntries:true});await assert.rejects(fetchPersonalExams({username:'example',password:'test-secret',from:'2026-03-23',to:'2026-03-23',fetchImpl:bad.fetchImpl}));assert.equal(JSON.parse(bad.calls.at(-1).init.body).method,'logout');
});
function database({authenticated=true,owner=true,configured=true,throwFetch=false,callerMode='user',validCron=false}={}){
  const snapshot={exams:[{id:'cached',date:'2026-03-23',subject:'Mathe'}],synced_at:'2026-03-23T12:00:00Z',last_error:null};const calls=[];
  const admin={auth:{getUser:async()=>({data:{user:authenticated?{id:'owner-id',email:'example@example.org',email_confirmed_at:'confirmed'}:null},error:null})},rpc:async(name,params)=>{
    calls.push({name,params});if(name==='weiter_register_calendar_owner')return{data:owner,error:null};if(name==='weiter_check_calendar_cron')return{data:validCron,error:null};if(name==='weiter_begin_calendar_sync')return{data:'lease',error:null};if(name==='weiter_finish_calendar_sync'){if(params.p_error)snapshot.last_error=params.p_error;else{snapshot.exams=params.p_exams;snapshot.synced_at='new';}return{data:true,error:null};}throw new Error('rpc');
  },from:table=>({select:()=>({eq:(_column,id)=>{assert.equal(id,'owner-id');return table==='weiter_exam_snapshot'?{single:async()=>({data:structuredClone(snapshot),error:null})}:Promise.resolve({data:[],error:null});},limit:async()=>({data:validCron?[{user_id:'owner-id'}]:[],error:null})})})};
  const env=key=>({SUPABASE_URL:'https://test.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'server-secret',UNTIS_USERNAME:configured?'example':'',UNTIS_PASSWORD:configured?'untis-password':''})[key];
  const handler=createCalendarHandler({env,createClient:()=>admin,fetchImpl:throwFetch?async()=>{throw new Error('raw-private-secret');}:upstream().fetchImpl,now:()=>new Date('2026-03-23T14:00Z'),callerMode});
  return{handler,calls,snapshot};
}
const request=(action='status',headers={})=>new Request('https://test.supabase.co/functions/v1/weiter-untis',{method:'POST',headers:{Authorization:'Bearer user-jwt','Content-Type':'application/json',Origin:'https://schafermax809-arch.github.io',...headers},body:JSON.stringify({action})});
test('unverified identities and non-owners cannot read calendar snapshots',async()=>{
  assert.equal((await database({authenticated:false}).handler(request())).status,401);assert.equal((await database({owner:false}).handler(request())).status,403);
});
test('invalid cron credentials and foreign browser origins are rejected',async()=>{
  const db=database();assert.equal((await db.handler(request('sync',{'x-weiter-cron':'a'.repeat(64)}))).status,403);assert.equal((await db.handler(request('status',{Origin:'https://evil.example'}))).status,403);
});
test('failed upstream refresh retains the last valid snapshot and hides raw errors',async()=>{
  const db=database({throwFetch:true});const response=await db.handler(request('sync'));const result=await response.json();assert.equal(result.snapshot.exams[0].id,'cached');assert.equal(result.snapshot.synced_at,'2026-03-23T12:00:00Z');assert.ok(result.snapshot.last_error);assert.ok(!JSON.stringify(result).includes('raw-private-secret'));
});
test('missing backend credentials do not trigger upstream logins',async()=>{
  const db=database({configured:false});assert.equal((await db.handler(request('sync'))).status,428);assert.ok(!db.calls.some(c=>c.name==='weiter_begin_calendar_sync'));
});

test('dedicated cron endpoint requires its own secret and returns no personal records',async()=>{
  const db=database({callerMode:'cron',validCron:true});
  assert.equal((await db.handler(request('sync'))).status,403);
  assert.equal((await db.handler(request('status',{'x-weiter-cron':'a'.repeat(64)}))).status,403);
  const rejected=database({callerMode:'cron'});assert.equal((await rejected.handler(request('sync',{'x-weiter-cron':'a'.repeat(64)}))).status,403);
  const response=await db.handler(request('sync',{'x-weiter-cron':'a'.repeat(64)}));const data=await response.json();
  assert.equal(response.status,200);assert.equal(data.ok,true);assert.ok(!('snapshot'in data));assert.ok(!('links'in data));
  assert.ok(!db.calls.some(c=>c.name==='weiter_register_calendar_owner'));
});
