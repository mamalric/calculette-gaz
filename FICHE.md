---
id: 2026-11-29-calculette-gaz
nom: Calculette Gaz
type: application
statut: actif
pitch: Dimensionnement des conduites de gaz après compteur : débits, calibres, pertes de charge et pression aux appareils.
cree: 2026-11-29
maj: 2026-11-30
tags: [gaz, cvc, plomberie, calculette, dtu-61.1]
stack: HTML + CSS + JS vanilla, une seule page, sans build (comme la Calculette Eau froide)
lancer: double-clic sur start.bat (serveur local, port 8772) ou ouvrir index.html
site: https://mamalric.github.io/calculette-gaz/
depot: https://github.com/mamalric/calculette-gaz
---

# Calculette Gaz

## Objectif
Donner aux équipes de B27 une calculette web, publiée sur le Hub B27 dans la même veine que la Calculette Eau froide, pour dimensionner les conduites de gaz en aval du compteur ou du poste de détente (logements, chaufferies, et par extension le tertiaire) et en tirer une note de calcul imprimable. Le calcul applique le NF DTU 61.1 P7 (décembre 2008), annexe A, et les limites de l'arrêté du 23 février 2018 modifié, et en ERP celles du règlement ERP et du guide CNPG IG ERP ; la saisie se fait sur un synoptique, et l'outil se pilote aussi par une IA.

## État actuel
Vision proposée et acceptée par Marius le 2026-11-29, décrite dans `docs/cahier-des-charges.md`. Carte du parcours version 1 validée par Marius le 2026-11-29. Le moteur de calcul est codé (`src/dtu611.js`) et testé (14 tests dans `tests/test_dtu611.js`, dont 400 réseaux tirés au hasard dont les pertes sont recalculées chemin par chemin). Il couvre les débits (tableaux A.8 et A.9, somme des appareils simultanés hors logement), les pertes de charge de Reynouard en basse et moyenne pression, les singularités (forfait, tableau A.20, 1 m par accessoire en GPL), les calibres du tableau A.2 (cuivre, acier, PE), les postes de détente, les pressions aux appareils (tableau A.1), le compteur (tableau A.6), la capacité tampon des chaufferies et les alertes de l'arrêté du 23 février 2018. Il retrouve les exemples chiffrés du DTU, sauf un tronçon de la figure A.20 où l'abaque, plus prudent au calibre 20, donne un calibre au-dessus de la formule ; Marius a choisi la formule seule, l'écart est signalé dans les hypothèses (voir `docs/cahier-des-charges.md`). L'interface est codée (`index.html`, `src/gaz.js`) et vérifiée dans le navigateur le 2026-11-29 : trois onglets (Projet et hypothèses, Synoptique, Résultats), synoptique repris de l'Eau froide avec compteur, poste de détente et appareils en vignettes, réglages par tronçon (pose, matériau, tube forcé, accessoires du tableau A.20), couleurs par chemin défavorisé, matériau, calibre, perte cumulée ou vitesse, tableaux de résultats, alertes, synthèse, enregistrement en fichier. La note de calcul à la charte B27 est codée et vérifiée le 2026-11-29 (bouton Note de calcul, cartouche dans l'onglet Projet) : objet et chiffres clés, textes de référence, données d'entrée, méthode et formules, hypothèses, appareils, synoptique, débits et compteur, tronçons, chemin le plus défavorisé, pressions aux appareils, capacité tampon, points d'attention, conclusion. Le pilotage par une IA suit la convention `b27-outil 1` de l'Eau froide et a été vérifié le 2026-11-29 : module `src/api_ia.js` (outils `gaz_catalogue`, `gaz_exemple`, `gaz_calculer`, et dans la page `gaz_lire`, `gaz_charger`, `gaz_restaurer`, `gaz_note`), `window.B27` et WebMCP dans la page, serveur MCP local `src/mcp_serveur.js`, `llms.txt` et `b27-outil.json` à la racine, 10 tests dans `tests/test_ia.js`. WebMCP n'est vérifié que sur un navigateur simulé. Dépôt public `mamalric/calculette-gaz` créé le 2026-11-29 à la demande de Marius, branches `main` et `dev` (on travaille sur `dev`, comme pour l'Eau froide). Site publié le 2026-11-29 à la demande de Marius, par GitHub Pages depuis `main` : https://mamalric.github.io/calculette-gaz/ (page, `llms.txt`, `b27-outil.json` et pilotage vérifiés en ligne). Carte "Dimensionnement Conduites de gaz" posée sur le Hub B27 le 2026-11-29, en bêta dans le rayon plomberie (dépôt `b27-hub`, commit eb865c4). Le 2026-11-30, après lecture de la NF EN 1775, du chapitre GZ et des articles PE 2 et PE 10 du règlement ERP et du guide CNPG IG ERP (bibliothèque), l'outil distingue l'habitation, le petit ERP de 5e catégorie, l'ERP et les autres bâtiments, avec les contrôles de ces textes, et contrôle l'effet de la hauteur sur la pression (NF EN 1775, § 4.5.4) avec l'altitude des niveaux ; la légende d'un tableau ne se sépare plus de son tableau à l'impression de la note. Tests : 17 pour le moteur, 11 pour le pilotage ; notes d'essai imprimées et relues (habitation, chaufferie, ERP). Version 2 en ligne depuis le 2026-11-30, à la demande de Marius (`main` avancé sur `dev`), vérifiée sur le site.

## Prochaine étape
Faire essayer par Marius, en ligne, l'interface, la note et le pilotage, dont les bâtiments ERP et l'altitude des niveaux ; passer les tuiles de la carte à "fait" après son essai.

## Utilisation
Double-clic sur `start.bat` (serveur local sur le port 8772), ou ouvrir `index.html` dans le navigateur ; le bouton Exemple de l'onglet Projet charge le réseau des figures A.19 et A.20 du DTU. Tests du moteur : `node tests/test_dtu611.js` (Node 24) ; tests du pilotage par une IA : `node tests/test_ia.js`. Serveur MCP pour Claude Code : `claude mcp add calculette-gaz -- node "<dossier>/src/mcp_serveur.js"`. Après un changement des outils, régénérer la description : `node src/mcp_serveur.js --description > b27-outil.json`.
