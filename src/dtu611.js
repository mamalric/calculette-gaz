/* Calculette Gaz : moteur de calcul du NF DTU 61.1 P7 (décembre 2008), annexe A (normative).
   Aucune dépendance, aucun accès au DOM : le même fichier sert à la page (script classique)
   et aux tests (Node, via module.exports).
   Valeurs relevées dans la bibliothèque (NF-DTU-61.1-P7_2008_ROY-1, NF-DTU-61.1-P1_2006_AKX-1,
   Arrete-gaz-habitation_2018_AJYV-5), tableaux lus page par page le 2026-11-29 : la source est
   rappelée sur chacun. Hors habitation, contrôles tirés du règlement ERP (chapitre GZ,
   Arrete-ERP-securite-incendie-GZ-gaz_1980_EYY-2 ; articles PE 2 et PE 10,
   Arrete-ERP-securite-incendie-PE-5e-categorie_1980_EZP-18), du guide CNPG IG ERP
   (Guide-CNPG-IG-ERP-installations-gaz-ERP_2026_CNPG-IGERP-1) et de la NF EN 1775 (NF-EN-1775_2007_JVO-2). Méthode retenue parmi les trois admises par le DTU : les formules du § A.6
   (décision de Marius du 2026-11-29), pas la lecture des abaques. */
