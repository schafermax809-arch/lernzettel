-- Fill placeholders only in a local copy. No Untis credential belongs in SQL.
begin;
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
insert into weiter_private.calendar_settings(singleton,owner_email,project_url,publishable_key)
values(true,'__OWNER_EMAIL__','__PROJECT_URL__','__PUBLIC_PUBLISHABLE_KEY__')
on conflict(singleton) do update set owner_email=excluded.owner_email,project_url=excluded.project_url,publishable_key=excluded.publishable_key;

do $$
declare v_token text;
begin
  select decrypted_secret into v_token from vault.decrypted_secrets where name='weiter_calendar_cron';
  if v_token is null then
    v_token:=encode(extensions.gen_random_bytes(32),'hex');
    perform vault.create_secret(v_token,'weiter_calendar_cron','Invokes only the private calendar sync.');
  end if;
  update weiter_private.calendar_settings set cron_hash=encode(extensions.digest(v_token,'sha256'),'hex') where singleton;
end $$;

create or replace function weiter_private.invoke_calendar_sync()
returns bigint language plpgsql security definer set search_path='' as $$
declare v_url text;v_public text;v_token text;
begin
  -- Activation happens only after the verified calendar owner has signed in.
  if not exists(select 1 from public.weiter_calendar_access) then return null; end if;
  select project_url,publishable_key into v_url,v_public from weiter_private.calendar_settings where singleton;
  select decrypted_secret into v_token from vault.decrypted_secrets where name='weiter_calendar_cron';
  if v_url is null or v_public is null or v_token is null then return null; end if;
  return net.http_post(
    url:=v_url||'/functions/v1/weiter-untis-cron',
    headers:=jsonb_build_object('Content-Type','application/json','apikey',v_public,'x-weiter-cron',v_token),
    body:='{"action":"sync"}'::jsonb,
    timeout_milliseconds:=100000
  );
end $$;
revoke all on function weiter_private.invoke_calendar_sync() from public,anon,authenticated,service_role;
select cron.schedule('weiter-calendar-sync','17 */2 * * *','select weiter_private.invoke_calendar_sync();');
commit;

-- Verification returns no keys or credentials.
select jobname,schedule,active from cron.job where jobname='weiter-calendar-sync';
