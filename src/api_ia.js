/* Calculette Gaz : pilotage par une IA, selon la convention commune des calculettes B27
   ("b27-outil 1", décrite dans docs/pilotage-ia.md de la Calculette Eau froide, qui l'a prototypée).
   Ce fichier décrit les outils (nom, rôle, schéma JSON des entrées), complète un réseau saisi par
   un agent (valeurs du cas d'installation et valeurs par défaut, listées), lance le moteur et rend
   un résumé fait pour être lu par un agent : conformité, valeurs clés en unités explicites,
   alertes qui citent le texte de référence, hypothèses.
   Aucune dépendance, aucun accès au DOM hors de brancherPage : le même fichier sert à la page
   (window.B27_IA, que gaz.js expose en window.B27 et en outils WebMCP), au serveur MCP
   (src/mcp_serveur.js), à la description publiée (b27-outil.json) et aux tests (Node). */
(function (racine) {
  "use strict";
  const enNode = typeof module !== "undefined" && module.exports;
  const D = (racine && racine.DTU611) || (enNode ? require("./dtu611.js") : null);

  const CONVENTION = "b27-outil 1";
  const OUTIL = {
    id: "calculette-gaz",
    nom: "Calculette Gaz",
    version: "1",
    // adresse prévue à la publication (dépôt à créer) : à confirmer avec la tuile du Hub B27
    url: "https://mamalric.github.io/calculette-gaz/",
    description: "Conduites de gaz en aval du compteur, du poste de livraison ou du détendeur, jusqu'aux appareils, selon le NF DTU 61.1 P7 (décembre 2008), annexe A : débits (tableaux A.8 et A.9), pertes de charge par les formules de Reynouard (§ A.6.1) en basse et moyenne pression, calibres du tableau A.2, pressions aux appareils (tableau A.1), compteur (tableau A.6), capacité tampon des chaufferies, limites de l'arrêté du 23 février 2018 modifié et, en ERP, du règlement ERP et du guide CNPG IG ERP, effet de la hauteur sur la pression (NF EN 1775, § 4.5.4). Gaz naturel H et L, propane, butane, airs propanés et butané.",
    avertissement: "Outil d'aide au dimensionnement à usage professionnel : il ne remplace pas le jugement de l'ingénieur, qui vérifie les hypothèses et signe la note."
  };
  const P = "gaz_";

  const arr = (x, d = 3) => x == null || !isFinite(x) ? null : Math.round(x * Math.pow(10, d)) / Math.pow(10, d);
  const copie = x => JSON.parse(JSON.stringify(x == null ? {} : x));
  const ETAGES = [{ nom: "RDC", altitude: 0 }];
  const USAGES = ["logement", "chaufferie", "tertiaire"], BATIMENTS = Object.keys(D.BATIMENTS);
  const SINGULIERES = ["forfait", "tableau", "gpl1m"], POSES = ["interieur", "exterieur", "enterre"], TYPES = ["source", "noeud", "detente", "appareil"];
  const cleTube = t => String(t).replace(/\s/g, "").replace(/,/g, ".").replace("×", "x");

  /* ------------------------------------------------------------------ schéma */
  function schema() {
    const cas = D.CAS.map(c => c.id), gaz = Object.keys(D.GAZ), mats = Object.keys(D.MATERIAUX), apps = D.APPAREILS.map(a => a.id);
    const acc = Object.fromEntries(Object.entries(D.A20).map(([k, a]) => [k, { type: "integer", minimum: 0, description: `${a.nom} : nombre sur le tronçon (longueur équivalente du tableau A.20 selon le calibre${a.robinet ? " ; 1 m en GPL" : ""})` }]));
    return {
      type: "object",
      description: "Réseau de gaz ramifié (arbre) : un ou plusieurs points d'alimentation (type source : compteur, poste de livraison ou citerne), des nœuds de dérivation, des postes de détente (type detente, qui fixent la pression de la zone en aval) et des appareils en bout de ligne, reliés par des tronçons. Les coordonnées x et y sont facultatives : la page dispose le synoptique elle-même.",
      required: ["noeuds", "troncons"],
      properties: {
        projet: { type: "string", description: "Nom de l'affaire." },
        parametres: {
          type: "object",
          description: "Paramètres du projet. Le cas d'installation fixe le gaz, la pression à l'origine, la perte admise, l'usage, le bâtiment, les singularités et le matériau ; chaque valeur donnée ici remplace celle du cas, chaque valeur absente prend celle du cas (listée dans completions).",
          properties: {
            cas: { type: "string", enum: cas, default: "logement_limite", description: "Cas d'installation : " + D.CAS.map(c => `${c.id} (${c.nom}, ${c.ref})`).join(" ; ") + "." },
            gaz: { type: "string", enum: gaz, description: "Gaz distribué : " + Object.entries(D.GAZ).map(([k, g]) => `${k} (${g.nom})`).join(", ") + ". Densité fictive du tableau A.19, plage des appareils du tableau A.1." },
            pcs: { type: ["number", "null"], description: "Pouvoir calorifique supérieur en kWh/m³(n), donné par le distributeur ; absent : valeur du NF DTU 61.1 P1, § 3.2." },
            pression: { type: "number", description: "Pression effective à l'origine du réseau (sortie du compteur ou du poste), en mbar. Au-delà de 50 mbar, calcul en moyenne pression (NF DTU 61.1 P1, § 3.72)." },
            dpAdm: { type: "number", description: "Perte de charge admise entre l'origine et chaque appareil, en mbar : tableau A.7 après compteur (0,5 ou 1), 1 ou 5 en chaufferie (figures A.22 et A.24), 5 % de la pression en GPL (§ A.4.1.2), 100 sous 500 mbar (§ A.4.2.2)." },
            usage: { type: "string", enum: USAGES, description: "logement : débits du tableau A.8 ; chaufferie : somme des appareils simultanés (§ A.5.1.2) et capacité tampon ; tertiaire : hors domaine du DTU, même règle que la chaufferie, signalé en alerte." },
            batiment: { type: "string", enum: BATIMENTS, description: "individuel, collectif : habitation, contrôles de l'arrêté du 23 février 2018 modifié, art. 10.1 ; erp_petit : ERP de 5e catégorie de l'article PE 2 § 3 (au plus 19 personnes du public, sans locaux à sommeil, ou local professionnel d'un immeuble d'habitation ou de bureaux), assimilé à un logement, 2,16 bar au plus (PE 10 B § 1 a) ; erp : autres ERP, règlement ERP (GZ 5 § 4) et guide CNPG IG ERP (GZ 5.4.2, 7.1.3.1, 7.1.3.4, 7.2.1) ; autre : non résidentiel hors ERP, réglementation propre non contrôlée. Hors habitation, méthode du DTU par extension." },
            materiau: { type: "string", enum: mats, description: "Matériau par défaut des tronçons (tableau A.2) : " + Object.entries(D.MATERIAUX).map(([k, m]) => `${k} (${m.nom}${m.enterreSeulement ? ", enterré seulement" : ""})`).join(", ") + "." },
            singulieres: { type: "string", enum: SINGULIERES, description: "forfait : longueur majorée de parametres.forfait % (§ A.6.2) ; tableau : accessoires de chaque tronçon en longueurs équivalentes (tableau A.20) ; gpl1m : 1 m par coude ou robinet (§ A.4.1.2)." },
            forfait: { type: "number", default: 20, description: "Majoration forfaitaire des longueurs, en % (20 % au § A.6.2)." },
            propaneRaccordable: { type: "boolean", default: false, description: "Propane susceptible d'être raccordé plus tard au réseau de gaz naturel : à calculer en gaz H (§ A.4.1, note 2), signalé en alerte." },
            etages: { type: "array", description: "Niveaux du bas vers le haut ; l'indice sert de champ etage aux nœuds. L'altitude (m) sert au contrôle de l'effet de la hauteur sur la pression (NF EN 1775, § 4.5.4), qui n'entre pas dans les pertes de charge : 3 m au-dessus du niveau inférieur si elle manque.", items: { type: "object", required: ["nom"], properties: { nom: { type: "string" }, altitude: { type: "number", description: "Altitude du niveau, en m." } } } }
          }
        },
        noeuds: {
          type: "array",
          items: {
            type: "object", required: ["id", "type"],
            properties: {
              id: { type: "string" },
              nom: { type: "string" },
              type: { type: "string", enum: TYPES, description: "source : compteur, poste de livraison ou citerne ; noeud : dérivation ; detente : poste de détente ; appareil : appareil à gaz, toujours en bout de ligne." },
              etage: { type: "integer", minimum: 0, default: 0, description: "Indice du niveau dans parametres.etages, pour l'effet de la hauteur entre l'origine de la zone et chaque appareil." },
              pression: { type: "number", description: "Source : pression à l'origine propre à ce point, en mbar (sinon parametres.pression). Detente : pression aval, en mbar." },
              dpAdm: { type: "number", description: "Source ou detente : perte de charge admise dans la zone qui part de ce point, en mbar (source : sinon parametres.dpAdm ; detente : 1 mbar par défaut)." },
              qnPoste: { type: "number", description: "Source, en chaufferie : débit nominal du poste de livraison en m³/h, pour la capacité tampon (tableaux A.12 et A.16)." },
              lNourrice: { type: "number", default: 1, description: "Source, en chaufferie : longueur de la nourrice qui compléterait la capacité tampon, en m." },
              categorie: { type: "string", enum: apps, description: "Appareil : " + D.APPAREILS.map(a => `${a.id} (${a.nom}${a.debit != null ? ", " + a.debit + " kW" : a.facteur ? ", 1,3 kW par kW de puissance nominale" : ", donner debit"})`).join(" ; ") + ". Forfaits du tableau A.9." },
              puissance: { type: "number", description: "Appareil de catégorie chauffage : puissance nominale en kW." },
              debit: { type: "number", description: "Appareil de catégorie fabricant : débit calorifique rapporté au PCS, en kW (donnée du fabricant)." },
              nombre: { type: "integer", minimum: 1, default: 1, description: "Appareil : nombre d'appareils identiques desservis depuis ce point." },
              simultane: { type: "boolean", default: true, description: "Appareil, hors logement : fonctionne en même temps que les autres (§ A.5.1.2) ; false pour un appareil de secours." },
              x: { type: "number" }, y: { type: "number" }
            }
          }
        },
        troncons: {
          type: "array",
          items: {
            type: "object", required: ["de", "vers", "longueur"],
            properties: {
              id: { type: "string", description: "Identifiant ; T1, T2... par défaut." },
              de: { type: "string", description: "Nœud amont (côté alimentation)." },
              vers: { type: "string", description: "Nœud aval." },
              longueur: { type: "number", minimum: 0, description: "Longueur réelle en m." },
              materiau: { type: "string", enum: mats, description: "Matériau propre au tronçon (sinon parametres.materiau)." },
              pose: { type: "string", enum: POSES, default: "interieur", description: "Le polyéthylène n'est admis qu'enterré (arrêté du 23 février 2018 modifié, art. 10.1.2 ; en ERP, guide CNPG IG ERP, GZ 7.1.3.1). En ERP, une pose intérieure est comparée aux diamètres admis avant les locaux d'utilisation (GZ 7.2.1)." },
              tube: { type: "string", description: "Tube imposé, par son identifiant \"diamètre extérieur x épaisseur\" en mm du catalogue du matériau (gaz_catalogue), par exemple \"22x1\" en cuivre ; absent : le plus petit tube qui tient la perte admise." },
              accessoires: { type: "object", description: "Avec singulieres = tableau ou gpl1m : nombre de chaque accessoire sur le tronçon.", properties: acc, additionalProperties: false }
            }
          }
        }
      }
    };
  }

  /* ------------------------------------------------------------------ compléter et contrôler */
  function completer(entree) {
    const r = copie(entree), erreurs = [], ajouts = [];
    delete r.format;
    const donnes = (entree && entree.parametres) || {};
    const idCas = donnes.cas != null ? donnes.cas : "logement_limite";
    const cas = D.CAS_ID[idCas];
    if (!cas) erreurs.push(`parametres.cas "${idCas}" inconnu : ${D.CAS.map(c => c.id).join(", ")}.`);
    if (donnes.cas == null) ajouts.push(`parametres.cas = "logement_limite" (valeur par défaut : ${D.CAS_ID.logement_limite.nom})`);
    const base = Object.assign({ pcs: null, propaneRaccordable: false, forfait: 20 }, cas ? cas.parametres : {});
    const p = r.parametres = Object.assign({ cas: idCas }, base, donnes);
    // Un gaz différent de celui du cas sans pression donnée : la pression proposée pour ce gaz.
    if (cas && donnes.gaz != null && donnes.gaz !== cas.parametres.gaz && donnes.pression == null && D.GAZ[donnes.gaz]) {
      p.pression = D.GAZ[donnes.gaz].pOrigine;
      ajouts.push(`parametres.pression = ${p.pression} (pression proposée pour ${D.GAZ[donnes.gaz].nom}, le gaz donné n'étant pas celui du cas)`);
    }
    for (const k of Object.keys(base)) {
      if (donnes[k] != null || (k === "pression" && p.pression !== base.pression)) continue;
      if (k === "pcs") ajouts.push("parametres.pcs : PCS du NF DTU 61.1 P1, § 3.2 (valeur par défaut ; donner celui du distributeur s'il est connu)");
      else if (k === "forfait") { if (p.singulieres === "forfait") ajouts.push(`parametres.forfait = ${base.forfait} % (§ A.6.2)`); }
      else if (k === "propaneRaccordable") { if (p.gaz === "propane") ajouts.push("parametres.propaneRaccordable = false (installation au propane non destinée au gaz naturel)"); }
      else ajouts.push(`parametres.${k} = ${JSON.stringify(base[k])} (${cas && k in cas.parametres ? "valeur du cas " + idCas : "valeur par défaut"})`);
    }
    if (cas && donnes.gaz != null && D.GAZ[donnes.gaz] && D.GAZ[donnes.gaz].gpl !== D.GAZ[cas.parametres.gaz].gpl && donnes.dpAdm == null)
      ajouts.push(`attention : perte admise ${p.dpAdm} mbar reprise du cas ${idCas}, prévu pour un autre gaz ; en GPL, prendre un cas gpl_ ou donner dpAdm (5 % de la pression, § A.4.1.2)`);
    if (!D.GAZ[p.gaz]) erreurs.push(`parametres.gaz "${p.gaz}" inconnu : ${Object.keys(D.GAZ).join(", ")}.`);
    if (!D.MATERIAUX[p.materiau]) erreurs.push(`parametres.materiau "${p.materiau}" inconnu : ${Object.keys(D.MATERIAUX).join(", ")}.`);
    if (!USAGES.includes(p.usage)) erreurs.push(`parametres.usage "${p.usage}" inconnu : ${USAGES.join(", ")}.`);
    if (!BATIMENTS.includes(p.batiment)) erreurs.push(`parametres.batiment "${p.batiment}" inconnu : ${BATIMENTS.join(", ")}.`);
    if (!SINGULIERES.includes(p.singulieres)) erreurs.push(`parametres.singulieres "${p.singulieres}" inconnu : ${SINGULIERES.join(", ")}.`);
    if (!(Number(p.pression) > 0)) erreurs.push("parametres.pression manquante ou nulle (mbar).");
    if (!(Number(p.dpAdm) > 0)) erreurs.push("parametres.dpAdm manquante ou nulle (mbar).");
    if (!Array.isArray(p.etages) || !p.etages.length) p.etages = copie(ETAGES);
    const niv = D.altitudesNiveaux(p.etages);
    p.etages.forEach((e, i) => {
      if (e && !niv.saisie[i]) { e.altitude = niv.alt[i]; if (i > 0) ajouts.push(`parametres.etages[${i}].altitude = ${e.altitude} m (3 m au-dessus du niveau inférieur)`); }
    });
    if (!Array.isArray(r.noeuds)) { erreurs.push("noeuds doit être une liste."); r.noeuds = []; }
    if (!Array.isArray(r.troncons)) { erreurs.push("troncons doit être une liste."); r.troncons = []; }

    const ids = new Set(), types = {};
    r.noeuds.forEach((n, i) => {
      if (n.id == null || n.id === "") { n.id = "N" + (i + 1); ajouts.push(`nœud ${i + 1} sans id : ${n.id}`); }
      n.id = String(n.id);
      if (ids.has(n.id)) erreurs.push(`Deux nœuds portent l'id ${n.id}.`); ids.add(n.id);
      if (!TYPES.includes(n.type)) erreurs.push(`Nœud ${n.id} : type "${n.type}" inconnu (${TYPES.join(", ")}).`);
      types[n.id] = n.type;
      n.etage = Number.isInteger(Number(n.etage)) ? Number(n.etage) : 0;
      if (n.etage < 0 || n.etage >= p.etages.length) erreurs.push(`Nœud ${n.id} : etage ${n.etage} hors des ${p.etages.length} niveaux de parametres.etages.`);
      if (n.nom == null || n.nom === "") n.nom = n.type === "source" ? "Compteur" : n.type === "detente" ? "Détendeur" : n.type === "appareil" ? n.id : "";
      if (n.type === "detente") {
        if (n.pression == null) erreurs.push(`Détendeur ${n.id} : pression aval manquante (mbar).`);
        if (n.dpAdm == null) { n.dpAdm = 1; ajouts.push(`détendeur ${n.id} : dpAdm = 1 mbar en aval (valeur par défaut)`); }
      }
      if (n.type === "appareil") {
        const a = D.APP[n.categorie];
        if (n.categorie == null) erreurs.push(`Appareil ${n.id} : categorie manquante. Catégories : ${D.APPAREILS.map(x => x.id).join(", ")}.`);
        else if (!a) erreurs.push(`Appareil ${n.id} : categorie "${n.categorie}" inconnue. Catégories : ${D.APPAREILS.map(x => x.id).join(", ")}.`);
        else if (a.facteur && !(Number(n.puissance) > 0)) erreurs.push(`Appareil ${n.id} : puissance nominale manquante (kW), nécessaire en catégorie ${n.categorie}.`);
        else if (a.debit == null && !a.facteur && !(Number(n.debit) > 0)) erreurs.push(`Appareil ${n.id} : debit calorifique du fabricant manquant (kW PCS), nécessaire en catégorie ${n.categorie}.`);
        n.nombre = Math.max(1, Math.round(Number(n.nombre) || 1));
        if (p.usage !== "logement" && n.simultane == null) { n.simultane = true; ajouts.push(`appareil ${n.id} : simultane = true (fonctionne en même temps que les autres, § A.5.1.2)`); }
      }
    });
    const tids = new Set();
    r.troncons.forEach((t, i) => {
      if (t.id == null || t.id === "") { let k = i + 1; while (r.troncons.some(u => u.id === "T" + k) || tids.has("T" + k)) k++; t.id = "T" + k; }
      t.id = String(t.id);
      if (tids.has(t.id)) erreurs.push(`Deux tronçons portent l'id ${t.id}.`); tids.add(t.id);
      t.de = String(t.de); t.vers = String(t.vers);
      if (!ids.has(t.de) || !ids.has(t.vers)) erreurs.push(`Tronçon ${t.id} : nœud ${!ids.has(t.de) ? t.de : t.vers} introuvable.`);
      if (!(Number(t.longueur) >= 0) || t.longueur == null) erreurs.push(`Tronçon ${t.id} : longueur manquante ou invalide (m).`);
      t.longueur = Number(t.longueur) || 0;
      const mat = t.materiau || p.materiau;
      if (t.materiau && !D.MATERIAUX[t.materiau]) erreurs.push(`Tronçon ${t.id} : matériau "${t.materiau}" inconnu (${Object.keys(D.MATERIAUX).join(", ")}).`);
      if (t.pose != null && !POSES.includes(t.pose)) erreurs.push(`Tronçon ${t.id} : pose "${t.pose}" inconnue (${POSES.join(", ")}).`);
      if (t.tube != null && D.MATERIAUX[mat] && !D.catalogue(mat).some(c => c.id === cleTube(t.tube)))
        erreurs.push(`Tronçon ${t.id} : tube "${t.tube}" absent du catalogue ${D.MATERIAUX[mat].nom} (tableau A.2). Tubes : ${D.catalogue(mat).map(c => c.id).join(", ")}.`);
      for (const k of Object.keys(t.accessoires || {})) if (!D.A20[k]) erreurs.push(`Tronçon ${t.id} : accessoire "${k}" inconnu (${Object.keys(D.A20).join(", ")}).`);
      if (t.accessoires && Object.keys(t.accessoires).length && p.singulieres === "forfait") ajouts.push(`tronçon ${t.id} : accessoires ignorés, singularités au forfait (parametres.singulieres = tableau pour les compter)`);
      if (types[t.de] === "appareil") erreurs.push(`Tronçon ${t.id} : part de l'appareil ${t.de} ; un appareil termine sa branche.`);
    });
    return { reseau: r, erreurs, ajouts };
  }

  /* ------------------------------------------------------------------ résumé */
  function resumer(r, res, complement) {
    const p = r.parametres, parId = Object.fromEntries(r.noeuds.map(n => [n.id, n]));
    const nomDe = id => (parId[id] && (parId[id].nom || parId[id].id)) || id;
    const erreurs = [...(complement.erreurs || []), ...res.erreurs];
    const hautes = res.alertes.filter(a => a.niveau === "haute");
    const sources = Object.values(res.sources || {});
    const debit = sources.some(s => s.q_kW > 0);
    const g = res.gaz, cas = D.CAS_ID[p.cas];
    const conforme = !erreurs.length && !hautes.length && debit;
    const zoneDe = id => { const t = r.troncons.find(x => x.vers === id), x = t && res.troncons[t.id]; return x ? res.zones[x.zone] : null; };
    const crit = res.critique, zc = crit && zoneDe(crit.noeud);
    return {
      outil: "gaz",
      texte_reference: D.SOURCE + ", formules de Reynouard simplifiées (§ A.6.1)",
      cas: cas ? { id: cas.id, nom: cas.nom, reference: cas.ref } : null,
      gaz: g ? { id: g.id, nom: g.nom, pcs_kwh_m3n: arr(g.pcs, 3), densite_fictive: g.s, plage_appareils_mbar: [g.pMin, g.pMax] } : null,
      conforme,
      verdict: erreurs.length ? `Réseau incomplet ou invalide : ${erreurs.length} erreur${erreurs.length > 1 ? "s" : ""} à corriger.`
        : !debit ? "Aucun appareil relié au point d'alimentation : pas de débit."
        : hautes.length ? `Non conforme ou hors domaine : ${hautes.length} alerte${hautes.length > 1 ? "s" : ""} haute${hautes.length > 1 ? "s" : ""} (perte de charge, pression aux appareils, domaine du DTU ou réglementation : arrêté du 23 février 2018, règlement ERP, guide CNPG IG ERP).`
        : `Conforme au NF DTU 61.1 P7, annexe A : pertes de charge dans la limite admise et pressions des appareils dans la plage du tableau A.1${res.alertes.length ? `, avec ${res.alertes.length} point${res.alertes.length > 1 ? "s" : ""} d'attention` : ""}.`,
      points_alimentation: sources.map(s => ({ id: s.id, nom: s.nom, p_mbar: arr(s.p0, 1), perte_admise_mbar: arr(s.dpAdm, 3), q_kw: arr(s.q_kW, 2), q_m3n_h: arr(s.q_m3h, 3),
        ...(s.q_kgh != null ? { q_kg_h: arr(s.q_kgh, 3) } : {}), ...(s.compteurRef ? { compteur: s.compteur || null, compteur_reference: s.compteurRef } : {}),
        ...(s.tampon ? { capacite_tampon: { reference: s.tampon.ref, a_prevoir_l: arr(s.tampon.vNecessaire_m3 * 1000, 1), dans_les_tubes_l: arr(s.tampon.vTubes_m3 * 1000, 1), manque_l: arr(s.tampon.manque_m3 * 1000, 1),
          ...(s.tampon.manque_m3 > 0 ? { nourrice_di_mm: arr(s.tampon.dNourrice_mm, 0), nourrice_longueur_m: s.tampon.lNourrice } : {}) } } : {}) })),
      zones: Object.values(res.zones || {}).map(z => ({ id: z.id, nom: z.nom, type: (parId[z.id] || {}).type, p_origine_mbar: arr(z.p0, 1), perte_admise_mbar: arr(z.dpAdm, 3), regime: z.regime === "BP" ? "basse pression" : "moyenne pression" })),
      troncons: r.troncons.map(t => {
        const x = res.troncons[t.id];
        if (!x) return { id: t.id, de: t.de, vers: t.vers, calcule: false };
        if (x.vide) return { id: t.id, de: t.de, vers: t.vers, vide: true, remarque: "aucun appareil en aval" };
        return { id: t.id, de: t.de, vers: t.vers, zone: x.zone, materiau: x.materiau, pose: x.pose, q_kw: arr(x.q_kW, 2), q_m3n_h: arr(x.q_m3h, 3), ...(x.q_kgh != null ? { q_kg_h: arr(x.q_kgh, 3) } : {}),
          tube: x.tubeId || null, tube_nom: x.tube || null, calibre: x.calibre || null, di_mm: arr(x.di, 2), ...(x.impose ? { tube_impose: true } : {}), ...(x.sansTube ? { aucun_tube: true } : {}),
          longueur_m: arr(x.longueur, 2), longueur_equivalente_m: arr(x.leq, 2), longueur_de_calcul_m: arr(x.lChemin, 2),
          dp_mbar: arr(x.dp, 4), p_amont_mbar: arr(x.pAmont, 3), p_aval_mbar: arr(x.pAval, 3), v_ms: arr(x.v, 2), q_sur_d: arr(x.qd, 3) };
      }),
      appareils: r.noeuds.filter(n => n.type === "appareil" || n.type === "detente").map(n => {
        const x = res.noeuds[n.id], z = zoneDe(n.id);
        if (!x) return { id: n.id, nom: n.nom, type: n.type, relie: false };
        const o = { id: n.id, nom: n.nom || n.id, type: n.type, alimente_depuis: z ? z.id : null, p_entree_mbar: arr(x.p, 3), pertes_mbar: arr(x.perte, 4), perte_admise_mbar: z ? arr(z.dpAdm, 3) : null,
          ...(x.hauteur ? { denivele_m: arr(x.hauteur.dH, 2), effet_hauteur_mbar: arr(x.hauteur.dp, 3) } : {}) };
        if (n.type === "detente") return { ...o, p_aval_mbar: arr((res.zones[n.id] || {}).p0, 1) };
        const al = res.alertes.filter(a => a.cible === n.id);
        return { ...o, categorie: n.categorie, nombre: Math.max(1, Number(n.nombre) || 1), debit_unitaire_kw: arr(D.debitAppareil(n), 2), ...(p.usage !== "logement" ? { simultane: n.simultane !== false } : {}),
          controle: al.length ? al.map(a => a.texte).join(" ") : z && z.regime === "BP" ? `pression dans la plage ${g.pMin} à ${g.pMax} mbar (tableau A.1) et pertes dans la limite admise` : "moyenne pression : pression admise à vérifier sur la notice" };
      }),
      point_critique: crit ? { id: crit.noeud, nom: nomDe(crit.noeud), pertes_mbar: arr(crit.perte, 4), perte_admise_mbar: zc ? arr(zc.dpAdm, 3) : null, taux_pct: zc ? arr(crit.perte / zc.dpAdm * 100, 1) : null, p_mbar: arr(crit.p, 3),
        chemin: crit.etapes.map(e => ({ troncon: e.troncon, q_kw: arr(e.q_kW, 2), tube: e.tube, longueur_equivalente_m: arr(e.leq, 2), dp_mbar: arr(e.dp, 4), p_aval_mbar: arr(e.p, 3) })) } : null,
      alertes: res.alertes.map(a => ({ niveau: a.niveau, texte: a.texte, ...(a.cible ? { cible: a.cible } : {}) })),
      erreurs,
      hypotheses: res.hypotheses,
      completions: complement.ajouts || []
    };
  }

  function calculer(entree) {
    if (!D) throw new Error("Moteur du NF DTU 61.1 absent (src/dtu611.js).");
    const c = completer(entree || {});
    const res = c.erreurs.length ? { erreurs: [], alertes: [], hypotheses: [], sources: {}, zones: {}, troncons: {}, noeuds: {} } : D.calculer(c.reseau);
    return { reseau: c.reseau, resultat: res, resume: resumer(c.reseau, res, c) };
  }

  // Maison de l'exemple des figures A.19 et A.20 du NF DTU 61.1 P7 (compteur en limite de propriété,
  // 21 mbar, 1 mbar admis, cuivre, débits du fabricant), sans coordonnées. Même exemple que la page.
  function exemple() {
    const app = (id, nom, debit) => ({ id, nom, type: "appareil", etage: 0, categorie: "fabricant", debit, nombre: 1 });
    return {
      projet: "Exemple : maison du NF DTU 61.1 P7, figure A.19",
      parametres: Object.assign({ cas: "logement_limite" }, copie(D.CAS_ID.logement_limite.parametres), { pcs: null, propaneRaccordable: false, etages: copie(ETAGES) }),
      noeuds: [
        { id: "C", nom: "Compteur A", type: "source", etage: 0 },
        { id: "N1", nom: "B", type: "noeud", etage: 0 }, { id: "N2", nom: "C", type: "noeud", etage: 0 },
        app("N3", "Chaudière", 34), app("N4", "Plaque de cuisson", 11), app("N5", "Four", 11)
      ],
      troncons: [
        { id: "T1", de: "C", vers: "N1", longueur: 11 }, { id: "T2", de: "N1", vers: "N3", longueur: 2 },
        { id: "T3", de: "N1", vers: "N2", longueur: 2 }, { id: "T4", de: "N2", vers: "N4", longueur: 1 },
        { id: "T5", de: "N2", vers: "N5", longueur: 3 }
      ]
    };
  }

  /* ------------------------------------------------------------------ catalogue */
  function catalogue() {
    return {
      texte_reference: D.SOURCE,
      cas: D.CAS.map(c => ({ id: c.id, nom: c.nom, reference: c.ref, parametres: c.parametres })),
      gaz: Object.entries(D.GAZ).map(([id, g]) => ({ id, nom: g.nom, densite_fictive: g.s, pcs_kwh_m3n: arr(D.pcsGaz(g), 3), ...(g.pcsMasse ? { pcs_kwh_kg: g.pcsMasse } : {}),
        plage_appareils_mbar: [g.pMin, g.pMax], pression_proposee_mbar: g.pOrigine })),
      appareils: D.APPAREILS.map(a => ({ id: a.id, nom: a.nom, ...(a.debit != null ? { debit_kw: a.debit } : a.facteur ? { debit: "1,3 × puissance nominale (champ puissance)" } : { debit: "donnée du fabricant (champ debit, kW PCS)" }) })),
      materiaux: Object.entries(D.MATERIAUX).map(([id, m]) => ({ id, nom: m.nom, ...(m.enterreSeulement ? { enterre_seulement: true } : {}), tubes: D.catalogue(id).map(c => ({ tube: c.id, nom: c.nom, calibre: c.calibre, di_mm: c.di })) })),
      accessoires: Object.entries(D.A20).map(([id, a]) => ({ id, nom: a.nom, ...(a.robinet ? { robinet: true } : {}) })),
      regles: { basse_pression_max_mbar: D.BP_MAX, q_sur_d_max: D.QD_MAX, compteur: "tableau A.6 : G4 jusqu'à 40 kW, G6 jusqu'à 75 kW, G10 jusqu'à 120 kW" }
    };
  }

  /* ------------------------------------------------------------------ outils
     Chaque outil : nom (préfixe gaz_, unique entre les calculettes B27), titre, rôle, schéma JSON
     de l'entrée, lecture seule ou non, et où il tourne : "partout" (page, serveur MCP, Node) ou
     "page" (il agit sur la page ouverte : synoptique, note). */
  const sansEntree = { type: "object", properties: {}, additionalProperties: false };
  function outils() {
    return [
      { name: P + "catalogue", title: "Catalogue : cas, gaz, appareils, tubes et accessoires", lieu: "partout", lecture: true,
        description: "Rend les cas d'installation et leurs paramètres, les gaz (densité fictive du tableau A.19, PCS, plage des appareils du tableau A.1), les appareils du tableau A.9, les tubes du tableau A.2 par matériau et les accessoires du tableau A.20 du NF DTU 61.1 P7. À lire avant de saisir un réseau.",
        inputSchema: sansEntree, executer: () => catalogue() },
      { name: P + "exemple", title: "Exemple de réseau de gaz", lieu: "partout", lecture: true,
        description: "Rend le réseau de la maison des figures A.19 et A.20 du NF DTU 61.1 P7 au format attendu par gaz_calculer : modèle à recopier.",
        inputSchema: sansEntree, executer: () => exemple() },
      { name: P + "calculer", title: "Calculer les conduites de gaz (NF DTU 61.1 P7)", lieu: "partout", lecture: true,
        description: "Dimensionne les conduites de gaz en aval du compteur, du poste ou du détendeur selon le NF DTU 61.1 P7 (décembre 2008), annexe A : débits, plus petit tube du tableau A.2 qui tient la perte admise, pertes de charge de Reynouard, pressions à l'entrée des appareils (tableau A.1), compteur, capacité tampon, alertes de l'arrêté du 23 février 2018 modifié, du règlement ERP et du guide CNPG IG ERP, effet de la hauteur (NF EN 1775, § 4.5.4). Rend conforme, verdict, alertes citées, hypothèses et valeurs prises par défaut. Ne modifie rien.",
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schema() } }, executer: a => calculer(a && a.reseau).resume }
    ];
  }
  // Outils propres à la page : ils agissent sur le réseau affiché. executer est donné par la page.
  function outilsPage() {
    return [
      { name: P + "lire", title: "Lire le réseau de la page", lieu: "page", lecture: true,
        description: "Rend le réseau de gaz affiché dans la page (celui que l'utilisateur a saisi) et le résumé de son calcul.", inputSchema: sansEntree },
      { name: P + "charger", title: "Charger un réseau dans la page", lieu: "page", lecture: false,
        description: "Remplace le réseau de la page par celui donné, dispose le synoptique s'il n'a pas de coordonnées, recalcule et rend le résumé. Le réseau remplacé reste récupérable par gaz_restaurer.",
        inputSchema: { type: "object", required: ["reseau"], properties: { reseau: schema() } } },
      { name: P + "restaurer", title: "Restaurer le réseau d'avant", lieu: "page", lecture: false,
        description: "Remet dans la page le réseau qu'avait remplacé le dernier gaz_charger.", inputSchema: sansEntree },
      { name: P + "note", title: "Note de calcul", lieu: "page", lecture: true,
        description: "Produit la note de calcul à la charte B27 (page de garde, hypothèses et méthode, appareils, synoptique, débits et compteur, tronçons, chemin le plus défavorisé, pressions aux appareils, capacité tampon, conclusion) pour le réseau de la page, à imprimer en PDF depuis le navigateur. Option affaire : champs de la page de garde (projet, lieu, phase, numero, reference, date, indice, moa, moaAdresse, archi, archiAdresse, etabli, verifie). L'indice ne change qu'à une nouvelle diffusion.",
        inputSchema: { type: "object", properties: {
          affaire: { type: "object", additionalProperties: { type: "string" }, description: "Champs de la page de garde à reprendre (ils restent enregistrés dans la page)." },
          sortie: { type: "string", enum: ["ouvrir", "telecharger", "html", "resume"], default: "ouvrir", description: "ouvrir : la note s'ouvre dans un nouvel onglet (enregistrée en fichier si le navigateur bloque la fenêtre) ; telecharger : fichier .html ; html : rend le HTML complet ; resume : titre, nom de fichier et sommaire seulement." } } } }
    ];
  }

  // Forme publiée (b27-outil.json, tools/list) : sans la fonction executer.
  const publie = o => ({ name: o.name, title: o.title, description: o.description, inputSchema: o.inputSchema, lieu: o.lieu, annotations: { readOnlyHint: o.lecture, ...(o.lecture ? {} : { destructiveHint: false }), idempotentHint: true, openWorldHint: false } });

  function description() {
    return {
      convention: CONVENTION, ...OUTIL,
      pages: [{ url: OUTIL.url + "index.html", titre: "Dimensionnement des conduites de gaz", api: "window.B27", webmcp: true }],
      moteurs: [
        { fichier: "src/api_ia.js", global: "B27_IA", node: "require('./src/api_ia.js')", role: "outils, schémas, calcul et résumé" },
        { fichier: "src/dtu611.js", global: "DTU611", node: "require('./src/dtu611.js')", role: "moteur NF DTU 61.1 P7, annexe A" }
      ],
      mcp: { transport: "stdio", commande: "node src/mcp_serveur.js", versions: ["2026-07-28", "2025-11-25"] },
      outils: [...outils().map(publie), ...outilsPage().map(publie)]
    };
  }

  /* ------------------------------------------------------------------ actions de la page
     À partir de ce que la page fournit : reseau(), resultat(), installer(r, disposer) qui remplace
     le réseau affiché (et le dispose) et rend le nombre de coudes ajoutés, pret(), affaire(champs),
     note() qui rend la NoteB27, cle (stockage local), versionTrace. */
  function actionsPage(page) {
    const AVANT = page.cle + "_avant_ia";
    const courant = c => { const res = page.resultat(); return res ? resumer(page.reseau(), res, c || { erreurs: [], ajouts: [] }) : null; };
    const sansXY = r => r.noeuds.some(n => n.x == null || n.y == null || !isFinite(Number(n.x)) || !isFinite(Number(n.y)));
    const garder = () => { try { localStorage.setItem(AVANT, JSON.stringify(page.reseau())); } catch (e) { /* stockage indisponible */ } };
    return {
      lire: () => ({ reseau: copie(page.reseau()), resume: courant() }),
      charger: ({ reseau } = {}) => {
        if (!reseau || typeof reseau !== "object") return { ok: false, erreurs: ["reseau manquant."] };
        const c = completer(reseau);
        if (c.erreurs.length) return { ok: false, erreurs: c.erreurs, completions: c.ajouts };
        const r = c.reseau, disposer = sansXY(r);
        if (!disposer && r.trace == null) r.trace = page.versionTrace;
        garder();
        const coudes = page.installer(r, disposer) || 0;
        return { ok: true, ...(disposer ? { disposition: "automatique" } : {}),
          ...(coudes ? { coudes_ajoutes: coudes, remarque: `${coudes} coude${coudes > 1 ? "s" : ""} ajouté${coudes > 1 ? "s" : ""} au tracé : tronçon${coudes > 1 ? "s" : ""} de longueur nulle, sans effet sur le calcul.` } : {}),
          resume: courant(c) };
      },
      restaurer: () => {
        let r = null;
        try { r = JSON.parse(localStorage.getItem(AVANT) || "null"); } catch (e) { r = null; }
        if (!r || !Array.isArray(r.noeuds)) return { ok: false, erreurs: ["Aucun réseau à restaurer."] };
        garder();   // le réseau remplacé devient à son tour récupérable
        page.installer(r, false);
        return { ok: true, resume: courant() };
      },
      note: (o = {}) => {
        if (!page.pret()) {
          const res = page.resultat();
          return { ok: false, erreurs: res && res.erreurs.length ? ["Le calcul s'arrête sur une erreur de saisie, à corriger avant la note.", ...res.erreurs] : ["Rien à mettre dans la note : chargez d'abord un réseau relié au point d'alimentation."] };
        }
        if (o.affaire && typeof o.affaire === "object") page.affaire(o.affaire);
        const n = page.note(), html = n.html(), sortie = o.sortie || "ouvrir";
        const fichier = ((n.numero ? "NDC " + n.numero + " - " : "") + n.titre + " - IND " + ((n.a && n.a.indice) || "0") + ".html").replace(/[\\/:*?"<>|]+/g, "_");
        if (sortie === "ouvrir") n.ouvrir();
        else if (sortie === "telecharger") {
          const a = document.createElement("a");
          a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = fichier;
          a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }
        return { ok: true, sortie, titre: n.titre, fichier, octets: html.length, sommaire: (n.toc || []).map(t => t[2]), ...(sortie === "html" ? { html } : {}) };
      }
    };
  }

  /* ------------------------------------------------------------------ dans la page
     Pose window.B27 (même interface sur toutes les calculettes B27) et déclare les outils en
     WebMCP quand le navigateur le propose (document.modelContext, ou navigator.modelContext des
     premières versions de Chrome et Edge). page : ce que fournit la page (voir actionsPage). */
  function brancherPage(page) {
    const actions = actionsPage(page);
    const liste = [...outils(), ...outilsPage().map(o => ({ ...o, executer: actions[o.name.slice(P.length)] }))];
    const parNom = Object.fromEntries(liste.map(o => [o.name, o]));
    const appeler = async (nom, entree) => {
      const o = parNom[nom];
      if (!o) throw new Error(`Outil ${nom} inconnu ici. Outils de la page : ${liste.map(x => x.name).join(", ")}.`);
      return o.executer(entree || {});
    };
    racine.B27 = {
      convention: CONVENTION, outil: OUTIL,
      aide: `Calculette gaz pilotable : B27.outils() liste les outils, B27.appeler(nom, entree) en lance un ; raccourcis B27.exemple(), B27.calculer(reseau), B27.charger(reseau), B27.lire(), B27.restaurer(), B27.note(). Description complète : B27.decrire() ou b27-outil.json à la racine du site.`,
      decrire: description,
      outils: () => liste.map(publie),
      appeler,
      catalogue,
      exemple,
      calculer: reseau => calculer(reseau).resume,
      lire: () => actions.lire({}),
      charger: reseau => actions.charger({ reseau }),
      restaurer: () => actions.restaurer({}),
      note: options => actions.note(options || {})
    };
    const mc = (typeof document !== "undefined" && document.modelContext) || (typeof navigator !== "undefined" && navigator.modelContext);
    let declares = 0;
    if (mc && typeof mc.registerTool === "function") for (const o of liste) {
      try {
        mc.registerTool({ name: o.name, title: o.title, description: o.description, inputSchema: o.inputSchema,
          annotations: { readOnlyHint: o.lecture }, execute: async entree => appeler(o.name, entree) });
        declares++;
      } catch (e) { /* outil déjà déclaré, ou interface différente : window.B27 reste disponible */ }
    }
    racine.B27.webmcp = declares;
    return racine.B27;
  }

  const API = { CONVENTION, OUTIL, schema, completer, resumer, calculer, exemple, catalogue, outils, outilsPage, publie, description, actionsPage, brancherPage };
  if (enNode) module.exports = API;
  else racine.B27_IA = API;
})(typeof window !== "undefined" ? window : this);