(function (racine) {
  "use strict";

  const SOURCE = "NF DTU 61.1 P7 (décembre 2008), annexe A";
  const P_ATM = 1;            // bar : pression absolue = pression effective + 1 (§ A.6.1 et sa note)
  const BP_MAX = 50;          // mbar : basse pression au plus 50 mbar (NF DTU 61.1 P1, § 3.72.1.1)
  const QD_MAX = 150;         // domaine de validité des formules de Reynouard simplifiées : Q/D < 150 (§ A.6.1)
  const V_REPERE = 20;        // m/s : zones signalées en pointillé sur la figure A.24 (information seulement)
  // Masse volumique de l'air aux conditions normales, valeur physique hors DTU : elle sert seulement
  // à passer du PCS massique des GPL (kWh/kg) à un PCS volumique (kWh/m³(n)).
  const RHO_AIR = 1.293;
  // Effet de la hauteur : dp = K (1 - d) dH, K = 0,123 mbar/m, d densité du gaz par rapport à l'air,
  // dH en m, négatif vers le bas (NF EN 1775, octobre 2007, § 4.5.4, note).
  const K_HAUTEUR = 0.123;
  const H_NIVEAU = 3;         // m : un niveau sans altitude saisie est 3 m au-dessus du niveau inférieur (choix de l'outil)

  /* Gaz. Tableau A.1 : pression normale d'alimentation des appareils et plage de fonctionnement
     sûr, en mbar. Tableau A.19 : densité fictive s. PCS : NF DTU 61.1 P1 (août 2006), § 3.2
     (gaz H proche de 11,5 kWh/m³(n), gaz L proche de 10,3 ; propane 13,8 kWh/kg et densité 1,54 ;
     butane 13,7 kWh/kg et densité 2,07) ; les airs propanés et butané portent leur PCS dans leur nom.
     d : densité par rapport à l'air, mini et maxi (P1, § 3.2 : gaz H 0,55 à 0,69, gaz L 0,61 à 0,68,
     propane 1,54, butane 2,07, air propané 7,5 : 1,14, air propané 15,7 : 1,30, air butané 7,3 : 1,20),
     pour l'effet de la hauteur seulement.
     pOrigine : pression proposée à l'origine du réseau, 21 mbar en gaz H (pression des abaques et
     de l'exemple de la figure A.19), 25 mbar en gaz L (P1, § 3.72.1.1, note 1), 37 mbar en propane
     (tableau A.1), 28 mbar en butane (P1, § 3.72.2.1), 8 mbar pour les airs propanés ou butané. */
  const GAZ = {
    H:       { nom: "Gaz naturel H (G20)", s: 0.54, pcs: 11.5, pNormale: 20, pMin: 17, pMax: 25, pOrigine: 21, d: [0.55, 0.69] },
    L:       { nom: "Gaz naturel L (G25)", s: 0.59, pcs: 10.3, pNormale: 25, pMin: 20, pMax: 30, pOrigine: 25, d: [0.61, 0.68] },
    propane: { nom: "Propane commercial (G31)", s: 1.09, pcsMasse: 13.8, densite: 1.54, pNormale: 37, pMin: 25, pMax: 45, pOrigine: 37, gpl: true, d: [1.54, 1.54] },
    butane:  { nom: "Butane commercial (G30)", s: 1.34, pcsMasse: 13.7, densite: 2.07, pNormale: 29, pMin: 20, pMax: 35, pOrigine: 28, gpl: true, d: [2.07, 2.07] },
    AP75:    { nom: "Air propané 7,5 kWh/m³(n)", s: 1.01, pcs: 7.5, pNormale: 8, pMin: 6, pMax: 15, pOrigine: 8, air: true, d: [1.14, 1.14] },
    AP157:   { nom: "Air propané 15,7 kWh/m³(n)", s: 1.07, pcs: 15.7, pNormale: 8, pMin: 6, pMax: 15, pOrigine: 8, air: true, d: [1.30, 1.30] },
    AB73:    { nom: "Air butané 7,3 kWh/m³(n)", s: 1.05, pcs: 7.3, pNormale: 8, pMin: 6, pMax: 15, pOrigine: 8, air: true, d: [1.20, 1.20] }
  };
  function pcsGaz(g) { return g.pcs || g.pcsMasse * g.densite * RHO_AIR; }

  /* Appareils : débits calorifiques nominaux forfaitaires (PCS, en kW) du tableau A.9, qui ne
     servent jamais à régler un appareil. "chauffage" : 1,3 kW par kW de puissance nominale.
     "fabricant" : débit calorifique (PCS) donné par le fabricant, pour les chaufferies et le reste. */
  const APPAREILS = [
    { id: "cuisson",          nom: "Cuisson",                                 debit: 9 },
    { id: "chauffe_eau",      nom: "Chauffe-eau 8,72 kW",                     debit: 12 },
    { id: "chauffe_bains_17", nom: "Chauffe-bains 17 kW",                     debit: 23 },
    { id: "chauffe_bains_23", nom: "Chauffe-bains 23 kW",                     debit: 30 },
    { id: "chauffe_bains_28", nom: "Chauffe-bains 28 kW",                     debit: 37 },
    { id: "accu_normal",      nom: "Accumulateur, chauffe normale",           debit: 2 },
    { id: "accu_rapide",      nom: "Accumulateur, chauffe rapide",            debit: 6 },
    { id: "chauffage",        nom: "Chauffage (selon la puissance nominale)", facteur: 1.3 },
    { id: "fabricant",        nom: "Débit calorifique du fabricant (PCS)" }
  ];
  const APP = Object.fromEntries(APPAREILS.map(a => [a.id, a]));

  /* Débit calorifique d'un appareil, en kW (PCS). */
  function debitAppareil(n) {
    const a = APP[n.categorie];
    if (!a) return NaN;
    if (a.debit != null) return a.debit;
    if (a.facteur != null) return a.facteur * (Number(n.puissance) || 0);
    return Number(n.debit) || 0;
  }

  /* Tableau A.8 : un appareil, son débit ; deux, la somme ; plus de deux, la somme des deux plus
     puissants et de la moitié de la somme des autres. */
  function debitA8(debits) {
    const d = debits.filter(x => x > 0).sort((a, b) => b - a);
    const somme = d.reduce((s, x) => s + x, 0);
    if (d.length <= 2) return somme;
    return d[0] + d[1] + 0.5 * (somme - d[0] - d[1]);
  }

  /* Tubes du tableau A.2 : [calibre, diamètre extérieur, épaisseur] en mm. Diamètre intérieur =
     extérieur - 2 épaisseurs : c'est lui qui entre dans les formules (§ A.6.1, "D diamètre intérieur").
     Cuivre : colonne R290 ; les tubes de 70 et 85 (réservés aux réparations à l'identique, renvoi 5)
     et de 100 x 2 (NF A 51-124, annulée, renvoi 2) sont écartés. Le calibre 15 existe en 16 et en 18.
     Acier NF EN 10255 série moyenne : au calibre 125, épaisseur 5, valeur de la NF EN 10255 (renvoi 6).
     PE : NF EN 1555-2, enterré seulement (arrêté du 23 février 2018 modifié, art. 10.1.2). */
  const MATERIAUX = {
    cuivre: { nom: "Cuivre NF EN 1057", tubes: [
      [6, 8, 1], [8, 10, 1], [10, 12, 1], [12, 14, 1], [15, 16, 1], [15, 18, 1], [20, 22, 1], [25, 28, 1],
      [32, 35, 1], [40, 42, 1.2], [50, 54, 1.2], [65, 76.1, 2], [80, 88.9, 2], [100, 108, 2.5]] },
    acier: { nom: "Acier NF EN 10255 série moyenne", tubes: [
      [8, 13.5, 2.3], [12, 17.2, 2.3], [15, 21.3, 2.6], [20, 26.9, 2.6], [25, 33.7, 3.2], [32, 42.4, 3.2],
      [40, 48.3, 3.2], [50, 60.3, 3.6], [65, 76.1, 3.6], [80, 88.9, 4], [100, 114.3, 4.5], [125, 139.7, 5],
      [150, 165.1, 5]] },
    acier_mince: { nom: "Acier NF EN 10216-1 ou NF EN 10217-1", tubes: [
      [8, 13.5, 1.8], [12, 17.2, 1.8], [15, 21.3, 2], [20, 26.9, 2], [25, 33.7, 2.3], [32, 42.4, 2.6],
      [40, 48.3, 2.6], [50, 60.3, 2.9], [65, 76.1, 2.9], [80, 88.9, 3.2], [100, 114.3, 3.6], [125, 139.7, 4],
      [150, 165.1, 4.5]] },
    pe: { nom: "Polyéthylène NF EN 1555-2", enterreSeulement: true, tubes: [
      [15, 20, 3], [20, 25, 3], [25, 32, 3], [32, 40, 3.7], [40, 50, 4.6], [50, 63, 5.8], [65, 75, 6.8],
      [80, 90, 8.2], [100, 110, 10], [125, 125, 11.4], [150, 160, 14.6]] }
  };
  function nombre(x) { return x.toLocaleString("fr-FR", { maximumFractionDigits: 2 }); }
  function catalogue(idMat) {
    const m = MATERIAUX[idMat];
    if (!m) return [];
    return m.tubes.map(([calibre, de, ep]) => ({
      id: `${de}x${ep}`, nom: `${nombre(de)} × ${nombre(ep)}`, calibre, de, ep, di: Math.round((de - 2 * ep) * 1000) / 1000
    })).sort((a, b) => a.di - b.di);
  }

  /* Tableau A.20 : longueurs équivalentes des accessoires, en m, pour les calibres 15 à 150.
     Élargissement profilé et prise de branchement directe valent le coude à 90° ; rétrécissement
     profilé vaut le té à 90° ; vanne à passage direct vaut le coude à 45° (mêmes lignes au tableau). */
  const A20_CALIBRES = [15, 20, 25, 32, 50, 65, 80, 100, 125, 150];
  const L_COUDE45 = [0.16, 0.22, 0.27, 0.35, 0.54, 0.70, 0.86, 1.08, 1.35, 1.62];
  const L_COUDE90 = [0.20, 0.27, 0.34, 0.43, 0.68, 0.88, 1.08, 1.35, 1.69, 2.03];
  const L_TE = [0.81, 1.08, 1.35, 1.73, 2.70, 3.51, 4.32, 5.40, 6.75, 8.10];
  const A20 = {
    coude45:         { nom: "Coude 45°", l: L_COUDE45 },
    coude90:         { nom: "Coude 90°", l: L_COUDE90 },
    coude180:        { nom: "Coude 180°", l: [0.30, 0.41, 0.51, 0.65, 1.01, 1.32, 1.62, 2.03, 2.53, 3.04] },
    te:              { nom: "Té à 90°", l: L_TE },
    elargissement:   { nom: "Élargissement profilé", l: L_COUDE90 },
    retrecissement:  { nom: "Rétrécissement profilé", l: L_TE },
    prise:           { nom: "Prise de branchement direct", l: L_COUDE90 },
    robinetClapet:   { nom: "Robinet à clapet", l: [4.05, 5.40, 6.75, 8.64, 13.50, 17.55, 21.60, 27.00, 33.75, 40.50], robinet: true },
    robinetPapillon: { nom: "Robinet papillon", l: [0.41, 0.54, 0.68, 0.86, 1.35, 1.76, 2.16, 2.70, 3.38, 4.05], robinet: true },
    vanne:           { nom: "Vanne à passage direct", l: L_COUDE45, robinet: true }
  };
  const COUDES = ["coude45", "coude90", "coude180"];

  /* Longueur équivalente d'un accessoire au calibre donné. Hors des calibres du tableau :
     interpolation linéaire entre deux colonnes (le calibre 40 manque) ; sous 15, valeur du 15 ;
     au-delà de 150, proportionnelle au calibre (les lignes du tableau le sont à peu près). */
  function longueurA20(acc, calibre) {
    const l = A20[acc].l, c = A20_CALIBRES;
    if (calibre <= c[0]) return { l: l[0], hors: calibre < c[0] ? "sous15" : null };
    if (calibre > c[c.length - 1]) return { l: l[l.length - 1] * calibre / c[c.length - 1], hors: "sur150" };
    for (let i = 1; i < c.length; i++) {
      if (calibre <= c[i]) {
        if (calibre === c[i]) return { l: l[i], hors: null };
        return { l: l[i - 1] + (l[i] - l[i - 1]) * (calibre - c[i - 1]) / (c[i] - c[i - 1]), hors: "interpole" };
      }
    }
    return { l: l[l.length - 1], hors: null };
  }

  /* Singularités d'un tronçon, en mètres de longueur équivalente, selon le mode retenu :
     "forfait" : pourcentage de la longueur réelle, 20 % par défaut (§ A.4.1.1, note ; § A.5.1.1 ; § A.6.2) ;
     "tableau" : accessoires comptés avec le tableau A.20 au calibre du tronçon (§ A.6.2) ;
     "gpl1m" : 1 m par coude ou robinet (§ A.4.1.2 et § A.4.2.2) ; les autres accessoires ne comptent pas. */
  function singularites(t, calibre, p, notes) {
    const L = Math.max(0, Number(t.longueur) || 0), acc = t.accessoires || {};
    if (p.singulieres === "tableau") {
      let s = 0;
      for (const [k, n] of Object.entries(acc)) {
        const nb = Math.max(0, Math.round(Number(n) || 0));
        if (!nb || !A20[k]) continue;
        const r = longueurA20(k, calibre);
        if (r.hors && notes) notes.add(r.hors);
        s += nb * r.l;
      }
      return s;
    }
    if (p.singulieres === "gpl1m") {
      let s = 0;
      for (const [k, n] of Object.entries(acc)) if (COUDES.includes(k) || (A20[k] && A20[k].robinet)) s += Math.max(0, Math.round(Number(n) || 0));
      return s;
    }
    return L * (p.forfait == null ? 20 : Number(p.forfait)) / 100;
  }

  /* Formules de Reynouard simplifiées (§ A.6.1), Q en m³(n)/h, D intérieur en mm, L en m.
     Basse pression : perte de charge en mbar. Moyenne pression : PA² - PB² en bar² (absolus). */
  function dpBP(s, L, Q, D) { return 2.32e4 * s * L * Math.pow(Q, 1.82) * Math.pow(D, -4.82); }
  function x2MP(s, L, Q, D) { return 48.6 * s * L * Math.pow(Q, 1.82) * Math.pow(D, -4.82); }
  function pAvalMP(pAmont, x) {
    const PA = pAmont / 1000 + P_ATM, r = PA * PA - x;
    return r <= 0 ? -Infinity : (Math.sqrt(r) - P_ATM) * 1000;
  }
  /* Vitesse moyenne, pour information : débit normal ramené à la pression absolue du tronçon. */
  function vitesse(Q, D, pMbar) {
    const s = Math.PI * Math.pow(D / 1000, 2) / 4;
    return Q / 3600 / (1 + pMbar / 1000 / P_ATM) / s;
  }

  /* Cas d'installation : valeurs proposées au départ, toutes modifiables.
     Perte de charge admise après compteur : tableau A.7. Chaufferies : 1 mbar sous 21 mbar
     (figure A.22, note 1), 5 mbar sous 300 mbar (figure A.24, note 1). GPL : 5 % de la pression
     nominale en basse pression (§ A.4.1.2), 100 mbar sous 500 mbar en moyenne pression (§ A.4.2.2). */
  const CAS = [
    { id: "logement_limite", nom: "Maison, compteur en limite de propriété", ref: "tableau A.7",
      parametres: { usage: "logement", batiment: "individuel", gaz: "H", pression: 21, dpAdm: 1, materiau: "cuivre", singulieres: "forfait", forfait: 20 } },
    { id: "logement_dans", nom: "Maison, compteur dans le logement", ref: "tableau A.7",
      parametres: { usage: "logement", batiment: "individuel", gaz: "H", pression: 21, dpAdm: 0.5, materiau: "cuivre", singulieres: "forfait", forfait: 20 } },
    { id: "collectif_gaine", nom: "Logement en immeuble collectif, compteur en gaine", ref: "tableau A.7",
      parametres: { usage: "logement", batiment: "collectif", gaz: "H", pression: 21, dpAdm: 0.5, materiau: "cuivre", singulieres: "forfait", forfait: 20 } },
    { id: "collectif_local", nom: "Logement en immeuble collectif, compteur en local technique", ref: "tableau A.7",
      parametres: { usage: "logement", batiment: "collectif", gaz: "H", pression: 21, dpAdm: 1, materiau: "cuivre", singulieres: "forfait", forfait: 20 } },
    { id: "collectif_coursive", nom: "Logement en immeuble collectif, compteur en coursive ou dans le logement", ref: "tableau A.7",
      parametres: { usage: "logement", batiment: "collectif", gaz: "H", pression: 21, dpAdm: 0.5, materiau: "cuivre", singulieres: "forfait", forfait: 20 } },
    { id: "chaufferie_bp", nom: "Chaufferie ou mini-chaufferie, basse pression 21 mbar", ref: "§ A.5.1, figure A.22",
      parametres: { usage: "chaufferie", batiment: "collectif", gaz: "H", pression: 21, dpAdm: 1, materiau: "acier", singulieres: "forfait", forfait: 20 } },
    { id: "chaufferie_300", nom: "Chaufferie ou mini-chaufferie, moyenne pression 300 mbar", ref: "§ A.5.2, figure A.24",
      parametres: { usage: "chaufferie", batiment: "collectif", gaz: "H", pression: 300, dpAdm: 5, materiau: "acier", singulieres: "forfait", forfait: 20 } },
    { id: "gpl_propane_bp", nom: "Propane, basse pression 37 mbar", ref: "§ A.4.1.2",
      parametres: { usage: "logement", batiment: "individuel", gaz: "propane", pression: 37, dpAdm: 1.85, materiau: "cuivre", singulieres: "gpl1m" } },
    { id: "gpl_butane_bp", nom: "Butane, basse pression 28 mbar", ref: "§ A.4.1.2",
      parametres: { usage: "logement", batiment: "individuel", gaz: "butane", pression: 28, dpAdm: 1.4, materiau: "cuivre", singulieres: "gpl1m" } },
    { id: "gpl_mp", nom: "Propane, moyenne pression 500 mbar", ref: "§ A.4.2.2",
      parametres: { usage: "logement", batiment: "individuel", gaz: "propane", pression: 500, dpAdm: 100, materiau: "cuivre", singulieres: "gpl1m" } },
    { id: "erp", nom: "Établissement recevant du public (hors domaine du DTU)", ref: "tableau A.7 et § A.6, par extension",
      parametres: { usage: "tertiaire", batiment: "erp", gaz: "H", pression: 21, dpAdm: 1, materiau: "acier", singulieres: "forfait", forfait: 20 } },
    { id: "tertiaire", nom: "Autre bâtiment non résidentiel (hors domaine du DTU)", ref: "tableau A.7 et § A.6, par extension",
      parametres: { usage: "tertiaire", batiment: "autre", gaz: "H", pression: 21, dpAdm: 1, materiau: "acier", singulieres: "forfait", forfait: 20 } }
  ];
  const CAS_ID = Object.fromEntries(CAS.map(c => [c.id, c]));

  /* Bâtiments, pour le domaine et les contrôles réglementaires.
     habitation : domaine du NF DTU 61.1 (P7, § 1) et de l'arrêté du 23 février 2018 modifié.
     erp_petit : ERP de l'article PE 2 § 3 du règlement ERP (5e catégorie sans locaux à sommeil, ou
       local professionnel d'un bâtiment d'habitation ou d'un immeuble de bureaux, au plus 19 personnes
       du public) : titres I à VII de l'arrêté de 2018, l'établissement étant assimilé à un logement,
       et 2,16 bar au plus à l'intérieur s'il est alimenté directement depuis l'extérieur (PE 10 B § 1 a).
     erp : autres ERP, 5e catégorie comprise (PE 10 B § 2) : articles GZ 1 à GZ 12 et guide CNPG IG ERP,
       édition 1 de janvier 2026, guide approuvé au titre de GZ 3.
     autre : bâtiment non résidentiel hors ERP ; sa réglementation propre n'est pas contrôlée. */
  const BATIMENTS = {
    individuel: { nom: "Habitation individuelle", habitation: true },
    collectif:  { nom: "Habitation collective", habitation: true },
    erp_petit:  { nom: "Petit ERP de 5e catégorie (PE 2 § 3)" },
    erp:        { nom: "Établissement recevant du public" },
    autre:      { nom: "Autre bâtiment non résidentiel" }
  };
  const PARAMETRES_DEFAUT = { cas: "logement_limite", usage: "logement", batiment: "individuel", gaz: "H", pcs: null,
    pression: null, dpAdm: 1, materiau: "cuivre", singulieres: "forfait", forfait: 20, propaneRaccordable: false };

  /* ------------------------------------------------------------------
     Réseau : { parametres, noeuds: [...], troncons: [...] }.
     noeud : { id, nom, type: "source" | "noeud" | "detente" | "appareil" }
       source : compteur, poste de livraison ou citerne ; pression (mbar), dpAdm (mbar), qnPoste
                (m³/h, débit nominal du poste, pour la capacité tampon), lNourrice (m)
       detente : poste de détente ; pression aval (mbar) et dpAdm (mbar) de la zone aval
       appareil : categorie (APPAREILS), puissance (kW, chauffage), debit (kW PCS, fabricant),
                  nombre (appareils identiques), simultane (hors logement : fonctionne en même temps)
     troncon : { id, de, vers, longueur (m), materiau?, pose: "interieur" | "exterieur" | "enterre",
                 accessoires: { coude90: 2, te: 1, ... }, tube? (tube imposé, id "22x1") }
     parametres : { cas, usage: "logement" | "chaufferie" | "tertiaire", batiment: "individuel" |
                    "collectif" | "erp_petit" | "erp" | "autre", gaz, pcs?, pression, dpAdm, materiau,
                    singulieres: "forfait" | "tableau" | "gpl1m", forfait (%), propaneRaccordable,
                    etages: [{ nom, altitude (m) }] }
     noeud.etage : indice dans parametres.etages, pour l'effet de la hauteur (NF EN 1775, § 4.5.4).
     ------------------------------------------------------------------ */

  function arbre(reseau) {
    const noeuds = reseau.noeuds || [], troncons = reseau.troncons || [];
    const parId = Object.fromEntries(noeuds.map(n => [n.id, n]));
    const fils = {}, tronconVers = {}, erreurs = [];
    for (const n of noeuds) fils[n.id] = [];
    for (const t of troncons) {
      if (!parId[t.de] || !parId[t.vers]) { erreurs.push(`Tronçon ${t.id} : extrémité manquante.`); continue; }
      if (parId[t.vers].type === "source") { erreurs.push(`Tronçon ${t.id} : il arrive sur un point d'alimentation.`); continue; }
      if (tronconVers[t.vers]) { erreurs.push(`${parId[t.vers].nom || t.vers} est alimenté deux fois : le réseau doit être ramifié.`); continue; }
      tronconVers[t.vers] = t;
      fils[t.de].push(t);
    }
    const sources = noeuds.filter(n => n.type === "source");
    const atteints = new Set(), ordre = [], racine = {};
    for (const s of sources) {
      const pile = [s.id];
      while (pile.length) {
        const id = pile.pop();
        if (atteints.has(id)) { erreurs.push("Le réseau contient une boucle."); continue; }
        atteints.add(id); ordre.push(id); racine[id] = s.id;
        for (const t of fils[id]) pile.push(t.vers);
      }
    }
    if (!sources.length) erreurs.push("Il manque le point d'alimentation (compteur, poste ou citerne).");
    for (const n of noeuds) {
      if (!atteints.has(n.id) && n.type !== "source") erreurs.push(`${n.nom || n.id} n'est pas relié au point d'alimentation.`);
      if (n.type === "appareil" && fils[n.id].length) erreurs.push(`${n.nom || n.id} : un appareil termine sa branche, rien ne part de lui.`);
    }
    return { parId, fils, tronconVers, sources, ordre, racine, erreurs };
  }

  /* Altitudes des niveaux, en m, du bas vers le haut : celle saisie, sinon 3 m au-dessus du niveau
     inférieur (0 au premier niveau). saisie[i] dit si l'altitude du niveau i a été donnée. */
  function altitudesNiveaux(etages) {
    const alt = [], saisie = [];
    (Array.isArray(etages) ? etages : []).forEach((e, i) => {
      const ok = !!e && e.altitude != null && e.altitude !== "" && isFinite(Number(e.altitude));
      saisie.push(ok);
      alt.push(ok ? Number(e.altitude) : i ? alt[i - 1] + H_NIVEAU : 0);
    });
    return { alt, saisie };
  }

  function calculer(reseau) {
    const cas = CAS_ID[(reseau.parametres || {}).cas];
    const p = Object.assign({}, PARAMETRES_DEFAUT, cas ? cas.parametres : {}, reseau.parametres || {});
    const res = { parametres: p, troncons: {}, noeuds: {}, zones: {}, sources: {}, alertes: [], hypotheses: [], erreurs: [] };
    const alerte = (niveau, texte, cible) => res.alertes.push({ niveau, texte, cible: cible || null });
    const hyp = new Set();
    const g = GAZ[p.gaz];
    if (!g) { res.erreurs.push(`Gaz inconnu : ${p.gaz}. Valeurs admises : ${Object.keys(GAZ).join(", ")}.`); return res; }
    const pcs = Number(p.pcs) > 0 ? Number(p.pcs) : pcsGaz(g);
    res.gaz = { id: p.gaz, nom: g.nom, s: g.s, pcs, pMin: g.pMin, pMax: g.pMax, pNormale: g.pNormale };
    if (!MATERIAUX[p.materiau]) { res.erreurs.push(`Matériau inconnu : ${p.materiau}. Valeurs admises : ${Object.keys(MATERIAUX).join(", ")}.`); return res; }
    const bat = BATIMENTS[p.batiment];
    if (!bat) { res.erreurs.push(`Bâtiment inconnu : ${p.batiment}. Valeurs admises : ${Object.keys(BATIMENTS).join(", ")}.`); return res; }
    const horsDomaine = !bat.habitation || p.usage === "tertiaire";
    res.batiment = { id: p.batiment, nom: bat.nom, habitation: !!bat.habitation };
    res.horsDomaine = horsDomaine;

    const a = arbre(reseau);
    res.erreurs.push(...a.erreurs);
    if (!a.sources.length) return res;
    const N = a.parId;
    // Altitude d'un noeud : celle de son niveau (altitudesNiveaux).
    const niv = altitudesNiveaux(p.etages);
    let altDefaut = false;
    function altitude(id) {
      const i = Math.max(0, Math.round(Number(N[id].etage) || 0));
      if (i >= niv.alt.length) { if (i > 0) altDefaut = true; return (niv.alt.length ? niv.alt[niv.alt.length - 1] : 0) + (i - Math.max(0, niv.alt.length - 1)) * H_NIVEAU; }
      if (!niv.saisie[i] && i > 0) altDefaut = true;
      return niv.alt[i];
    }

    // Appareils : débit unitaire, contrôle de la catégorie.
    const appareils = {};
    for (const id of a.ordre) {
      const n = N[id];
      if (n.type !== "appareil") continue;
      const d = debitAppareil(n);
      if (!APP[n.categorie]) res.erreurs.push(`${n.nom || id} : catégorie d'appareil inconnue (${n.categorie}). Valeurs admises : ${APPAREILS.map(x => x.id).join(", ")}.`);
      else if (!(d > 0)) res.erreurs.push(`${n.nom || id} : débit calorifique nul ou absent.`);
      const k = Math.max(1, Math.round(Number(n.nombre) || 1));
      appareils[id] = { id, nom: n.nom || id, debit: d > 0 ? d : 0, nombre: k, simultane: n.simultane !== false, categorie: n.categorie };
    }

    // Appareils en aval de chaque noeud (toutes zones confondues), des feuilles vers les sources.
    const aval = {};
    for (let i = a.ordre.length - 1; i >= 0; i--) {
      const id = a.ordre[i];
      aval[id] = appareils[id] ? [appareils[id]] : [];
      for (const t of a.fils[id]) aval[id] = aval[id].concat(aval[t.vers]);
    }
    const logement = p.usage === "logement";
    function debitTroncon(liste) {
      if (logement) {
        const debits = [];
        for (const ap of liste) for (let i = 0; i < ap.nombre; i++) debits.push(ap.debit);
        return debitA8(debits);
      }
      // Chaufferie et hors domaine : somme des appareils susceptibles de fonctionner en même temps
      // (§ A.5.1.2, § A.5.2.2), au moins l'appareil le plus puissant du tronçon.
      let somme = 0, max = 0;
      for (const ap of liste) { if (ap.simultane) somme += ap.debit * ap.nombre; max = Math.max(max, ap.debit); }
      if (somme < max) hyp.add("plusGros");
      return Math.max(somme, max);
    }

    // Zones de pression : une par point d'alimentation et une par poste de détente.
    const zoneAval = {};
    for (const id of a.ordre) {
      const n = N[id], t = a.tronconVers[id];
      if (n.type === "source" || n.type === "detente") {
        const defaut = n.type === "source" ? (p.pression != null ? Number(p.pression) : g.pOrigine) : g.pOrigine;
        if (n.type === "detente" && (n.pression == null || n.pression === "")) hyp.add("detentePression");
        if (n.type === "detente" && (n.dpAdm == null || n.dpAdm === "")) hyp.add("detenteDp");
        const p0 = n.pression != null && n.pression !== "" ? Number(n.pression) : defaut;
        const dpAdm = n.dpAdm != null && n.dpAdm !== "" ? Number(n.dpAdm) : (n.type === "source" ? Number(p.dpAdm) : 1);
        res.zones[id] = { id, origine: id, nom: n.nom || id, p0, dpAdm, regime: p0 <= BP_MAX ? "BP" : "MP", amont: t ? zoneAval[t.de] : null };
        zoneAval[id] = id;
        if (!(dpAdm > 0)) res.erreurs.push(`${n.nom || id} : perte de charge admise nulle ou absente.`);
        if (res.zones[id].regime === "MP" && dpAdm / 1000 >= p0 / 1000 + P_ATM) res.erreurs.push(`${n.nom || id} : perte de charge admise supérieure à la pression absolue.`);
      } else if (t) zoneAval[id] = zoneAval[t.de];
    }

    // Tronçons à calculer, dans l'ordre depuis les sources.
    const liste = [];
    for (const id of a.ordre) {
      const t = a.tronconVers[id];
      if (!t) continue;
      const zone = res.zones[zoneAval[t.de]];
      const qkW = debitTroncon(aval[t.vers]);
      const mat = t.materiau || p.materiau;
      if (!MATERIAUX[mat]) { res.erreurs.push(`Tronçon ${t.id} : matériau inconnu (${mat}).`); continue; }
      const x = { t, zone, qkW, Q: qkW / pcs, mat, cat: catalogue(mat), L: Math.max(0, Number(t.longueur) || 0), force: null };
      if (t.tube) {
        const cle = String(t.tube).replace(/\s/g, "").replace(/,/g, ".").replace("×", "x");
        x.force = x.cat.find(k => k.id === cle) || null;
        if (!x.force) res.erreurs.push(`Tronçon ${t.id} : tube imposé ${t.tube} absent du tableau A.2 pour ${MATERIAUX[mat].nom}. Tubes admis : ${x.cat.map(k => k.nom).join(", ")}.`);
      }
      liste.push(x);
    }
    if (res.erreurs.length) return res;
    const parT = Object.fromEntries(liste.map(x => [x.t.id, x]));

    // Critère de dimensionnement d'un tronçon : la perte admise de sa zone tient sur la longueur
    // équivalente du chemin le plus long qu'il dessert (§ A.4.1.1.1), avec son propre débit.
    function tient(zone, Q, lChemin, D) {
      if (zone.regime === "BP") return dpBP(g.s, lChemin, Q, D) <= zone.dpAdm + 1e-9;
      const PA = zone.p0 / 1000 + P_ATM, PB = PA - zone.dpAdm / 1000;
      return x2MP(g.s, lChemin, Q, D) <= PA * PA - PB * PB + 1e-12;
    }

    // Longueurs équivalentes : point fixe, les calibres ne faisant que croître (le mode "tableau"
    // dépend du calibre ; les autres modes convergent en un tour).
    const notesA20 = new Set();
    const choix = {}, leq = {};
    for (const x of liste) leq[x.t.id] = x.L + singularites(x.t, x.cat.length ? x.cat[0].calibre : 15, p, null);
    for (let iter = 0; iter < 12; iter++) {
      // Cumul depuis l'origine de la zone, et plus long prolongement en aval dans la zone.
      const cum = {}, prolong = {};
      for (const id of a.ordre) {
        const t = a.tronconVers[id];
        cum[id] = 0;
        if (t && parT[t.id]) {
          const depart = N[t.de].type === "source" || N[t.de].type === "detente" ? 0 : cum[t.de];
          cum[id] = depart + leq[t.id];
        }
      }
      for (let i = a.ordre.length - 1; i >= 0; i--) {
        const id = a.ordre[i];
        prolong[id] = 0;
        if (N[id].type === "detente" || N[id].type === "appareil") continue;
        for (const t of a.fils[id]) {
          const x = parT[t.id];
          if (!x || !(x.qkW > 0)) continue;
          prolong[id] = Math.max(prolong[id], leq[t.id] + prolong[t.vers]);
        }
      }
      let change = false;
      for (const x of liste) {
        const t = x.t;
        if (!(x.qkW > 0)) continue;
        const depart = N[t.de].type === "source" || N[t.de].type === "detente" ? 0 : cum[t.de];
        let c = null;
        if (x.force) c = x.force;
        else {
          const prec = choix[t.id] ? choix[t.id].di : 0;
          for (const k of x.cat) {
            if (k.di < prec - 1e-9) continue;
            const lC = depart + x.L + singularites(t, k.calibre, p, null) + prolong[t.vers];
            if (tient(x.zone, x.Q, lC, k.di)) { c = k; break; }
          }
        }
        if ((c && c.id) !== (choix[t.id] && choix[t.id].id)) change = true;
        choix[t.id] = c;
        const calibre = c ? c.calibre : x.cat[x.cat.length - 1].calibre;
        leq[t.id] = x.L + singularites(t, calibre, p, null);
        x.lChemin = depart + leq[t.id] + prolong[t.vers];
      }
      if (!change && iter > 0) break;
    }
    for (const x of liste) if (choix[x.t.id]) singularites(x.t, choix[x.t.id].calibre, p, notesA20);

    // Pertes de charge et pressions, des sources vers les feuilles.
    for (const id of a.ordre) {
      const n = N[id], t = a.tronconVers[id];
      if (!t) { res.noeuds[id] = { p: res.zones[id].p0, zone: id }; continue; }
      const x = parT[t.id], zone = x.zone, c = choix[t.id];
      const pAmont = N[t.de].type === "detente" ? res.zones[t.de].p0 : res.noeuds[t.de].p;
      const r = { id: t.id, de: t.de, vers: t.vers, zone: zone.id, regime: zone.regime, materiau: x.mat,
        q_kW: x.qkW, q_m3h: x.Q, longueur: x.L, leq: leq[t.id], sing: leq[t.id] - x.L, lChemin: x.lChemin, pAmont,
        pose: t.pose || "interieur", impose: !!t.tube };
      if (g.gpl) r.q_kgh = x.qkW / g.pcsMasse;
      if (!(x.qkW > 0)) { r.vide = true; r.pAval = pAmont; res.troncons[t.id] = r; res.noeuds[id] = { p: pAmont, zone: zone.id }; continue; }
      if (!c) {
        alerte("haute", `Tronçon ${t.id} : aucun tube ${MATERIAUX[x.mat].nom} du tableau A.2 ne tient la perte de charge admise (${fmt(x.qkW, 1)} kW sur ${fmt(x.lChemin, 1)} m) : changer de matériau, de pression ou de tracé.`, t.id);
        r.sansTube = true; r.pAval = pAmont; res.troncons[t.id] = r; res.noeuds[id] = { p: pAmont, zone: zone.id }; continue;
      }
      Object.assign(r, { tube: c.nom, tubeId: c.id, calibre: c.calibre, de: c.de, ep: c.ep, di: c.di });
      if (zone.regime === "BP") { r.dp = dpBP(g.s, r.leq, x.Q, c.di); r.pAval = pAmont - r.dp; }
      else { r.x2 = x2MP(g.s, r.leq, x.Q, c.di); r.pAval = pAvalMP(pAmont, r.x2); r.dp = pAmont - r.pAval; }
      r.v = vitesse(x.Q, c.di, pAmont);
      r.qd = x.Q / c.di;
      r.volume_l = Math.PI * Math.pow(c.di / 1000, 2) / 4 * x.L * 1000;
      if (r.qd >= QD_MAX) alerte("moyenne", `Tronçon ${t.id} : Q/D = ${fmt(r.qd, 0)}, hors du domaine de validité des formules de Reynouard simplifiées (Q/D < 150, § A.6.1).`, t.id);
      if (r.v > V_REPERE) alerte("info", `Tronçon ${t.id} : vitesse ${fmt(r.v, 1)} m/s, au-delà des 20 m/s que la figure A.24 signale en pointillé.`, t.id);
      if (MATERIAUX[x.mat].enterreSeulement && r.pose !== "enterre") {
        const ou = r.pose === "exterieur" ? "en aérien" : "à l'intérieur d'un bâtiment";
        if (p.batiment === "erp")
          alerte("haute", `Tronçon ${t.id} : tube polyéthylène ${ou}, exclu : en ERP, le polyéthylène sert seulement aux canalisations enterrées extérieures aux bâtiments, une remontée protégée d'au plus 2 m le long d'une façade étant admise (guide CNPG IG ERP, GZ 7.1.3.1).`, t.id);
        else if (p.batiment === "autre")
          alerte("haute", `Tronçon ${t.id} : tube polyéthylène ${ou} ; il n'est admis qu'enterré en habitation (arrêté du 23 février 2018 modifié, art. 10.1.2) comme en ERP (guide CNPG IG ERP, GZ 7.1.3.1) : à justifier pour ce bâtiment.`, t.id);
        else
          alerte("haute", `Tronçon ${t.id} : tube polyéthylène ${ou}, interdit (arrêté du 23 février 2018 modifié, art. 10.1.2 ; seule la remontée en façade protégée est admise).`, t.id);
      }
      if (p.batiment === "erp" && x.mat === "cuivre" && zone.p0 > 400 && c.de > 28)
        alerte("haute", `Tronçon ${t.id} : cuivre ${c.nom} sous ${fmt(zone.p0, 0)} mbar ; au-delà de 400 mbar, le guide CNPG IG ERP limite le cuivre à 28 mm de diamètre extérieur (GZ 7.1.3.4) : passer en acier.`, t.id);
      if (p.batiment === "erp" && r.pose === "interieur") {
        const lim = zone.p0 <= 100 ? 108 : zone.p0 <= 400 ? 70 : 37;
        if (c.di > lim) alerte("moyenne", `Tronçon ${t.id} : ${fmt(c.di, 1)} mm de diamètre intérieur, posé à l'intérieur. En amont des locaux d'utilisation, le guide CNPG IG ERP place hors des bâtiments recevant du public toute canalisation de plus de ${lim} mm de diamètre intérieur ${zone.p0 <= 100 ? "jusqu'à 100 mbar" : zone.p0 <= 400 ? "jusqu'à 400 mbar" : "au-delà de 400 mbar"} (GZ 7.2.1), sauf celle qui alimente seulement un local de production d'énergie de plus de 70 kW (GZ 7.3.2).`, t.id);
      }
      res.troncons[t.id] = r;
      res.noeuds[id] = { p: r.pAval, zone: zone.id };
    }

    // Contrôles aux extrémités : appareils et entrées des postes de détente.
    const hauteurs = [];
    for (const id of a.ordre) {
      const n = N[id], t = a.tronconVers[id];
      if (!t || (n.type !== "appareil" && n.type !== "detente")) continue;
      const zone = res.zones[zoneAval[t.de]], pIn = res.noeuds[id].p;
      const perte = zone.p0 - pIn;
      res.noeuds[id].perte = perte;
      const nom = n.nom || id;
      if (perte > zone.dpAdm + 1e-6)
        alerte("haute", `${nom} : ${fmt(perte, 2)} mbar de pertes depuis ${zone.nom}, au-delà des ${fmt(zone.dpAdm, 2)} mbar admis.`, id);
      if (n.type === "appareil") {
        const dH = altitude(id) - altitude(zone.id);
        if (Math.abs(dH) > 1e-9) {
          // Au plus défavorable sur la plage de densité du gaz.
          const dpH = Math.min(K_HAUTEUR * (1 - g.d[0]) * dH, K_HAUTEUR * (1 - g.d[1]) * dH);
          res.noeuds[id].hauteur = { dH, dp: dpH };
          hauteurs.push({ id, nom, dH, dp: dpH });
          if (dpH < 0 && perte <= zone.dpAdm + 1e-6 && perte - dpH > zone.dpAdm + 1e-6)
            alerte("moyenne", `${nom} : ${fmt(Math.abs(dH), 1)} m ${dH > 0 ? "au-dessus" : "au-dessous"} de ${zone.nom}, la pression y baisse de ${fmt(-dpH, 2)} mbar par effet de la hauteur (NF EN 1775, § 4.5.4) : la perte atteint alors ${fmt(perte - dpH, 2)} mbar pour ${fmt(zone.dpAdm, 2)} mbar admis.`, id);
        }
        if (zone.regime === "BP") {
          if (pIn < g.pMin - 1e-9) alerte("haute", `${nom} : ${fmt(pIn, 1)} mbar à l'entrée, sous la plage de fonctionnement sûr du ${g.nom} (${g.pMin} à ${g.pMax} mbar, tableau A.1).`, id);
          if (zone.p0 > g.pMax + 1e-9) alerte("haute", `${nom} : alimenté sous ${fmt(zone.p0, 0)} mbar, au-delà de la plage de fonctionnement sûr du ${g.nom} (${g.pMin} à ${g.pMax} mbar, tableau A.1) : détendeur à prévoir.`, id);
        } else alerte("moyenne", `${nom} : alimenté en moyenne pression (${fmt(zone.p0, 0)} mbar) : la pression admise à l'entrée de l'appareil est à vérifier sur sa notice.`, id);
      } else if (pIn <= res.zones[id].p0 + 1e-9)
        alerte("haute", `${nom} : ${fmt(pIn, 1)} mbar en entrée, pas au-dessus de sa pression aval (${fmt(res.zones[id].p0, 1)} mbar).`, id);
    }

    // Point le plus défavorisé : l'appareil dont la perte relative à la perte admise est la plus forte.
    let crit = null, pire = -Infinity;
    for (const id of a.ordre) {
      if (N[id].type !== "appareil" || res.noeuds[id].perte == null) continue;
      const z = res.zones[zoneAval[a.tronconVers[id].de]];
      const ratio = res.noeuds[id].perte / z.dpAdm;
      if (ratio > pire) { pire = ratio; crit = id; }
    }
    if (crit) res.critique = chemin(res, a.tronconVers, crit);

    // Synthèse par point d'alimentation : débit, compteur, capacité tampon.
    for (const s of a.sources) {
      const q = debitTroncon(aval[s.id]);
      const z = res.zones[s.id];
      const r = { id: s.id, nom: s.nom || s.id, q_kW: q, q_m3h: q / pcs, p0: z.p0, dpAdm: z.dpAdm };
      if (g.gpl) r.q_kgh = q / g.pcsMasse;
      if (!g.gpl && !g.air) {
        if (q <= 40) r.compteur = "G4"; else if (q <= 75) r.compteur = "G6"; else if (q <= 120) r.compteur = "G10";
        r.compteurRef = q <= 120 ? "tableau A.6" : "au-delà du tableau A.6 (120 kW) : compteur à choisir avec le distributeur";
      }
      // Capacité tampon entre le poste de livraison et la chaufferie (§ A.5.1.4, § A.5.2.4).
      const qn = Number(s.qnPoste);
      if (p.usage === "chaufferie" && qn > 0) {
        let vNecessaire = null, ref = null;
        if (z.p0 <= 50) { vNecessaire = qn / 500; ref = "tableau A.12"; }
        else if (z.p0 <= 400) { vNecessaire = qn / 1000; ref = "tableau A.16"; }
        if (vNecessaire == null) alerte("info", `${r.nom} : au-delà de 400 mbar, le DTU ne donne pas de capacité tampon (tableaux A.12 et A.16).`, s.id);
        else {
          let vTubes = 0;
          for (const x of liste) if (x.zone.id === s.id && res.troncons[x.t.id] && res.troncons[x.t.id].volume_l) vTubes += res.troncons[x.t.id].volume_l / 1000;
          const manque = Math.max(0, vNecessaire - vTubes);
          const lN = Number(s.lNourrice) > 0 ? Number(s.lNourrice) : 1;
          r.tampon = { ref, vNecessaire_m3: vNecessaire, vTubes_m3: vTubes, manque_m3: manque, lNourrice: lN,
            dNourrice_mm: manque > 0 ? Math.sqrt(manque / lN * 4 / Math.PI) * 1000 : 0 };
          if (manque > 0) alerte("moyenne", `${r.nom} : capacité tampon insuffisante, ${fmt(vTubes * 1000, 1)} l de tubes pour ${fmt(vNecessaire * 1000, 1)} l à prévoir (${ref}) ; il manque ${fmt(manque * 1000, 1)} l, soit une nourrice de ${fmt(r.tampon.dNourrice_mm, 0)} mm de diamètre sur ${fmt(lN, 1)} m.`, s.id);
        }
      }
      res.sources[s.id] = r;
    }

    // Domaine et réglementation.
    const zones = Object.values(res.zones), pMaxi = Math.max(...zones.map(z => z.p0));
    if (bat.habitation) {
      if (p.usage === "tertiaire")
        alerte("moyenne", "Usage tertiaire dans un bâtiment d'habitation : hors domaine du NF DTU 61.1, qui vise les appareils des bâtiments d'habitation et de leurs dépendances (P7, § 1) ; la méthode du § A.6 est appliquée par extension. Pour un local recevant du public, choisir le bâtiment ERP ou petit ERP : les contrôles changent.");
      if (pMaxi > 4000) alerte("haute", `Pression de ${fmt(pMaxi, 0)} mbar : à l'intérieur des bâtiments d'habitation, la pression de desserte reste au plus égale à 4 bar (arrêté du 23 février 2018 modifié, art. 10.1.1).`);
      if (p.batiment === "collectif" && pMaxi > 400) alerte("moyenne", "Immeuble collectif desservi au-delà de 400 mbar : l'alimentation de l'immeuble doit avoir une coupure automatique en cas de sur-débit (arrêté du 23 février 2018 modifié, art. 10.1.1).");
      if (p.batiment === "collectif" && logement && pMaxi > BP_MAX)
        alerte("haute", "Logement d'immeuble collectif alimenté au-delà de 50 mbar : la pression effective y est limitée à 50 mbar, détendeur à placer hors du logement (arrêté du 23 février 2018 modifié, art. 10.1.3) ; la moyenne pression intérieure n'est admise qu'en 2e famille d'au plus dix logements par cage (NF DTU 61.1 P7, § A.4.2).");
    } else if (p.batiment === "erp_petit") {
      alerte("info", "Petit ERP de 5e catégorie (règlement ERP, PE 2 § 3 : au plus 19 personnes du public, sans locaux à sommeil, ou local professionnel d'un bâtiment d'habitation ou d'un immeuble de bureaux) : l'installation suit les titres I à VII de l'arrêté du 23 février 2018 modifié, l'établissement étant assimilé à un logement (PE 10 B § 1 a). Le NF DTU 61.1 visant les bâtiments d'habitation (P7, § 1), sa méthode est appliquée à ce titre, par extension.");
      if (pMaxi > 2160) alerte("haute", `Pression de ${fmt(pMaxi, 0)} mbar : à l'intérieur de ces établissements, la pression effective est limitée à 2,16 bar quand ils sont alimentés directement depuis l'extérieur (règlement ERP, PE 10 B § 1 a).`);
      else if (pMaxi > BP_MAX) alerte("info", `Pression de ${fmt(pMaxi, 0)} mbar : admise jusqu'à 2,16 bar à l'intérieur si l'établissement est alimenté directement depuis l'extérieur (PE 10 B § 1 a, par dérogation à l'art. 10.1.3 de l'arrêté du 23 février 2018, qui limite à 50 mbar les logements des immeubles collectifs).`);
    } else if (p.batiment === "erp") {
      alerte("info", "Établissement recevant du public : hors domaine du NF DTU 61.1, qui vise les bâtiments d'habitation (P7, § 1). Ni le règlement ERP (GZ 1 à GZ 12) ni le guide CNPG IG ERP ne donnent de méthode de dimensionnement : celle de l'annexe A, prise en application de la NF EN 1775, est appliquée par extension, sous la responsabilité de l'ingénieur.");
      if (pMaxi > 4000) alerte("haute", `Pression de ${fmt(pMaxi, 0)} mbar : hors poste de détente, la pression de desserte à l'intérieur des bâtiments ne dépasse pas 4 bar (règlement ERP, GZ 5 § 4).`);
      if (pMaxi > 400) alerte("moyenne", "Au-delà de 400 mbar : dispositions complémentaires sur le parcours, les matériaux et les assemblages (règlement ERP, GZ 5 § 4). Une canalisation qui chemine dans le bâtiment avant les locaux d'utilisation reçoit un organe de coupure automatique (guide CNPG IG ERP, GZ 5.4.2), sauf alimentation par récipients transportables d'hydrocarbures liquéfiés.");
    } else {
      alerte("haute", "Bâtiment non résidentiel hors ERP : hors domaine du NF DTU 61.1, qui vise les bâtiments d'habitation (P7, § 1) ; la méthode du § A.6 est appliquée par extension, sous la responsabilité de l'ingénieur. La réglementation propre à ce bâtiment n'est pas contrôlée par l'outil.");
      if (pMaxi > 5000) alerte("haute", `Pression de ${fmt(pMaxi, 0)} mbar : au-delà du domaine de la NF EN 1775, limité à 5 bar (§ 1.1).`);
      else if (pMaxi > 500) alerte("info", "Au-delà de 0,5 bar : la NF EN 1775 couvre les installations industrielles jusqu'à 0,5 bar et les bâtiments commerciaux ou accessibles au public jusqu'à 5 bar (§ 1.1).");
    }
    if (p.gaz === "propane" && p.propaneRaccordable)
      alerte("moyenne", "Installation au propane susceptible d'être raccordée plus tard au réseau : elle doit être calculée en gaz naturel (§ A.4.1, note 2). Refaire le calcul avec le gaz H.");

    // Hypothèses, écrites pour la note.
    res.hypotheses.push(`Débits volumiques : débit calorifique (PCS) divisé par le PCS du gaz, ${fmt(pcs, 2)} kWh/m³(n)${Number(p.pcs) > 0 ? " (valeur saisie)" : g.pcs ? " (NF DTU 61.1 P1, § 3.2)" : ", tiré du PCS massique et de la densité du NF DTU 61.1 P1, § 3.2, avec une masse volumique de l'air de 1,293 kg/m³(n)"}.`);
    res.hypotheses.push("Pertes de charge par les formules de Reynouard simplifiées (§ A.6.1), avec le diamètre intérieur du tube retenu (tableau A.2) et une pression atmosphérique arrondie à 1 bar.");
    if (logement && !g.gpl && !g.air) res.hypotheses.push("Méthode des formules (§ A.6), l'une des trois admises par le § A.4.1. L'abaque de la figure A.16, autre méthode admise, est plus prudent aux calibres 15 et 20 et peut y donner un calibre au-dessus.");
    res.hypotheses.push("Chaque tronçon reçoit le plus petit tube qui tient la perte admise sur la longueur équivalente du plus long chemin qu'il dessert, de l'origine de la zone à un appareil ou à un détendeur (§ A.4.1.1.1) ; la perte réelle est ensuite vérifiée appareil par appareil.");
    if (p.singulieres === "tableau") res.hypotheses.push("Singularités comptées en longueurs équivalentes du tableau A.20, au calibre de chaque tronçon (§ A.6.2).");
    else if (p.singulieres === "gpl1m") res.hypotheses.push("Singularités : 1 m de canalisation par coude ou robinet (§ A.4.1.2 et § A.4.2.2) ; les tés et autres accessoires ne sont pas comptés.");
    else res.hypotheses.push(`Singularités comptées forfaitairement : longueur réelle majorée de ${fmt(Number(p.forfait == null ? 20 : p.forfait), 0)} % (§ A.4.1.1, note, et § A.6.2).`);
    if (notesA20.has("interpole")) hyp.add("a20interpole");
    if (notesA20.has("sous15")) hyp.add("a20sous15");
    if (notesA20.has("sur150")) hyp.add("a20sur150");
    if (logement) res.hypotheses.push("Débit de chaque tronçon selon le tableau A.8 ; débits forfaitaires du tableau A.9 quand ils s'appliquent, qui ne servent pas à régler les appareils.");
    else res.hypotheses.push(`Débit de chaque tronçon : somme des débits calorifiques des appareils susceptibles de fonctionner en même temps (§ A.5.1.2 et § A.5.2.2)${horsDomaine ? " ; la NF EN 1775 (§ 4.5.1, note) admet aussi un débit maximal inférieur à la somme des débits unitaires" : ""}.`);
    if (horsDomaine) {
      res.hypotheses.push("Hors habitation, la méthode de l'annexe A du NF DTU 61.1 P7, prise en application de la NF EN 1775 (dispositions générales de l'annexe), est appliquée par extension. La NF EN 1775 (§ 4.5.1) demande une pression à l'entrée des appareils compatible avec leur fonctionnement sûr : elle est vérifiée appareil par appareil (tableau A.1).");
      res.hypotheses.push("La NF EN 1775 (§ 4.5.2) ne chiffre pas de vitesse limite : elle demande que la vitesse du gaz n'use pas la tuyauterie et ne fasse pas de bruit. L'outil signale les tronçons au-delà de 20 m/s, repère de la figure A.24.");
    }
    if (hyp.has("plusGros")) res.hypotheses.push("Un tronçon qui ne dessert que des appareils marqués comme ne fonctionnant pas en même temps reçoit au moins le débit du plus puissant d'entre eux.");
    if (hyp.has("a20interpole")) res.hypotheses.push("Le tableau A.20 ne donne pas le calibre 40 : longueurs équivalentes interpolées entre les calibres 32 et 50.");
    if (hyp.has("a20sous15")) res.hypotheses.push("Le tableau A.20 commence au calibre 15 : les calibres inférieurs prennent ses valeurs.");
    if (hyp.has("a20sur150")) res.hypotheses.push("Le tableau A.20 s'arrête au calibre 150 : au-delà, longueurs équivalentes prises proportionnelles au calibre.");
    if (hyp.has("detentePression")) res.hypotheses.push(`Pression aval d'un détendeur non saisie : ${g.pOrigine} mbar retenus.`);
    if (hyp.has("detenteDp")) res.hypotheses.push("Perte de charge admise en aval d'un détendeur non saisie : 1 mbar retenu.");
    if (g.air) res.hypotheses.push("Airs propanés et air butané : plage de pression des appareils prise à la ligne G130 du tableau A.1.");
    if (!hauteurs.length) res.hypotheses.push("Appareils dessinés au niveau de l'origine de leur zone : l'effet de la hauteur sur la pression du gaz (NF EN 1775, § 4.5.4) n'est pas évalué. Placer les appareils sur leurs niveaux pour le contrôler.");
    else {
      const pire = hauteurs.reduce((m, h) => h.dp < m.dp ? h : m);
      res.hypotheses.push(`L'effet de la hauteur sur la pression n'entre pas dans les pertes de charge, comme dans la méthode du § A.4. La NF EN 1775 (§ 4.5.4) demande d'y veiller, surtout en basse pression : il est contrôlé à part, appareil par appareil, par la formule de sa note (0,123 mbar/m × (1 - d) × dénivelé), avec la densité d du NF DTU 61.1 P1 (§ 3.2) prise au plus défavorable${altDefaut ? " et 3 m au-dessus du niveau inférieur pour un niveau sans altitude saisie" : ""}. ${pire.dp < 0 ? `La plus forte baisse de pression vaut ${fmt(-pire.dp, 2)} mbar (${pire.nom}).` : "Il ne fait baisser la pression d'aucun appareil."}`);
    }
    return res;
  }

  /* Chemin du point d'alimentation au noeud cible, une étape par tronçon (en traversant les détendeurs). */
  function chemin(res, tronconVers, cible) {
    const etapes = [];
    let id = cible;
    while (tronconVers[id]) {
      const t = tronconVers[id], r = res.troncons[t.id] || {};
      etapes.unshift({ troncon: t.id, de: t.de, vers: t.vers, q_kW: r.q_kW, tube: r.tube, di: r.di, longueur: r.longueur,
        leq: r.leq, dp: r.dp || 0, pAmont: r.pAmont, p: r.pAval, regime: r.regime });
      id = t.de;
    }
    return { noeud: cible, depart: id, etapes, perte: res.noeuds[cible].perte, p: res.noeuds[cible].p };
  }

  function fmt(x, d) {
    if (x == null || !isFinite(x)) return "-";
    return x.toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  const API = { SOURCE, P_ATM, BP_MAX, QD_MAX, RHO_AIR, K_HAUTEUR, H_NIVEAU, GAZ, APPAREILS, APP, MATERIAUX, A20, A20_CALIBRES, CAS, CAS_ID, BATIMENTS, altitudesNiveaux,
    PARAMETRES_DEFAUT, pcsGaz, debitAppareil, debitA8, catalogue, longueurA20, singularites, dpBP, x2MP, pAvalMP,
    vitesse, arbre, calculer, chemin, fmt };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else racine.DTU611 = API;
})(this);
