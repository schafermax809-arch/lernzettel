import{readFile}from'node:fs/promises';
const config=JSON.parse(await readFile(new URL('../private/setup-config.json',import.meta.url),'utf8'));
const base=config.url+'/functions/v1/';
for(const [name,headers,expected]of [
  ['weiter-untis',{Authorization:'Bearer invalid-test-token'},401],
  ['weiter-untis-cron',{},403],
  ['weiter-untis-cron',{'x-weiter-cron':'0'.repeat(64)},403],
  ['weiter-untis-cron',{Origin:'https://invalid.example'},403]
]){
  const response=await fetch(base+name,{method:'POST',headers:{apikey:config.publicKey,'Content-Type':'application/json',...headers},body:JSON.stringify({action:'sync'}),signal:AbortSignal.timeout(20000)});
  console.log(`${name}: ${response.status} (expected ${expected})`);
  if(response.status!==expected){console.log('Cloud check failed');process.exitCode=1;}
}
