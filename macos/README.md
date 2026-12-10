# JellyH pour macOS

Prototype Apple Silicon (macOS 13 minimum). Extension de JellyH TV 0.3.9 : serveur à choisir, accueil à bandeau compact, fond anthracite optionnel, accès aux médiathèques et fiches. Le lecteur est celui de Jellyfin Web, pas un lecteur macOS natif. Aucun serveur ni identifiant n’est embarqué. Pas de Chromecast. Application Electron non notariée ; le premier lancement doit être validé sur un Mac. Ne désactivez pas Gatekeeper globalement.

## Reproduction

1. Construire JellyH TV 0.3.9 selon son guide et conserver son `www/` compilé.
2. `python3 prepare_web.py /chemin/jellyh-tizen` génère les assets de bureau dans `app/assets`. Cette étape n’ajoute pas le shell Samsung ni son API native.
3. Télécharger `electron-v45.7.0-darwin-arm64.zip` depuis Electron, et `rcodesign` depuis apple-platform-rs (0.29.0 vérifié). Avec Pillow, `unzip` et `zip` disponibles : `python3 package_macos.py /chemin/electron-v45.7.0-darwin-arm64.zip /chemin/rcodesign`. Le script vérifie le ZIP amont, assemble le bundle, signe en ad hoc et vérifie les empreintes des pages Mach-O, du manifeste et du sceau des ressources du programme et des helpers.
4. Test headless Linux du même renderer : `ELECTRON=/chemin/electron PLAYWRIGHT_MODULE=/chemin/playwright-core node tests/smoke.cjs`. Le test utilise un serveur Jellyfin simulé, vérifie la connexion manuelle sur un vrai hôte HTTP LAN, le bandeau compact, le réglage de fond et l’ouverture d’une fiche. Il ne valide ni Gatekeeper, ni le lancement sur macOS, ni la lecture d’un film.
