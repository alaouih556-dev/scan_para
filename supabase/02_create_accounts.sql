-- À exécuter APRÈS 01_profiles_migration.sql.
-- Crée seulement les comptes manquants et retourne leur mot de passe initial UNE FOIS.
-- Modifier la liste selon les noms de l'équipe. Aucun compte auth.users n'est créé.
with accounts(username,display_name,role) as (
 values ('admin','Admin','admin'),
        ('laarbi','Laarbi','agent'),
        ('hasna','Hasna','agent')
), credentials as materialized (
 select username,display_name,role,encode(extensions.gen_random_bytes(12),'hex') as password
 from accounts
), inserted as (
 insert into public.profiles(username,display_name,role,active,password_hash)
 select username,display_name,role,true,extensions.crypt(password,extensions.gen_salt('bf',12))
 from credentials
 on conflict(username) do nothing
 returning username,display_name,role
)
select i.username as identifiant,i.role,c.password as mot_de_passe_initial
from inserted i join credentials c using(username)
order by i.username;
