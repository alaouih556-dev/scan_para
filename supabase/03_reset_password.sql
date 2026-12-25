-- OPTIONNEL : remplacer 'laarbi' par le compte à réinitialiser.
-- Révoque aussi toutes les sessions du compte. Le nouveau mot de passe est retourné une fois.
with secret as materialized (
 select encode(extensions.gen_random_bytes(12),'hex') as password
), updated as (
 update public.profiles p
 set password_hash=extensions.crypt(s.password,extensions.gen_salt('bf',12)),failed_attempts=0,locked_until=null
 from secret s where p.username='laarbi'
 returning p.id,p.username,s.password
), revoked as (
 delete from paramazar_private.sessions s using updated u where s.profile_id=u.id
)
select username,password as nouveau_mot_de_passe from updated;
