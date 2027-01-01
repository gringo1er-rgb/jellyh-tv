# JellyH TV

Client indépendant pour **Samsung Smart TV (Tizen 8.0+)**, basé sur Jellyfin. Il s’installe à côté de l’application officielle, sous l’identifiant `JellyH4T01.JellyHTV`. Il ne modifie pas le serveur. Après lancement, renseignez l’adresse de votre serveur Jellyfin dans l’écran de connexion.

La dernière version construite, `JellyH-TV-0.5.6-unsigned.wgt` (fichier LFS) et son `SHA256SUMS.txt`, se trouvent à la racine du dépôt.

Pour Mac Apple Silicon, voir le [dépôt indépendant JellyH macOS](https://github.com/gringo1er-rgb/jellyh-macos).

## Aperçu de l’interface

![Accueil JellyH TV](docs/screenshots/accueil.jpg)

| Fiche film & distribution cliquable | Fiche acteur & filmographie |
| :---: | :---: |
| ![Fiche film JellyH TV](docs/screenshots/fiche-film.jpg) | ![Fiche acteur JellyH TV](docs/screenshots/fiche-acteur.jpg) |

| Médiathèque paginée & filtres de tri |
| :---: |
| ![Médiathèque JellyH TV](docs/screenshots/mediatheque.jpg) |

## Nouveauté 0.5.6 — fiches acteurs cliquables avec filmographie

- **Sélection des acteurs dans les fiches film et épisode** : cliquer ou valider (`OK`/`Entrée`) une vignette d’acteur dans la rangée « Distribution » ouvre désormais sa fiche dédiée (`Person`).
- **Fiche acteur complète** : portrait, dates de naissance/décès et lieu de naissance, biographie extensible (**« Biographie complète »** si tronquée), et grilles **Films** et **Séries** dans lesquels l’acteur a joué (y compris ses apparitions en invité dans des épisodes), entièrement navigables à la télécommande, à la souris ou au tactile.

## Nouveauté 0.5.5 — paquet TV allégé (~6× plus léger en `.wgt`)

- **Allègement massif du paquet Tizen** sans aucun impact sur la lecture vidéo ni sur les pistes audio/sous-titres des médias :
  - suppression des ~1 100 polices non latines inutilisées (`DISCARD_UNUSED_FONTS`, `-24 Mo`),
  - conservation des langues d’interface FR et EN uniquement (retrait des 103 autres traductions d’interface, `-8,4 Mo`),
  - retrait des bibliothèques inutilisées sur TV (`pdf.worker.js`, `pdfjs-dist`, `libarchive.wasm`, `subtitles-octopus-worker-legacy.js`, `-6,6 Mo`) tout en conservant le moteur WASM ASS/SSA complet.

## Nouveauté 0.5.4 — correction du plantage Tizen et des épisodes orphelins (ex. dossier Temp)

- **Épisodes orphelins (`SeasonId`/`SeriesId` nul ou GUID zéro `00000000…`)** : ne plus envoyer un GUID zéro à `/Items` (ce qui faisait remonter tous les épisodes du serveur, provoquant un plantage mémoire sur Samsung TV et des épisodes aléatoires sur bureau) ; borne `limit: 200` ajoutée sur les saisons et file de lecture assainie dans `playbackManager`.

## Nouveauté 0.5.3 — correction effective des tuiles séries en doublon

- **Régénération complète du bundle `www/`** incluant le correctif des tuiles séries en doublon (`dedupeLatest` pour `Series`/`Season`/`Episode`, retrait de `'Series'` dans `/Items/Latest`, dédoublonnage dans `appendRow()` et `library.js`).

## Nouveauté 0.5.2 — correction des tuiles séries en doublon

- **Plus de tuiles série en double sur l’accueil** : retrait de `'Series'` dans `includeItemTypes` sur `/Items/Latest` (avec `groupItems: true`) et dédoublonnage des rangées « Ajouts récents » et des médiathèques par `item.Id` / série.
- **Navigation clavier/télécommande fiabilisée** : `appendRow()` dédoublonne systématiquement les identifiants avant de remplir la grille de focus, garantissant qu’aucune tuile ne peut rester inatteignable ou bloquer les flèches.

## Nouveauté 0.5.1 — résumé complet sur les fiches film et épisode

- **Résumé complet sur les fiches Film et Épisode** : affichage élargi jusqu’à 5 lignes et, dès qu’un résumé est plus long, bouton **« Résumé complet »** (également accessible en cliquant directement sur le texte) ouvrant une fenêtre de lecture confortable défilable aux flèches Haut/Bas de la télécommande, à la souris ou au doigt.
- **Accueil et médiathèques inchangés** : le bandeau compact à 3 lignes reste intact sur l’accueil et les médiathèques.

## Nouveauté 0.5.0 — interface modernisée et navigation fluide (smooth)

- **Défilement fluide 60 fps (cubic ease-out)** calibré pour Samsung Tizen sur l’accueil (rangées horizontales et étagère verticale), les médiathèques, les fiches (épisodes & distribution), la recherche et le rail latéral — interruptible instantanément à la télécommande.
- **Animations GPU maîtrisées** : zoom subtil et halo cyan doux sur la carte sélectionnée, surbrillance de la rangée active, transitions fluides des boutons, filtres, clavier virtuel et panneaux modaux, crossfade cinématique des décors avec pré-décodage asynchrone (`img.decode()`).
- **Identité JellyH préservée et affinée** : dégradés cinématiques plus doux, rail latéral revisité avec indicateur de page active, badge de version (`v0.5.0`) plus lisible sous le logo, barres de progression et badges « Vu » modernisés, note et durée ajoutées dans le bandeau Hero.
- **Version affichée fiabilisée sur Tizen** : lecture correcte de `appInfo.version` depuis `config.xml` (avec repli sur `0.5.0`).
- **Respect complet de `prefers-reduced-motion`** : toutes les transitions et animations de défilement se désactivent automatiquement si l’option système est active.

## Nouveauté 0.4.22 — infos média et suppression selon les droits

- **Bouton « Infos média »** sur les fiches film/épisode : conteneur, taille, débit, pistes vidéo, audio et sous-titres, chemin du fichier quand le serveur l'expose.
- **Bouton « Supprimer »** affé seulement si le compte y est autorisé côté serveur (retrait de la médiathèque et, si permis, effacement du fichier sur le disque — option dans la confirmation).
- Rangée d'actions de la fiche : retour à la ligne automatique si les boutons ne tiennent plus.

## Nouveauté 0.4.21 — un clic ouvre la fiche, jamais la lecture

- Sur l'accueil, cliquer une affiche (y compris dans « Reprendre la lecture ») ouvre désormais **la fiche** du film ou de l'épisode au lieu de lancer directement la vidéo. La lecture ne se lance plus que depuis les boutons « Lire » / « Reprendre » de la fiche.

## Nouveauté 0.4.20 — téléchargements sur clients mobiles

- Bouton « **Télécharger** » sur les fiches film/épisode, **uniquement** pour les clients qui exposent un gestionnaire de téléchargements (Android) et si le compte y est autorisé. Aucun changement visible sur TV.

## Nouveauté 0.4.19 — recherche au clavier physique

- Sur les clients desktop (macOS, Linux, Windows), la page **Rechercher** accepte désormais le **clavier réel** : lettres, chiffres, ponctuation, espace et retour arrière tapent directement, la recherche se lance après une courte pause. Le clavier virtuel et la navigation D-pad de la TV sont inchangés.
- Test Chromium ajouté (`JELLYH_SEARCH_TEST=1`) : frappe physique, transmission au serveur, retour arrière et sortie Échap.

## Nouveauté 0.4.18 — titres supprimés : plus d'écran vide

- **Clic sur un titre disparu** (effacé du disque mais encore cité par l'accueil ou une rangée) : au lieu d'une page blanche en apparence figée, la fiche affiche « **Titre indisponible** » avec un bouton Retour fonctionnel et le focus dessus.
- Les sections secondaires de la fiche (saisons, épisodes, distribution) ne peuvent plus faire échouer la page si le serveur les refuse : la fiche s'affiche quand même.
- Les vues de médiathèque sont exposées (`window.JELLYH_VIEWS`) pour illustrer les tuiles des clients mobiles.

## Nouveauté 0.4.17 — lecture des séries corrigée

- **Bouton « Lecture » sur une fiche série** : la recherche du prochain épisode non vu utilisait un paramètre que le serveur ignore silencieusement sur `/Items` — du contenu d'une tout autre médiathèque pouvait démarrer (ex. un spectacle à la place d'un épisode). Utilise désormais l'endpoint officiel `/Shows/NextUp` du serveur, qui calcule l'épisode à reprendre ; repli propre sur le premier épisode si tout est déjà vu.
- **Retour de fiche** : l'affiche ouverte retrouve exactement le focus, même si la navigation clavier globale du client tentait de le déplacer juste après.
- **Grille** : plus de défilement parasite de quelques pixels au chargement d'une médiathèque.
- Test Chromium ajouté (`JELLYH_PLAY_TEST=1`) : vérifie que « Lecture » passe bien par NextUp avec le bon `seriesId` et lance l'épisode désigné par le serveur.

## Nouveauté 0.4.16 — médiathèques paginées, plus réactives

- Les médiathèques chargent les titres **par pages de 48** au lieu de tout charger d’un coup : ouverture plus rapide, mémoire maîtrisée, et accès à l’intégralité du catalogue (au-delà du millième titre) via les boutons de page.
- À la télécommande : **Flèche bas** depuis la dernière rangée atteint la pagination, **OK** change de page, et le focus revient sur la même colonne après le changement.
- Une erreur réseau affiche un message et un bouton **Réessayer** au lieu d’une médiathèque vide ; un catalogue qui rétrécit se recale automatiquement sur la dernière page valide.
- Les changements de tri pendant un chargement ne se marchent plus mutuellement ; le retour depuis une fiche retrouve exactement l’affiche ouverte, même si une page arrivait en retard.

## Nouveauté 0.4.15 — sortie de la recherche débloquée

- Cause racine : la page de recherche (route React) ne déclenchait jamais l’événement `viewshow` du routeur historique ; sa promesse interne restait en attente et **gelait toute navigation ultérieure** (rail, boutons, Retour TV) — on restait coincé tant qu’on n’avait pas ouvert un résultat. La page émet maintenant `viewshow` à son montage.
- La touche **Retour** de la télécommande Samsung (keyCode 10009), webOS (461) et la touche **Échap** ferment la recherche de n’importe où dans la page.
- **Flèche gauche** depuis la première colonne du clavier virtuel (ou le premier filtre) mène au rail de navigation : plus de piège sur le clavier.
- Le bouton ← et les sorties de recherche utilisent `history.back()` direct, plus fiable que le routeur interne depuis une page React.

## Nouveauté 0.4.14 — loupe accessible à la souris (TV)

- Sur la TV, le pointeur de la télécommande souris (ou du pavé tactile SmartThings) ne synthétise pas toujours un événement `click` : la loupe réagit désormais aussi à `pointerup` et `touchend`, avec anti-rebond (pas de double navigation).
- Cible agrandie (3,4 em) et légèrement éloignée du bord d’écran, zone de survol au-dessus de toutes les couches de la page (`z-index:20`), `touch-action:manipulation`.
- Le parcours D-pad de la 0.4.13 (Flèche haut depuis le rail, OK) est inchangé.

## Nouveauté 0.4.13 — loupe de recherche

- Une petite **loupe** ronde apparaît en haut à droite de l'accueil, des médiathèques, des fiches et de la recherche : un clic ouvre directement la recherche.
- La recherche propose des filtres **Tout / Films / Séries / Épisodes**, et retient le choix (localStorage, il survit au rechargement de la vue).
- À la télécommande : **Flèche haut** depuis le premier élément du rail atteint la loupe, **Flèche bas** redescend dans le rail, **OK** lance la recherche.
- Le test Chromium (`tests/tv-browser.cjs`) vérifie la position, l'étiquette accessible, le parcours D-pad et l'ouverture de la recherche.

## Téléchargement et installation

Choisissez un fichier `JellyH-TV-…-unsigned.wgt` dans les [versions publiées](https://github.com/gringo1er-rgb/jellyh-tv/releases). Ces paquets sont **non signés** : ils doivent être signés localement pour votre TV.

1. Activez le mode développeur de la TV, renseignez l’adresse IP de l’ordinateur qui installe l’app, puis redémarrez la TV. Les deux appareils doivent être sur le même réseau.
2. Téléchargez [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung/releases) sur cet ordinateur.
3. Pour la version recommandée, lancez (remplacez `IP_DE_LA_TV` par l’adresse de votre TV) :

   ```sh
   ./apps2samsung-cli install JellyH-TV-0.5.5-unsigned.wgt --tv IP_DE_LA_TV --samsung-cert --launch
   ```

   Lors de la première signature, Samsung peut demander une connexion dans le navigateur sur ce même ordinateur. Ne partagez pas vos identifiants ni vos certificats. N’installez pas la **0.3.1**, conservée comme archive : son manifeste Tizen est invalide.

## Sources et licences

Les sources de chaque paquet sont accessibles via le tag de sa release. `web-source/` contient le code Jellyfin Web correspondant. Le [guide de reconstruction](INSTALLATION.fr.md) détaille les dépendances et la compilation. Le shell est dérivé de [jellyfin-tizen](https://github.com/jellyfin/jellyfin-tizen), l’interface de [jellyfin-web](https://github.com/jellyfin/jellyfin-web). Les licences d’origine sont conservées dans `LICENSE` et `web-source/LICENSE`.

Projet communautaire, non affilié à Jellyfin ou Samsung.
