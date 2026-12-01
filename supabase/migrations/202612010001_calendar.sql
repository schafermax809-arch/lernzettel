-- Personal calendar only. No Untis passwords or personal exam fixtures belong in this repository.
begin;
create schema if not exists weiter_private;
revoke all on schema weiter_private from public, anon, authenticated;
create extension if not exists pgcrypto with schema extensions;

create table if not exists weiter_private.calendar_settings (
  singleton boolean primary key default true check(singleton),
  owner_email text not null,
  cron_hash text,
  project_url text,
  publishable_key text
);
revoke all on weiter_private.calendar_settings from public, anon, authenticated;
alter table weiter_private.calendar_settings enable row level security;

create table if not exists public.weiter_calendar_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  activated_at timestamptz not null default now()
);
create table if not exists public.weiter_exam_snapshot (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  exams jsonb not null default '[]'::jsonb check(jsonb_typeof(exams)='array'),
  synced_at timestamptz,
  attempted_at timestamptz,
  last_error text,
  sync_note text,
  lease_id uuid,
  lease_until timestamptz
);
create table if not exists public.weiter_exam_links (
  owner_id uuid not null references auth.users(id) on delete cascade,
  exam_id text not null check(length(exam_id) between 1 and 300),
  site_id text check(site_id is null or site_id ~ '^[a-zA-Z0-9_-]{1,100}$'),
  status text not null default 'missing' check(status in ('ready','working','missing')),
  updated_at timestamptz not null default now(),
  primary key(owner_id,exam_id),
  check(status<>'ready' or site_id is not null)
);
alter table public.weiter_calendar_access enable row level security;
alter table public.weiter_exam_snapshot enable row level security;
alter table public.weiter_exam_links enable row level security;
revoke all on public.weiter_calendar_access, public.weiter_exam_snapshot, public.weiter_exam_links from anon, authenticated;
grant select on public.weiter_calendar_access, public.weiter_exam_snapshot to authenticated;
grant select,insert,update on public.weiter_exam_links to authenticated;
grant all on public.weiter_calendar_access, public.weiter_exam_snapshot, public.weiter_exam_links to service_role;

drop policy if exists weiter_access_self on public.weiter_calendar_access;
drop policy if exists weiter_snapshot_self on public.weiter_exam_snapshot;
drop policy if exists weiter_links_read_self on public.weiter_exam_links;
drop policy if exists weiter_links_insert_self on public.weiter_exam_links;
drop policy if exists weiter_links_update_self on public.weiter_exam_links;
create policy weiter_access_self on public.weiter_calendar_access for select to authenticated using(user_id=(select auth.uid()));
create policy weiter_snapshot_self on public.weiter_exam_snapshot for select to authenticated using(owner_id=(select auth.uid()) and exists(select 1 from public.weiter_calendar_access a where a.user_id=(select auth.uid())));
create policy weiter_links_read_self on public.weiter_exam_links for select to authenticated using(owner_id=(select auth.uid()) and exists(select 1 from public.weiter_calendar_access a where a.user_id=(select auth.uid())));
create policy weiter_links_insert_self on public.weiter_exam_links for insert to authenticated with check(owner_id=(select auth.uid()) and exists(select 1 from public.weiter_calendar_access a where a.user_id=(select auth.uid())));
create policy weiter_links_update_self on public.weiter_exam_links for update to authenticated using(owner_id=(select auth.uid()) and exists(select 1 from public.weiter_calendar_access a where a.user_id=(select auth.uid()))) with check(owner_id=(select auth.uid()) and exists(select 1 from public.weiter_calendar_access a where a.user_id=(select auth.uid())));

create or replace function public.weiter_register_calendar_owner(p_user uuid, p_email text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from weiter_private.calendar_settings where lower(owner_email)=lower(p_email)) then return false; end if;
  -- Server parameters alone never establish an identity: check the Auth record too.
  if not exists(select 1 from auth.users where id=p_user and lower(email)=lower(p_email) and email_confirmed_at is not null) then return false; end if;
  insert into public.weiter_calendar_access(user_id) values(p_user) on conflict do nothing;
  insert into public.weiter_exam_snapshot(owner_id) values(p_user) on conflict do nothing;
  return true;
end $$;

create or replace function public.weiter_check_calendar_cron(p_token text)
returns boolean language sql stable security definer set search_path='' as $$
  select coalesce(length(p_token)=64 and exists(select 1 from weiter_private.calendar_settings where cron_hash=encode(extensions.digest(p_token,'sha256'),'hex')),false);
$$;

create or replace function public.weiter_begin_calendar_sync(p_owner uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_lease uuid:=gen_random_uuid();
begin
  if not exists(select 1 from public.weiter_calendar_access where user_id=p_owner) then return null; end if;
  update public.weiter_exam_snapshot set lease_id=v_lease,lease_until=now()+interval '140 seconds',attempted_at=now()
    where owner_id=p_owner and (lease_until is null or lease_until<now()) and (attempted_at is null or attempted_at<now()-interval '90 seconds');
  if found then return v_lease; end if;
  return null;
end $$;

create or replace function public.weiter_finish_calendar_sync(p_owner uuid,p_lease uuid,p_exams jsonb,p_error text,p_note text default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if p_exams is not null and jsonb_typeof(p_exams)<>'array' then raise exception 'Invalid snapshot'; end if;
  update public.weiter_exam_snapshot set
    exams=case when p_error is null then p_exams else exams end,
    synced_at=case when p_error is null then now() else synced_at end,
    last_error=left(p_error,200),sync_note=case when p_error is null then left(p_note,200) else sync_note end,lease_id=null,lease_until=null
    where owner_id=p_owner and lease_id=p_lease;
  return found;
end $$;

revoke all on function public.weiter_register_calendar_owner(uuid,text), public.weiter_check_calendar_cron(text), public.weiter_begin_calendar_sync(uuid), public.weiter_finish_calendar_sync(uuid,uuid,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.weiter_register_calendar_owner(uuid,text), public.weiter_check_calendar_cron(text), public.weiter_begin_calendar_sync(uuid), public.weiter_finish_calendar_sync(uuid,uuid,jsonb,text,text) to service_role;
commit;
