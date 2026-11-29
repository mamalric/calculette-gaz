// Tests du moteur gaz : node tests/test_dtu611.js
// Les exemples chiffrés viennent du NF DTU 61.1 P7 (décembre 2008), annexe A, lus le 2026-11-29.
const assert = require("assert");
const D = require("../src/dtu611.js");
let n = 0;
function test(nom, f) { f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);
const alertesHautes = r => r.alertes.filter(a => a.niveau === "haute");

test("tableau A.8 : débit d'un tronçon", () => {
  assert.strictEqual(D.debitA8([34]), 34);
  assert.strictEqual(D.debitA8([11, 11]), 22);
  proche(D.debitA8([11, 34, 11]), 34 + 11 + 5.5, 1e-9); // figure A.20, tronçon AB (le DTU arrondit la demi-somme à 5)
  proche(D.debitA8([9, 12, 37, 2]), 37 + 12 + 0.5 * 11, 1e-9);
});
test("tableau A.9 : débits forfaitaires", () => {
  assert.strictEqual(D.debitAppareil({ categorie: "cuisson" }), 9);
  assert.strictEqual(D.debitAppareil({ categorie: "chauffe_bains_23" }), 30);
  proche(D.debitAppareil({ categorie: "chauffage", puissance: 28 }), 36.4, 1e-9); // exemple de la figure A.18
  assert.strictEqual(D.debitAppareil({ categorie: "fabricant", debit: 70 }), 70);
  assert.ok(isNaN(D.debitAppareil({ categorie: "inconnu" })));
});
test("tableau A.2 : diamètres intérieurs", () => {
  const cu = D.catalogue("cuivre");
  assert.deepStrictEqual(cu.slice(0, 8).map(t => t.di), [6, 8, 10, 12, 14, 16, 20, 26]);
  assert.strictEqual(cu.find(t => t.id === "28x1").calibre, 25);
  assert.ok(!cu.some(t => t.de === 70 || t.de === 85 || t.id === "100x2")); // renvois 2 et 5 écartés
  proche(D.catalogue("acier_mince").find(t => t.calibre === 25).di, 29.1, 1e-9);
  proche(D.catalogue("acier").find(t => t.calibre === 25).di, 27.3, 1e-9);
  proche(D.catalogue("pe").find(t => t.calibre === 32).di, 32.6, 1e-9);
});
test("tableau A.20 : longueurs équivalentes", () => {
  assert.strictEqual(D.longueurA20("coude90", 25).l, 0.34);
  assert.strictEqual(D.longueurA20("robinetClapet", 150).l, 40.5);
  assert.strictEqual(D.longueurA20("vanne", 80).l, 0.86);
  const i = D.longueurA20("te", 40);
  assert.strictEqual(i.hors, "interpole");
  proche(i.l, 1.73 + (2.70 - 1.73) * 8 / 18, 1e-9);
  assert.strictEqual(D.longueurA20("coude45", 12).l, 0.16);
  proche(D.longueurA20("coude90", 200).l, 2.03 * 200 / 150, 1e-9);
  // Exemple du § A.5.1.5 : 6 coudes à 90°, 2 coudes à 45°, 1 vanne, 1 robinet, calibre 25 : 3,5 m
  const s = D.singularites({ longueur: 10, accessoires: { coude90: 6, coude45: 2, vanne: 1, robinetPapillon: 1 } }, 25, { singulieres: "tableau" });
  proche(s, 3.53, 1e-9);
});
test("formules de Reynouard § A.6.1", () => {
  // Valeur calculée à la main : s 0,54, L 36 m, Q 1 m³/h, D 20 mm
  proche(D.dpBP(0.54, 36, 1, 20), 2.32e4 * 0.54 * 36 * Math.pow(20, -4.82), 1e-12);
  proche(D.dpBP(0.54, 36, 1, 20), 0.2417, 0.0005);
  // Moyenne pression : PA² - PB² = 48,6 s L Q^1,82 D^-4,82, P absolues en bar
  const x = D.x2MP(0.54, 60, 40, 50);
  const pb = D.pAvalMP(300, x);
  proche(Math.pow(1.3, 2) - Math.pow(pb / 1000 + 1, 2), x, 1e-12);
  assert.strictEqual(D.pAvalMP(10, 10), -Infinity);
});
test("PCS des gaz", () => {
  assert.strictEqual(D.pcsGaz(D.GAZ.H), 11.5);
  proche(D.pcsGaz(D.GAZ.propane), 13.8 * 1.54 * 1.293, 1e-9);
});

