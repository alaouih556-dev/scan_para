-- Run once in Supabase SQL Editor in a NEW project.
-- No account is made administrator automatically.
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check (char_length(display_name) between 1 and 100),
 role text not null default 'agent' check(role in ('admin','agent')),
 active boolean not null default true
);
create table if not exists public.products (
 code text primary key check(code ~ '^[0-9]{8,14}$'),
 name text not null check(char_length(name) between 1 and 240),
 brand text not null default '',
 image_url text not null default '',
 source text not null default 'Manuel',
 quantity bigint not null default 0 check(quantity>=0),
 updated_at timestamptz not null default now()
);
create table if not exists public.inventory_events (
 id uuid primary key,
 actor_id uuid not null references public.profiles(id),
 actor_name text not null,
 code text not null references public.products(code),
 product_name text not null,
 delta integer not null,
 action text not null check(action in ('count','edit')),
 created_at timestamptz not null default now()
);
create index if not exists inventory_events_actor_idx on public.inventory_events(actor_id,code);
create index if not exists inventory_events_date_idx on public.inventory_events(created_at desc);
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.inventory_events enable row level security;
create or replace function public.is_member() returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.profiles where id=auth.uid() and active);
$$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$
select exists(select 1 from public.profiles where id=auth.uid() and active and role='admin');
$$;
revoke all on function public.is_member() from public,anon;
revoke all on function public.is_admin() from public,anon;
grant execute on function public.is_member(),public.is_admin() to authenticated;
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (id=auth.uid() or public.is_admin());
drop policy if exists products_read on public.products;
create policy products_read on public.products for select to authenticated using (public.is_member());
drop policy if exists events_read on public.inventory_events;
create policy events_read on public.inventory_events for select to authenticated using (public.is_member() and (actor_id=auth.uid() or public.is_admin()));
revoke all on public.profiles,public.products,public.inventory_events from anon,authenticated;
grant select on public.profiles,public.products,public.inventory_events to authenticated;

-- Reject malformed GTINs and known demonstration values at the database boundary.
create or replace function public.valid_gtin(p_code text) returns boolean language plpgsql immutable set search_path='' as $$
declare n int; i int; total int:=0;
begin
 if p_code is null or p_code !~ '^([0-9]{8}|[0-9]{12}|[0-9]{13}|[0-9]{14})$'
 or p_code in ('123456789012','0123456789012','1234567890128','0000000000000','00000000','000000000000') then return false; end if;
 n:=length(p_code);
 for i in 1..n-1 loop
  total:=total+substring(p_code from i for 1)::int * case when (n-i)%2=1 then 3 else 1 end;
 end loop;
 return (10-total%10)%10=substring(p_code from n for 1)::int;
end;$$;
revoke all on function public.valid_gtin(text) from public,anon;
grant execute on function public.valid_gtin(text) to authenticated;

-- Atomic count + audit event; UUID idempotency protects a retry if response is lost.
create or replace function public.apply_count(
 p_request uuid,p_code text,p_delta integer,p_name text default '',
 p_brand text default '',p_image_url text default '',p_source text default 'Manuel'
) returns public.products language plpgsql security definer set search_path='' as $$
declare actor public.profiles; item public.products; old_event public.inventory_events; own_net bigint;
begin
 select * into actor from public.profiles where id=auth.uid() and active;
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
revoke all on function public.apply_count(uuid,text,integer,text,text,text,text) from public,anon;
grant execute on function public.apply_count(uuid,text,integer,text,text,text,text) to authenticated;

create or replace function public.edit_product(p_request uuid,p_code text,p_name text,p_brand text,p_image_url text) returns public.products language plpgsql security definer set search_path='' as $$
declare actor public.profiles; item public.products; old_event public.inventory_events;
begin
 select * into actor from public.profiles where id=auth.uid() and active;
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
revoke all on function public.edit_product(uuid,text,text,text,text) from public,anon;
grant execute on function public.edit_product(uuid,text,text,text,text) to authenticated;

create or replace function public.agent_summary() returns table(actor_id uuid,display_name text,role text,active boolean,net_units bigint,scans bigint) language plpgsql stable security definer set search_path='' as $$
begin
 if not public.is_admin() then raise exception 'Administration uniquement';end if;
 return query select p.id,p.display_name,p.role,p.active,coalesce(sum(e.delta),0)::bigint,count(e.id) filter(where e.delta>0)::bigint from public.profiles p left join public.inventory_events e on p.id=e.actor_id group by p.id,p.display_name,p.role,p.active order by p.display_name;
end;$$;
revoke all on function public.agent_summary() from public,anon;
grant execute on function public.agent_summary() to authenticated;

-- A product-photo bucket; images are public by URL, writing is members-only.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('product-photos','product-photos',true,3000000,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
drop policy if exists product_photos_insert on storage.objects;
create policy product_photos_insert on storage.objects for insert to authenticated with check(bucket_id='product-photos' and public.is_member() and (storage.foldername(name))[1]=auth.uid()::text);
-- Add users in Authentication > Users (email/password, auto confirm).
-- Then run ONE provisioning block in SQL editor, replacing the emails:
-- insert into public.profiles(id,display_name,role)
-- select id,'Abdelhamid','admin' from auth.users where email='ton-email@example.com'
-- on conflict(id) do update set role='admin',display_name=excluded.display_name;
-- insert into public.profiles(id,display_name,role)
-- select id,'Agent 1','agent' from auth.users where email='agent1@example.com'
-- on conflict(id) do nothing;
