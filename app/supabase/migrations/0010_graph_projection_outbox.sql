-- C2: apply only after review in an isolated/staging PostgreSQL database.
-- Source rows remain authoritative. No application table or existing row is removed.
begin;

create table public.graph_projection_state (
  user_id uuid primary key, -- deliberately not an auth.users FK: retain deletion tombstones
  epoch uuid not null default gen_random_uuid(),
  revision bigint not null default 0 check (revision >= 0),
  applied_revision bigint not null default 0 check (applied_revision >= 0),
  lease_token uuid,
  lease_until timestamptz,
  failures integer not null default 0,
  next_attempt_at timestamptz not null default now(),
  paused boolean not null default false,
  last_error_code text,
  last_applied_at timestamptz
);
create table public.graph_projection_outbox (
  user_id uuid not null references public.graph_projection_state(user_id),
  revision bigint not null,
  kind text not null check (kind in ('node', 'edge', 'provenance', 'reset')),
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  primary key (user_id, revision)
);
create index graph_projection_outbox_pending on public.graph_projection_outbox(user_id, revision) where processed_at is null;
alter table public.graph_projection_state enable row level security;
alter table public.graph_projection_outbox enable row level security;
revoke all on public.graph_projection_state, public.graph_projection_outbox from public, anon, authenticated;

create function public.graph_projection_enqueue(p_user uuid, p_kind text, p_entity uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_revision bigint;
begin
  if p_user is null then return; end if;
  insert into public.graph_projection_state(user_id) values (p_user) on conflict do nothing;
  -- This per-owner row lock lasts until COMMIT. Revisions of committed writes
  -- cannot overtake one another as a global sequence/maximum-ID cursor can.
  update public.graph_projection_state set revision = revision + 1
    where user_id = p_user returning revision into v_revision;
  insert into public.graph_projection_outbox(user_id,revision,kind,entity_id)
    values (p_user,v_revision,p_kind,p_entity);
end; $$;

create function public.graph_projection_changed()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare n jsonb; o jsonb; u uuid; entity uuid; kind text;
begin
  n := case when tg_op <> 'DELETE' then to_jsonb(new) else null end;
  o := case when tg_op <> 'INSERT' then to_jsonb(old) else null end;
  kind := case tg_table_name when 'nodes' then 'node' when 'node_categories' then 'node'
            when 'edges' then 'edge' when 'users' then 'reset' else 'provenance' end;
  entity := coalesce((coalesce(n,o)->>'node_id')::uuid,
                     (coalesce(n,o)->>'id')::uuid,
                     (coalesce(n,o)->>'source_id')::uuid);
  -- Owner changes notify both old and new owners. Stable ordering reduces deadlocks.
  for u in select distinct value from unnest(array[
      case when tg_table_name='users' then (n->>'id')::uuid else (n->>'user_id')::uuid end,
      case when tg_table_name='users' then (o->>'id')::uuid else (o->>'user_id')::uuid end
    ]) as owners(value) where value is not null order by value
  loop perform public.graph_projection_enqueue(u,kind,entity); end loop;
  return null;
end; $$;

create function public.graph_projection_truncated()
returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
declare u uuid;
begin
  for u in select user_id from public.graph_projection_state order by user_id
  loop perform public.graph_projection_enqueue(u,'reset',u); end loop;
  return null;
end; $$;

do $$
declare t text;
begin
  foreach t in array array['nodes','edges','node_categories','source_nodes','source_edges','sources'] loop
    execute format('create trigger graph_projection_change after insert or update or delete on public.%I for each row execute function public.graph_projection_changed()',t);
    execute format('create trigger graph_projection_truncate after truncate on public.%I for each statement execute function public.graph_projection_truncated()',t);
  end loop;
end; $$;
create trigger graph_projection_owner_deleted after delete on auth.users
  for each row execute function public.graph_projection_changed();
insert into public.graph_projection_state(user_id) select id from auth.users on conflict do nothing;

create function public.graph_projection_claim(p_user uuid, p_seconds integer default 60)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare s public.graph_projection_state;
begin
  if p_seconds < 10 or p_seconds > 120 then raise exception 'invalid lease duration'; end if;
  insert into public.graph_projection_state(user_id) values(p_user) on conflict do nothing;
  select * into s from public.graph_projection_state where user_id=p_user for update;
  if s.paused then return jsonb_build_object('paused',true); end if;
  if s.next_attempt_at > clock_timestamp() or s.lease_until > clock_timestamp() then return null; end if;
  update public.graph_projection_state set lease_token=gen_random_uuid(), lease_until=clock_timestamp()+make_interval(secs=>p_seconds)
    where user_id=p_user returning * into s;
  return jsonb_build_object('token',s.lease_token,'epoch',s.epoch,'revision',s.revision::text);
end; $$;

create function public.graph_projection_capture(p_user uuid, p_token uuid, p_after bigint, p_epoch uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $$
declare s public.graph_projection_state; is_full boolean; is_deleted boolean;
  event_count bigint; node_ids uuid[]; edge_ids uuid[]; node_rows jsonb; edge_rows jsonb;
begin
  select * into s from public.graph_projection_state where user_id=p_user for update;
  if p_token is null or s.lease_token is distinct from p_token or s.lease_until is null or s.lease_until <= clock_timestamp() then raise exception 'lease_lost'; end if;
  if p_epoch = s.epoch and p_after > s.revision then raise exception 'source_revision_regressed'; end if;
  if p_after is null or p_after < -1 then raise exception 'invalid revision'; end if;
  select not exists(select 1 from auth.users where id=p_user) into is_deleted;
  select count(*) into event_count from public.graph_projection_outbox where user_id=p_user and revision>p_after and revision<=s.revision;
  is_full := p_after=-1 or p_epoch is distinct from s.epoch or event_count>1000
    or event_count<>s.revision-p_after or is_deleted
    or exists(select 1 from public.graph_projection_outbox where user_id=p_user and revision>p_after and revision<=s.revision and kind='reset');
  if is_full then node_ids := '{}'::uuid[]; edge_ids := '{}'::uuid[];
  else
    select coalesce(array_agg(distinct entity_id) filter(where kind='node'),'{}'::uuid[]),
           coalesce(array_agg(distinct entity_id) filter(where kind='edge'),'{}'::uuid[])
      into node_ids,edge_ids from public.graph_projection_outbox
      where user_id=p_user and revision>p_after and revision<=s.revision;
  end if;
  -- The state row remains locked while source rows are read. Triggered writers
  -- cannot commit a newer revision until this consistent capture finishes.
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into edge_rows from (
    select e.id,e.user_id,e.from_node_id,e.to_node_id,e.relation_type,e.evidence,e.status
    from public.edges e join public.nodes a on a.id=e.from_node_id and a.user_id=p_user and a.status='approved'
    join public.nodes b on b.id=e.to_node_id and b.user_id=p_user and b.status='approved'
    where not is_deleted and e.user_id=p_user and e.status='approved'
      and (is_full or e.id=any(edge_ids) or e.from_node_id=any(node_ids) or e.to_node_id=any(node_ids))
    limit 500001
  ) x;
  -- Edge-only changes need both endpoints present, including nodes absent in
  -- an earlier snapshot. Fetch those endpoints in the same protected capture.
  select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]'::jsonb) into node_rows from (
    select n.id,n.user_id,n.name,n.description,n.status,c.major_name,c.minor_name
    from public.nodes n left join public.node_categories c on c.node_id=n.id and c.user_id=p_user
    where not is_deleted and n.user_id=p_user and n.status='approved'
      and (is_full or n.id=any(node_ids) or n.id in (
        select (v->>'from_node_id')::uuid from jsonb_array_elements(edge_rows) v
        union select (v->>'to_node_id')::uuid from jsonb_array_elements(edge_rows) v
      ))
    limit 100001
  ) x;
  if jsonb_array_length(node_rows)>100000 or jsonb_array_length(edge_rows)>500000
    or octet_length(node_rows::text)+octet_length(edge_rows::text)>67108864 then raise exception 'graph_capacity_exceeded'; end if;
  return jsonb_build_object('userId',p_user,'epoch',s.epoch,'fromEpoch',p_epoch,'fromRevision',p_after::text,'targetRevision',s.revision::text,
    'asOf',clock_timestamp(),'full',is_full,'ownerDeleted',is_deleted,
    'affectedNodeIds',node_ids,'affectedEdgeIds',edge_ids,'nodes',node_rows,'edges',edge_rows);
