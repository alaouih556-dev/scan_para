-- Migration depuis ParaStock V4. Ne supprime aucune donnée d'inventaire.
-- Exécuter dans Supabase SQL Editor (projet existant).
begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists paramazar_private;
revoke all on schema paramazar_private from public, anon, authenticated, service_role;

alter table public.profiles drop constraint if exists profiles_id_fkey;
alter table public.profiles alter column id set default gen_random_uuid();
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists password_hash text;
alter table public.profiles add column if not exists failed_attempts integer not null default 0;
alter table public.profiles add column if not exists locked_until timestamptz;
create unique index if not exists paramazar_username_idx on public.profiles(username);
-- Existing profiles without credentials are kept for history, but cannot log in.
revoke all on public.profiles, public.products, public.inventory_events from public, anon, authenticated;
drop policy if exists product_photos_insert on storage.objects;

create table if not exists paramazar_private.sessions (
 token_hash text primary key,
 profile_id uuid not null references public.profiles(id) on delete cascade,
 expires_at timestamptz not null,
 created_at timestamptz not null default now()
);
create index if not exists paramazar_sessions_profile_idx on paramazar_private.sessions(profile_id);
create table if not exists paramazar_private.login_limits (
 bucket text primary key,
 attempts integer not null,
 window_start timestamptz not null
);
revoke all on all tables in schema paramazar_private from public, anon, authenticated, service_role;

-- Only the Vercel server may call these public RPCs.
-- All credentials/session secrets remain on the server side.
create or replace function public.paramazar_login(p_username text,p_password text,p_bucket text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor public.profiles; raw_token text; tries integer;
begin
 if p_username is null or p_username !~ '^[a-z0-9][a-z0-9._-]{0,62}$'
   or p_password is null or octet_length(p_password)>72 or p_password='' 
   or p_bucket is null or p_bucket !~ '^[0-9a-f]{64}$' then
  return jsonb_build_object('ok',false);
 end if;
 -- Persistent login rate limit, shared between Vercel instances.
 delete from paramazar_private.login_limits where window_start < now()-interval '1 hour';
 insert into paramazar_private.login_limits as limits(bucket,attempts,window_start)
 values(p_bucket,1,now())
 on conflict(bucket) do update set
  attempts=case when limits.window_start < now()-interval '15 minutes' then 1 else least(limits.attempts+1,1000000) end,
  window_start=case when limits.window_start < now()-interval '15 minutes' then now() else limits.window_start end
 returning attempts into tries;
 if tries>30 then return jsonb_build_object('ok',false); end if;
 select * into actor from public.profiles where username=p_username for update;
 if not found or not actor.active or actor.password_hash is null then
  return jsonb_build_object('ok',false);
 end if;
 if actor.locked_until>now() then return jsonb_build_object('ok',false); end if;
 if actor.locked_until is not null then actor.failed_attempts:=0; end if;
 if extensions.crypt(p_password,actor.password_hash) is distinct from actor.password_hash then
  update public.profiles set failed_attempts=actor.failed_attempts+1,
   locked_until=case when actor.failed_attempts+1>=5 then now()+interval '15 minutes' else null end
   where id=actor.id;
  return jsonb_build_object('ok',false);
 end if;
 update public.profiles set failed_attempts=0,locked_until=null where id=actor.id;
 delete from paramazar_private.sessions where expires_at<=now();
 raw_token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into paramazar_private.sessions(token_hash,profile_id,expires_at)
 values(encode(extensions.digest(raw_token,'sha256'),'hex'),actor.id,now()+interval '24 hours');
 return jsonb_build_object('ok',true,'token',raw_token,'profile',jsonb_build_object(
  'id',actor.id,'username',actor.username,'display_name',actor.display_name,'role',actor.role,'active',actor.active));
end; $$;
revoke all on function public.paramazar_login(text,text,text) from public,anon,authenticated;
grant execute on function public.paramazar_login(text,text,text) to service_role;

create or replace function paramazar_private.apply_count(
 p_request uuid,p_code text,p_delta integer,p_name text default '',
 p_brand text default '',p_image_url text default '',p_source text default 'Manuel'
) returns public.products language plpgsql security definer set search_path='' as $$
declare actor public.profiles; item public.products; old_event public.inventory_events; own_net bigint;
begin
 select * into actor from public.profiles where id=nullif(current_setting('paramazar.actor_id',true),'')::uuid and active;
 if not found then raise exception 'Compte non autorisé'; end if;
 if p_request is null or p_delta is null or p_delta=0 or abs(p_delta::bigint)>999999 or not public.valid_gtin(p_code) then raise exception 'Données invalides'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request::text,0));
 select * into old_event from public.inventory_events where id=p_request;
 if found then
  if old_event.actor_id<>actor.id or old_event.code<>p_code or old_event.delta<>p_delta or old_event.action<>'count' then raise exception 'Identifiant déjà utilisé'; end if;
  select * into item from public.products where code=p_code; return item;
 end if;
 select * into item from public.products where code=p_code for update;
 if not found then
  if p_delta<1 or coalesce(btrim(p_name),'')='' then raise exception 'Référence inconnue'; end if;
  insert into public.products(code,name,brand,image_url,source) values(p_code,left(btrim(p_name),240),left(coalesce(p_brand,''),100),left(coalesce(p_image_url,''),2000),left(coalesce(p_source,'Manuel'),500))
    on conflict(code) do nothing;
  select * into item from public.products where code=p_code for update;
 end if;
 if item.quantity+p_delta<0 then raise exception 'Quantité insuffisante'; end if;
 if p_delta<0 and actor.role<>'admin' then
   select coalesce(sum(delta),0) into own_net from public.inventory_events where actor_id=actor.id and code=p_code;
   if own_net+p_delta<0 then raise exception 'Un agent ne peut retirer que ses propres unités'; end if;
 end if;
 update public.products set quantity=quantity+p_delta,updated_at=now() where code=p_code returning * into item;
 insert into public.inventory_events(id,actor_id,actor_name,code,product_name,delta,action)
  values(p_request,actor.id,actor.display_name,p_code,item.name,p_delta,'count');
 return item;
