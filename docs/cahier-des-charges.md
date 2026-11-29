# Cahier des charges : Calculette Gaz

Vision proposée le 2026-11-29 et acceptée par Marius le même jour, avec les propositions faites aux questions ouvertes. Base de la carte du parcours version 1. Les textes cités ont été lus dans la bibliothèque le 2026-11-29 ; les tableaux du NF DTU 61.1 P7 sont en image dans le PDF (pages du PDF = page imprimée + 1) et se relisent page par page au moment du codage.

## Périmètre

- Une seule calculette, une seule tuile du Hub B27 (aucune carte gaz n'y est réservée dans `catalogue.js`, vérifié le 2026-11-29).
- Le réseau calculé commence au compteur ou au poste de détente et va jusqu'aux robinets de commande des appareils : installations intérieures des logements (NF DTU 61.1 P7, § A.4) et alimentation des chaufferies et mini-chaufferies (§ A.5).
- Le branchement et la conduite montante (§ A.3) restent de côté : le DTU dit que la méthode des installations collectives se fixe en accord avec le distributeur, et ne propose qu'une méthode indicative par abaques, valable pour les gaz naturels seulement (§ A.3.4). La calculette donne en sortie le débit en pied d'installation, à transmettre au distributeur.
- Hors habitation (bureaux, ERP, cuisines professionnelles, chaufferies tertiaires) : même méthode de calcul (§ A.6), avec la mention "hors domaine du NF DTU 61.1" dans la note, le DTU visant les bâtiments d'habitation et leurs dépendances (§ 1 et § A.1). Confirmé après lecture des textes le 2026-11-29 : aucun ne donne d'autre méthode, et l'annexe A du DTU est prise en application de la NF EN 1775, qui couvre aussi les bâtiments commerciaux et accessibles au public (voir "Hors habitation et effet de la hauteur").
- GPL (propane, butane, en citerne ou en bouteilles) dès la version 1. Le stockage lui-même est hors des règles de dimensionnement (§ A.1).

## Textes de référence

- NF DTU 61.1 P7 (décembre 2008), Règles de calcul, annexe A (normative) : texte de calcul. Prise en application de la NF EN 1775 (§ 4.4.1 : pression à l'entrée des appareils compatible avec un fonctionnement sûr ; débit maximal de calcul pas forcément égal à la somme des débits unitaires). Trois méthodes admises : formules (§ A.6), abaques, tableaux. La calculette applique les formules.
- NF DTU 61.1 P1 (août 2006), Terminologie, § 3.2 : caractéristiques des gaz (pouvoirs calorifiques, densités).
- Arrêté du 23 février 2018 modifié, installations de gaz des bâtiments d'habitation, art. 10.1 : pressions maximales et interdictions. Son art. 5 donne présomption de conformité aux solutions des guides approuvés (annexe 1 : guide général IG et guides thématiques du CNPG).
- NF EN 1775 (octobre 2007), tuyauterie de gaz des bâtiments jusqu'à 5 bar : domaine (§ 1.1 : bâtiments résidentiels, commerciaux et accessibles au public jusqu'à 5 bar, installations industrielles jusqu'à 0,5 bar), exigences de dimensionnement (§ 4.5). Téléchargée et lue le 2026-11-29.
- Règlement de sécurité contre les risques d'incendie et de panique dans les ERP (arrêté du 25 juin 1980 modifié) : chapitre GZ dans sa rédaction de l'arrêté du 23 février 2025 (GZ 3 : guides approuvés ; GZ 5 § 4 : 4 bar, dispositions complémentaires au-delà de 400 mbar), articles PE 2 § 3 et PE 10 B dans leur rédaction de l'arrêté du 1er décembre 2025 (petits établissements de 5e catégorie). Téléchargés et lus le 2026-11-29.
- Guide CNPG IG ERP, installations de gaz dans les ERP, édition 1 (janvier 2026), approuvé au titre de GZ 3, téléchargé sur le site du CNPG le 2026-11-29 avec l'accord de Marius : pas de méthode de dimensionnement ; règles reprises par l'outil aux GZ 5.4.2, 7.1.3.1, 7.1.3.4 et 7.2.1.
- Non lu : le guide IG du CNPG pour l'habitation (annexe 1 de l'arrêté de 2018), qui ne sert pas au calcul des sections.

## Ce que le moteur applique

### Données d'entrée
- Gaz : types et pressions du tableau A.1 (G20 gaz H à 20 mbar, plage 17 à 25 ; G25 gaz L à 25 mbar, plage 20 à 30 ; G31 propane à 37 mbar, plage 25 à 45 ; G30 butane à 29 mbar, plage 20 à 35 ; air propané et air butané).
- PCS pour passer des kW aux m³(n)/h, modifiable (valeur du distributeur) : gaz H généralement proche de 11,5 kWh/m³(n), gaz L proche de 10,3 (NF DTU 61.1 P1, § 3.2.4) ; propane 13,8 kWh/kg et densité 1,54 par rapport à l'air (§ 3.2.6), butane 13,7 kWh/kg et densité 2,07 (§ 3.2.2). Le PCS volumique des GPL se calcule à partir de ces valeurs : le dire dans la note.
- Densité fictive s (tableau A.19) : gaz H 0,54, gaz L 0,59, air propané 7,5 kWh/m³ 1,01, air propané 15,7 kWh/m³ 1,07, air butané 1,05, propane 1,09, butane 1,34.
- Un "cas d'installation" choisi au départ, qui fixe la pression amont, la perte de charge admissible et la règle de simultanéité, tous modifiables et repris dans la note.

### Débits
- En logement : tableau A.8. Un tronçon qui dessert un appareil porte son débit ; deux appareils, la somme ; plus de deux, la somme des deux plus puissants plus la moitié de la somme des autres.
- Débits forfaitaires du tableau A.9 (PCS, en kW), proposés par défaut en logement : cuisson 9 ; chauffe-eau de 8,72 kW utiles 12 ; chauffe-bains de 17, 23 et 28 kW utiles 23, 30 et 37 ; accumulateur 2 (chauffe normale) ou 6 (chauffe rapide) ; chauffage 1,3 par kW de puissance nominale. Ces valeurs ne servent jamais à régler un appareil (mention du DTU sous le tableau).
- En chaufferie : débit calorifique total des appareils susceptibles de fonctionner en même temps (§ A.5.1.2 et § A.5.2.2). Hors logement, une case "fonctionne en même temps" par appareil, cochée par défaut.
- Tige cuisine : 1,5 m³/h par usager (§ A.3.3), si la partie collective est ajoutée un jour.

### Pertes de charge
- Formules de Reynouard simplifiées (§ A.6.1), valables pour Q/D < 150 (Q en m³/h, D intérieur en mm) : en basse pression, ΔP (mbar) = 2,32·10⁴ × s × L × Q^1,82 × D^-4,82 ; en moyenne pression, PA² - PB² (bar absolus) = 48,6 × s × L × Q^1,82 × D^-4,82, avec pression absolue = pression effective + 1.
- Singulières (§ A.6.2), au choix : forfait de 20 % des pertes linéiques, ou longueurs équivalentes par accessoire et par calibre (tableau A.20 : coudes 45°, 90°, 180°, té, élargissement, rétrécissement, prise de branchement, robinet à clapet, robinet papillon, vanne à passage direct). En GPL, coudes et robinets peuvent compter pour 1 m chacun (§ A.4.1.2 et § A.4.2.2).
- Perte de charge admissible selon le cas :
  - après compteur, tableau A.7 : immeuble à un seul logement, 1 mbar avec le compteur en limite de propriété, 0,5 mbar dans le logement ; immeuble collectif, 0,5 mbar en gaine, 1 mbar en local technique, 0,5 mbar en coursive ou dans le logement ;
  - du branchement aux appareils, en général 1,5 mbar en basse pression et 5 mbar pour un appareil alimenté en moyenne pression (§ A.3) ;
  - chaufferie en basse pression 21 mbar : 1 mbar (figure A.22) ; à 300 mbar : 5 mbar (figure A.24) ;
  - GPL en basse pression (28 ou 37 mbar) : 5 % de la pression nominale (tableau A.10) ; GPL en moyenne pression : 100 mbar sous 500 mbar, la pression normale de 1,5 bar pouvant descendre vers 500 mbar par temps froid (§ A.4.2.2).

### Calibres et méthode
- Correspondance calibre, diamètre extérieur, épaisseur : tableau A.2 (acier NF EN 10216-1, 10217-1, 10255 ; cuivre NF EN 1057 ; PE NF EN 1555-2). Le diamètre intérieur se déduit du diamètre extérieur et de l'épaisseur. Certains calibres ne sont pas utilisables en collectif (partie grisée du tableau).
- Longueur de calcul (§ A.4.1.1.1) : pour la tuyauterie principale, du compteur au robinet de commande de l'appareil le plus éloigné ; pour une tuyauterie secondaire, du compteur à l'appareil qu'elle dessert. Chaque tronçon reçoit le plus petit calibre qui tient la perte admissible sur cette longueur avec son propre débit, ce qui reproduit la logique des abaques ; l'ingénieur peut forcer un calibre.
- Vérification ensuite, appareil par appareil : somme des pertes le long du chemin, pression à l'entrée comparée à la plage du tableau A.1.
- Vitesse calculée et affichée pour information : le DTU ne fixe pas de limite, la figure A.24 signale seulement en pointillé les zones au-delà de 20 m/s.

### Sorties en plus
- Compteur jusqu'à 120 kW (tableau A.6) : G4 de 0 à 40 kW, G6 de 40 à 75 kW, G10 de 75 à 120 kW.
- Capacité tampon d'une chaufferie (§ A.5.1.4 et § A.5.2.4) : volume de Qn/500 m³ sous une pression aval au plus de 50 mbar (tableau A.12 ; tableau A.16 pour la moyenne pression, à relire), comparé au volume des tubes (capacités en l/m du tableau A.18) ; s'il manque du volume, diamètre de la nourrice de longueur L par la formule du DTU.

## Alertes, chacune avec son paragraphe

- Perte de charge cumulée au-delà de l'admissible ; pression à l'entrée d'un appareil hors de la plage du tableau A.1.
- Arrêté du 23 février 2018 modifié, art. 10.1.1 et 10.1.3 : pression de desserte au-delà de 4 bar dans un bâtiment d'habitation ; au-delà de 400 mbar dans un immeuble collectif sans coupure automatique en cas de sur-débit ; au-delà de 50 mbar dans l'installation intérieure d'un logement d'immeuble collectif.
- NF DTU 61.1 P7, § A.4.2 : installation intérieure en moyenne pression dans un immeuble collectif autre que de 2e famille d'au plus dix logements par cage.
- Arrêté, art. 10.1.2 : tube PE à l'intérieur d'un bâtiment, en aérien (sauf remontée en façade protégée) ou enterré sous un bâtiment (sauf passage ouvert).
- Formule hors domaine de validité (Q/D au moins égal à 150).
- Propane susceptible d'être raccordé plus tard au réseau : calcul en gaz naturel (§ A.4.1, note 2).
- Capacité tampon insuffisante en chaufferie.
- Usage hors du domaine du NF DTU 61.1 : mention dans la note.

## Constats faits en codant le moteur (2026-11-29)

- Limites de diamètre intérieur de 108, 70 et 37 mm selon la pression (NF DTU 61.1 P7, § A.3, qui renvoie au NF DTU 61.1 P3, § 4.6) : elles visent les conduites collectives avant compteur, hors du périmètre de la calculette. Pas d'alerte.
- Formule et abaque ne donnent pas toujours le même calibre. Dans l'exemple des figures A.19 et A.20, le tronçon BD (chaudière de 34 kW, 13 m jusqu'au compteur) est en calibre 25 par l'abaque de la figure A.16, en calibre 20 par la formule du § A.6 (0,75 mbar pour 1 mbar admis). Relevé point par point, l'abaque correspond à la formule avec le diamètre du calibre pour les calibres 8 à 12 et 25 à 40, mais à environ 14 mm pour le calibre 15 et 18,4 mm pour le calibre 20 : il est plus prudent sur ces deux calibres. Les deux méthodes sont admises par le DTU (§ A.4.1) ; la calculette applique la formule seule, décision confirmée par Marius le 2026-11-29 après ce constat, et la note le dit dans ses hypothèses. Les autres exemples chiffrés du DTU (figure A.18, § A.5.1.5) sont retrouvés à l'identique.
- Capacité tampon : le DTU lit le volume des tubes au tableau A.18 (0,66 l/m en acier calibre 25) ; la calculette le calcule avec le diamètre intérieur du tube retenu (6,65 l pour 10 m d'acier 33,7 × 2,3, contre 6,6 l dans l'exemple du § A.5.1.5).

