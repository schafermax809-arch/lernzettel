import http from 'node:http';import {readFile}from'node:fs/promises';import {fileURLToPath}from'node:url';import {resolve,dirname,extname,sep}from'node:path';
import {normalizeTimetableExams}from'../supabase/functions/_shared/untis-core.mjs';import {mergeSnapshot}from'../supabase/functions/_shared/calendar-service.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.ttf':'font/ttf','.woff2':'font/woff2'};
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','SAMEORIGIN');
  if(req.headers.host!=='127.0.0.1:49382'){res.writeHead(403);res.end();return;}
  const path=new URL(req.url,'http://127.0.0.1:49382').pathname;
  try{
    if(path==='/api/demo-calendar'){
      const cache=JSON.parse(await readFile(resolve(root,'../untis-verbindungstest/private/timetable-cache.json'),'utf8'));
      if(cache.verifiedPersonalResource!==true)throw new Error('scope');
      const normalized=normalizeTimetableExams(cache.days,1,cache.from,cache.to);
      const exams=mergeSnapshot([],normalized.exams,cache.days);
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({snapshot:{exams,synced_at:cache.fetchedAt,last_error:null},links:[],configured:true,preview:true}));return;
    }
    const decoded=decodeURIComponent(path);if(decoded.includes('\\'))throw new Error('path');
    const file=resolve(root,'.'+(decoded==='/'?'/index.html':decoded));
    if(!file.startsWith(root+sep)||!types[extname(file)]||/[/\\](?:private|node_modules|supabase|\.git)[/\\]/.test(file))throw new Error('path');
    const contents=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]});res.end(contents);
  }catch{if(!res.headersSent)res.writeHead(404);res.end('Nicht gefunden');}
});server.listen(49382,'127.0.0.1',()=>console.log('Lernportal: http://127.0.0.1:49382/kalender.html?preview=1'));
