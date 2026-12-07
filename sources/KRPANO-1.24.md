# Manuel local de krpano 1.24

**[Ouvrir la recherche hors ligne](./krpano-recherche.html)** dans un navigateur. Saisir un nom d’API ou des termes anglais, par exemple `set3dtransition`, `linkedscene_hoffset`, `image.splats` ou `floor hotspot`. Les résultats ouvrent les fichiers locaux et, pour le manuel, la rubrique correspondante. Le filtre « Source XML » retrouve aussi les usages dans les exemples.

Édition Windows x64 du **30 juin 2026**, inventoriée le **7 décembre 2026**. La référence est figée sur cette construction de krpano. [Téléchargement de l’éditeur](https://krpano.com/download/) · [Référence en ligne avec sélection de la version 1.24](https://krpano.com/docu/xml/?version=124)

## Où chercher

| Sujet | Manuel hors ligne | Version en ligne |
| --- | --- | --- |
| Structure XML, scènes, hotspots, événements, commandes, projection et cartes de profondeur | [XML](./.krpano-1.24/docu/xml.html) · [Syntaxe](./.krpano-1.24/docu/xml_syntax.html) · [Coordonnées](./.krpano-1.24/docu/coordinates.html) | [XML 1.24](https://krpano.com/docu/xml/?version=124) |
| Actions, chargement, transitions, animations | [Actions](./.krpano-1.24/docu/actions.html) · [Transition 3D](./.krpano-1.24/docu/actions.html#set3dtransition) | [Actions 1.24](https://krpano.com/docu/actions/?version=124) |
| Intégration HTML, API JavaScript et développement de plugins | [Intégration](./.krpano-1.24/docu/embedpano.html) · [API](./.krpano-1.24/docu/js_api.html) | [API 1.24](https://krpano.com/docu/js/?version=124) |
| Texte, défilement, cartes, vidéo, audio, WebVR et extensions XML | [Champ texte](./.krpano-1.24/docu/textfield.html) · [Extensions](./.krpano-1.24/docu/plugins/xml_extensions.html) · [WebVR](./.krpano-1.24/docu/plugins/webvr.html) | [Extensions 1.24](https://krpano.com/plugins/xmlextensions/?version=124) |
| Tuilage multirésolution, conversions, paramètres des outils, serveur de test et éditeur | [Outils](./.krpano-1.24/docu/tools/krpanotools.html) · [Configuration](./.krpano-1.24/docu/tools/config.html) · [Serveur et éditeur](./.krpano-1.24/docu/tools/testingserver.html) | [Outils 1.24](https://krpano.com/docu/tools/?version=124) |
| Gaussian splatting et géométrie | [Nœud splats](./.krpano-1.24/docu/xml.html#splats) · [Format DEPTH](./.krpano-1.24/annexes/depth-file-format.txt) | [Splats 1.24](https://krpano.com/docu/xml/?version=124#splats) · [Annexe DEPTH](https://krpano.com/docu/depth-file-format/) |
| Exemples commentés et navigation entre panoramas | [Catalogue](./.krpano-1.24/docu/examples.html) · [Curseur au sol](./.krpano-1.24/viewer/examples/floor-hotspot-at-mouse-position/floor-hotspot-example-2.xml) · [Appartement](./.krpano-1.24/viewer/examples/demotour-apartment/tour.xml) | [Démonstrations 1.24](https://krpano.com/releases/1.24/examples/) |
| Fonctionnement local, notes de version et conditions d’utilisation | [Mode local](./.krpano-1.24/docu/localusage.html) · [Changements](./.krpano-1.24/docu/releasenotes.html) · [Licence et avis inclus](./.krpano-1.24/license.txt) | [Notes 1.24](https://krpano.com/docu/releasenotes/?version=124) · [Licence de l’éditeur](https://krpano.com/buy/license/) |

## Couverture et provenance

Le cache privé `sources/.krpano-1.24/` contient les **168 fichiers de la rubrique `docu/`** de l’archive d’origine, dont 28 pages HTML et leurs illustrations. Les 191 documents recherchables comprennent ces 28 pages, les deux documents de licence, 125 sources XML d’exemples, 21 sources XML de plugins, 14 fichiers XML de modèles d’interface et l’annexe technique DEPTH. Les trois pages de redirection fournies à la racine ouvrent également le manuel local. Le manifeste conserve les chemins et les empreintes SHA-256 des 333 fichiers repris de l’archive. [Manifeste local](./.krpano-1.24/manifest.json)

La spécification DEPTH est un complément public cité par le manuel. Le cache en contient le texte consulté le 7 décembre 2026. Les démonstrations interactives avec leurs panoramas et leur lecteur s’ouvrent depuis le catalogue en ligne. Les discussions du forum, développements tiers et historiques des autres versions sont hors de ce corpus. [Spécification DEPTH de l’éditeur](https://krpano.com/docu/depth-file-format/)

Le cache est ignoré par Git. Astro publie le contenu du site depuis `public/` et sa compilation dans `dist/`. La recherche ci-dessus s’ouvre depuis le dossier de travail. Si celui-ci est synchronisé avec OneDrive, la synchronisation peut aussi inclure la copie documentaire personnelle.

## Utilisation en PowerShell

Depuis la racine du projet, une recherche en texte intégral sur les exports UTF-8 fonctionne aussi avec Windows PowerShell 5.1.

```powershell
Start-Process '.\sources\krpano-recherche.html'
Select-String -Path '.\sources\.krpano-1.24\texte\*.txt' -Pattern 'set3dtransition' -SimpleMatch -Encoding UTF8
```

Pour reconstruire le cache sur un autre poste, récupérer le ZIP Windows x64 1.24 auprès de l’éditeur et adapter son chemin ci-dessous. Le script utilise uniquement Python 3.8 ou ultérieur et sa bibliothèque standard. L’argument `--annexe-depth` ajoute le complément web. Depuis un cache vierge, sa présence porte la couverture de 190 à 191 documents. La construction vérifie l’empreinte de l’archive avant l’extraction.

```powershell
$archiveKrpano = 'C:\chemin\krpano-1.24.zip'
$annexeDepth = Join-Path $env:TEMP 'krpano-depth-file-format.html'
Invoke-WebRequest -UseBasicParsing -Uri 'https://krpano.com/docu/depth-file-format/' -OutFile $annexeDepth
py -3 '.\scripts\krpano-reference.py' $archiveKrpano --annexe-depth $annexeDepth
```

Le ZIP Windows x64 de cette construction a pour empreinte SHA-256 `83d030a50a11d0fd190a51c425b19c9639840874c6b44fe6e644da2f98fcf9c7`.