end; $$;
revoke all on function paramazar_private.apply_count(uuid,text,integer,text,text,text,text) from public,anon;

create or replace function paramazar_private.edit_product(p_request uuid,p_code text,p_name text,p_brand text,p_image_url text) returns public.products language plpgsql security definer set search_path='' as $$
declare actor public.profiles; item public.products; old_event public.inventory_events;
begin
 select * into actor from public.profiles where id=nullif(current_setting('paramazar.actor_id',true),'')::uuid and active;
 if not found then raise exception 'Compte non autorisé'; end if;
 if p_request is null or coalesce(btrim(p_name),'')='' then raise exception 'Nom obligatoire'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_request::text,0));
 select * into old_event from public.inventory_events where id=p_request;
 if found then
  if old_event.actor_id<>actor.id or old_event.code<>p_code or old_event.action<>'edit' then raise exception 'Identifiant déjà utilisé'; end if;
  select * into item from public.products where code=p_code;return item;
 end if;
 update public.products set name=left(btrim(p_name),240),brand=left(coalesce(p_brand,''),100),image_url=left(coalesce(p_image_url,''),2000),source='Vérifié manuellement',updated_at=now() where code=p_code returning * into item;
 if not found then raise exception 'Produit introuvable'; end if;
 insert into public.inventory_events(id,actor_id,actor_name,code,product_name,delta,action) values(p_request,actor.id,actor.display_name,p_code,item.name,0,'edit');
 return item;
end; $$;
revoke all on function paramazar_private.edit_product(uuid,text,text,text,text) from public,anon;

create or replace function paramazar_private.agent_summary() returns table(actor_id uuid,display_name text,role text,active boolean,net_units bigint,scans bigint) language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.profiles where id=nullif(current_setting('paramazar.actor_id',true),'')::uuid and active and role='admin') then raise exception 'Administration uniquement';end if;
 return query select p.id,p.display_name,p.role,p.active,coalesce(sum(e.delta),0)::bigint,count(e.id) filter(where e.delta>0)::bigint from public.profiles p left join public.inventory_events e on p.id=e.actor_id group by p.id,p.display_name,p.role,p.active order by p.display_name;
end;$$;
revoke all on function paramazar_private.agent_summary() from public,anon;


-- Disable the old Supabase Auth write paths on the migrated schema.
revoke all on function public.apply_count(uuid,text,integer,text,text,text,text) from public,anon,authenticated,service_role;
revoke all on function public.edit_product(uuid,text,text,text,text) from public,anon,authenticated,service_role;
revoke all on function public.agent_summary() from public,anon,authenticated,service_role;

create or replace function public.paramazar_request(p_token text,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare actor public.profiles; result jsonb; pos integer; amount integer; hashed text;
begin
 if p_token is null or p_token !~ '^[0-9a-f]{64}$' then raise exception 'Session expirée' using errcode='PT401'; end if;
 hashed:=encode(extensions.digest(p_token,'sha256'),'hex');
 select p.* into actor from paramazar_private.sessions s join public.profiles p on p.id=s.profile_id
 where s.token_hash=hashed and s.expires_at>now() and p.active and p.username is not null and p.password_hash is not null;
 if not found then raise exception 'Session expirée' using errcode='PT401'; end if;
 -- Internal actor is assigned only after session verification.
 perform set_config('paramazar.actor_id',actor.id::text,true);
 if p_action='profile' then
  return jsonb_build_object('id',actor.id,'username',actor.username,'display_name',actor.display_name,'role',actor.role,'active',actor.active);
 elsif p_action='logout' then
  delete from paramazar_private.sessions where token_hash=hashed;
  return 'true'::jsonb;
 elsif p_action='products' then
  pos:=greatest(0,coalesce((p_payload->>'offset')::int,0));
  select coalesce(jsonb_agg(to_jsonb(t) order by t.code),'[]'::jsonb) into result
   from (select * from public.products order by code limit 500 offset pos) t;
 elsif p_action='history' then
  pos:=greatest(0,coalesce((p_payload->>'offset')::int,0));
  amount:=least(500,greatest(1,coalesce((p_payload->>'limit')::int,100)));
  select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc,t.id),'[]'::jsonb) into result
   from (select * from public.inventory_events where actor.role='admin' or actor_id=actor.id order by created_at desc,id limit amount offset pos) t;
 elsif p_action='summary' then
  select coalesce(jsonb_agg(to_jsonb(t) order by t.display_name),'[]'::jsonb) into result from paramazar_private.agent_summary() t;
 elsif p_action='count' then
  result:=to_jsonb(paramazar_private.apply_count((p_payload->>'p_request')::uuid,p_payload->>'p_code',
    (p_payload->>'p_delta')::int,p_payload->>'p_name',p_payload->>'p_brand',p_payload->>'p_image_url',p_payload->>'p_source'));
 elsif p_action='edit' then
  result:=to_jsonb(paramazar_private.edit_product((p_payload->>'p_request')::uuid,p_payload->>'p_code',p_payload->>'p_name',p_payload->>'p_brand',p_payload->>'p_image_url'));
 else raise exception 'Action non autorisée' using errcode='PT403';
 end if;
 return result;
end; $$;
revoke all on function public.paramazar_request(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.paramazar_request(text,text,jsonb) to service_role;
revoke all on all functions in schema paramazar_private from public,anon,authenticated,service_role;
commit;
