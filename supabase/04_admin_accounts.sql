begin;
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
 elsif p_action='create_account' then
  if actor.role <> 'admin' then raise exception 'Administration uniquement' using errcode='PT403'; end if;
  if coalesce(p_payload->>'username','') !~ '^[a-z0-9][a-z0-9._-]{0,62}$' then raise exception 'Données invalides'; end if;
  insert into public.profiles(username,display_name,role,active,password_hash)
  values (p_payload->>'username',p_payload->>'username','agent',true,extensions.crypt(p_payload->>'username',extensions.gen_salt('bf',12)))
  on conflict (username) do nothing returning jsonb_build_object('username',username,'role',role,'active',active) into result;
  if not found then raise exception 'Identifiant déjà utilisé'; end if;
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
commit;