// Exemple de la figure A.18 : maison, compteur en limite de propriété, chaudière double service de
// 28 kW, 30 m de cuivre. Le DTU trouve le calibre 25, soit un tube de 28 mm.
function maison(cas, longueur) {
  return {
    parametres: { cas },
    noeuds: [
      { id: "C", nom: "Compteur", type: "source" },
      { id: "CH", nom: "Chaudière", type: "appareil", categorie: "chauffage", puissance: 28 }
    ],
    troncons: [{ id: "T1", de: "C", vers: "CH", longueur }]
  };
}
test("figure A.18 : une chaudière de 28 kW sur 30 m, calibre 25", () => {
  const r = D.calculer(maison("logement_limite", 30));
  assert.deepStrictEqual(r.erreurs, []);
  const t = r.troncons.T1;
  proche(t.q_kW, 36.4, 1e-9);
  assert.strictEqual(t.calibre, 25);
  assert.strictEqual(t.tubeId, "28x1");
  assert.ok(t.dp <= 1);
  // Le calibre 20 ne tient pas : 1,2 x 30 m, 36,4 kW, D 20 mm
  assert.ok(D.dpBP(0.54, 36, 36.4 / 11.5, 20) > 1);
  assert.strictEqual(alertesHautes(r).length, 0);
  assert.strictEqual(r.sources.C.compteur, "G4");
});
test("même maison, compteur dans le logement (0,5 mbar) : un calibre au-dessus", () => {
  const r = D.calculer(maison("logement_dans", 30));
  assert.strictEqual(r.troncons.T1.calibre, 32);
  assert.ok(r.troncons.T1.dp <= 0.5);
});

// Exemple des figures A.19 et A.20 : 21 mbar, 1 mbar admis, cuivre. A compteur ; B, C noeuds ;
// D chaudière 34 kW ; E plaque de cuisson 11 kW ; F four 11 kW.
function exempleA19() {
  return {
    parametres: { cas: "logement_limite" },
    noeuds: [
      { id: "A", nom: "Compteur", type: "source" },
      { id: "B", type: "noeud" }, { id: "C", type: "noeud" },
      { id: "D", nom: "Chaudière", type: "appareil", categorie: "fabricant", debit: 34 },
      { id: "E", nom: "Plaque de cuisson", type: "appareil", categorie: "fabricant", debit: 11 },
      { id: "F", nom: "Four", type: "appareil", categorie: "fabricant", debit: 11 }
    ],
    troncons: [
      { id: "AB", de: "A", vers: "B", longueur: 11 },
      { id: "BD", de: "B", vers: "D", longueur: 2 },
      { id: "BC", de: "B", vers: "C", longueur: 2 },
      { id: "CE", de: "C", vers: "E", longueur: 1 },
      { id: "CF", de: "C", vers: "F", longueur: 3 }
    ]
  };
}
test("figures A.19 et A.20 : plusieurs appareils", () => {
  const r = D.calculer(exempleA19());
  assert.deepStrictEqual(r.erreurs, []);
  const c = id => r.troncons[id].calibre;
  proche(r.troncons.AB.q_kW, 50.5, 1e-9);
  proche(r.troncons.BC.q_kW, 22, 1e-9);
  // Longueurs de calcul : AF = 16 m pour AB, BC, CF ; AE = 14 m pour CE ; AD = 13 m pour BD (§ A.4.1.1.1)
  proche(r.troncons.AB.lChemin, 16 * 1.2, 1e-9);
  proche(r.troncons.CE.lChemin, 14 * 1.2, 1e-9);
  proche(r.troncons.BD.lChemin, 13 * 1.2, 1e-9);
  assert.strictEqual(c("AB"), 25);
  assert.strictEqual(c("BC"), 20);
  assert.strictEqual(c("CF"), 15);
  assert.strictEqual(c("CE"), 15);
  // Écart connu avec le DTU : l'abaque de la figure A.16 donne 25 pour BD (34 kW sur 13 m) ; la
  // formule du § A.6 donne 20 (0,75 mbar sur 13 m majorés de 20 %, sous le 1 mbar admis).
  assert.strictEqual(c("BD"), 20);
  proche(D.dpBP(0.54, 15.6, 34 / 11.5, 20), 0.75, 0.01);
  for (const id of ["D", "E", "F"]) assert.ok(r.noeuds[id].perte <= 1 + 1e-9, id);
  assert.strictEqual(alertesHautes(r).length, 0);
  assert.strictEqual(r.sources.A.compteur, "G6");
});