## Hors habitation et effet de la hauteur (2026-11-30)

- Bâtiment au choix : habitation individuelle ou collective, petit ERP de 5e catégorie (PE 2 § 3), ERP, autre bâtiment non résidentiel. Hors habitation, la méthode du DTU s'applique par extension ; la mention est une information en ERP (le calcul répond à la NF EN 1775, § 4.5.1, en vérifiant la pression de chaque appareil), une alerte haute pour un autre bâtiment non résidentiel, dont la réglementation n'est pas contrôlée.
- Petit ERP : arrêté de 2018 (titres I à VII), l'établissement étant assimilé à un logement (PE 10 B § 1 a) ; 2,16 bar au plus à l'intérieur s'il est alimenté directement depuis l'extérieur, au lieu des 50 mbar des logements des immeubles collectifs.
- ERP : 4 bar au plus à l'intérieur hors poste de détente, dispositions complémentaires au-delà de 400 mbar (GZ 5 § 4) ; coupure automatique au-delà de 400 mbar quand la canalisation chemine dans le bâtiment avant les locaux d'utilisation, sauf bouteilles (GZ 5.4.2) ; polyéthylène seulement enterré hors des bâtiments, remontée protégée de 2 m au plus en façade (GZ 7.1.3.1) ; cuivre limité à 28 mm de diamètre extérieur au-delà de 400 mbar (GZ 7.1.3.4) ; diamètre intérieur au plus de 108, 70 ou 37 mm selon la pression pour une canalisation intérieure avant les locaux d'utilisation, sauf alimentation exclusive d'un local de production d'énergie de plus de 70 kW (GZ 7.2.1). Ce dernier contrôle est un point d'attention : l'outil ne sait pas si le tronçon est avant ou dans le local d'utilisation.
- Effet de la hauteur (NF EN 1775, § 4.5.4, formule de la note : 0,123 mbar/m × (1 - d) × dénivelé) : non compté dans les pertes, comme dans la méthode du § A.4, mais contrôlé à part entre l'origine de la zone et chaque appareil, avec l'altitude des niveaux du synoptique (3 m au-dessus du niveau inférieur si elle manque) et la densité du NF DTU 61.1 P1, § 3.2, prise au plus défavorable (gaz H de 0,55 à 0,69, gaz L de 0,61 à 0,68, propane 1,54, butane 2,07, airs propanés 1,14 et 1,30, air butané 1,20). Un appareil passe en point d'attention quand la hauteur lui ferait dépasser la perte admise. Le gaz naturel gagne de la pression en montant et en perd en descendant ; les GPL l'inverse.
- Vitesse : la NF EN 1775 (§ 4.5.2) ne la chiffre pas ; le repère de 20 m/s de la figure A.24 reste signalé.

