# Journal

<!-- Dernière entrée en haut. Une entrée par session de travail ou par décision. Date au format AAAA-MM-JJ. -->

## 2026-12-14 (passage jour / nuit animé)

- Demande de Marius : l'animation de la Bible technique, ajoutée à la charte et recopiée par `copier.py --tout`. Publié à sa demande.

## 2026-12-14 (charte séparée des réglages propres)

- Demande de Marius, pour qu'un changement de la charte touche toutes les applications d'une commande : `src/style.css`, `src/charte.js` et `src/reseau.css` sont des copies identiques de `_modele/_outils/charte/`, à ne plus modifier ici. Les règles propres sont dans la feuille de l'outil, ses icônes dans `src/icones.js`. Le choix clair ou sombre est commun à tous les outils.
- Apparence inchangée (style calculé de chaque élément comparé avant et après).

## 2026-12-14 (boutons en icônes, publiés)

- Demande de Marius pour toute la série : Ouvrir, Enregistrer, Synthèse et Note de calcul réduits à leur icône (nom au survol), plus de rotation au survol, icône processeur et IA à quatre états pour le pilotage quand la page est reliée.
- Tests passés ; publiés sur sa demande.

## 2026-12-14 (partie commune du pilotage par une IA)

- Correction : le serveur MCP annonçait `cacheScope` "global", valeur que Claude Code refuse, et aucun outil ne se chargeait. Passé à "public".
- La copie commune `src/pilotage_ia.js` porte aussi le pilotage de la page ouverte, construit pour les Gaines de ventilation ; il reste inactif ici (ni bouton ni connexion).
- Tests passés ; commité et mis en ligne à la demande de Marius.

## 2026-12-13 (pilotage par une IA mis en commun)
- Marius demande de brancher cette calculette sur la partie commune du pilotage par une IA, comme les six autres calculettes qui l'emploient depuis le 2026-11-29 (on attendait que le travail en cours sur ses fichiers soit commité).
- `src/pilotage_ia.js` : copie identique de `_modele/_outils/pilotage-ia/pilotage_ia.js` (version du jour, dont le serveur MCP attend un outil asynchrone), chargée par la page avant `src/api_ia.js` et par Node. `src/api_ia.js` n'appelle plus que `actionsPage` et `brancherPage` de la partie commune ; ce qui dépend du calcul n'a pas changé. Message propre gardé : celui de la note impossible quand le calcul s'arrête sur une erreur de saisie.
- `src/mcp_serveur.js` tient en quelques lignes (mêmes instructions), les tests prennent le client MCP commun et un test de plus compare la copie à la copie maîtresse ; `b27-outil.json` régénéré et `llms.txt` citent `src/pilotage_ia.js`. 12 tests du pilotage passés, ainsi que test_dtu611.js.
- Vérifié dans Edge sans fenêtre (page ouverte depuis le disque) : aucune erreur dans la console, `window.B27` complet, exemple chargé, lu, note produite, réseau ou projet d'avant restauré.

