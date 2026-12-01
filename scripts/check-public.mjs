import assert from'node:assert/strict';import{readFile}from'node:fs/promises';
const config=JSON.parse(await readFile(new URL('../private/setup-config.json',import.meta.url),'utf8'));
const headers={apikey:config.publicKey,'Content-Type':'application/json'};
const response=await fetch(config.url+'/rest/v1/rpc/weiter_public_calendar',{method:'POST',headers,body:'{}'});
assert.equal(response.status,200);const data=await response.json();assert.equal(data.public,true);assert.equal(data.snapshot.exams.length,13);
for(const exam of data.snapshot.exams){assert.deepEqual(Object.keys(exam).sort(),['id','date','start','end','subject','title','rooms'].sort());assert.match(exam.id,/^exam:[a-f0-9]{32}$/);}
for(const link of data.links)assert.deepEqual(Object.keys(link).sort(),['exam_id','site_id','status'].sort());
assert.deepEqual(Object.keys(data.snapshot).sort(),['exams','synced_at']);
console.log(`Anonymous public calendar: ${data.snapshot.exams.length} exams, ${data.links.length} shared assignments; no owner or source fields`);
for(const [path,method,body]of [
  ['/rest/v1/weiter_exam_snapshot?select=*','GET',undefined],
  ['/rest/v1/weiter_exam_links?exam_id=eq._public_access_check_no_match','PATCH',JSON.stringify({status:'missing'})],
  ['/rest/v1/rpc/weiter_begin_calendar_sync','POST',JSON.stringify({p_owner:'00000000-0000-4000-8000-000000000000'})],
  ['/functions/v1/weiter-untis','POST',JSON.stringify({action:'sync'})]
]){
  const result=await fetch(config.url+path,{method,headers,body});assert.ok([401,403].includes(result.status),`${method} ${path}: expected access denied, received ${result.status}`);console.log(`${method} ${path}: denied (${result.status})`);
}