end; $$;

create function public.graph_projection_ack(p_user uuid,p_token uuid,p_epoch uuid,p_revision bigint)
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
declare s public.graph_projection_state;
begin
  select * into s from public.graph_projection_state where user_id=p_user for update;
  if p_token is null or s.lease_token is distinct from p_token or s.epoch is distinct from p_epoch or s.lease_until is null or s.lease_until<=clock_timestamp()
    or p_revision<s.applied_revision or p_revision>s.revision then return false; end if;
  update public.graph_projection_outbox set processed_at=coalesce(processed_at,clock_timestamp()) where user_id=p_user and revision<=p_revision;
  update public.graph_projection_state set applied_revision=p_revision,last_applied_at=clock_timestamp(),
    lease_token=null,lease_until=null,failures=0,last_error_code=null,next_attempt_at=clock_timestamp() where user_id=p_user;
  return true;
end; $$;

create function public.graph_projection_fail(p_user uuid,p_token uuid,p_code text,p_busy boolean default false)
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  update public.graph_projection_state set lease_token=null,lease_until=null,
    failures=case when p_busy then failures else failures+1 end,
    paused=paused or (not p_busy and failures+1>=8),
    last_error_code=left(p_code,64),
    next_attempt_at=clock_timestamp()+make_interval(secs=>case when p_busy then 0 else least(60,power(2,least(failures,6))::integer) end)
    where p_token is not null and user_id=p_user and lease_token=p_token;
  return found;
end; $$;

create function public.graph_projection_resume(p_user uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  -- Never steal an active lease from a healthy owner.
  update public.graph_projection_state set paused=false,failures=0,next_attempt_at=clock_timestamp(),last_error_code=null
    where user_id=p_user;
end; $$;

revoke all on function public.graph_projection_enqueue(uuid,text,uuid), public.graph_projection_changed(), public.graph_projection_truncated() from public,anon,authenticated,service_role;
revoke all on function public.graph_projection_claim(uuid,integer),public.graph_projection_capture(uuid,uuid,bigint,uuid),
  public.graph_projection_ack(uuid,uuid,uuid,bigint),public.graph_projection_fail(uuid,uuid,text,boolean),public.graph_projection_resume(uuid) from public,anon,authenticated;
grant execute on function public.graph_projection_claim(uuid,integer),public.graph_projection_capture(uuid,uuid,bigint,uuid),
  public.graph_projection_ack(uuid,uuid,uuid,bigint),public.graph_projection_fail(uuid,uuid,text,boolean),public.graph_projection_resume(uuid) to service_role;

commit;