## 2026-11-30 (hors habitation, effet de la hauteur, note imprimée)
- Demande de Marius : lever les deux réserves laissées le 2026-11-29 (textes hors habitation non lus, mise en page de la note imprimée non contrôlée).
- Textes téléchargés et rangés dans la bibliothèque : NF EN 1775 (octobre 2007), chapitre GZ du règlement ERP (arrêté du 23 février 2025), articles PE du règlement ERP (5e catégorie, arrêté du 1er décembre 2025), guide CNPG IG ERP édition 1 (janvier 2026), ce dernier sur le site du CNPG par le formulaire, rempli avec l'accord de Marius. Le guide IG pour l'habitation n'a pas été lu : il ne sert pas au calcul des sections.
- Constat : aucun de ces textes ne donne de méthode de dimensionnement. L'annexe A du NF DTU 61.1 P7 est prise en application de la NF EN 1775, qui couvre aussi les bâtiments commerciaux et accessibles au public : la décision 3 (même méthode par extension, mention "hors domaine") tient.
- Moteur : bâtiment au choix (habitation individuelle ou collective, petit ERP de 5e catégorie, ERP, autre non résidentiel), cas d'installation ERP ajouté (12 cas). Contrôles ERP : 4 bar et 400 mbar (GZ 5 § 4), coupure automatique (GZ 5.4.2), polyéthylène (GZ 7.1.3.1), cuivre de 28 mm au plus au-delà de 400 mbar (GZ 7.1.3.4), diamètres intérieurs à l'intérieur (GZ 7.2.1, en point d'attention). Petit ERP : arrêté de 2018, 2,16 bar au plus (PE 10 B § 1 a). Autre bâtiment : domaine de la NF EN 1775. En ERP, la mention de domaine est une information, pour que la conclusion de la note reste juste quand tout le reste est conforme.
- Effet de la hauteur (NF EN 1775, § 4.5.4) : contrôlé appareil par appareil avec l'altitude des niveaux (saisie dans l'onglet Projet, 3 m au-dessus du niveau inférieur par défaut) et la densité du NF DTU 61.1 P1, § 3.2, au plus défavorable ; colonne Hauteur dans le tableau des pressions de la note ; `effet_hauteur_mbar` dans le résumé pour une IA. Défaut trouvé et corrigé en vérifiant : un niveau sans altitude prenait 3 m par rang au lieu de 3 m au-dessus du niveau inférieur (faux sous un sous-sol).
- Note : textes de référence et encadré "Domaine" selon le bâtiment, À propos en version 2. Note imprimée en PDF par Edge sans tête et relue page par page (exemple, chaufferie, ERP) : 8 pages, page de garde, sommaire concordant, en-têtes et pieds "Page x sur 8" justes ; seul défaut, une légende de tableau rejetée seule en haut de page, corrigé dans `src/note_b27.js` (copie locale ; les copies des calculettes Eau froide, Eau usée, Eaux pluviales et Chauffage et eau glacée n'ont pas cette règle, leur impression n'a pas été vérifiée). Banc d'impression `tests/imprimer_note.html`.
- Tests : 17 pour le moteur, 11 pour le pilotage, tous réussis ; `b27-outil.json` régénéré. Vérifié dans le navigateur : liste des bâtiments, altitude modifiable avec recalcul et bandes du synoptique à jour, alertes et pastilles.
- Carte : tuiles Cas d'installation, Pressions aux appareils et Alertes mises à jour, décision 3 complétée ; elles restent en cours jusqu'à l'essai de Marius.
- Commit c3a6840 sur `dev`. À la demande de Marius, `dev` poussé et `main` avancé sur `dev` (avance rapide) : version 2 en ligne, vérifiée sur https://mamalric.github.io/calculette-gaz/ (scripts à jour, cinq bâtiments proposés, calcul ERP sur deux niveaux avec effet de la hauteur, `b27-outil.json` à jour).

