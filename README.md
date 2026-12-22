# ParaStock V1.1 – Vercel

Prototype mobile-first d'inventaire initial. Pas de compte, pas de base de données distante. Scan EAN/UPC, recherche multi-API, saisie manuelle, quantité, export CSV.

## Mise en ligne
1. Extraire le ZIP. Créer un nouveau dépôt GitHub (privé conseillé), et y placer **le contenu** du dossier ParaStock_Vercel.
2. Depuis https://vercel.com/new, importer le dépôt.
3. Sélectionner Framework Preset : Other. Root Directory : la racine qui contient package.json, api/, public/ et vercel.json.
4. Les commandes sont déjà dans vercel.json : npm install, npm run build, Output Directory dist.
5. Deploy. Aucune variable d'environnement ni clé API nécessaire.
6. Ouvrir l'URL HTTPS du déploiement sur téléphone. Sur iPhone Safari : Partager > Sur l'écran d'accueil > Ouvrir comme app web, Ajouter. Autoriser l'accès caméra.

Alternative depuis PowerShell, dans le dossier :
```
npx vercel
npx vercel --prod
```
Pour un test local avec les fonctions, utiliser `npx vercel dev`. `npm test` vérifie le traitement des API avec des réponses simulées.

## Comptage
Scanner un nouveau code : le nom et la marque sont recherchés sur Open Beauty Facts, Open Food Facts puis UPCitemdb. Si non trouvé, enregistrer le nom manuellement. Les scans suivants du même code ajoutent une unité. Pour éviter les doublons quand un produit reste devant la caméra, éloigner le code au moins 2 secondes ou utiliser +1. Les quantités sont modifiables. Export CSV à ouvrir dans Excel ; définir la colonne code_barres comme texte pour préserver les zéros initiaux.

## À savoir
- Données enregistrées par navigateur/appareil et URL : pas de synchronisation entre PC et téléphone. Utiliser l'URL de production stable. Exporter régulièrement.
- Les API gratuites sont limitées ; couverture des références marocaines non garantie. Seuls les nouveaux codes sont transmis aux fournisseurs externes. Les données de catalogue externe doivent être vérifiées et les licences respectées avant publication.
- La caméra utilise BarcodeDetector quand disponible, sinon ZXing installé au build. HTTPS est nécessaire sur mobile.
- Aucune authentification : l'URL et la route API ne sont pas privées. Ne pas utiliser pour des données confidentielles.
- Le plan Hobby Vercel est réservé aux usages personnels / non commerciaux ; respecter le plan applicable à l'utilisation professionnelle.
- Build et déploiement Vercel réels et essai caméra physique à vérifier après import.

## V1.2 — recherche web de secours
Sans configuration supplémentaire, la fiche d'un produit introuvable contient un lien Google avec le code exact. Elle reste éditable.

Pour le web automatique, créer un compte https://serper.dev et une clé API. Serper annonce 2 500 requêtes offertes à l'inscription (pas un quota mensuel garanti). Dans Vercel > Settings > Environment Variables, ajouter :
- SERPER_API_KEY : clé Serper (secrète côté serveur).
- SEARCH_ACCESS_CODE : un mot de passe long et aléatoire, communiqué uniquement à l'équipe autorisée. Il protège l'accès à la recherche par API ; ce n'est pas une authentification complète de toute l'application.
Puis redéployer. Lors d'un produit non trouvé, ouvrir Suggestions web et entrer le code d'accès une fois par session. Les produits non trouvés suivants déclenchent automatiquement cette recherche. Seuls les résultats contenant le code exact dans le titre, l'URL ou l'extrait sont proposés. Contrôler le nom avec l'emballage et corriger le titre au besoin avant d'enregistrer. Si aucun résultat ou quota épuisé, le lien Google et la saisie manuelle restent disponibles.
L'accès aux API publiques reste non authentifié et l'application reste une version de test. Ne pas activer de paiement automatique chez le fournisseur ; surveiller les crédits et les accès.
