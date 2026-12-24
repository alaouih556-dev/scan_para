# ParaStock V4 — version collaborative

Interface mobile Scanner / Inventaire / Admin, identification par EAN/UPC, bip et anti-double scan, photo quand disponible, saisie manuelle seulement si nécessaire, quantités et journal partagé. PWA pour Android et iPhone.

## 1. Test immédiat sans Supabase
Sur Windows, décompressez le ZIP puis double-cliquez sur **LANCER_DEMO_WINDOWS.bat** (Node.js requis), ou lancez `npm start`. Ouvrez http://localhost:3000. Choisissez **Démo admin** ou **Démo agent** (aucun mot de passe). Les données fictives restent sur le navigateur ; elles ne sont pas synchronisées et ne seront pas utilisées dans le stock réel. Les 5 références connues sont disponibles en démo ; les autres demandent une saisie manuelle. Pour tester la caméra en démo, installez aussi ZXing via npm install (Internet) ; le navigateur doit autoriser la caméra.
Codes test réels du registre : 3455540004532, 3606000537699, 3606000537361, 1210000900005. 6118000180913 demande une vérification ; 123456789012 est rejeté.

## 2. Stock partagé réel : Supabase
Créer un NOUVEAU projet sur https://supabase.com/dashboard.
1. Dans SQL Editor, ouvrir une nouvelle requête et exécuter le contenu de **supabase/setup.sql**. Le script crée tables, contrôle d'accès RLS, fonctions de comptage atomique et journal, bucket photo.
2. Authentication > Users > Add user : créer un compte admin et un compte par agent avec adresse e-mail et mot de passe distincts. Confirmer les e-mails. Dans les réglages Auth, désactiver l'inscription publique si elle est activée.
3. Attribuer les rôles : dans SQL Editor, adapter puis exécuter :

```sql
insert into public.profiles(id,display_name,role)
select id,'Abdelhamid','admin' from auth.users where email='ton-email@example.com'
on conflict(id) do update set display_name=excluded.display_name, role='admin';

insert into public.profiles(id,display_name,role)
select id,'Agent 1','agent' from auth.users where email='agent1@example.com'
on conflict(id) do nothing;
```

Répéter le deuxième INSERT pour chaque agent. Ne pas oublier de remplacer les adresses. Seuls les comptes actifs ayant un profil ont accès au stock. Pour désactiver un agent, faire `update public.profiles set active=false where id=(select id from auth.users where email='agent1@example.com');` depuis SQL Editor. La création des comptes et l'attribution des rôles se font dans Supabase, pas dans l'application.

**Les données de V1–V3 étaient locales : elles ne sont pas importées automatiquement.** Exportez l'ancien CSV avant de mettre à jour. La V4 démarre un inventaire vide ; n'importe pas les tests précédents dans le stock réel sans contrôle.

## 3. Vercel
Remplacer **le contenu entier** du dépôt par le contenu du dossier ParaStock_V4 (garder le dossier .git). Supprimer les anciens fichiers qui ne figurent pas dans cette version, notamment api/web-search.js et les anciens tests. Commiter, pousser. Réglages préremplis dans vercel.json (Other / npm install / npm run build / dist).
Dans Vercel > Project > Settings > Environment Variables :
- SUPABASE_URL : Project URL (https://xxx.supabase.co).
- SUPABASE_ANON_KEY : clé publique publishable (sb_publishable_...) ou ancienne anon key. **Jamais la clé secret ou service_role.**
- SERPER_API_KEY : la clé Google Serper existante, uniquement côté serveur.
- WEB_DAILY_LIMIT : facultatif, 200 par défaut par instance chaude ; ce n'est pas un quota global.

Redéployer et ouvrir l'URL HTTPS sur Android Chrome / iPhone Safari. Connectez-vous avec chaque compte. Menu de navigateur > Ajouter à l'écran d'accueil / Installer (iPhone : Ouvrir comme app web). La recherche externe est protégée par le jeton Supabase et n'a pas de second code d'accès.

## 4. Vérifier avant le client
- Deux téléphones : scanner le même produit sur chacun, vérifier que les quantités s'additionnent à 2.
- Vérifier les droits : agent sans onglet Admin ; compte admin avec activité et synthèse. Agent ne peut retirer que ses propres unités ; admin peut corriger les quantités globales. Modifications des fiches journalisées.
- Caméra, bip, permission et lecture de code sur Android/iPhone. La reconnaissance automatique n'ouvre pas le clavier. Un même code reste bloqué jusqu'à un code différent ou fermeture/réouverture du scanner : utiliser +1 unité pour les unités identiques.
- Recherche Google/Serper et photos : les sources compatibles sont automatiquement rapprochées ; une contradiction nécessite validation physique. La photo n'est fournie que par une source compatible quand disponible ; sinon icône neutre ou ajout manuel.
- Vérifier la synchronisation après perte de réseau : l'app signale une écriture non confirmée et propose Réessayer avec le même identifiant. Pas de comptage cloud hors ligne garanti. Le rafraîchissement partagé se fait toutes les 4 secondes pendant que l'application est visible, pas par WebSocket.
- Export CSV depuis Admin : ouvre dans Excel en UTF-8, séparateur point-virgule ; importer code_barres en tant que Texte. Export de l'historique séparé. Les photos ajoutées sont stockées sur Supabase et ont des liens publics par URL, ne pas téléverser de photos personnelles/confidentielles. Pour les photos externes, vérifier les droits de publication avant le site client.

## 5. Tests et limites
npm test (tests simulés de validation/lookup, rôles démo, idempotence et accès API). L'installation Vercel, le SQL sur votre propre Supabase, la concurrence réelle et la caméra/son restent à valider avec le protocole ci-dessus. Le navigateur de test de l'environnement de création n'a pas pu être lancé. Le plan Vercel Hobby est réservé à l'usage personnel/non commercial ; vérifier le plan adapté à l'activité. Surveiller les quotas Supabase et Serper.
