# Lithos, le guide des roches

**[Ouvrir Lithos](https://bridgenzo.github.io/Lithos/)**

[![Licence : AGPL v3](https://img.shields.io/badge/licence-AGPL_v3-15191a)](LICENSE)

Guide de terrain **complet et hors-ligne** pour reconnaître, tester et comprendre les roches : 62 échantillons 3D à manipuler, autant de fiches (magmatiques, sédimentaires, métamorphiques), un assistant d'identification, une clé de détermination, le guide des tests, la classification et une carte des localités remarquables.

Site 100 % statique (HTML/CSS/JS, sans framework ni étape de build) : il suffit de l'héberger sur GitHub Pages ou d'ouvrir `index.html`.

![Accueil](docs/accueil.png)

## Fonctionnalités

| | |
|---|---|
| **Échantillons 3D** | Les 62 roches se tournent, se scient, se mouillent, se regardent à la loupe et réagissent à l'acide, à l'ongle, à l'acier et à l'aimant selon les données de leur fiche. |
| **Roche mystère** | Une roche par jour, la même pour tous, à identifier avec les outils de la paillasse ; entraînement illimité, série et record. |
| **Catalogue** | 62 roches, recherche plein texte (nom, minéral, lieu, couleur…), filtres par famille et sous-famille, tri par densité/dureté. |
| **Fiches détaillées** | Photo (Wikimedia Commons), illustration de la texture, carte d'identité (grain, densité, dureté, acide, magnétisme), composition minéralogique, description, **tests d'identification** (liste à cocher), **roches à ne pas confondre** et comment les distinguer, **formation** et contexte géologique, **lieux où l'observer** (mini-carte), usages, anecdote, liens. Fiches imprimables. |
| **Assistant multicritère** | Vous indiquez ce que vous observez (aspect, grain, teinte, acide, dureté, densité, aimant, structure) : les roches compatibles sont classées en direct avec un score et les critères en désaccord. |
| **Reconnaissance photo** | Prenez une photo avec l'appareil du téléphone : analyse locale des couleurs (hors ligne), puis identification par IA (Claude) avec candidats, niveau de confiance, arguments pour/contre et tests à faire pour confirmer. |
| **Clé de détermination** | Une question à la fois jusqu'au nom de la roche ; les 62 roches sont atteignables. |
| **Guide des tests** | Observation, dureté de Mohs, acide chlorhydrique, densité (avec **calculateur** par pesée hydrostatique), aimant, trait, sens, eau, cassure, indices de terrain, kit du géologue. |
| **Minéraux** | Tableau des ~20 minéraux des roches (couleur, dureté, éclat, clivage, indice clé) relié aux fiches. |
| **Classification** | Tableau des roches magmatiques (silice × refroidissement), roches sédimentaires (origine, granulométrie), séries métamorphiques et diagramme pression-température des faciès. |
| **Formations géologiques** | Pour chaque roche : types de gisements (pluton, coulée, ophiolite, bassin, auréole de contact…) avec exemples, indices de paysage à repérer sur le terrain ; filtre « milieu de formation » dans le catalogue. |
| **Illustrations annotées** | Chaque texture générée porte des repères numérotés avec une légende (minéraux, pâte, vacuoles, fossiles…), l'explication de la texture et l'échelle. |
| **Carte** | ~175 localités dans le monde (dont beaucoup en France), filtrables par famille. |
| **Ma collection** | Marquez les roches que vous possédez (enregistré dans le navigateur). |
| Thème clair/sombre, mobile, impression | |

![Identification](docs/identification.png)

## Publier sur GitHub Pages

1. Créez un dépôt sur GitHub et envoyez-y le contenu de ce dossier :
   ```bash
   git init
   git add .
   git commit -m "Guide des roches"
   git branch -M main
   git remote add origin https://github.com/<votre-compte>/Lithos.git
   git push -u origin main
   ```
2. Sur GitHub : **Settings → Pages → Build and deployment → Source : « Deploy from a branch »**, branche `main`, dossier `/ (root)`.
3. Le site est en ligne après une minute à l'adresse `https://<votre-compte>.github.io/Lithos/`.

En local, ouvrez simplement `index.html` dans un navigateur (ou lancez `python3 -m http.server` dans le dossier).

## Installer sur son téléphone

Le guide est une application web installable (PWA) : icône sur l'écran d'accueil, ouverture en plein écran, et **fonctionnement hors ligne** (les fiches, l'identification et les tests sont mis en cache ; les photos et les fonds de carte déjà consultés aussi).

- **iPhone / iPad** : ouvrir le site dans **Safari** → bouton **Partager** → **Sur l'écran d'accueil**.
- **Android** : ouvrir le site dans **Chrome** → bouton **Installer** en haut de la page, ou menu ⋮ → **Installer l'application**.

L'application vérifie à chaque ouverture (s'il y a du réseau) qu'elle a la dernière version et se recharge d'elle-même après une mise à jour. Après une modification, incrémentez quand même `VERSION` dans `sw.js` et `APP_VERSION` dans `js/app.js` (affichée en pied de page) : c'est ce qui permet de vérifier sur le téléphone quelle version tourne.

## Reconnaissance par IA

L'onglet **Identifier → Photo** fonctionne en deux temps :

1. **Analyse locale** (gratuite, sur l'appareil, hors ligne) : couleurs dominantes, teinte, homogénéité ; la teinte peut être reportée dans l'assistant.
2. **Analyse IA** (optionnelle) : la photo, le lieu de découverte et vos observations sont envoyés à l'API Claude avec la liste des roches du guide. Elle renvoie jusqu'à 3 candidats, avec confiance, arguments et tests de confirmation.

L'analyse IA demande **votre propre clé API Anthropic** (à créer sur [console.anthropic.com](https://console.anthropic.com/settings/keys)), saisie dans l'application. La clé reste dans le navigateur de l'appareil et n'est envoyée qu'à `api.anthropic.com` ; elle n'est jamais dans le code du dépôt. Comptez de l'ordre d'un à quelques centimes par analyse ; fixez une limite de dépense dans la console. Le modèle (Sonnet, Haiku ou Opus) se choisit dans les réglages de l'onglet.

## Photos

Les photos sont chargées à la volée depuis l'API de Wikipédia (image principale de l'article, hébergée sur Wikimedia Commons) puis mises en cache 14 jours dans le navigateur. Sous chaque photo, un lien mène à la page du fichier avec **son auteur et sa licence**. Sans connexion, une illustration générée de la texture s'affiche à la place. On peut désactiver les photos depuis le pied de page.

L'image principale d'un article n'est pas toujours un échantillon (parfois un paysage). Pour utiliser **vos propres photos** :

1. déposez l'image dans `images/` (ex. `images/granite.jpg`) ;
2. ajoutez `photo: 'images/granite.jpg',` dans la fiche correspondante.

## Lames minces (microscope)

Chaque fiche affiche une galerie « Au microscope » : des photos de lames minces trouvées automatiquement sur Wikimedia Commons (recherche « <roche> thin section », filtrée sur les légendes qui parlent de lame mince, de microscope ou de lumière polarisée), avec auteur et licence. Un clic agrandit l'image.

La recherche automatique peut remonter une image mal classée. Pour imposer vos propres choix, ajoutez dans la fiche la liste des fichiers Commons voulus :

```js
lames: ['File:Granite_thin_section.jpg', 'File:Autre_image.jpg'],
```

Les résultats sont gardés 14 jours dans le navigateur.

## Structure

```
index.html              page unique (routeur par #hash)
manifest.webmanifest    déclaration de l'application installable
sw.js                   service worker (hors ligne)
icons/                  icônes de l'application
css/style.css           styles (thème clair/sombre, impression)
js/app.js               application : vues, recherche, identification, cartes
js/specimen.js          moteur 3D des échantillons (WebGL 2, sans dépendance)
js/paillasse.js         gestes et outils : tourner, scier, loupe, acide…
js/texture.js           générateur d'illustrations SVG des textures
rendus/                 image de chaque échantillon (<id>.webp, 480 × 400)
fonts/                  Archivo et Atkinson Hyperlegible Next (licence OFL)
outils/rendus.mjs       régénère les images du dossier rendus/
js/data/
  magmatiques.js        21 roches
  sedimentaires.js      25 roches
  metamorphiques.js     16 roches
  reference.js          clé de détermination, tests, minéraux, glossaire
  legendes.js           annotations des illustrations
  gisements.js          formations géologiques et indices de terrain
  monde.js              contours des pays (Natural Earth), fond de carte hors ligne
vendor/leaflet/         Leaflet 1.9.4 (cartes), inclus pour fonctionner hors CDN
images/                 vos photos (optionnel)
```

## Échantillons 3D

`js/specimen.js` calcule chaque roche en volume à partir du champ `tex` de sa fiche : c'est pour cela qu'on peut la scier. La forme (bloc, plaque, prisme, galet, éclat) se règle dans `FORMES`. Ce sont des représentations, pas des scans.

Après avoir ajouté une roche ou modifié son `tex`, régénérez son image puis ajoutez son identifiant à la liste de `sw.js` :

```bash
npm install --no-save playwright sharp && npx playwright install chromium
node outils/rendus.mjs granite        # sans argument : toutes les roches
```

Sans WebGL 2, l'image pré-calculée remplace la 3D et les tests restent utilisables.

## Ajouter ou corriger une roche

Chaque roche est un objet JavaScript dans `js/data/*.js`. Le schéma complet est documenté en tête de `js/data/magmatiques.js`. Les champs `aspect`, `grain`, `teinte`, `hcl`, `durete`, `densite`, `magn` et `struct` alimentent l'assistant d'identification ; `lieux` alimente les cartes (`[nom, pays, latitude, longitude]`) ; `tex` règle l'illustration générée.

Pour qu'une nouvelle roche soit aussi proposée par la clé de détermination, ajoutez une réponse menant à `'r:<id>'` dans `window.CLE` (`js/data/reference.js`).

## Avertissements

- Les valeurs de densité et de dureté sont des **ordres de grandeur** pour la roche entière ; la dureté de Mohs s'applique en toute rigueur aux minéraux.
- L'acide chlorhydrique est corrosif : lunettes et gants, dilution en versant l'acide dans l'eau.
- Respectez la réglementation des sites (réserves naturelles géologiques, propriétés privées) : de nombreux lieux cités interdisent les prélèvements.
- Les coordonnées des localités sont approximatives et servent à situer les sites.

## Licences

© 2026 BridgEnzo.

- **Code et rendus des échantillons** : [GNU AGPL v3](LICENSE) (`AGPL-3.0-only`). Vous pouvez utiliser, modifier et redistribuer Lithos, à condition de garder la même licence. Si vous mettez en ligne une version modifiée, vous devez proposer son code source à ses utilisateurs : pensez à adapter le lien « Code source » du pied de page.
- **Textes des fiches** : [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.fr)
- **Photos** : Wikimedia Commons, licence propre à chaque fichier

Les versions publiées avant le passage à l'AGPL (jusqu'à la v6) restent disponibles sous licence MIT.

Éléments tiers, sous leur propre licence :

- [Leaflet](https://leafletjs.com) : BSD-2-Clause ([texte](vendor/leaflet/LICENSE))
- Archivo et Atkinson Hyperlegible Next : SIL Open Font License 1.1 ([texte](fonts/LICENCES.txt))
- Contours des pays : [Natural Earth](https://www.naturalearthdata.com), domaine public
- Fonds de carte : © contributeurs [OpenStreetMap](https://www.openstreetmap.org/copyright)