// Exemple du § A.5.1.5 : chaudière de 70 kW (6,2 m³/h), poste de livraison de 10 m³/h, 10 m d'acier,
// 6 coudes à 90°, 2 coudes à 45°, 1 vanne, 1 robinet ; le DTU trouve le calibre 25 (33,7 mm) et une
// capacité tampon de 13,40 l à ajouter.
function chaufferieA515() {
  return {
    parametres: { cas: "chaufferie_bp", pcs: 70 / 6.2, materiau: "acier_mince", singulieres: "tableau" },
    noeuds: [
      { id: "P", nom: "Poste de livraison", type: "source", qnPoste: 10 },
      { id: "K", nom: "Chaudière", type: "appareil", categorie: "fabricant", debit: 70 }
    ],
    troncons: [{ id: "T1", de: "P", vers: "K", longueur: 10, accessoires: { coude90: 6, coude45: 2, vanne: 1, robinetPapillon: 1 } }]
  };
}
test("§ A.5.1.5 : chaufferie de 70 kW, calibre 25 et capacité tampon", () => {
  const r = D.calculer(chaufferieA515());
  assert.deepStrictEqual(r.erreurs, []);
  const t = r.troncons.T1;
  proche(t.q_m3h, 6.2, 1e-9);
  assert.strictEqual(t.calibre, 25);
  assert.strictEqual(t.de, 33.7);
  proche(t.sing, 3.53, 1e-9);
  const tp = r.sources.P.tampon;
  assert.strictEqual(tp.ref, "tableau A.12");
  proche(tp.vNecessaire_m3, 0.02, 1e-12);
  proche(tp.vTubes_m3 * 1000, 6.65, 0.01);  // le DTU lit 0,66 l/m au tableau A.18, soit 6,6 l
  proche(tp.manque_m3 * 1000, 13.4, 0.1);    // le DTU trouve 13,40 l
  assert.ok(r.alertes.some(a => /capacité tampon insuffisante/.test(a.texte)));
});