## 2026-11-29 (carte du Hub)
- À la demande de Marius, qui ne pouvait pas utiliser la calculette sans elle, carte posée sur le Hub B27 sans attendre la fin de la bêta : "Dimensionnement Conduites de gaz", statut bêta, rayon plomberie, icône flamme, vers https://mamalric.github.io/calculette-gaz/ (dépôt `b27-hub`, commit eb865c4, poussé sur `dev` et `main`, journal du Hub tenu).
- Carte du parcours : tuile Hub B27 mise à jour (elle reste hors de l'app).

## 2026-11-29 (dépôt)
- À la demande de Marius, dépôt public `mamalric/calculette-gaz` créé sur le modèle de celui de l'Eau froide : premier commit sur `main`, branche `dev` pour la suite. Ajouts pour le dépôt : `README.md` court, `.nojekyll`, `*.bak` dans `.gitignore` (sauvegarde de la carte).
- GitHub Pages n'est pas activé : le site reste à publier, avec l'accord de Marius.

## 2026-11-29 (publication)
- À la demande de Marius, GitHub Pages activé depuis la racine de `main` (comme l'Eau froide) : site https://mamalric.github.io/calculette-gaz/, en HTTPS. L'adresse écrite dans `b27-outil.json` et `src/api_ia.js` est donc la bonne.
- Vérifié en ligne : la page s'ouvre sans erreur, `llms.txt`, `b27-outil.json` et `src/api_ia.js` répondent, `B27.charger(B27.exemple())` rend le verdict conforme (50,5 kW), la note se produit (14 titres au sommaire).
- Reste : tuile du Hub B27, après la bêta.

## 2026-11-29 (identifiant)
- `id` validé par Marius : `2026-11-29-calculette-gaz`, écrit dans `FICHE.md`. Il ne change plus, même si le dossier est renommé ou déplacé.

## 2026-11-29 (pilotage par une IA)
- Convention `b27-outil 1` de la Calculette Eau froide (`docs/pilotage-ia.md` de l'Eau froide) reprise et adaptée, sans toucher aux fichiers communs des outils B27 : la convention prévoit de sortir la partie générique dans ces fichiers quand une deuxième calculette l'adopte, ce qui demande l'accord de Marius.
- `src/api_ia.js` : schéma JSON du réseau (énumérations tirées du moteur : cas, gaz, matériaux, appareils, accessoires), complétion depuis le cas d'installation avec la liste des valeurs prises (completions), refus motivé des valeurs inconnues avec les valeurs admises, résumé pour un agent (conforme, verdict, points d'alimentation et compteur, capacité tampon, zones, tronçons, appareils et détendeurs, point critique, alertes, hypothèses). Un gaz autre que celui du cas reçoit la pression proposée pour ce gaz, et la perte admise reprise du cas est signalée.
- Outils : `gaz_catalogue`, `gaz_exemple`, `gaz_calculer` partout ; `gaz_lire`, `gaz_charger`, `gaz_restaurer`, `gaz_note` dans la page. `window.B27` et déclaration WebMCP dans la page ; serveur MCP en stdio (MCP 2026-07-28 et 2025-11-25) ; `llms.txt` et `b27-outil.json` à la racine, annoncés dans l'en-tête de la page et en pied de page. L'exemple de la page vient du module (même réseau des figures A.19 et A.20).
- Tests `tests/test_ia.js` : 10 tests réussis (exemple, erreurs, cas de chaufferie, perte trop forte, schéma, description publiée, serveur MCP dans les deux versions du protocole, WebMCP sur un navigateur simulé). Tests du moteur toujours réussis.
- Vérifié dans le navigateur : `B27.charger` d'un réseau sans coordonnées, disposé par la page, résumé conforme ; `B27.note` ; pastilles mises à jour.
- Défaut corrigé dans la copie du synoptique : la disposition automatique, avec trois départs ou plus du même nœud, faisait passer le trait du dernier départ sur le coude des autres (chevauchement signalé). Les coudes sont désormais chaînés sur le trait commun par des tronçons de longueur nulle ; pressions aux appareils identiques au calcul sans coudes. La même disposition existe dans l'Eau froide, non vérifiée là-bas.
- Rien n'est publié : l'adresse du site dans `src/api_ia.js` (`https://mamalric.github.io/calculette-gaz/`) est provisoire, à confirmer à la création du dépôt.
- Carte : tuile Pilotage par une IA passée en cours.

## 2026-11-29 (note de calcul)
- Note de calcul dans `src/gaz.js` (`noteGaz`), sur le modèle de celle de l'Eau froide et avec le module commun `src/note_b27.js` : page de garde, suivi des révisions, sommaire paginé ; objet et chiffres clés ; textes de référence (NF DTU 61.1 P7 et P1, arrêté du 23 février 2018 modifié, titre relu dans la bibliothèque) avec un encadré hors domaine pour le non résidentiel ; données d'entrée et leur origine ; méthode avec les formules de Reynouard (unités relues au § A.6.1 : L en m, Q en m³/h, D intérieur en mm) ; hypothèses du moteur ; appareils raccordés ; synoptique ; débits et compteur ; tronçons ; chemin le plus défavorisé ; pressions aux appareils et détendeurs ; capacité tampon ; points d'attention ; conclusion.
- Page : bouton Note de calcul dans l'en-tête, panneau Cartouche de la note dans l'onglet Projet. La note refuse de s'ouvrir tant qu'une erreur de saisie arrête le calcul.
- Synoptique de la note : dessiné sans les couleurs d'étude, détendeur lettré, nom du niveau du haut ramené dans le cadre (il était coupé).
- Défauts corrigés en essayant : un tube imposé restait imposé quand le matériau par défaut changeait (par le cas ou par la liste) et bloquait le calcul ; il repasse en automatique, avec un message. Le message d'erreur du moteur sur un tube imposé donne les tubes admis par leur nom ("26,9 × 2,6"). Les hypothèses du moteur ne citent plus la date de la décision sur la formule.
- Vérifié dans le navigateur : exemple des figures A.19 et A.20, chaufferie à 300 mbar avec détendeur et capacité tampon, propane avec un tube imposé trop petit (alerte et conclusion à reprendre), bâtiment non résidentiel (encadré hors domaine). Mise en page imprimée (en-têtes et pieds de page) non contrôlée ici : module commun, déjà employé par l'Eau froide.
- Carte : tuile Note de calcul passée en cours. Reste à faire : pilotage par une IA, textes hors habitation.

## 2026-11-29 (interface)
- Page `index.html` et script `src/gaz.js`, sur le modèle de `cvc.html` de l'Eau froide : en-tête, pastilles (puissance, pression mini, alertes), onglets Projet et hypothèses, Synoptique, Résultats ; Ouvrir, Enregistrer (format "calculette-gaz 1"), Synthèse, thème, À propos ; aides au survol des champs.
- Projet : affaire (module note B27), niveaux, onze cas d'installation qui remplissent les hypothèses (gaz, PCS, usage, bâtiment, pression, perte admise, singularités, matériau) ; changer de gaz remet le PCS et la pression par défaut, avec un message.
- Synoptique : copie locale de `synoptique.js` de l'Eau froide, adaptée (points d'alimentation et postes de détente en carrés lettrés C et D, appareils en vignettes, pas d'altitudes) ; pictogrammes des appareils dans `src/appareils_gaz_svg.js` ; icônes flamme et détendeur ajoutées à la copie locale de `charte.js` ; favicon flamme.
- Panneau de sélection : réglages du compteur ou du poste, du détendeur, de l'appareil (catégorie du tableau A.9 ou débit du fabricant, nombre, case simultané) et du tronçon (longueur, pose, matériau, tube forcé, accessoires du tableau A.20 quand les singularités ne sont pas au forfait).
- Résultats : sources (débit, compteur du tableau A.6, capacité tampon), tronçons, appareils, alertes, hypothèses.
- Défaut corrigé dans la copie du synoptique : transformer un noeud en appareil ou en détendeur ne refusait jamais le chevauchement avec un voisin (le contrôle était fait après le changement de type, avant et après donnaient le même résultat). Le même défaut reste dans le synoptique de la Calculette Eau froide : à signaler à Marius, non corrigé là-bas.
- Vérifié dans le navigateur : exemple des figures A.19 et A.20 (50,5 kW, 20,5 mbar mini, aucune alerte), poste de détente ajouté, insertion d'un noeud, tracé d'une branche, choix d'un appareil, refus de chevauchement, cas chaufferie à 300 mbar, réseau de chaufferie avec détendeur ouvert depuis un fichier, couleurs, thème sombre, synthèse ; aucune erreur dans la console.
- Carte : tuiles de saisie passées en cours. Reste à faire : faire essayer l'interface par Marius, note de calcul, pilotage par une IA, textes hors habitation.

## 2026-11-29 (décision sur l'écart formule et abaque)
- Marius garde la formule seule (§ A.6), sans variante par l'abaque de la figure A.16. Le moteur ajoute aux hypothèses de la note, en logement au gaz naturel, que l'abaque, autre méthode admise, peut donner un calibre au-dessus aux calibres 15 et 20. Décision 7 ajoutée au cahier des charges et à la carte ; tests toujours réussis.

## 2026-11-29 (moteur de calcul)
- Moteur `src/dtu611.js` écrit sur le modèle de `src/dtu6011.js` de l'Eau froide (sans dépendance, chargé par la page ou par Node). Réseau en arbre : points d'alimentation, noeuds, postes de détente (une zone de pression par détendeur), appareils. Méthode : formules de Reynouard du § A.6.1 ; chaque tronçon reçoit le plus petit tube qui tient la perte admise sur le plus long chemin qu'il dessert (§ A.4.1.1.1), puis la pression est vérifiée appareil par appareil.
- Tableaux relevés en image et codés : A.1, A.2, A.6, A.7, A.8, A.9, A.12, A.16, A.19, A.20 ; PCS du NF DTU 61.1 P1, § 3.2. Onze cas d'installation proposés au départ (logements selon la place du compteur, chaufferies à 21 et 300 mbar, propane et butane, propane à 500 mbar, tertiaire hors domaine).
- Tests `tests/test_dtu611.js` : 14 tests, tous réussis. Exemples du DTU retrouvés : figure A.18 (calibre 25), figures A.19 et A.20 (quatre tronçons sur cinq), § A.5.1.5 (calibre 25, 3,53 m de singularités, 13,35 l de capacité tampon à ajouter contre 13,40 l au DTU).
- Écart trouvé : l'abaque de la figure A.16 est plus prudent que la formule pour les calibres 15 et 20 (relevé point par point) ; le tronçon BD de la figure A.20 sort en calibre 20 par la formule, 25 par l'abaque. Les deux méthodes sont admises ; à faire trancher par Marius.
- Les limites de 108, 70 et 37 mm du § A.3 visent les conduites avant compteur (NF DTU 61.1 P3, § 4.6) : retirées des alertes.
- Carte : tuiles du calcul passées en cours. Reste à faire : interface, note, pilotage par une IA, textes hors habitation.

## 2026-11-29
- Création du projet à partir du modèle `application`, à la demande de Marius, dans la série des calculettes B27 lancées le même jour (chauffage et eau glacée, gaines de ventilation, eaux pluviales, bac à graisse, gaz).
- Lecture de la Calculette Eau froide (fiche, cahier des charges, carte, convention de pilotage par une IA) pour en reprendre l'application : synoptique, note B27, pilotage par une IA. Le calcul, lui, suit ses propres textes.
- Textes lus dans la bibliothèque : NF DTU 61.1 P7 (décembre 2008), annexe A, avec ses tableaux en image (A.1, A.2, A.6 à A.9, A.12, A.17 à A.20) ; NF DTU 61.1 P1 (août 2006), § 3.2 ; arrêté du 23 février 2018 modifié, art. 5, 10.1 et annexe 1. Absents de la bibliothèque, à télécharger avant de coder la partie hors habitation : NF EN 1775, règlement ERP section GZ, guide IG du CNPG.
- Vision proposée à Marius, puis acceptée avec les propositions faites aux questions ouvertes : une calculette et une tuile du Hub pour le réseau en aval du compteur ou du poste de détente ; calcul par les formules de Reynouard (§ A.6) ; hors habitation, même méthode avec la mention "hors domaine" ; GPL dès la version 1 ; une case de simultanéité par appareil hors logement, cochée par défaut ; acier, cuivre et PE enterré. Le tout est décrit dans `docs/cahier-des-charges.md`.
- Fiche remplie, sauf l'`id` : `2026-11-29-calculette-gaz` proposé, en attente de validation.
- Carte du parcours version 1 générée sans alerte, puis validée par Marius le même jour : elle fait foi.
- Reste à faire : faire valider l'`id` ; demander à Marius une affaire gaz déjà calculée pour recaler l'outil ; télécharger les textes manquants ; puis coder le moteur et ses tests.
