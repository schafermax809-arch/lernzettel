-- Public, read-only projection of the one configured calendar.
-- Raw tables, owner identities, source IDs, credentials and sync errors stay private.
begin;
create or replace function public.weiter_public_calendar()
returns jsonb language sql stable security definer set search_path='' as $$
  with shared as (
    select s.owner_id,s.exams,s.synced_at
    from public.weiter_exam_snapshot s
    join public.weiter_calendar_access a on a.user_id=s.owner_id
    join auth.users u on u.id=s.owner_id and u.email_confirmed_at is not null
    join weiter_private.calendar_settings c on c.singleton and lower(c.owner_email)=lower(u.email)
    limit 1
  ), projected_exams as (
    select jsonb_build_object(
      'id','exam:'||md5(e.value->>'id'),
      'date',e.value->>'date','start',e.value->>'start','end',e.value->>'end',
      'subject',e.value->>'subject',
      'title',case when e.value->>'title' ~* 'vorabi' then 'Vorabi' else 'Klausur' end,
      'rooms',coalesce(e.value->'rooms','[]'::jsonb)
    ) as exam,e.value->>'date' as date,e.value->>'start' as start_time
    from shared s cross join lateral jsonb_array_elements(s.exams) e
  ), projected_links as (
    select jsonb_build_object('exam_id','exam:'||md5(l.exam_id),'site_id',l.site_id,'status',l.status) as link
    from public.weiter_exam_links l join shared s on s.owner_id=l.owner_id
    where exists(select 1 from jsonb_array_elements(s.exams) e where e.value->>'id'=l.exam_id)
  )
  select jsonb_build_object(
    'snapshot',jsonb_build_object(
      'exams',coalesce((select jsonb_agg(exam order by date,start_time) from projected_exams),'[]'::jsonb),
      'synced_at',(select synced_at from shared)
    ),
    'links',coalesce((select jsonb_agg(link) from projected_links),'[]'::jsonb),
    'public',true
  );
$$;
revoke all on function public.weiter_public_calendar() from public,anon,authenticated;
grant execute on function public.weiter_public_calendar() to anon,authenticated;
commit;