// Chaufferie en moyenne pression : 300 mbar, 5 mbar admis (figure A.24), détendeur vers 21 mbar.
function chaufferieMP() {
  return {
    parametres: { cas: "chaufferie_300" },
    noeuds: [
      { id: "P", nom: "Poste", type: "source", qnPoste: 60 },
      { id: "R", nom: "Détendeur", type: "detente", pression: 21, dpAdm: 1 },
      { id: "N", type: "noeud" },
      { id: "K1", nom: "Chaudière 1", type: "appareil", categorie: "fabricant", debit: 300 },
      { id: "K2", nom: "Chaudière 2", type: "appareil", categorie: "fabricant", debit: 300 }
    ],
    troncons: [
      { id: "T1", de: "P", vers: "R", longueur: 60 },
      { id: "T2", de: "R", vers: "N", longueur: 4 },
      { id: "T3", de: "N", vers: "K1", longueur: 2 },
      { id: "T4", de: "N", vers: "K2", longueur: 3 }
    ]
  };
}
test("chaufferie à 300 mbar avec détendeur", () => {
  const r = D.calculer(chaufferieMP());
  assert.deepStrictEqual(r.erreurs, []);
  const t1 = r.troncons.T1;
  assert.strictEqual(t1.regime, "MP");
  proche(t1.q_kW, 600, 1e-9);
  // Pression en aval par la formule MP, et le tube juste en dessous ne tient pas les 5 mbar
  const x = D.x2MP(0.54, 72, 600 / 11.5, t1.di);
  proche(t1.pAval, (Math.sqrt(1.3 * 1.3 - x) - 1) * 1000, 1e-9);
  assert.ok(300 - t1.pAval <= 5);
  const cat = D.catalogue("acier"), i = cat.findIndex(k => k.id === t1.tubeId);
  assert.ok(i > 0);
  assert.ok(D.x2MP(0.54, 72, 600 / 11.5, cat[i - 1].di) > 1.3 * 1.3 - 1.295 * 1.295);
  // Aval du détendeur : basse pression, pertes comptées depuis 21 mbar
  assert.strictEqual(r.troncons.T2.regime, "BP");
  proche(r.troncons.T2.pAmont, 21, 1e-9);
  assert.ok(r.noeuds.K2.perte <= 1 + 1e-9);
  assert.strictEqual(r.sources.P.tampon.ref, "tableau A.16");
  proche(r.sources.P.tampon.vNecessaire_m3, 0.06, 1e-12);
  assert.strictEqual(alertesHautes(r).length, 0);
});

