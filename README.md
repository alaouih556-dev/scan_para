# ParaStock V3 — Vercel

Inventaire par code-barres : contrôles GS1, recherche multi-source automatique, comparaison prudente, bip, sauvegarde locale et export CSV.

## Mise à jour
**Avant mise à jour, exportez l'inventaire existant.** Remplacez les anciens fichiers du dépôt GitHub par le contenu de ParaStock_V3, y compris la suppression de api/web-search.js (ancien endpoint). Commit puis push. Gardez l'URL de production existante afin de conserver le localStorage. Vercel déploie automatiquement. Sur iPhone, fermez et rouvrez l'application après déploiement pour mettre à jour le service worker.

Configuration Vercel : framework Other, npm install, npm run build, output dist (déjà configurés dans vercel.json).
- SERPER_API_KEY : clé privée existante (obligatoire seulement pour la recherche Google automatique).
- SEARCH_ACCESS_CODE : inutile en V3 ; vous pouvez la supprimer de Vercel.
- WEB_DAILY_LIMIT : optionnel, maximum de recherches Google par instance chaude / 24 h (200 par défaut). Il ne s'agit pas d'un quota global persistant.

Aucun code d'accès à saisir sur téléphone. La clé Serper reste uniquement côté serveur. L'URL et l'API sont toutefois publiques : des tiers peuvent consommer les crédits. Ne pas activer de paiement automatique, surveiller le quota et protéger le déploiement avant une utilisation commerciale. Le plan Vercel Hobby est réservé aux usages personnels/non commerciaux.

## Utilisation
La caméra émet un bip à la détection d'un code valide (volume et restrictions audio de l'appareil applicables). Un code identique est ignoré tant qu'un **code différent** n'a pas été détecté ou que le scanner n'a pas été fermé/réouvert. Pour compter plusieurs unités identiques, utiliser +1 ou modifier la quantité. Présenter un seul code à la caméra à la fois. Le bip signifie « code détecté », pas « identité confirmée ».

Les recherches Open Beauty Facts, Open Food Facts, UPCitemdb et Google (si Serper configuré) sont lancées automatiquement pour les nouvelles références non présentes dans le registre vérifié. L'application rapproche les titres et les conditionnements. Deux résultats compatibles et aucune contradiction : ajout automatique. Un résultat unique ou contradictoire : une seule proposition préremplie à vérifier sur l'emballage. Aucun résultat : saisir le nom. Les recherches externes ne garantissent pas la véracité, y compris lorsque plusieurs sites répètent une même erreur. UPCitemdb a des limites de fréquence ; les quotas peuvent empêcher certaines recherches.

## Corrections
Registre initial de cinq codes vérifiés à partir de sources publiques : deux CeraVe, Pure Encapsulations, Santarome, et CEDOL (conflit avec Plantil : vérification physique obligatoire avant confirmation).
123456789012 et d'autres codes d'exemple connus ne sont pas ajoutés. Les anciennes fiches correspondantes sont marquées à vérifier sans supprimer la quantité ; supprimer la fiche de test après vérification. Les anciens résultats correspondant au registre sont mis à jour à la première ouverture, excepté les fiches confirmées manuellement en V3. CEDOL reste signalé à vérifier. Les autres fiches déjà présentes ne sont pas automatiquement revalidées. L'export conserve les références douteuses en les signalant dans la colonne statut.

## Tests et limites
`npm test` : neuf tests simulés (checksum, codes test, corrections, compatibilité/contradiction, appel Google et fonction Vercel). Il faut tester le déploiement Vercel, la caméra, le son iPhone et l'appel Serper réel. Le registre initial ne garantit pas une couverture globale. Les données demeurent uniquement dans le navigateur et ne sont pas synchronisées entre appareils ; sauvegarder régulièrement. Vérifier les droits de réutilisation des données avant publication sur le site du client.
