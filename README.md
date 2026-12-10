# JellyH

Client indépendant basé sur Jellyfin, disponible pour **Samsung Smart TV (Tizen 8.0+)** et **Mac Apple Silicon (macOS 13+)**.

## Samsung TV

JellyH TV est le client pour les téléviseurs Samsung. Il s’installe à côté de l’application officielle, sous l’identifiant `JellyH4T01.JellyHTV`. Il ne modifie pas le serveur. Après lancement, renseignez l’adresse de votre serveur Jellyfin dans l’écran de connexion.

## Téléchargement et installation

Choisissez un fichier `JellyH-TV-…-unsigned.wgt` dans les [versions publiées](https://github.com/gringo1er-rgb/jellyh-tv/releases). Ces paquets sont **non signés** : ils doivent être signés localement pour votre TV.

1. Activez le mode développeur de la TV, renseignez l’adresse IP de l’ordinateur qui installe l’app, puis redémarrez la TV. Les deux appareils doivent être sur le même réseau.
2. Téléchargez [Apps2Samsung](https://github.com/Apps2Samsung/Apps2Samsung/releases) sur cet ordinateur.
3. Pour la version recommandée, lancez (remplacez `IP_DE_LA_TV` par l’adresse de votre TV) :

   ```sh
   ./apps2samsung-cli install JellyH-TV-0.3.9-unsigned.wgt --tv IP_DE_LA_TV --samsung-cert --launch
   ```

   Lors de la première signature, Samsung peut demander une connexion dans le navigateur sur ce même ordinateur. Ne partagez pas vos identifiants ni vos certificats. N’installez pas la **0.3.1**, conservée comme archive : son manifeste Tizen est invalide.

## Mac Apple Silicon

Téléchargez le ZIP dans la [release macOS](https://github.com/gringo1er-rgb/jellyh-tv/releases/tag/macos-v0.1.0), décompressez-le et glissez `JellyH.app` dans **Applications**.

Si macOS indique qu’Apple ne peut pas vérifier l’app : essayez de l’ouvrir, fermez l’alerte, puis allez dans ** → Réglages Système → Confidentialité et sécurité → Sécurité**. Cliquez sur **Ouvrir quand même** et confirmez. Si le bouton n’apparaît pas, essayez d’ouvrir JellyH de nouveau : l’option est disponible environ une heure après la tentative.

Cette exception n’autorise que JellyH. Ne désactivez pas Gatekeeper. Si l’alerte dit que l’app est endommagée ou contient un logiciel malveillant, ne forcez pas son ouverture. Voir [l’aide Apple](https://support.apple.com/fr-fr/102445).

Le [code macOS et le guide de reconstruction](macos/README.md) sont dans le dépôt.

## Sources et licences

Les sources de chaque paquet sont accessibles via le tag de sa release. `web-source/` contient le code Jellyfin Web correspondant. Le [guide de reconstruction](INSTALLATION.fr.md) détaille les dépendances et la compilation. Le shell est dérivé de [jellyfin-tizen](https://github.com/jellyfin/jellyfin-tizen), l’interface de [jellyfin-web](https://github.com/jellyfin/jellyfin-web). Les licences d’origine sont conservées dans `LICENSE` et `web-source/LICENSE`.

Projet communautaire, non affilié à Jellyfin ou Samsung.