test("alertes : polyéthylène, collectif, hors domaine, tube imposé, propane", () => {
  let res = exempleA19();
  res.troncons[0].materiau = "pe";
  let r = D.calculer(res);
  assert.ok(alertesHautes(r).some(a => /polyéthylène/.test(a.texte) && a.cible === "AB"));
  res.troncons[0].pose = "enterre";
  r = D.calculer(res);
  assert.ok(!r.alertes.some(a => /polyéthylène/.test(a.texte)));

  res = exempleA19(); res.parametres = { cas: "collectif_gaine", pression: 300 };
  r = D.calculer(res);
  assert.ok(alertesHautes(r).some(a => /art\. 10\.1\.3/.test(a.texte)));

  res = exempleA19(); res.parametres = { cas: "tertiaire" };
  r = D.calculer(res);
  assert.ok(alertesHautes(r).some(a => /hors domaine du NF DTU 61\.1/.test(a.texte)));

  res = exempleA19(); res.troncons[0].tube = "18 × 1";
  r = D.calculer(res);
  assert.strictEqual(r.troncons.AB.tubeId, "18x1");
  assert.ok(alertesHautes(r).some(a => /au-delà des 1,00 mbar admis/.test(a.texte)));

  res = maison("gpl_propane_bp", 20); res.parametres.propaneRaccordable = true;
  r = D.calculer(res);
  assert.ok(r.alertes.some(a => /§ A\.4\.1, note 2/.test(a.texte)));
  proche(r.troncons.T1.q_kgh, 36.4 / 13.8, 1e-9);
  assert.strictEqual(r.sources.C.compteur, undefined);
});
// Hors habitation : règlement ERP (GZ 5 § 4, PE 10 B § 1 a), guide CNPG IG ERP (GZ 5.4.2, 7.1.3.1,
// 7.1.3.4, 7.2.1) et NF EN 1775 (§ 1.1, § 4.5), lus le 2026-11-29.
function directe(cas, pression, dpAdm, debit, longueur, troncon) {
  return {
    parametres: { cas, pression, dpAdm },
    noeuds: [{ id: "S", nom: "Poste", type: "source" }, { id: "K", nom: "Chaudière", type: "appareil", categorie: "fabricant", debit }],
    troncons: [Object.assign({ id: "T1", de: "S", vers: "K", longueur }, troncon || {})]
  };
}
const texte = (r, re, niveau) => r.alertes.some(a => re.test(a.texte) && (!niveau || a.niveau === niveau));
test("ERP : domaine, 4 bar et 400 mbar, cuivre, diamètres intérieurs, polyéthylène", () => {
  let r = D.calculer(directe("erp", 21, 1, 60, 10));
  assert.deepStrictEqual(r.erreurs, []);
  assert.strictEqual(r.horsDomaine, true);
  assert.ok(texte(r, /^Établissement recevant du public : hors domaine/, "info"));
  assert.ok(!r.alertes.some(a => a.niveau !== "info"));
  assert.strictEqual(alertesHautes(r).length, 0);
  assert.ok(r.hypotheses.some(h => /NF EN 1775 \(§ 4\.5\.2\)/.test(h)));
  assert.ok(!texte(r, /400 mbar/));
  r = D.calculer(directe("erp", 500, 50, 600, 20, { materiau: "cuivre", tube: "35x1" }));
  assert.ok(texte(r, /GZ 5 § 4/, "moyenne") && texte(r, /GZ 5\.4\.2/));
  assert.ok(texte(r, /GZ 7\.1\.3\.4/, "haute"));
  r = D.calculer(directe("erp", 500, 50, 600, 20, { materiau: "cuivre", tube: "28x1" }));
  assert.ok(!texte(r, /GZ 7\.1\.3\.4/));
  r = D.calculer(directe("erp", 4500, 100, 600, 20));
  assert.ok(texte(r, /ne dépasse pas 4 bar \(règlement ERP, GZ 5 § 4\)/, "haute"));
  // GZ 7.2.1 : au plus 100 mbar, 108 mm de diamètre intérieur à l'intérieur de l'ERP
  r = D.calculer(directe("erp", 21, 1, 600, 20, { tube: "139.7x5" }));
  assert.ok(texte(r, /plus de 108 mm de diamètre intérieur jusqu'à 100 mbar \(GZ 7\.2\.1\)/, "moyenne"));
  r = D.calculer(directe("erp", 21, 1, 600, 20, { tube: "139.7x5", pose: "exterieur" }));
  assert.ok(!texte(r, /GZ 7\.2\.1/));
  r = D.calculer(directe("erp", 300, 5, 600, 20, { tube: "88.9x4" }));
  assert.ok(texte(r, /plus de 70 mm de diamètre intérieur jusqu'à 400 mbar/));
  r = D.calculer(directe("erp", 21, 1, 30, 10, { materiau: "pe" }));
  assert.ok(texte(r, /GZ 7\.1\.3\.1/, "haute"));
  r = D.calculer(directe("erp", 21, 1, 30, 10, { materiau: "pe", pose: "enterre" }));
  assert.ok(!texte(r, /polyéthylène/));
});
test("petit ERP (PE 2 § 3) et autre bâtiment non résidentiel", () => {
  const petit = (pression, dpAdm) => { const x = directe("erp", pression, dpAdm, 60, 10); x.parametres.batiment = "erp_petit"; return x; };
  let r = D.calculer(petit(21, 1));
  assert.ok(texte(r, /assimilé à un logement \(PE 10 B § 1 a\)/, "info"));
  assert.ok(!texte(r, /2,16 bar/));
  r = D.calculer(petit(300, 5));
  assert.ok(texte(r, /admise jusqu'à 2,16 bar/, "info"));
  r = D.calculer(petit(2500, 50));
  assert.ok(texte(r, /limitée à 2,16 bar/, "haute"));
  r = D.calculer(directe("tertiaire", 600, 50, 60, 10));
  assert.ok(texte(r, /hors ERP/, "haute") && texte(r, /jusqu'à 0,5 bar/, "info"));
  r = D.calculer(directe("tertiaire", 21, 1, 60, 10, { materiau: "pe" }));
  assert.ok(texte(r, /à justifier pour ce bâtiment/, "haute"));
  const x = directe("erp", 21, 1, 60, 10); x.parametres.batiment = "hangar";
  assert.ok(/Bâtiment inconnu/.test(D.calculer(x).erreurs[0]));
});
test("effet de la hauteur, NF EN 1775 § 4.5.4 : 0,123 mbar/m × (1 - d) × dénivelé", () => {
  // Propane (d = 1,54) 9 m au-dessus de la citerne : la pression baisse de 0,123 × 0,54 × 9 mbar.
  const etages = [{ nom: "RDC", altitude: 0 }, { nom: "R+1" }, { nom: "R+2" }, { nom: "R+3", altitude: 9 }];
  let res = maison("gpl_propane_bp", 20); res.parametres.etages = etages; res.noeuds[1].etage = 3;
  let r = D.calculer(res);
  proche(r.noeuds.CH.hauteur.dp, -0.123 * 0.54 * 9, 1e-9);
  assert.ok(r.hypotheses.some(h => /plus forte baisse de pression vaut 0,60 mbar \(Chaudière\)/.test(h)));
  assert.ok(!r.hypotheses.some(h => /sans altitude saisie/.test(h)));
  // Tube imposé : la perte ne change pas ; perte admise juste au-dessus, la hauteur la fait dépasser.
  res.troncons[0].tube = r.troncons.T1.tubeId;
  const perte = r.noeuds.CH.perte;
  res.parametres.dpAdm = perte + 0.3;
  r = D.calculer(res);
  assert.ok(texte(r, /9,0 m au-dessus de Compteur, la pression y baisse de 0,60 mbar/, "moyenne"));
  // Gaz naturel : vers le bas, densité la plus faible (0,55) ; vers le haut, la pression monte.
  res = maison("logement_limite", 10); res.parametres.etages = [{ nom: "Sous-sol" }, { nom: "RDC" }];
  res.noeuds[0].etage = 1; res.noeuds[1].etage = 0;
  r = D.calculer(res);
  proche(r.noeuds.CH.hauteur.dp, -0.123 * 0.45 * 3, 1e-9);
  assert.ok(r.hypotheses.some(h => /3 m au-dessus du niveau inférieur pour un niveau sans altitude saisie/.test(h)));
  res.noeuds[0].etage = 0; res.noeuds[1].etage = 1;
  r = D.calculer(res);
  proche(r.noeuds.CH.hauteur.dp, 0.123 * 0.31 * 3, 1e-9);
  assert.ok(r.hypotheses.some(h => /ne fait baisser la pression d'aucun appareil/.test(h)));
  // Niveau sans altitude : 3 m au-dessus du niveau inférieur, même sous un sous-sol à -3 m.
  assert.deepStrictEqual(D.altitudesNiveaux([{ altitude: -3 }, { altitude: 0 }, {}, { altitude: "" }]).alt, [-3, 0, 3, 6]);
  // Même niveau : effet non évalué, dit dans les hypothèses.
  r = D.calculer(maison("logement_limite", 10));
  assert.strictEqual(r.noeuds.CH.hauteur, undefined);
  assert.ok(r.hypotheses.some(h => /n'est pas évalué/.test(h)));
});
test("erreurs de saisie", () => {
  let res = exempleA19(); res.parametres.gaz = "methane";
  assert.ok(/Gaz inconnu/.test(D.calculer(res).erreurs[0]));
  res = exempleA19(); res.troncons.push({ id: "X", de: "D", vers: "E", longueur: 1 });
  assert.ok(D.calculer(res).erreurs.length > 0);
  res = exempleA19(); res.troncons[0].tube = "99x9";
  assert.ok(D.calculer(res).erreurs.some(e => /tube imposé/.test(e)));
  res = exempleA19(); res.noeuds[3].categorie = "barbecue";
  assert.ok(D.calculer(res).erreurs.some(e => /catégorie d'appareil inconnue/.test(e)));
  res = exempleA19(); res.noeuds = res.noeuds.filter(x => x.type !== "source");
  assert.ok(D.calculer(res).erreurs.some(e => /point d'alimentation/.test(e)));
});

// Réseaux tirés au hasard : chaque appareil reçoit sa pression dans la perte admise, et en mode
// forfaitaire chaque tube est le plus petit qui tient (le tube juste en dessous ne tient pas).
// Les pertes sont recalculées ici indépendamment du moteur, chemin par chemin.
function alea(graine) { let s = graine; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
test("réseaux tirés au hasard : pertes recalculées chemin par chemin", () => {
  const r0 = alea(42), casListe = ["logement_limite", "logement_dans", "collectif_local", "chaufferie_bp", "chaufferie_300", "gpl_propane_bp", "gpl_mp", "erp", "tertiaire"];
  let verifies = 0;
  for (let k = 0; k < 400; k++) {
    const cas = casListe[Math.floor(r0() * casListe.length)];
    const sing = ["forfait", "tableau", "gpl1m"][Math.floor(r0() * 3)];
    const noeuds = [{ id: "S", type: "source" }], troncons = [];
    const nb = 2 + Math.floor(r0() * 9);
    for (let i = 1; i <= nb; i++) {
      const parents = noeuds.filter(x => x.type !== "appareil");
      const de = parents[Math.floor(r0() * parents.length)].id;
      const feuille = r0() < 0.55;
      const nd = feuille ? { id: "N" + i, type: "appareil", categorie: "fabricant", debit: Math.round(2 + r0() * 60), simultane: r0() < 0.85 }
        : { id: "N" + i, type: "noeud" };
      noeuds.push(nd);
      troncons.push({ id: "T" + i, de, vers: nd.id, longueur: Math.round(r0() * 300) / 10,
        accessoires: { coude90: Math.floor(r0() * 4), te: Math.floor(r0() * 2), vanne: Math.floor(r0() * 2) } });
    }
    const reseau = { parametres: { cas, singulieres: sing }, noeuds, troncons };
    const r = D.calculer(reseau);
    assert.deepStrictEqual(r.erreurs, []);
    if (Object.values(r.troncons).some(t => t.sansTube)) continue;
    const p = r.parametres, g = D.GAZ[p.gaz], pcs = D.pcsGaz(g), z = r.zones.S;
    const parVers = Object.fromEntries(troncons.map(t => [t.vers, t]));
    for (const nd of noeuds) {
      if (nd.type !== "appareil") continue;
      // perte recalculée le long du chemin
      let id = nd.id, pertes = [];
      while (parVers[id]) { pertes.unshift(r.troncons[parVers[id].id]); id = parVers[id].de; }
      let pr = z.p0;
      for (const t of pertes) {
        const leq = t.longueur + D.singularites(troncons.find(x => x.id === t.id), t.calibre, p, null);
        proche(leq, t.leq, 1e-9, "leq");
        if (z.regime === "BP") pr -= D.dpBP(g.s, leq, t.q_kW / pcs, t.di);
        else pr = D.pAvalMP(pr, D.x2MP(g.s, leq, t.q_kW / pcs, t.di));
      }
      proche(pr, r.noeuds[nd.id].p, 1e-6, "pression");
      assert.ok(z.p0 - pr <= z.dpAdm + 1e-6, `cas ${k} ${cas} ${sing} : ${z.p0 - pr} > ${z.dpAdm}`);
      verifies++;
    }
    if (sing === "forfait") for (const t of Object.values(r.troncons)) {
      if (t.vide) continue;
      const cat = D.catalogue(t.materiau), i = cat.findIndex(c => c.id === t.tubeId);
      if (i === 0) continue;
      const Q = t.q_kW / pcs, lC = t.lChemin, dmoins = cat[i - 1].di;
      const tient = z.regime === "BP" ? D.dpBP(g.s, lC, Q, dmoins) <= z.dpAdm + 1e-9
        : D.x2MP(g.s, lC, Q, dmoins) <= Math.pow(z.p0 / 1000 + 1, 2) - Math.pow((z.p0 - z.dpAdm) / 1000 + 1, 2) + 1e-12;
      assert.ok(!tient, `cas ${k} : le tube ${cat[i - 1].id} aurait suffi pour ${t.id}`);
    }
  }
  assert.ok(verifies > 500, `${verifies} appareils vérifiés`);
});

console.log(`${n} tests réussis`);
