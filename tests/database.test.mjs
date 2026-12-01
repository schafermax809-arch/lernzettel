import test from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';import{PGlite}from'@electric-sql/pglite';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
test('database policies and sync transactions enforce calendar ownership',async t=>{
  const db=new PGlite();await db.waitReady;t.after(()=>db.close());
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
    create schema auth;create schema extensions;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated;
    create function extensions.digest(text,text) returns bytea language sql immutable as $$select sha256(convert_to($1,'UTF8'))$$;
    insert into auth.users values('${owner}','owner@example.org',now()),('${other}','other@example.org',now());`);
  // PGlite lacks pgcrypto; only its SHA-256 entry point is supplied above using
  // PostgreSQL's native SHA-256. All tables, RLS policies and RPCs are the real migration.
  const migration=(await readFile(new URL('../supabase/migrations/202612010001_calendar.sql',import.meta.url),'utf8')).replace('create extension if not exists pgcrypto with schema extensions;','');
  await db.exec(migration);await db.exec(migration);
  const publicMigration=await readFile(new URL('../supabase/migrations/202612010002_public_calendar.sql',import.meta.url),'utf8');
  await db.exec(publicMigration);await db.exec(publicMigration);
  await db.exec('set role anon');assert.deepEqual((await db.query('select public.weiter_public_calendar() as calendar')).rows[0].calendar.snapshot.exams,[]);await db.exec('reset role');
  await db.exec("insert into weiter_private.calendar_settings(singleton,owner_email) values(true,'owner@example.org');");
  assert.equal((await db.query('select public.weiter_register_calendar_owner($1,$2) as ok',[other,'other@example.org'])).rows[0].ok,false);
  assert.equal((await db.query('select public.weiter_register_calendar_owner($1,$2) as ok',[other,'owner@example.org'])).rows[0].ok,false);
  assert.equal((await db.query('select public.weiter_register_calendar_owner($1,$2) as ok',[owner,'owner@example.org'])).rows[0].ok,true);
  await db.query('insert into public.weiter_exam_snapshot(owner_id,exams) values($1,$2)',[other,JSON.stringify([{id:'other-private'}])]);
  await db.query('update public.weiter_exam_snapshot set exams=$1 where owner_id=$2',[JSON.stringify([{id:'owner-private',date:'2026-12-04',start:'13:30',end:'15:00',subject:'Informatik',title:'Klausur private-teacher',rooms:['336'],sourceIds:[12345],scope:'private-scope'}]),owner]);
  await t.test('anonymous visitors cannot read any personal calendar table',async()=>{
    await db.exec('set role anon');await assert.rejects(db.query('select * from public.weiter_exam_snapshot'),e=>e.code==='42501');await db.exec('reset role');
  });
  await t.test('authenticated owner reads only their own rows and can save their own link',async()=>{
    await db.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${owner}',false);`);
    const snapshot=await db.query('select * from public.weiter_exam_snapshot');assert.equal(snapshot.rows.length,1);assert.equal(snapshot.rows[0].owner_id,owner);
    await db.query('insert into public.weiter_exam_links(owner_id,exam_id,site_id,status) values($1,$2,$3,$4)',[owner,'exam-1','mathe','ready']);
    await assert.rejects(db.query('insert into public.weiter_exam_links(owner_id,exam_id,site_id,status) values($1,$2,$3,$4)',[other,'exam-1','mathe','ready']),e=>e.code==='42501');
    await assert.rejects(db.query('select public.weiter_register_calendar_owner($1,$2)',[other,'owner@example.org']),e=>e.code==='42501');
    await assert.rejects(db.query('select * from weiter_private.calendar_settings'),e=>e.code==='42501');
    await db.exec('reset role');
  });
  await t.test('unapproved authenticated account reads no snapshots or links',async()=>{
    await db.exec(`set role authenticated;select set_config('request.jwt.claim.sub','${other}',false);`);
    assert.equal((await db.query('select * from public.weiter_exam_snapshot')).rows.length,0);assert.equal((await db.query('select * from public.weiter_exam_links')).rows.length,0);
    await assert.rejects(db.query('insert into public.weiter_exam_links(owner_id,exam_id,status) values($1,$2,$3)',[other,'exam-2','missing']),e=>e.code==='42501');await db.exec('reset role');
  });
  await t.test('public calendar exposes only shared exam fields and matching links while keeping writes private',async()=>{
    await db.query('insert into public.weiter_exam_links(owner_id,exam_id,site_id,status) values($1,$2,$3,$4)',[owner,'owner-private','informatik-php','ready']);
    await db.query('insert into public.weiter_exam_links(owner_id,exam_id,site_id,status) values($1,$2,$3,$4)',[other,'other-private','mathe','ready']);
    await db.exec('set role anon');
    const data=(await db.query('select public.weiter_public_calendar() as calendar')).rows[0].calendar;
    assert.equal(data.snapshot.exams.length,1);assert.equal(data.snapshot.exams[0].subject,'Informatik');assert.equal(data.snapshot.exams[0].title,'Klausur');
    assert.equal(data.links.length,1);assert.equal(data.links[0].exam_id,data.snapshot.exams[0].id);assert.equal(data.links[0].site_id,'informatik-php');
    const serialized=JSON.stringify(data);for(const privateValue of ['owner-private','other-private','private-teacher','private-scope','12345',owner,other,'@example.org','last_error'])assert.ok(!serialized.includes(privateValue));
    await assert.rejects(db.query('insert into public.weiter_exam_links(owner_id,exam_id,status) values($1,$2,$3)',[owner,'owner-private','missing']),e=>e.code==='42501');
    await assert.rejects(db.query('select public.weiter_begin_calendar_sync($1)',[owner]),e=>e.code==='42501');
    await db.exec('reset role');
  });
  await t.test('failed refresh keeps the last snapshot and expired workers cannot overwrite a newer lease',async()=>{
    const lease=(await db.query('select public.weiter_begin_calendar_sync($1) as lease',[owner])).rows[0].lease;assert.ok(lease);
    assert.equal((await db.query('select public.weiter_begin_calendar_sync($1) as lease',[owner])).rows[0].lease,null);
    await db.query('select public.weiter_finish_calendar_sync($1,$2,null,$3)',[owner,lease,'Upstream unavailable']);
    const snapshot=(await db.query('select * from public.weiter_exam_snapshot where owner_id=$1',[owner])).rows[0];assert.equal(snapshot.exams[0].id,'owner-private');assert.equal(snapshot.last_error,'Upstream unavailable');
    assert.equal((await db.query('select public.weiter_finish_calendar_sync($1,$2,$3,null) as ok',[owner,lease,JSON.stringify([])])).rows[0].ok,false);
  });
});
