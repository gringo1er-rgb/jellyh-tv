# JellyH TV — version 0.3.9

Expérimentation pour Samsung QN90D (Tizen 8.0), à côté du client d’origine. Identifiant `JellyH4T01.JellyHTV`. Aucun changement du serveur Jellyfin ni du client PC/LG, aucun secret embarqué. Connecter l’app à JellyH depuis son écran de connexion normal.

## Essayer sur la TV

Le dossier `app/` contient le projet d’application Tizen **compilé mais non signé**, pas un paquet à installer directement. Sur un ordinateur du même réseau que la TV :

1. Installer Tizen Studio, l’extension TV Samsung et Samsung Certificate Extension.
2. Activer le mode développeur de la TV (Smart Hub → Apps → `12345`, puis renseigner l’adresse de l’ordinateur et suivre les indications de redémarrage).
3. Connecter la TV dans Device Manager, créer/sélectionner un profil Samsung TV associé à la TV et autoriser l’installation via Device Manager (« Permit to install applications » si proposé).
4. Depuis le répertoire de cette archive extraite, avec les outils SDK dans le PATH, exécuter :

   ```sh
   tizen package -t wgt -s NOM_DU_PROFIL -- ./app
   tizen install -n 'JellyH TV.wgt' -t NOM_DE_LA_TV -- ./app
   ```

   Utiliser le nom du paquet affiché par la première commande si différent ; `sdb devices` donne le nom de la cible. Ne pas partager les certificats privés ni leur mot de passe.

Documentation : https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html

## Périmètre du prototype

Sur l’accueil, Haut/Bas font défiler les rangées ; Gauche depuis la première affiche rejoint le menu, Droite revient à la sélection. Dans les médiathèques, Haut depuis la première rangée rejoint « Trier ». OK applique le critère et ferme le panneau ; Retour, Gauche et « Fermer » ferment sans quitter la médiathèque. Le lecteur est celui de Jellyfin. La version 0.3.1 a été vérifiée sous Chromium avec le clavier et une simulation de la touche Retour Tizen, pas sur un téléviseur physique.

Depuis 0.3.3, les cartes de films et de séries privilégient les affiches portrait de Jellyfin. Son bandeau natif est masqué dans les écrans JellyH et conservé dans les réglages natifs.
Depuis 0.3.4, le CSS personnalisé du serveur et de l’utilisateur n’est pas chargé dans les écrans JellyH : il ne peut plus forcer la réapparition du bandeau natif.
Depuis 0.3.5, les décors apparaissent en fondu sans faire disparaître l’ancienne image pendant le chargement. Les affiches se chargent à la demande à une taille adaptée ; les effets sont désactivés si l’appareil demande de réduire les animations.
Depuis 0.3.6, « À suivre » affiche les prochains épisodes proposés par Jellyfin, sans doublons avec « Reprendre la lecture ». Sur l’accueil, le menu latéral « Rubriques d’accueil » permet de choisir les rangées visibles. Les préférences sont enregistrées dans JellyH TV, par compte et serveur.
Depuis 0.3.7, l’image `icon.png` sert à la tuile Smart Hub, à l’écran de démarrage et au menu latéral. Elle est incluse dans l’application et ne dépend pas du serveur Jellyfin.
Depuis 0.3.8, dans « Options de l’accueil », désactiver « Fond d’écran dynamique » puis choisir « Enregistrer » remplace le décor du film sélectionné par un anthracite uni. Les affiches, les fiches et les médiathèques ne changent pas. Le choix reste enregistré par compte et serveur.
Depuis 0.3.9, le bandeau titre et résumé occupe 35 % de la hauteur sur l’accueil. Les autres écrans ne changent pas.

## Sources et reconstruction

Sources correspondantes dans `sources.tar.gz`, versions d’origine : `jellyfin-tizen` à `31408c121e34e73c9f50c4e201c05e95140675df` et `jellyfin-web` 12.4 à `0a580ce8df89282dfd120b6d5efb8e106da23bd5`. Les licences d’origine sont dans les sources.

Avec Node >=24 et npm >=11, exécuter dans `web-source` : `npm ci`, puis `NODE_ENV=production NODE_OPTIONS=--max_old_space_size=2500 npx webpack --config webpack.jellyh.cjs`. Depuis la racine Tizen : `npm ci --ignore-scripts`, puis `JELLYFIN_WEB_DIR="$PWD/web-source/dist" npm run build`. Le paquet à signer contient `config.xml`, `index.html`, `tizen.js`, `icon.png`, `branding.css`, les licences et le répertoire `www` généré. Lancer `node --test tests/remote.test.mjs` pour les tests de navigation.

Le test de catalogue Samsung sert le projet construit (ou le WGT décompressé) sur HTTP local et utilise un serveur Jellyfin simulé, sans compte ni serveur réel. Installer Playwright et son Chromium dans un environnement de test, puis lancer :

```sh
JELLYH_TEST_URL=http://127.0.0.1:18743 JELLYH_PAGING_TEST=1 node tests/tizen-bundle.cjs
```

`PLAYWRIGHT_MODULE` permet de désigner une installation externe de Playwright ; `JELLYH_CHROMIUM` est facultatif. Le test vérifie la limite de 48 affiches, l’accès à la dernière page d’un catalogue de 1 009 titres, la reprise sur erreur, les changements de tri concurrents, le retour sur la même carte pendant un chargement et le recalage si le catalogue rétrécit. Il n’émule pas les capacités de décodage de la TV.