## Reprise de la Calculette Eau froide

- Synoptique de saisie (même composant, tracé à angle droit de nœud à nœud, couleurs par paramètre), avec des nœuds propres au gaz : compteur, poste de détente (qui change le régime de pression en aval), robinet de coupure, appareils en vignettes (chaudière, cuisinière, table de cuisson, chauffe-eau, chauffe-bains, générateur d'air chaud, appareils de cuisine professionnelle).
- Note de calcul à la charte B27, chaque valeur avec sa source (texte, édition, paragraphe) ; enregistrement en fichier et dans le navigateur ; tests Node et stress test.
- Pilotage par une IA selon la convention `b27-outil 1` (`docs/pilotage-ia.md` de la Calculette Eau froide) : outils préfixés `gaz_` (`gaz_catalogue`, `gaz_exemple`, `gaz_calculer`, `gaz_lire`, `gaz_charger`, `gaz_restaurer`, `gaz_note`), `window.B27`, WebMCP, `llms.txt`, `b27-outil.json`, serveur MCP local.
- Interface à la charte commune des outils B27.

## Décisions du 2026-11-29

1. Une seule calculette et une tuile du Hub : réseau en aval du compteur ou du poste de détente ; branchement et conduite montante mis de côté.
2. Calcul par les formules de Reynouard du § A.6, pas par lecture des abaques.
3. Hors habitation : même méthode, avec la mention "hors domaine" ; textes GZ, PE, NF EN 1775 et guide IG ERP lus le 2026-11-29, contrôles ajoutés le 2026-11-30.
4. GPL dès la version 1.
5. Simultanéité hors logement : une case "fonctionne en même temps" par appareil, cochée par défaut.
6. Matériaux : acier, cuivre, PE enterré (tableau A.2) ; d'autres tubes (multicouche, inox onduleux) seulement après lecture de leurs avis techniques.
7. Écart avec l'abaque de la figure A.16 aux calibres 15 et 20 : formule seule, sans variante par l'abaque ; l'écart est signalé dans les hypothèses de la note.

## Question encore ouverte

- Une affaire gaz déjà calculée (chaufferie ou logements) pour recaler l'outil ?
