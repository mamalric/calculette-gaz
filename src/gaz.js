/* Calculette Gaz : la page. Relie le synoptique (src/synoptique.js), le moteur (src/dtu611.js)
   et les panneaux, sur le modèle de la Calculette Eau froide. Le calcul se refait à chaque
   modification. */
(function () {
  "use strict";
  const D = window.DTU611, fmt = D.fmt;
  const CLE = "calculette_gaz";
  const $ = id => document.getElementById(id);
  const message = CHARTE.message, esc = CHARTE.esc;
  const H = Synoptique.HAUTEUR_NIVEAU;
  const yNiv = i => -(i * H + H / 2);
  const NB = window.NOTE_B27;

  /* ---------------- modèle */
  const parametresCas = id => Object.assign({ cas: id }, D.CAS_ID[id].parametres);
  function vierge() {
    return {
      projet: "",
      parametres: Object.assign(parametresCas("logement_limite"), { pcs: null, propaneRaccordable: false, etages: [{ nom: "RDC", altitude: 0 }] }),
      noeuds: [{ id: "C", nom: "Compteur", type: "source", etage: 0, x: 0, y: yNiv(0) }],
      troncons: [], trace: Synoptique.VERSION_TRACE
    };
  }
  // Exemple des figures A.19 et A.20 du NF DTU 61.1 P7 : maison, compteur en limite de propriété,
  // 21 mbar, 1 mbar admis, cuivre ; le même réseau sert au pilotage par une IA (src/api_ia.js).
  // Sans coordonnées : le synoptique dispose lui-même les éléments.
  function exemple() { return window.B27_IA.exemple(); }

  let reseau = charger() || vierge();
  let resultat = null;
  function charger() {
    try { const s = localStorage.getItem(CLE); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function memoriser() {
    try { localStorage.setItem(CLE, JSON.stringify(reseau)); } catch (e) { /* stockage indisponible */ }
  }
  const gaz = () => D.GAZ[reseau.parametres.gaz] || D.GAZ.H;
  const logement = () => reseau.parametres.usage === "logement";
  const sources = () => reseau.noeuds.filter(n => n.type === "source");
  const nomNoeud = id => { const n = reseau.noeuds.find(x => x.id === id); return n ? (n.nom || n.id) : id; };
  const MAT_COURT = { cuivre: "Cu", acier: "Acier", acier_mince: "Acier", pe: "PE" };
  const NOM_APP = { cuisson: "Cuisson", chauffe_eau: "Chauffe-eau", chauffe_bains_17: "Chauffe-bains", chauffe_bains_23: "Chauffe-bains",
    chauffe_bains_28: "Chauffe-bains", accu_normal: "Accumulateur", accu_rapide: "Accumulateur", chauffage: "Chaudière", fabricant: "Appareil" };
  function defautAppareil() {
    return logement() ? { nom: "Chaudière", categorie: "chauffage", puissance: 24, nombre: 1 }
      : { nom: "Chaudière", categorie: "fabricant", debit: 50, nombre: 1, simultane: true };
  }

  /* ---------------- synoptique */
  const syn = new Synoptique($("synoptique"), {
    reseau: () => reseau,
    modifie: () => { recalculer(); },
    selection: () => { panneau(); recalculer(false); },
    barre: document.querySelector(".outils"),
    coloration: () => colorer(),
    aide: $("aideMode"),
    message,
    lettreSource: "C", lettreDetente: "D", altitudes: true,
    pictogramme: n => APPAREILS_GAZ_SVG.trace(n.categorie),
    nouveauGroupe: n => { Object.assign(n, defautAppareil()); setTimeout(() => ouvrirBibli(n), 0); },
    nouveauDetendeur: n => { if (!n.nom) n.nom = "Détendeur"; if (n.pression == null) n.pression = D.GAZ[reseau.parametres.gaz] ? gaz().pOrigine : 21; if (n.dpAdm == null) n.dpAdm = 1; },
    nouveauTroncon: t => { t.longueur = 5; },
    etiquette: t => {
      const r = resultat && resultat.troncons[t.id];
      if (!r || r.vide) return { lignes: [t.id], niveau: null };
      const niveau = alerteDe(t.id) || "ok";
      const l1 = `${t.id}  ${r.tube ? (MAT_COURT[r.materiau] || "") + " " + r.tube : "aucun tube"}`;
      const l2 = `${fmt(r.q_kW, 1)} kW${r.dp != null ? "  " + fmt(r.dp, 2) + " mbar" : ""}`;
      return { lignes: [l1, l2], niveau };
    },
    critique: () => affichage === "critique" && resultat && resultat.critique
      ? { troncons: new Set(resultat.critique.etapes.map(e => e.troncon)), noeud: resultat.critique.noeud } : null,
    etatNoeud: n => {
      if (!resultat) return null;
      if (n.type === "source") { const z = resultat.zones[n.id]; return z ? { niveau: alerteDe(n.id), texte: `${fmt(z.p0, 0)} mbar` } : null; }
      if (n.type === "detente") { const z = resultat.zones[n.id]; return z ? { niveau: alerteDe(n.id), texte: `aval ${fmt(z.p0, 0)} mbar` } : null; }
      if (n.type === "appareil") { const x = resultat.noeuds[n.id]; return x ? { niveau: alerteDe(n.id), texte: `${fmt(x.p, 1)} mbar` } : null; }
      return null;
    }
  });

  function alerteDe(id) {
    if (!resultat) return null;
    const a = resultat.alertes.filter(x => x.cible === id);
    if (a.some(x => x.niveau === "haute")) return "haute";
    if (a.some(x => x.niveau === "moyenne")) return "moyenne";
    return null;
  }

  /* ---------------- calcul et affichage */
  function recalculer(sauver = true) {
    resultat = D.calculer(reseau);
    syn.dessiner();
    resultats();
    resultatSelection();
    if (sauver) memoriser();
  }

  const chiffre = (val, lib) => `<div class="chiffre"><div class="val">${val}</div><div class="lib">${lib}</div></div>`;
  const debitTexte = d => `${fmt(d.q_kW, 1)} kW, ${fmt(d.q_m3h, 2)} m³(n)/h${d.q_kgh != null ? ", " + fmt(d.q_kgh, 2) + " kg/h" : ""}`;
  // Appareil à la pression la plus basse (en basse pression), pour les chiffres clés
  function pireAppareil() {
    let pire = null;
    for (const n of reseau.noeuds) {
      const x = resultat.noeuds[n.id];
      if (n.type !== "appareil" || !x) continue;
      const t = reseau.troncons.find(y => y.vers === n.id), r = t && resultat.troncons[t.id];
      if (r && r.regime === "BP" && (!pire || x.p < pire.p)) pire = { p: x.p, nom: n.nom || n.id };
    }
    return pire;
  }

  function resultats() {
    const r = resultat;
    const ss = Object.values(r.sources);
    const pire = pireAppareil();
    const crit = r.critique, zc = crit && r.zones[(r.troncons[crit.etapes[crit.etapes.length - 1].troncon] || {}).zone];
    if (ss.length > 1) {
      $("chiffres").innerHTML = ss.map(s => chiffre(`${fmt(s.q_kW, 1)} kW`, `${esc(s.nom)}, soit ${fmt(s.q_m3h, 2)} m³(n)/h`)).join("") +
        chiffre(pire ? `${fmt(pire.p, 1)} mbar` : "-", pire ? `pression la plus basse : ${esc(pire.nom)}` : "pression la plus basse");
    } else {
      const s = ss[0];
      $("chiffres").innerHTML = chiffre(s && s.q_kW > 0 ? `${fmt(s.q_kW, 1)} kW` : "-", "débit calorifique au point d'alimentation") +
        chiffre(s && s.q_kW > 0 ? (s.q_kgh != null ? `${fmt(s.q_kgh, 2)} kg/h` : `${fmt(s.q_m3h, 2)} m³(n)/h`) : "-", "soit") +
        chiffre(crit && zc ? `${fmt(crit.perte, 2)} mbar` : "-", crit && zc ? `pertes jusqu'à ${esc(nomNoeud(crit.noeud))}, pour ${fmt(zc.dpAdm, 2)} admis` : "pertes au point le plus défavorisé") +
        chiffre(pire ? `${fmt(pire.p, 1)} mbar` : "-", pire ? `pression la plus basse : ${esc(pire.nom)}` : "pression la plus basse") +
        (s && s.compteur ? chiffre(s.compteur, "compteur (tableau A.6)") : "");
    }
    $("blocSources").hidden = ss.length < 2;
    $("tabSources").innerHTML = ss.length > 1 ? `<thead><tr><th>Point d'alimentation</th><th>Pression (mbar)</th><th>Perte admise (mbar)</th><th>Débit (kW)</th><th>(m³(n)/h)</th><th>Compteur</th></tr></thead><tbody>` +
      ss.map(s => `<tr><td class="g">${esc(s.nom)}</td><td>${fmt(s.p0, 0)}</td><td>${fmt(s.dpAdm, 2)}</td><td>${fmt(s.q_kW, 1)}</td><td>${fmt(s.q_m3h, 2)}</td><td class="g">${esc(s.compteur || "-")}</td></tr>`).join("") + "</tbody>" : "";

    const al = [...r.erreurs.map(t => ({ niveau: "haute", texte: t })), ...r.alertes];
    $("alertes").innerHTML = al.length ? al.map(a => `<li class="${a.niveau === "info" ? "" : a.niveau}">${esc(a.texte)}</li>`).join("")
      : (reseau.troncons.length ? `<li class="ok">Aucune alerte : pertes de charge dans la limite admise et pressions des appareils dans la plage du tableau A.1.</li>` : "");

    // Chemin le plus défavorisé
    if (crit) {
      $("bilan").innerHTML = `<p class="hint" style="margin-top:0">${esc(nomNoeud(crit.noeud))} : ${fmt(crit.perte, 2)} mbar de pertes depuis l'origine de sa zone${zc ? `, pour ${fmt(zc.dpAdm, 2)} mbar admis (${fmt(crit.perte / zc.dpAdm * 100, 0)} %)` : ""} ; ${fmt(crit.p, 1)} mbar à l'entrée.</p>` +
        `<div class="tableau"><table class="res"><thead><tr><th>Tronçon</th><th>De, vers</th><th>Débit (kW)</th><th>Tube</th><th>L éq. (m)</th><th>ΔP (mbar)</th><th>P aval (mbar)</th></tr></thead><tbody>` +
        crit.etapes.map(e => `<tr class="clic" data-t="${esc(e.troncon)}"><td>${esc(e.troncon)}</td><td class="g">${esc(nomNoeud(e.de))} vers ${esc(nomNoeud(e.vers))}</td><td>${fmt(e.q_kW, 1)}</td><td class="g">${esc(e.tube || "-")}</td><td>${fmt(e.leq, 2)}</td><td>${fmt(e.dp, 3)}</td><td>${fmt(e.p, 2)}</td></tr>`).join("") + `</tbody></table></div>`;
    } else $("bilan").innerHTML = `<p class="vide">Le chemin apparaît dès qu'un appareil est relié au point d'alimentation.</p>`;

    // Tronçons
    let h = `<thead><tr><th>Tronçon</th><th>De</th><th>Vers</th><th>Débit (kW)</th><th>(m³(n)/h)</th><th>Matériau</th><th>Tube</th><th>Cal.</th><th>di (mm)</th><th>L (m)</th><th>L éq. (m)</th><th>L calcul (m)</th><th>ΔP (mbar)</th><th>P aval (mbar)</th><th>v (m/s)</th></tr></thead><tbody>`;
    for (const t of reseau.troncons) {
      const x = r.troncons[t.id];
      const choisi = syn.sel && syn.sel.type === "troncon" && syn.sel.id === t.id;
      if (!x) { h += `<tr class="clic" data-t="${esc(t.id)}"><td>${esc(t.id)}</td><td class="g">${esc(nomNoeud(t.de))}</td><td class="g">${esc(nomNoeud(t.vers))}</td><td colspan="12" class="g vide">non relié au point d'alimentation</td></tr>`; continue; }
      const cl = alerteDe(t.id) || "";
      h += `<tr class="clic ${choisi ? "choisi" : ""}" data-t="${esc(t.id)}"><td>${esc(t.id)}</td><td class="g">${esc(nomNoeud(t.de))}</td><td class="g">${esc(nomNoeud(t.vers))}</td>
        <td><b>${fmt(x.q_kW, 1)}</b></td><td>${fmt(x.q_m3h, 2)}</td><td class="g">${esc(D.MATERIAUX[x.materiau].nom)}</td>
        <td class="g ${cl}">${x.tube ? esc(x.tube) + (x.impose ? " (imposé)" : "") : x.vide ? "-" : "aucun"}</td><td>${x.calibre || "-"}</td><td>${x.di ? fmt(x.di, 1) : "-"}</td>
        <td>${fmt(x.longueur, 1)}</td><td>${fmt(x.leq, 2)}</td><td>${x.vide ? "-" : fmt(x.lChemin, 2)}</td><td>${x.dp != null ? fmt(x.dp, 3) : "-"}</td><td>${fmt(x.pAval, 2)}</td><td>${x.v != null ? fmt(x.v, 1) : "-"}</td></tr>`;
    }
    $("tabTroncons").innerHTML = reseau.troncons.length ? h + "</tbody>" : `<tbody><tr><td class="vide">Aucun tronçon : tracez le réseau sur le synoptique.</td></tr></tbody>`;

    // Appareils et détendeurs
    const g = gaz();
    let a = `<thead><tr><th>Élément</th><th>Débit (kW)</th><th>Alimenté depuis</th><th>P entrée (mbar)</th><th>Pertes (mbar)</th><th>Admis (mbar)</th><th>Contrôle</th></tr></thead><tbody>`;
    let nb = 0;
    for (const n of reseau.noeuds) {
      if (n.type !== "appareil" && n.type !== "detente") continue;
      const x = r.noeuds[n.id], t = reseau.troncons.find(y => y.vers === n.id), rt = t && r.troncons[t.id];
      if (!x || !rt) continue;
      const z = r.zones[rt.zone];
      nb++;
      const cl = alerteDe(n.id) || "";
      let ctl;
      if (n.type === "detente") ctl = `aval ${fmt(r.zones[n.id].p0, 0)} mbar, ${fmt(r.zones[n.id].dpAdm, 2)} mbar admis`;
      else if (rt.regime === "BP") ctl = x.p >= g.pMin - 1e-9 ? `dans la plage ${g.pMin} à ${g.pMax} mbar` : `sous ${g.pMin} mbar`;
      else ctl = "moyenne pression : voir la notice";
      const k = Math.max(1, Number(n.nombre) || 1);
      a += `<tr class="clic" data-n="${esc(n.id)}"><td class="g">${esc(n.nom || n.id)}${k > 1 ? " (× " + k + ")" : ""}</td><td>${n.type === "appareil" ? fmt(D.debitAppareil(n), 1) : fmt(rt.q_kW, 1)}</td>
        <td class="g">${esc(z ? z.nom : "")}</td><td class="${cl}">${fmt(x.p, 2)}</td><td>${fmt(x.perte, 3)}</td><td>${z ? fmt(z.dpAdm, 2) : "-"}</td><td class="g ${cl}">${esc(ctl)}</td></tr>`;
    }
    $("tabAppareils").innerHTML = nb ? a + "</tbody>" : `<tbody><tr><td class="vide">Aucun appareil relié.</td></tr></tbody>`;
    const tp = ss.filter(s => s.tampon);
    $("blocTampon").innerHTML = tp.map(s => `<p class="hint">${esc(s.nom)} : capacité tampon de ${fmt(s.tampon.vNecessaire_m3 * 1000, 1)} l à prévoir (${esc(s.tampon.ref)}), ${fmt(s.tampon.vTubes_m3 * 1000, 1)} l dans les tubes${s.tampon.manque_m3 > 0 ? `, il manque ${fmt(s.tampon.manque_m3 * 1000, 1)} l : nourrice de ${fmt(s.tampon.dNourrice_mm, 0)} mm sur ${fmt(s.tampon.lNourrice, 1)} m` : " : suffisant"}.</p>`).join("");
    $("hypotheses").innerHTML = r.hypotheses.map(t => `<li>${esc(t)}</li>`).join("");
    resumer(ss, pire, al);
  }

  /* ---------------- couleurs du synoptique */
  let affichage = "critique";
  try { affichage = localStorage.getItem("calculette_gaz_affichage") || "critique"; } catch (e) { /* rien */ }
  $("affichage").value = affichage;
  if ($("affichage").value !== affichage) { affichage = "critique"; $("affichage").value = affichage; }
  $("affichage").addEventListener("change", () => {
    affichage = $("affichage").value;
    try { localStorage.setItem("calculette_gaz_affichage", affichage); } catch (e) { /* rien */ }
    syn.dessiner();
  });
  function colorer() {
    const leg = $("legendeSyn");
    if (affichage === "critique" || !resultat) { leg.innerHTML = affichage === "critique" ? `<span class="pastille-leg" style="background:var(--moyenne)"></span>Chemin le plus défavorisé, jusqu'à l'appareil le plus proche de sa perte admise` : ""; return null; }
    const vt = {};
    let c;
    if (affichage === "materiau") {
      for (const t of reseau.troncons) vt[t.id] = (D.MATERIAUX[t.materiau || reseau.parametres.materiau] || {}).nom;
      c = Synoptique.categories(vt);
    } else if (affichage === "calibre") {
      for (const t of reseau.troncons) { const r = resultat.troncons[t.id]; if (r && r.calibre) vt[t.id] = "calibre " + r.calibre; }
      c = Synoptique.gradue(vt, (a, b) => parseFloat(a.slice(8)) - parseFloat(b.slice(8)));
    } else if (affichage === "vitesse") {
      for (const t of reseau.troncons) { const r = resultat.troncons[t.id]; if (r && r.v != null && !r.vide) vt[t.id] = r.v; }
      c = Synoptique.degrade(vt, v => fmt(v, 1) + " m/s");
    } else {
      // perte cumulée depuis l'origine de la zone, en pourcentage de la perte admise
      for (const t of reseau.troncons) { const r = resultat.troncons[t.id], z = r && resultat.zones[r.zone]; if (r && z && !r.vide) vt["T:" + t.id] = (z.p0 - r.pAval) / z.dpAdm * 100; }
      for (const n of reseau.noeuds) { const x = resultat.noeuds[n.id]; if (n.type === "appareil" && x && x.perte != null) { const t = reseau.troncons.find(y => y.vers === n.id), z = t && resultat.troncons[t.id] && resultat.zones[resultat.troncons[t.id].zone]; if (z) vt["N:" + n.id] = x.perte / z.dpAdm * 100; } }
      c = Synoptique.degrade(vt, v => fmt(v, 0) + " % de l'admis");
    }
    leg.innerHTML = c.barre ? `<span class="item-leg">${esc(c.barre[0])}<span class="barre-degrade" style="background:${Synoptique.DEGRADE}"></span>${esc(c.barre[1])}</span><span class="vide">du plus faible au plus fort</span>` : c.legende.map(([coul, lib]) => `<span class="item-leg"><span class="pastille-leg" style="background:${coul}"></span>${esc(String(lib))}</span>`).join("") || `<span class="vide">Pas encore de résultat à afficher.</span>`;
    if (affichage !== "perte") return { troncons: c.couleurs, noeuds: {} };
    const t = {}, n = {};
    for (const [k, v] of Object.entries(c.couleurs)) { if (k[0] === "T") t[k.slice(2)] = v; else n[k.slice(2)] = v; }
    return { troncons: t, noeuds: n };
  }
  $("bVoirCritique").addEventListener("click", () => {
    if (affichage !== "critique") { $("affichage").value = "critique"; $("affichage").dispatchEvent(new Event("change")); }
    CHARTE.montrerOnglet("reseau");
  });
  for (const tab of ["bilan", "tabTroncons", "tabAppareils"]) $(tab).addEventListener("click", e => {
    const tr = e.target.closest("tr[data-t], tr[data-n]");
    if (!tr) return;
    syn.selectionner(tr.dataset.t ? { type: "troncon", id: tr.dataset.t } : { type: "noeud", id: tr.dataset.n });
    if (tab === "bilan") CHARTE.montrerOnglet("reseau");
  });

  /* ---------------- panneau de sélection */
  function champ(lib, html, aide, pleine) {
    html = html.replace(/^<(input|select)/, `<$1 aria-label="${esc(lib)}"`);
    return `<div class="fld${pleine ? " pleine" : ""}"><span class="intitule"${aide ? ` data-aide="${aide}"` : ""}>${lib}</span>${html}</div>`;
  }
  const opt = (v, lib, val) => `<option value="${esc(v)}" ${String(val) === String(v) ? "selected" : ""}>${esc(lib)}</option>`;
  const ACC_GPL = ["coude45", "coude90", "coude180", "robinetClapet", "robinetPapillon", "vanne"];
  function blocTroncon(t) {
    const p = reseau.parametres, mat = t.materiau || p.materiau;
    let tubes = `<option value="">Automatique</option>`;
    for (const c of D.catalogue(mat)) tubes += opt(c.id, `calibre ${c.calibre} : ${c.nom} (di ${fmt(c.di, 1)})`, t.tube || "");
    let mats = `<option value="">Par défaut (${esc(D.MATERIAUX[p.materiau].nom)})</option>`;
    for (const [id, m] of Object.entries(D.MATERIAUX)) mats += opt(id, m.nom, t.materiau || "");
    let h = `<section class="sel-bloc"><h3>Tronçon ${esc(t.id)} <span class="sel-de">${esc(nomNoeud(t.de))} vers ${esc(nomNoeud(t.vers))}</span></h3><div class="grid2">` +
      champ("Longueur (m)", `<input type="number" min="0" step="0.5" data-t="longueur" value="${t.longueur ?? ""}">`) +
      champ("Pose", `<select data-t="pose">${opt("interieur", "Intérieur", t.pose || "interieur")}${opt("exterieur", "Extérieur, en aérien", t.pose || "interieur")}${opt("enterre", "Enterré", t.pose || "interieur")}</select>`, "pose") +
      champ("Matériau", `<select data-t="materiau">${mats}</select>`, null, true) +
      champ("Tube", `<select data-t="tube">${tubes}</select>`, "tube", true) + `</div>`;
    if (p.singulieres !== "forfait") {
      const cles = p.singulieres === "gpl1m" ? ACC_GPL : Object.keys(D.A20), acc = t.accessoires || {};
      h += `<div class="fld pleine" style="margin-top:10px"><span class="intitule">Accessoires ${p.singulieres === "gpl1m" ? "(1 m chacun, § A.4.1.2)" : "(tableau A.20)"}</span><div class="acc-grille">` +
        cles.map(k => `<label class="acc-ligne">${esc(D.A20[k].nom)}<input type="number" min="0" step="1" data-acc="${k}" value="${Number(acc[k]) || 0}"></label>`).join("") + `</div></div>`;
    }
    return h + `<div id="selRes"></div></section>`;
  }

  function panneau() {
    const el = $("panneau"), sel = syn.sel, p = reseau.parametres;
    if (!sel) {
      el.innerHTML = `<p class="vide" style="margin-top:0">Cliquez un élément du synoptique pour le modifier.</p>
        <p class="vide">Pour saisir : outil Tracer, puis partez du compteur et tracez de nœud en nœud, à angle droit ; un clic sur un tronçon y pose un piquage. Un nœud en bout de ligne devient un appareil par le bouton "Appareil" ; un nœud devient un poste de détente par le bouton "Détendeur", et la pression change en aval. Le bouton "Compteur" ajoute un autre point d'alimentation. Suppr efface l'élément, Échap arrête un tracé.</p>`;
      return;
    }
    const ALERTES = `<ul class="alertes sel-alertes" id="selAlertes"></ul>`;
    if (sel.type === "troncon") {
      const t = reseau.troncons.find(x => x.id === sel.id);
      if (!t) { syn.sel = null; return panneau(); }
      el.innerHTML = ALERTES + blocTroncon(t) + `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer le tronçon</button>`;
      lierTroncon(el, t);
    } else {
      const n = reseau.noeuds.find(x => x.id === sel.id);
      if (!n) { syn.sel = null; return panneau(); }
      const titre = { source: sources().length > 1 ? "Point d'alimentation" : "Compteur ou poste de livraison", detente: "Poste de détente", appareil: "Appareil", noeud: "Nœud" }[n.type] || "Élément";
      const feuille = !reseau.troncons.some(t => t.de === n.id);
      let h = ALERTES + `<section class="sel-bloc"><h3>${titre}</h3><div class="grid2">` + champ("Nom", `<input type="text" data-n="nom" value="${esc(n.nom || "")}">`, null, true);
      if (n.type !== "source") h += champ("Type", `<select data-n="type">${opt("noeud", "Nœud", n.type)}${opt("detente", "Poste de détente", n.type)}${feuille ? opt("appareil", "Appareil", n.type) : ""}</select>`);
      if (n.type === "source") {
        h += champ("Pression (mbar)", `<input type="number" min="0" step="1" data-num="pression" value="${n.pression ?? ""}" placeholder="${fmt(Number(p.pression), 0)} (hypothèses)">`, "pression") +
          champ("Perte admise (mbar)", `<input type="number" min="0" step="0.05" data-num="dpAdm" value="${n.dpAdm ?? ""}" placeholder="${fmt(Number(p.dpAdm), 2)} (hypothèses)">`, "dpadm");
        if (p.usage === "chaufferie") h += champ("Débit nominal du poste (m³/h)", `<input type="number" min="0" step="1" data-num="qnPoste" value="${n.qnPoste ?? ""}">`, "qn") +
          champ("Longueur de nourrice (m)", `<input type="number" min="0" step="0.5" data-num="lNourrice" value="${n.lNourrice ?? ""}" placeholder="1">`);
      }
      if (n.type === "detente") h += champ("Pression aval (mbar)", `<input type="number" min="0" step="1" data-num="pression" value="${n.pression ?? ""}">`, "pression") +
        champ("Perte admise en aval (mbar)", `<input type="number" min="0" step="0.05" data-num="dpAdm" value="${n.dpAdm ?? ""}">`, "dpadm");
      h += `</div>`;
      if (n.type === "source") h += `<p class="hint">Vides, la pression et la perte admise viennent de l'onglet Projet et hypothèses.${p.usage === "chaufferie" ? " Le débit nominal du poste sert au contrôle de la capacité tampon (§ A.5.1.4, § A.5.2.4)." : ""}</p>`;
      if (n.type === "appareil") {
        const a = D.APP[n.categorie] || D.APP.fabricant;
        h += `</section><section class="sel-bloc"><h3>Appareil</h3><div class="app-ligne"><span class="app-ico">${APPAREILS_GAZ_SVG.svg(n.categorie, 26)}</span><span class="app-nom">${esc(a.nom)}<br><span class="hint">${a.debit != null ? a.debit + " kW (tableau A.9)" : a.facteur ? "1,3 kW par kW de puissance nominale (tableau A.9)" : "débit calorifique du fabricant"}</span></span></div>` +
          `<button type="button" class="btn sec petit app-ajout" data-bibli data-ico="echange">Changer d'appareil</button><div class="grid2" style="margin-top:10px">`;
        if (a.facteur) h += champ("Puissance nominale (kW)", `<input type="number" min="0" step="0.5" data-num="puissance" value="${n.puissance ?? ""}">`);
        if (a.debit == null && !a.facteur) h += champ("Débit calorifique PCS (kW)", `<input type="number" min="0" step="0.5" data-num="debit" value="${n.debit ?? ""}">`, "debit");
        h += champ("Nombre", `<input type="number" min="1" step="1" data-num="nombre" value="${n.nombre || 1}">`, "nombre") + `</div>`;
        if (!logement()) h += `<label class="case" style="margin-top:10px"><input type="checkbox" data-simul ${n.simultane !== false ? "checked" : ""}> <span data-aide="simultane">Fonctionne en même temps que les autres</span></label>`;
      }
      h += `</section>`;
      const t = reseau.troncons.find(x => x.vers === n.id);
      if (t) h += blocTroncon(t);
      if (n.type !== "source" || sources().length > 1) h += `<button type="button" class="btn sec petit danger" data-action="supprimer" data-ico="corbeille">Supprimer</button>`;
      el.innerHTML = h;
      el.querySelectorAll("[data-n]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
        const k = inp.dataset.n;
        if (k === "type") { if (!syn.transformer(n.id, inp.value)) inp.value = n.type; else panneauGarde(); return; }
        n[k] = inp.value; recalculer();
      }));
      el.querySelectorAll("[data-num]").forEach(inp => inp.addEventListener("input", () => {
        const k = inp.dataset.num;
        if (inp.value === "") delete n[k]; else n[k] = k === "nombre" ? Math.max(1, Math.round(Number(inp.value) || 1)) : Math.max(0, Number(inp.value) || 0);
        recalculer();
      }));
      const cs = el.querySelector("[data-simul]");
      if (cs) cs.addEventListener("change", () => { n.simultane = cs.checked; recalculer(); });
      const bb = el.querySelector("[data-bibli]");
      if (bb) bb.addEventListener("click", () => ouvrirBibli(n));
      if (t) lierTroncon(el, t);
    }
    const b = el.querySelector("[data-action=supprimer]");
    if (b) b.addEventListener("click", () => syn.supprimer(sel));
    CHARTE.poserIcones(el); CHARTE.poserAides(el);
  }
  function panneauGarde() { const el = $("panneau"), y = el.scrollTop; panneau(); el.scrollTop = y; resultatSelection(); }

  function lierTroncon(el, t) {
    el.querySelectorAll("[data-t]").forEach(inp => inp.addEventListener(inp.tagName === "SELECT" ? "change" : "input", () => {
      const k = inp.dataset.t;
      if (k === "longueur") t.longueur = Math.max(0, Number(inp.value) || 0);
      else if (k === "materiau") { if (inp.value) t.materiau = inp.value; else delete t.materiau; delete t.tube; recalculer(); panneauGarde(); return; }
      else if (k === "tube") { if (inp.value) t.tube = inp.value; else delete t.tube; }
      else if (k === "pose") t.pose = inp.value;
      recalculer();
    }));
    el.querySelectorAll("[data-acc]").forEach(inp => inp.addEventListener("input", () => {
      t.accessoires = t.accessoires || {};
      const v = Math.max(0, Math.round(Number(inp.value) || 0));
      if (v) t.accessoires[inp.dataset.acc] = v; else delete t.accessoires[inp.dataset.acc];
      recalculer();
    }));
  }

  function resultatSelection() {
    if (!syn.sel || !resultat) return;
    const t = syn.sel.type === "troncon" ? reseau.troncons.find(x => x.id === syn.sel.id) : reseau.troncons.find(x => x.vers === syn.sel.id);
    const ul = $("selAlertes");
    if (ul) {
      const ids = new Set([syn.sel.id, t && t.id, t && t.vers].filter(Boolean));
      const al = resultat.alertes.filter(a => ids.has(a.cible));
      ul.innerHTML = al.map(a => `<li class="${a.niveau === "info" ? "" : a.niveau}">${esc(a.texte)}</li>`).join("");
      ul.hidden = !al.length;
    }
    const div = $("selRes");
    if (!div) return;
    const x = t && resultat.troncons[t.id];
    if (!x) { div.innerHTML = `<p class="vide">Tronçon non relié au point d'alimentation.</p>`; return; }
    if (x.vide) { div.innerHTML = `<p class="vide">Pas encore d'appareil en aval.</p>`; return; }
    const z = resultat.zones[x.zone], nd = resultat.noeuds[t.vers];
    const lignes = [
      ["Débit", `<b>${fmt(x.q_kW, 1)} kW</b>, ${fmt(x.q_m3h, 2)} m³(n)/h${x.q_kgh != null ? ", " + fmt(x.q_kgh, 2) + " kg/h" : ""}`],
      ["Longueurs", `${fmt(x.longueur, 1)} m réels, ${fmt(x.sing, 2)} m de singularités, ${fmt(x.leq, 2)} m équivalents`],
      ["Longueur de calcul", `${fmt(x.lChemin, 2)} m, plus long chemin desservi (§ A.4.1.1.1)`],
      ["Tube retenu", x.tube ? `<b>${esc(x.tube)}</b>, calibre ${x.calibre}, di ${fmt(x.di, 1)} mm${x.impose ? " (imposé)" : ""}` : "aucun tube du tableau A.2 ne suffit"],
      ["Perte de charge", x.dp != null ? `${fmt(x.dp, 3)} mbar sur le tronçon (${x.regime === "BP" ? "basse pression" : "moyenne pression"})` : "-"],
      ["Pression", `${fmt(x.pAmont, 2)} mbar en amont, ${fmt(x.pAval, 2)} mbar en aval`],
      ["Vitesse", x.v != null ? `${fmt(x.v, 1)} m/s, Q/D = ${fmt(x.qd, 2)}` : "-"]
    ];
    if (nd && nd.perte != null && z) lignes.push(["Pertes depuis l'origine", `${fmt(nd.perte, 3)} mbar pour ${fmt(z.dpAdm, 2)} admis (${fmt(nd.perte / z.dpAdm * 100, 0)} %)`]);
    div.innerHTML = `<dl class="det">${lignes.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>`;
  }

  /* ---------------- choix de l'appareil (fenêtre) */
  let bibliNoeud = null;
  function ouvrirBibli(n) {
    bibliNoeud = n;
    $("bibliCorps").innerHTML = D.APPAREILS.map(a => `<div class="app-carte${n.categorie === a.id ? " pris" : ""}"><button type="button" class="app-choix" data-cat="${a.id}" title="${esc(a.nom)}">
      <span class="app-ico">${APPAREILS_GAZ_SVG.svg(a.id, 54)}</span><span class="app-carte-nom">${esc(a.nom)}</span>
      <span class="app-carte-det">${a.debit != null ? a.debit + " kW" : a.facteur ? "1,3 × puissance" : "débit du fabricant"}</span></button></div>`).join("");
    $("dlgAppareils").showModal();
  }
  $("bibliCorps").addEventListener("click", e => {
    const b = e.target.closest("[data-cat]"), n = bibliNoeud;
    if (!b || !n) return;
    const avant = NOM_APP[n.categorie];
    n.categorie = b.dataset.cat;
    if (!n.nom || n.nom === avant || n.nom === "Chaudière" || n.nom === "Appareil") n.nom = NOM_APP[n.categorie];
    if (n.categorie === "chauffage" && n.puissance == null) n.puissance = 24;
    if (n.categorie === "fabricant" && n.debit == null) n.debit = 30;
    $("dlgAppareils").close(); recalculer(); panneauGarde();
  });
  $("btnBibliFermer").addEventListener("click", () => $("dlgAppareils").close());

  /* ---------------- hypothèses et niveaux */
  $("pCas").innerHTML = D.CAS.map(c => `<option value="${c.id}">${esc(c.nom)}</option>`).join("");
  $("pGaz").innerHTML = Object.entries(D.GAZ).map(([id, g]) => `<option value="${id}">${esc(g.nom)}</option>`).join("");
  $("pMateriau").innerHTML = Object.entries(D.MATERIAUX).map(([id, m]) => `<option value="${id}">${esc(m.nom)}</option>`).join("");
  $("pBatiment").innerHTML = Object.entries(D.BATIMENTS).map(([id, b]) => `<option value="${id}">${esc(b.nom)}</option>`).join("");
  function parametres() {
    const p = reseau.parametres;
    $("pCas").value = p.cas || "";
    $("pGaz").value = p.gaz; $("pUsage").value = p.usage; $("pBatiment").value = p.batiment;
    $("pPression").value = p.pression ?? ""; $("pDp").value = p.dpAdm ?? "";
    $("pPcs").value = p.pcs ?? ""; $("pPcs").placeholder = fmt(D.pcsGaz(gaz()), 2) + " (DTU)";
    $("pSing").value = p.singulieres; $("pForfait").value = p.forfait ?? 20; $("pMateriau").value = p.materiau;
    $("pRaccordable").checked = !!p.propaneRaccordable;
    $("fldForfait").hidden = p.singulieres !== "forfait";
    $("fldRaccordable").hidden = p.gaz !== "propane";
    const c = D.CAS_ID[p.cas];
    $("aideCas").textContent = c ? `Valeurs du cas : ${D.GAZ[c.parametres.gaz].nom}, ${fmt(c.parametres.pression, 0)} mbar à l'origine, ${fmt(c.parametres.dpAdm, 2)} mbar de perte admise (${c.ref}). Elles restent modifiables ci-dessous.` : "";
    niveaux();
  }
  // Un tube imposé appartient au catalogue de son matériau : quand le matériau par défaut change,
  // les tubes imposés qui n'y sont plus repassent en automatique.
  function purgerTubes() {
    const cat = new Set(D.catalogue(reseau.parametres.materiau).map(c => c.id));
    const purges = reseau.troncons.filter(t => t.tube && !t.materiau && !cat.has(String(t.tube).replace(/\s/g, "").replace(/,/g, ".").replace("×", "x")));
    purges.forEach(t => delete t.tube);
    if (purges.length) message(`Tube imposé remis en automatique sur ${purges.map(t => t.id).join(", ")} : il n'existe pas dans le nouveau matériau.`);
  }
  $("pCas").addEventListener("change", e => {
    const etages = reseau.parametres.etages;
    reseau.parametres = Object.assign(parametresCas(e.target.value), { pcs: null, propaneRaccordable: false, etages });
    purgerTubes(); parametres(); recalculer(); panneau();
  });
  $("pGaz").addEventListener("change", e => {
    const p = reseau.parametres;
    p.gaz = e.target.value; p.pcs = null; p.pression = gaz().pOrigine;
    message(`Pression à l'origine remise à ${p.pression} mbar, celle proposée pour ce gaz ; PCS du DTU.`);
    parametres(); recalculer(); panneau();
  });
  const lies = { pUsage: "usage", pBatiment: "batiment", pSing: "singulieres", pMateriau: "materiau" };
  for (const [id, k] of Object.entries(lies)) $(id).addEventListener("change", e => { reseau.parametres[k] = e.target.value; if (k === "materiau") purgerTubes(); parametres(); recalculer(); panneau(); });
  const nombres = { pPression: "pression", pDp: "dpAdm", pForfait: "forfait", pPcs: "pcs" };
  for (const [id, k] of Object.entries(nombres)) $(id).addEventListener("input", e => {
    reseau.parametres[k] = e.target.value === "" ? (k === "pcs" ? null : 0) : Math.max(0, Number(e.target.value) || 0);
    recalculer(); panneau();
  });
  $("pRaccordable").addEventListener("change", e => { reseau.parametres.propaneRaccordable = e.target.checked; recalculer(); });

  // Un niveau sans altitude est placé 3 m au-dessus du niveau inférieur (règle du moteur), affichée et modifiable.
  function completerAltitudes() {
    const et = reseau.parametres.etages, niv = D.altitudesNiveaux(et);
    et.forEach((e, i) => { if (!niv.saisie[i]) e.altitude = niv.alt[i]; });
  }
  function niveaux() {
    completerAltitudes();
    const et = reseau.parametres.etages;
    $("listeEtages").innerHTML = et.map((e, i) => `<tr><td><input type="text" data-e="${i}" value="${esc(e.nom)}" aria-label="Nom du niveau"></td><td><input type="number" step="0.1" data-a="${i}" value="${esc(String(e.altitude))}" aria-label="Altitude du niveau, en m"></td></tr>`).reverse().join("");
    $("listeEtages").querySelectorAll("input[data-e]").forEach(inp => inp.addEventListener("input", () => { et[Number(inp.dataset.e)].nom = inp.value; recalculer(); }));
    $("listeEtages").querySelectorAll("input[data-a]").forEach(inp => inp.addEventListener("input", () => {
      if (inp.value === "" || !isFinite(Number(inp.value))) return;
      et[Number(inp.dataset.a)].altitude = Number(inp.value); recalculer(); panneau();
    }));
  }
  $("bAjoutEtage").addEventListener("click", () => {
    const et = reseau.parametres.etages;
    et.push({ nom: "R+" + et.length, altitude: Math.round(((Number(et[et.length - 1].altitude) || 0) + D.H_NIVEAU) * 10) / 10 });
    niveaux(); recalculer(); syn.cadrer();
  });
  $("bRetireEtage").addEventListener("click", () => {
    const et = reseau.parametres.etages;
    if (et.length <= 1) return;
    if (reseau.noeuds.some(n => n.etage === et.length - 1)) { message("Ce niveau porte encore des éléments : les déplacer d'abord."); return; }
    et.pop(); niveaux(); recalculer(); syn.cadrer();
  });

  /* ---------------- compteurs, fichiers */
  document.querySelector('.outils [data-action="compteur"]').addEventListener("click", () => {
    const cs = sources();
    if (cs.length === 1 && (cs[0].nom || "Compteur") === "Compteur") cs[0].nom = "Compteur A";
    let x = 0;
    for (const n of reseau.noeuds) x = Math.max(x, syn.emprise(n).x1);
    const lettre = String.fromCharCode(65 + Math.min(25, cs.length));
    const n = { id: syn.nouvelId("N", reseau.noeuds), nom: "Compteur " + lettre, type: "source", etage: 0, x: Math.round((x + 160) / 10) * 10, y: syn.yNiveau(0) };
    reseau.noeuds.push(n);
    syn.sel = { type: "noeud", id: n.id };
    recalculer(); panneau(); syn.cadrer();
    message(`${n.nom} ajouté à droite du réseau : tracez depuis lui le réseau qu'il alimente.`);
  });
  $("bCadrer").addEventListener("click", () => syn.cadrer());

  let cadre = false;
  function remplacer(r) {
    reseau = r;
    if (!reseau.parametres.etages || !reseau.parametres.etages.length) reseau.parametres.etages = [{ nom: "RDC", altitude: 0 }];
    completerAltitudes();
    if (reseau.noeuds.some(n => n.x == null || n.y == null)) syn.disposer(); else syn.normaliser();
    syn.sel = null;
    const s = reseau.noeuds.find(n => n.type === "source"); if (s) syn.sel = { type: "noeud", id: s.id };
    initAffaire(); parametres(); recalculer(); panneau();
    if (!$("onglet-reseau").hidden) syn.cadrer(); else cadre = false;
  }
  $("bNouveau").addEventListener("click", () => { if (confirm("Effacer le réseau en cours ?")) remplacer(vierge()); });
  $("bExemple").addEventListener("click", () => { if (!reseau.troncons.length || confirm("Remplacer le réseau en cours par l'exemple ?")) remplacer(exemple()); });
  $("bEnregistrer").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(Object.assign({ format: "calculette-gaz 1" }, reseau), null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = (reseau.projet || "reseau").replace(/[\\/:*?"<>|]+/g, "_") + " - gaz.json";
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("bOuvrir").addEventListener("click", () => $("fichier").click());
  $("fichier").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      const r = JSON.parse(await f.text());
      if (!r.parametres || !Array.isArray(r.noeuds) || !Array.isArray(r.troncons)) throw new Error();
      delete r.format; remplacer(r);
    } catch (err) { message("Ce fichier n'est pas un réseau de la calculette gaz."); }
  });

  function initAffaire() {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    if (!reseau.affaire.projet && reseau.projet) reseau.affaire.projet = reseau.projet;
    const change = k => { if (k === "projet") reseau.projet = reseau.affaire.projet; memoriser(); };
    NB.formulaireAffaire($("formAffaire"), reseau.affaire, change, ["projet", "lieu", "etabli", "indice"]);
    NB.formulaireAffaire($("formNote"), reseau.affaire, change, ["phase", "numero", "reference", "date", "moa", "moaAdresse", "archi", "archiAdresse", "verifie"]);
  }

  /* ---------------- note de calcul */
  // Complément au style du synoptique de la note : le poste de détente est un carré blanc lettré.
  const STYLE_SYN_GAZ = `<style>.noeud.type-detente .forme{fill:#fff;stroke:#20718f;stroke-width:2}.noeud.type-detente .lettre{fill:#20718f}</style>`;
  function copieSynoptique() {
    // la note montre le réseau sans les couleurs d'étude : dessin repris en mode "réseau défavorisé",
    // dont le surlignage est retiré par la copie
    const avant = affichage;
    affichage = "critique"; syn.dessiner();
    syn.cadrer();
    const boite = document.createElement("div");
    boite.innerHTML = NB.copieSynoptique($("synoptique")).replace(/(<svg[^>]*>)/, "$1" + STYLE_SYN_GAZ);
    affichage = avant; syn.dessiner();
    // le cadrage de la note peut couper le nom du niveau du haut : le descendre dans le cadre
    const s = boite.firstElementChild, vb = (s.getAttribute("viewBox") || "").split(/[\s,]+/).map(Number);
    if (vb.length === 4) s.querySelectorAll(".niveau-nom").forEach(t => {
      const bande = t.previousElementSibling && t.previousElementSibling.previousElementSibling;
      const bas = bande ? Number(bande.getAttribute("y")) + Number(bande.getAttribute("height")) : -Infinity;
      if (Number(t.getAttribute("y")) < vb[1] + 14 && bas > vb[1] + 24) t.setAttribute("y", vb[1] + 14);
    });
    return boite.innerHTML;
  }
  const NOM_MAT = { cuivre: "Cu : cuivre", acier: "Acier : acier", acier_mince: "Acier : acier", pe: "PE : polyéthylène" };
  function noteGaz() {
    const r = resultat, p = reseau.parametres, a = reseau.affaire, g = r.gaz, G = gaz();
    const n = new NoteB27(a, "Dimensionnement des conduites de gaz", "conduites de gaz");
    const ss = Object.values(r.sources).filter(s => s.q_kW > 0);
    const crit = r.critique, zc = crit && r.zones[(r.troncons[crit.etapes[crit.etapes.length - 1].troncon] || {}).zone];
    const pire = pireAppareil();
    const c = D.CAS_ID[p.cas];
    const horsDomaine = !!r.horsDomaine, bat = p.batiment;
    const habitation = !!(D.BATIMENTS[bat] && D.BATIMENTS[bat].habitation), arrete2018 = habitation || bat === "erp_petit";
    const gpl = !!G.gpl, naturel = !G.gpl && !G.air;
    const qTexte = s => s.q_kgh != null ? `${fmt(s.q_kgh, 2)} kg/h` : `${fmt(s.q_m3h, 2)} m³(n)/h`;
    const appareils = reseau.noeuds.filter(x => x.type === "appareil" && r.noeuds[x.id]);
    const nbApp = appareils.reduce((t, x) => t + Math.max(1, Number(x.nombre) || 1), 0);
    const zones = Object.values(r.zones), multiZ = zones.length > 1;
    const detentes = reseau.noeuds.some(x => x.type === "detente" && r.zones[x.id]);
    const al =[...r.erreurs, ...r.alertes.map(x => x.texte)];

    n.titre1("Objet");
    n.para(`La présente note dimensionne les conduites de gaz de l'opération, ${sources().length > 1 ? "des points" : "du point"} d'alimentation jusqu'aux robinets de commande des appareils : débits, diamètres, pertes de charge et pressions à l'entrée des appareils. Elle donne le débit de l'installation${naturel ? " et le compteur à demander au distributeur" : ""}.`);
    if (ss.length > 1) n.chiffresCles([...ss.slice(0, 2).map(s => [fmt(s.q_kW, 1), "kW", `débit calorifique, ${s.nom}`]), [String(nbApp), "", "appareils raccordés"],
      [pire ? fmt(pire.p, 1) : "-", "mbar", pire ? "pression la plus basse : " + pire.nom : "pression la plus basse"]]);
    else if (ss.length) {
      const s = ss[0];
      n.chiffresCles([[fmt(s.q_kW, 1), "kW", "débit calorifique au point d'alimentation"], [qTexte(s).split(" ")[0], qTexte(s).split(" ")[1], "débit " + (gpl ? "massique" : "volumique")],
        [crit && zc ? fmt(crit.perte, 2) : "-", "mbar", crit && zc ? `pertes jusqu'à ${nomNoeud(crit.noeud)}, pour ${fmt(zc.dpAdm, 2)} mbar admis` : "pertes au point le plus défavorisé"],
        [pire ? fmt(pire.p, 1) : "-", "mbar", pire ? "pression la plus basse : " + pire.nom : "pression la plus basse"]]);
    }

    n.titre1("Hypothèses et méthode");
    n.titre2("Textes de référence");
    const textes = [
      "NF DTU 61.1 P7 (décembre 2008), annexe A : dimensionnement des canalisations des logements (§ A.4) et des chaufferies et mini-chaufferies (§ A.5), calcul des pertes de charge (§ A.6).",
      "NF DTU 61.1 P1 (août 2006) : pouvoir calorifique supérieur et densité des gaz (§ 3.2), gammes de pression (§ 3.72).",
      "NF EN 1775 (octobre 2007) : exigences générales de dimensionnement de la tuyauterie de gaz des bâtiments (§ 4.5), dont l'effet de la hauteur sur la pression (§ 4.5.4)."
    ];
    if (arrete2018) textes.push("Arrêté du 23 février 2018 modifié, relatif aux règles techniques et de sécurité applicables aux installations de gaz combustible des bâtiments d'habitation individuelle ou collective : pressions de desserte et emploi du polyéthylène (art. 10.1).");
    if (bat === "erp_petit") textes.push("Règlement de sécurité contre les risques d'incendie et de panique dans les ERP (arrêté du 25 juin 1980 modifié), articles PE 2 § 3 et PE 10 B dans leur rédaction de l'arrêté du 1er décembre 2025 : petits établissements de 5e catégorie assimilés à des logements, 2,16 bar au plus à l'intérieur.");
    if (bat === "erp") {
      textes.push("Règlement de sécurité contre les risques d'incendie et de panique dans les ERP (arrêté du 25 juin 1980 modifié), chapitre GZ dans sa rédaction de l'arrêté du 23 février 2025 : pression de desserte à l'intérieur des bâtiments (GZ 5 § 4), guides approuvés (GZ 3).");
      textes.push("Guide CNPG IG ERP, installations de gaz dans les ERP, édition 1 (janvier 2026), guide approuvé au titre de l'article GZ 3 : coupure automatique au-delà de 400 mbar (GZ 5.4.2), polyéthylène (GZ 7.1.3.1), cuivre (GZ 7.1.3.4), diamètres admis à l'intérieur des ERP (GZ 7.2.1).");
    }
    n.puces(textes);
    if (bat === "erp") n.encadre("établissement recevant du public, hors du domaine du NF DTU 61.1, qui vise les bâtiments d'habitation et leurs dépendances (P7, § 1). Le règlement ERP et le guide CNPG IG ERP ne donnent pas de méthode de dimensionnement : la méthode de l'annexe A, prise en application de la NF EN 1775, est appliquée par extension. Les contrôles du règlement et du guide repris par l'outil sont listés en points d'attention ; les autres dispositions du guide restent à appliquer.", "Domaine", "info");
    else if (bat === "erp_petit") n.encadre("petit établissement de 5e catégorie (PE 2 § 3), dont l'installation suit l'arrêté du 23 février 2018, l'établissement étant assimilé à un logement (PE 10 B § 1 a). Le NF DTU 61.1 visant les bâtiments d'habitation, sa méthode est appliquée à ce titre, par extension.", "Domaine", "info");
    else if (horsDomaine) n.encadre("le bâtiment sort du domaine du NF DTU 61.1, qui vise les bâtiments d'habitation et leurs dépendances (P7, § 1), et de l'arrêté du 23 février 2018. La méthode de l'annexe A, prise en application de la NF EN 1775, est appliquée par extension ; les textes propres à ce bâtiment restent à appliquer.", "Domaine", "info");
    n.titre2("Données d'entrée");
    const lignesD = [];
    if (c) lignesD.push(["Cas d'installation", c.nom, `NF DTU 61.1 P7, ${c.ref}`]);
    lignesD.push(["Gaz distribué", g.nom, "choix du projet"],
      ["Densité fictive s", fmt(g.s, 2), "tableau A.19"],
      ["Pouvoir calorifique supérieur", `${fmt(g.pcs, 2)} kWh/m³(n)`, Number(p.pcs) > 0 ? "valeur saisie" : "NF DTU 61.1 P1, § 3.2"],
      ["Pression à l'origine", `${fmt(Number(p.pression), 0)} mbar`, "origine du réseau calculé, à confirmer par le distributeur"],
      ["Perte de charge admise", `${fmt(Number(p.dpAdm), 2)} mbar`, c ? `NF DTU 61.1 P7, ${c.ref}` : "choix du projet"],
      ["Pression d'alimentation des appareils", `${fmt(g.pMin, 0)} à ${fmt(g.pMax, 0)} mbar`, "tableau A.1"],
      ["Pertes de charge singulières", p.singulieres === "tableau" ? "longueurs équivalentes par accessoire" : p.singulieres === "gpl1m" ? "1 m par coude ou robinet" : `forfait de ${fmt(Number(p.forfait == null ? 20 : p.forfait), 0)} %`, p.singulieres === "tableau" ? "tableau A.20" : p.singulieres === "gpl1m" ? "§ A.4.1.2" : "§ A.6.2"],
      ["Matériau par défaut", D.MATERIAUX[p.materiau].nom, "choix du projet, tableau A.2"],
      ["Usage", { logement: "Logement", chaufferie: "Chaufferie ou mini-chaufferie", tertiaire: "Tertiaire" }[p.usage] || p.usage, "programme"],
      ["Bâtiment", (D.BATIMENTS[p.batiment] || {}).nom || p.batiment, "programme"]);
    n.tableau(["Donnée", "Valeur", "Origine"], lignesD, { largeurs: [34, 30, 36] });
    if (zones.length > 1) n.tableau(["Origine de la zone", "Type", "Pression (mbar)", "Perte admise (mbar)", "Régime"],
      zones.map(z => { const nd = reseau.noeuds.find(x => x.id === z.id); return [z.nom, nd && nd.type === "detente" ? "poste de détente" : "point d'alimentation", fmt(z.p0, 0), fmt(z.dpAdm, 2), z.regime === "BP" ? "basse pression" : "moyenne pression"]; }),
      { droite: [2, 3], largeurs: [26, 22, 16, 16, 20], legende: "Une zone par point d'alimentation et par poste de détente : la pression et la perte admise s'appliquent de son origine jusqu'aux appareils ou détendeurs qu'elle dessert." });
    n.titre2("Méthode");
    const met = [
      logement() ? "Débits : tableau A.8 (un appareil, son débit ; deux, la somme ; au-delà, les deux plus puissants plus la moitié des autres), avec les débits forfaitaires du tableau A.9."
        : "Débits : somme des débits calorifiques des appareils susceptibles de fonctionner en même temps (§ A.5.1.2).",
      "Pertes de charge linéaires par les formules de Reynouard simplifiées du § A.6.1, valables pour Q/D < 150 : en basse pression, ΔP = 2,32 × 10⁴ × s × L × Q^1,82 × D^-4,82 (ΔP en mbar) ; en moyenne pression, PA² - PB² = 48,6 × s × L × Q^1,82 × D^-4,82 (pressions absolues en bar). L longueur en m, Q débit en m³(n)/h, D diamètre intérieur en mm, s densité fictive du tableau A.19.",
      "Longueur de calcul : longueur réelle augmentée des singularités ; chaque tronçon est vérifié sur le plus long chemin qu'il dessert (§ A.4.1.1.1).",
      `Pression à l'entrée de chaque appareil : pression à l'origine de la zone diminuée des pertes du chemin, comparée à la plage du tableau A.1 (${fmt(g.pMin, 0)} à ${fmt(g.pMax, 0)} mbar pour ce gaz).`
    ];
    if (naturel) met.push("Compteur : choisi dans le tableau A.6 d'après le débit calorifique (G4 jusqu'à 40 kW, G6 jusqu'à 75 kW, G10 jusqu'à 120 kW).");
    if (ss.some(s => s.tampon)) met.push("Capacité tampon entre le poste de livraison et la chaufferie : Qn/500 m³ jusqu'à 50 mbar (tableau A.12), Qn/1000 m³ de 50 à 400 mbar (tableau A.16), Qn étant le débit nominal du poste en m³/h ; contenance des tubes selon le tableau A.18.");
    n.puces(met);
    const hyp = r.hypotheses.map(NB.remis);
    if (hyp.length) { n.titre2("Hypothèses de calcul"); n.puces(hyp); }

    n.titre1("Appareils raccordés", true);
    if (appareils.length) {
      const simul = !logement();
      const lignesA = appareils.map(x => {
        const ap = D.APP[x.categorie] || D.APP.fabricant;
        const type = ap.debit != null ? ap.nom + " (forfait)" : ap.facteur ? `Chauffage, ${fmt(Number(x.puissance) || 0, 1)} kW nominaux` : "Débit du fabricant";
        const t = reseau.troncons.find(y => y.vers === x.id), z = t && r.troncons[t.id] && r.zones[r.troncons[t.id].zone];
        return [x.nom || x.id, (p.etages[x.etage] || {}).nom || "", type, String(Math.max(1, Number(x.nombre) || 1)), fmt(D.debitAppareil(x), 1), ...(multiZ ? [z ? z.nom : ""] : []), ...(simul ? [x.simultane === false ? "non" : "oui"] : [])];
      });
      const largA = [24, 12, 32, 10, 14, ...(multiZ ? [16] : []), ...(simul ? [10] : [])], sA = largA.reduce((s, v) => s + v, 0);
      n.tableau(["Appareil", "Niveau", "Débit retenu", "Nombre", "Débit unitaire (kW)", ...(multiZ ? ["Alimenté depuis"] : []), ...(simul ? ["Simultané"] : [])], lignesA,
        { droite: [4], centre: simul ? [3, largA.length - 1] : [3], largeurs: largA.map(v => v * 100 / sA),
          legende: "Débit calorifique rapporté au PCS. Forfaits du tableau A.9, qui ne servent pas à régler les appareils ; chauffage : 1,3 kW par kW de puissance nominale (tableau A.9)." + (simul ? " Simultané : appareil compté dans les débits des tronçons communs (§ A.5.1.2)." : "") });
    } else n.para("Aucun appareil relié.");

    n.titre1("Synoptique");
    n.figureSvg(copieSynoptique(), "Synoptique du réseau : tronçon, matériau et tube, débit calorifique et perte de charge du tronçon ; pression à l'entrée des appareils, à l'origine et en aval de chaque poste de détente.");

    n.titre1("Résultats", true);
    n.titre2(ss.length > 1 ? "Débits aux points d'alimentation" : "Débit au point d'alimentation");
    if (ss.length) n.tableau(["Point d'alimentation", "Pression (mbar)", "Débit (kW)", gpl ? "Débit (kg/h)" : "Débit (m³(n)/h)", ...(naturel ? ["Compteur"] : [])],
      ss.map(s => [s.nom, fmt(s.p0, 0), fmt(s.q_kW, 1), gpl ? fmt(s.q_kgh, 2) : fmt(s.q_m3h, 2), ...(naturel ? [s.compteur || "hors tableau A.6"] : [])]),
      { droite: [1, 2, 3], centre: naturel ? [4] : [], largeurs: naturel ? [32, 16, 16, 18, 18] : [40, 20, 20, 20],
        legende: naturel ? `Compteur : ${ss.some(s => !s.compteur) ? "tableau A.6 ; au-delà de 120 kW, compteur à choisir avec le distributeur." : "tableau A.6."}` : null });
    else n.para("Aucun appareil relié.");

    n.titre2("Tronçons");
    const lignesT = reseau.troncons.map(t => [t, r.troncons[t.id]]).filter(([, x]) => x && !x.vide).map(([t, x]) => [
      t.id, `${nomNoeud(t.de)} vers ${nomNoeud(t.vers)}`, fmt(x.q_kW, 1), fmt(x.q_m3h, 2),
      x.tube ? `${MAT_COURT[x.materiau] || ""} ${x.tube}${x.impose ? " (imposé)" : ""}` : "aucun", x.calibre ? String(x.calibre) : "-",
      fmt(x.longueur, 1), fmt(x.leq, 2), fmt(x.lChemin, 2), x.dp != null ? fmt(x.dp, 3) : "-", fmt(x.pAval, 2)]);
    const mats = [...new Set(reseau.troncons.map(t => r.troncons[t.id]).filter(x => x && !x.vide && x.tube).map(x => x.materiau))];
    n.tableau(["Tronçon", "De, vers", "Q (kW)", "Q (m³(n)/h)", "Tube", "Cal.", "L (m)", "L éq. (m)", "L calcul (m)", "ΔP (mbar)", "P aval (mbar)"], lignesT,
      { droite: [2, 3, 5, 6, 7, 8, 9, 10], largeurs: [7, 19, 7, 9, 13, 6, 7, 8, 9, 8, 7],
        legende: "Q : débit du tronçon ; Cal. : calibre du tableau A.2 ; L éq. : longueur réelle et singularités ; L calcul : longueur équivalente du plus long chemin desservi, de l'origine de la zone (§ A.4.1.1.1) ; ΔP : perte de charge du tronçon ; P aval : pression effective en aval." + (mats.length ? " " + mats.map(m => `${NOM_MAT[m] || m} ${D.MATERIAUX[m].nom.replace(/^\S+\s*/, "")}`).join(" ; ") + "." : "") });

    if (crit) {
      n.titre2("Chemin le plus défavorisé");
      n.para(`Point le plus défavorisé, le plus proche de sa perte admise : ${nomNoeud(crit.noeud)}, avec ${fmt(crit.perte, 3)} mbar de pertes depuis l'origine de sa zone${zc ? `, pour ${fmt(zc.dpAdm, 2)} mbar admis (${fmt(crit.perte / zc.dpAdm * 100, 0)} %)` : ""}, et ${fmt(crit.p, 2)} mbar à son entrée.`);
      n.tableau(["Tronçon", "De, vers", "Q (kW)", "Tube", "L éq. (m)", "ΔP (mbar)", "P aval (mbar)"],
        crit.etapes.map(e => { const x = r.troncons[e.troncon]; return [e.troncon, `${nomNoeud(e.de)} vers ${nomNoeud(e.vers)}`, fmt(e.q_kW, 1), e.tube ? `${x ? MAT_COURT[x.materiau] || "" : ""} ${e.tube}`.trim() : "-", fmt(e.leq, 2), fmt(e.dp, 3), fmt(e.p, 2)]; }),
        { droite: [2, 4, 5, 6], largeurs: [10, 28, 10, 16, 12, 12, 12] });
    }

    n.titre2("Pressions à l'entrée des appareils");
    const lignesP = [], avecH = reseau.noeuds.some(x => r.noeuds[x.id] && r.noeuds[x.id].hauteur);
    for (const x of reseau.noeuds) {
      if (x.type !== "appareil" && x.type !== "detente") continue;
      const nd = r.noeuds[x.id], t = reseau.troncons.find(y => y.vers === x.id), rt = t && r.troncons[t.id];
      if (!nd || !rt) continue;
      const z = r.zones[rt.zone];
      let ctl;
      if (x.type === "detente") ctl = nd.p > r.zones[x.id].p0 ? `détendeur, aval ${fmt(r.zones[x.id].p0, 0)} mbar` : "**pression d'entrée trop basse**";
      else if (rt.regime === "BP") ctl = nd.p >= g.pMin - 1e-9 ? (nd.perte <= z.dpAdm + 1e-9 ? "dans la plage" : "**perte au-delà de l'admis**") : `**sous ${fmt(g.pMin, 0)} mbar**`;
      else ctl = "moyenne pression : voir la notice de l'appareil";
      const h = nd.hauteur ? (nd.hauteur.dp > 0 ? "+" : "") + fmt(nd.hauteur.dp, 2) : x.type === "appareil" ? "0" : "-";
      lignesP.push([x.nom || x.id, ...(multiZ ? [z ? z.nom : ""] : []), fmt(nd.p, 2), fmt(nd.perte, 3), z ? fmt(z.dpAdm, 2) : "-", ...(avecH ? [h] : []), ctl]);
    }
    const kP = multiZ ? 1 : 0, largP = [multiZ ? 22 : 28, ...(multiZ ? [18] : []), multiZ ? 13 : 15, multiZ ? 12 : 14, multiZ ? 12 : 14, ...(avecH ? [12] : []), multiZ ? 23 : 29];
    if (lignesP.length) n.tableau([detentes ? "Appareil ou détendeur" : "Appareil", ...(multiZ ? ["Alimenté depuis"] : []), "P entrée (mbar)", "Pertes (mbar)", "Admis (mbar)", ...(avecH ? ["Hauteur (mbar)"] : []), "Contrôle"], lignesP,
      { droite: avecH ? [1 + kP, 2 + kP, 3 + kP, 4 + kP] : [1 + kP, 2 + kP, 3 + kP], largeurs: largP.map(v => v * 100 / largP.reduce((s, w) => s + w, 0)),
        legende: `Pertes depuis l'origine de la zone ; contrôle de la pression par la plage du tableau A.1 (${fmt(g.pMin, 0)} à ${fmt(g.pMax, 0)} mbar) et de la perte par la perte admise.` + (avecH ? " Hauteur : variation de pression due au dénivelé depuis l'origine de la zone, au plus défavorable (NF EN 1775, § 4.5.4), non comptée dans les pertes et contrôlée à part." : "") });

    const tp = ss.filter(s => s.tampon);
    if (tp.length) {
      n.titre2("Capacité tampon");
      n.tableau(["Poste de livraison", "Qn (m³/h)", "À prévoir (l)", "Dans les tubes (l)", "Manque (l)", "Nourrice"],
        tp.map(s => { const nd = reseau.noeuds.find(x => x.id === s.id) || {}; return [s.nom, fmt(Number(nd.qnPoste), 0), fmt(s.tampon.vNecessaire_m3 * 1000, 1), fmt(s.tampon.vTubes_m3 * 1000, 1), fmt(s.tampon.manque_m3 * 1000, 1), s.tampon.manque_m3 > 0 ? `${fmt(s.tampon.dNourrice_mm, 0)} mm sur ${fmt(s.tampon.lNourrice, 1)} m` : "non nécessaire"]; }),
        { droite: [1, 2, 3, 4], largeurs: [24, 12, 14, 16, 12, 22], legende: "Capacité entre le poste de livraison et la chaufferie : tableaux A.12 et A.16, contenance des tubes selon le tableau A.18 ; nourrice : diamètre intérieur qui apporte le volume manquant sur la longueur indiquée." });
    }
    if (al.length) n.encadre(al.join(" "), "Points d'attention", "info");

    n.titre1("Conclusion");
    const debit = s => `**${fmt(s.q_kW, 1)} kW** (${qTexte(s)})${s.compteur ? ", compteur **" + s.compteur + "** (tableau A.6)" : ""}`;
    const graves = r.erreurs.length + r.alertes.filter(x => x.niveau !== "info").length;
    if (ss.length) n.encadre((ss.length > 1 ? `débits calorifiques : ${ss.map(s => s.nom + " " + debit(s)).join(" ; ")}. ` : `au point d'alimentation, débit calorifique de ${debit(ss[0])}. `) + (graves
      ? "Les diamètres du tableau des tronçons sont à reprendre ou à confirmer au regard des points d'attention."
      : `Les tubes retenus tiennent la perte de charge admise jusqu'à chaque appareil${pire ? ` ; la pression la plus basse, ${fmt(pire.p, 1)} mbar (${pire.nom}), reste dans la plage de ${fmt(g.pMin, 0)} à ${fmt(g.pMax, 0)} mbar du tableau A.1` : ""}.`), "Retenu", graves ? "info" : "ok");
    return n;
  }
  $("bNote").addEventListener("click", () => {
    if (!resultat || !reseau.troncons.length) { message("Rien à mettre dans la note : saisissez d'abord le réseau."); return; }
    if (resultat.erreurs.length) { message("Le calcul s'arrête sur une erreur de saisie, à corriger avant la note : " + resultat.erreurs[0]); return; }
    noteGaz().ouvrir();
  });

  /* ---------------- pastilles, synthèse, à propos, aides */
  function resumer(ss, pire, al) {
    const nH = al.filter(a => a.niveau === "haute").length, nM = al.filter(a => a.niveau === "moyenne").length;
    const p = [];
    const pleins = ss.filter(s => s.q_kW > 0);
    p.push(pleins.length ? { etat: "ok", ico: "flamme", texte: pleins.map(s => fmt(s.q_kW, 1)).join(" / ") + " kW", titre: "Débit calorifique : " + pleins.map(s => `${s.nom} ${debitTexte(s)}`).join(" ; ") }
      : { etat: "attente", ico: "flamme", texte: "Débit", titre: "Pas encore d'appareil relié", onglet: "reseau" });
    if (pire) p.push({ etat: nH ? "ko" : "ok", ico: "jauge", texte: `${fmt(pire.p, 1)} mbar mini`, titre: "Pression la plus basse : " + pire.nom });
    if (reseau.troncons.length) p.push(nH ? { etat: "ko", ico: "echec", texte: `${nH} alerte${nH > 1 ? "s" : ""}` } : nM ? { etat: "ambre", ico: "attention", texte: `${nM} point${nM > 1 ? "s" : ""} d'attention` } : { etat: "ok", ico: "succes", texte: "Aucune alerte" });
    CHARTE.resume(p);
  }

  function synthese() {
    const r = resultat, p = reseau.parametres, a = reseau.affaire || {}, g = gaz();
    const L = [];
    L.push(`Conduites de gaz${a.projet ? " : " + a.projet : ""}${a.lieu ? " (" + a.lieu + ")" : ""}`);
    const c = D.CAS_ID[p.cas];
    L.push(`NF DTU 61.1 P7 (décembre 2008), annexe A, formules de Reynouard (§ A.6)${c ? ", cas : " + c.nom.toLowerCase() : ""}.`);
    L.push(`${g.nom}, PCS ${fmt(r.gaz ? r.gaz.pcs : D.pcsGaz(g), 2)} kWh/m³(n) ; ${fmt(Number(p.pression), 0)} mbar à l'origine, ${fmt(Number(p.dpAdm), 2)} mbar de perte admise ; matériau par défaut ${D.MATERIAUX[p.materiau].nom}.`);
    L.push("");
    const ss = Object.values(r.sources).filter(s => s.q_kW > 0);
    if (!ss.length) { L.push("Pas encore d'appareil relié."); return L.join("\n"); }
    for (const s of ss) L.push(`${s.nom} : ${debitTexte(s)}${s.compteur ? ", compteur " + s.compteur + " (tableau A.6)" : ""}.`);
    L.push("");
    L.push("Tronçons (débit, tube, perte de charge) :");
    for (const t of reseau.troncons) {
      const x = r.troncons[t.id];
      if (!x || x.vide) continue;
      L.push(`- ${t.id}, ${nomNoeud(t.de)} vers ${nomNoeud(t.vers)} : ${fmt(x.q_kW, 1)} kW, ${x.tube ? D.MATERIAUX[x.materiau].nom + " " + x.tube + " (calibre " + x.calibre + ")" : "aucun tube"}, ${fmt(x.dp, 3)} mbar sur ${fmt(x.longueur, 1)} m`);
    }
    L.push("");
    L.push("Pression à l'entrée des appareils :");
    for (const n of reseau.noeuds) { const x = r.noeuds[n.id]; if (n.type === "appareil" && x) L.push(`- ${n.nom || n.id} : ${fmt(x.p, 2)} mbar (${fmt(x.perte, 3)} mbar de pertes)`); }
    const al = [...r.erreurs, ...r.alertes.map(x => x.texte)];
    if (al.length) { L.push(""); L.push("Points d'attention :"); al.forEach(t => L.push("- " + t)); }
    return L.join("\n");
  }

  const APROPOS = {
    versions: [
      { v: "v4", date: "2026-12-14", titre: "Passage jour / nuit animé",
        texte: "Le passage du thème clair au thème sombre s'ouvre en cercle depuis le bouton et le soleil et la lune se remplacent, comme dans la Bible technique. Le choix est désormais commun à tous les outils." },
      { v: "v3", date: "2026-12-14", titre: "Boutons en icônes",
        texte: "En haut de la page, Ouvrir, Enregistrer, Synthèse et Note de calcul ne montrent plus que leur icône (le nom s'affiche au survol), le pilotage par une IA a sa propre icône, dont la couleur et la pastille disent l'état, et les boutons ne tournent plus au survol." },
      { v: "v2", date: "2026-11-30", titre: "Hors habitation et effet de la hauteur",
        texte: "Bâtiments ERP et petits ERP de 5e catégorie : contrôles du règlement ERP (GZ 5 § 4, PE 10 B) et du guide CNPG IG ERP (coupure automatique au-delà de 400 mbar, polyéthylène, cuivre, diamètres admis à l'intérieur) ; méthode du DTU appliquée par extension, prise en application de la NF EN 1775. Effet de la hauteur sur la pression contrôlé appareil par appareil (NF EN 1775, § 4.5.4), avec l'altitude des niveaux. Note : textes de référence selon le bâtiment, légende des tableaux gardée avec son tableau à l'impression." },
      { v: "v1", date: "2026-11-29", titre: "Première version",
        texte: "Réseau de gaz en aval du compteur ou du poste de détente, saisi sur un synoptique : appareils, nœuds, postes de détente, tronçons. Débits des tableaux A.8 et A.9, pertes de charge de Reynouard en basse et moyenne pression, calibres du tableau A.2, pressions aux appareils (tableau A.1), compteur, capacité tampon des chaufferies, alertes de l'arrêté du 23 février 2018, synthèse à copier, note de calcul à la charte B27 (page de garde, sommaire, hypothèses, synoptique, résultats), enregistrement du réseau et pilotage par une IA (window.B27, WebMCP, serveur MCP, llms.txt)." }
    ],
    outil: [["Domaine", "installations de gaz des bâtiments d'habitation et de leurs dépendances, en aval de l'organe de coupure générale (NF DTU 61.1 P7, § 1 et § A.1) ; en ERP et hors habitation, la méthode s'applique par extension, avec les contrôles du règlement ERP et du guide CNPG IG ERP"],
      ["Contrôle du moteur", "node tests/test_dtu611.js et node tests/test_ia.js"],
      ["Pilotage par une IA", "llms.txt et b27-outil.json à la racine ; window.B27 dans la page ; serveur MCP local : node src/mcp_serveur.js"]],
    methode: `<p><b>Débits.</b> En logement, tableau A.8 : un appareil, son débit ; deux, la somme ; au-delà, les deux plus puissants plus la moitié des autres, avec les débits forfaitaires du tableau A.9. En chaufferie ou hors domaine, somme des appareils qui fonctionnent en même temps (§ A.5.1.2). Débit volumique : débit calorifique divisé par le PCS.</p>
      <p><b>Pertes de charge.</b> Formules de Reynouard simplifiées du § A.6.1 : ΔP = 2,32·10⁴ s L Q<sup>1,82</sup> D<sup>-4,82</sup> en basse pression (mbar), P<sub>A</sub>² - P<sub>B</sub>² = 48,6 s L Q<sup>1,82</sup> D<sup>-4,82</sup> en moyenne pression (bar absolus), valables pour Q/D &lt; 150. Singularités au forfait de 20 %, au tableau A.20 ou à 1 m par coude ou robinet en GPL.</p>
      <p><b>Calibres.</b> Chaque tronçon reçoit le plus petit tube du tableau A.2 qui tient la perte admise sur la longueur du plus long chemin qu'il dessert (§ A.4.1.1.1) ; la pression est ensuite vérifiée à chaque appareil. Perte admise : tableau A.7 après compteur, 1 ou 5 mbar en chaufferie, 5 % de la pression en GPL.</p>
      <p><b>Formule et abaques.</b> Le DTU admet trois méthodes ; l'outil applique la formule. L'abaque de la figure A.16 est plus prudent aux calibres 15 et 20 et peut y donner un calibre au-dessus.</p>`,
    sources: [
      ["Méthode de calcul", "NF DTU 61.1 P7 (décembre 2008), annexe A : § A.4 (logements), § A.5 (chaufferies), § A.6 (pertes de charge)"],
      ["Gaz et pressions", "NF DTU 61.1 P7, tableaux A.1 et A.19 ; NF DTU 61.1 P1 (août 2006), § 3.2 (PCS) et § 3.72 (gammes de pression)"],
      ["Débits", "NF DTU 61.1 P7, tableaux A.8 et A.9"],
      ["Tubes et accessoires", "NF DTU 61.1 P7, tableaux A.2 et A.20"],
      ["Compteur, capacité tampon", "NF DTU 61.1 P7, tableaux A.6, A.12, A.16 et A.18"],
      ["Réglementation", "Arrêté du 23 février 2018 modifié, art. 10.1 : 4 bar, 400 mbar en collectif, 50 mbar dans les logements des collectifs, polyéthylène"],
      ["ERP", "Règlement ERP (arrêté du 25 juin 1980 modifié) : GZ 3 et GZ 5 § 4 (arrêté du 23 février 2025), PE 2 § 3 et PE 10 B (arrêté du 1er décembre 2025) ; guide CNPG IG ERP, édition 1 (janvier 2026) : GZ 5.4.2, 7.1.3.1, 7.1.3.4, 7.2.1"],
      ["Exigences générales, hauteur", "NF EN 1775 (octobre 2007), § 1.1 et § 4.5 ; densités du NF DTU 61.1 P1, § 3.2"]
    ]
  };
  const AIDES_PAGE = {
    cas: { titre: "Cas d'installation", texte: "<p>Choisit d'un coup le gaz, la pression à l'origine, la perte de charge admise, la règle de débit et le matériau, selon le DTU : tableau A.7 après compteur (selon le type d'immeuble et la place du compteur), figures A.22 et A.24 en chaufferie, § A.4.1.2 et § A.4.2.2 en GPL.</p><p>Chaque valeur reste modifiable ensuite.</p>" },
    pcs: { titre: "Pouvoir calorifique supérieur", texte: "<p>Sert à passer du débit calorifique (kW) au débit volumique (m³(n)/h) des formules. Vide, l'outil prend la valeur du NF DTU 61.1 P1, § 3.2 : gaz H proche de 11,5 kWh/m³(n), gaz L proche de 10,3. Saisir la valeur du distributeur si on la connaît.</p>" },
    usage: { titre: "Usage", texte: "<p><b>Logement</b> : débits du tableau A.8, avec les forfaits du tableau A.9.</p><p><b>Chaufferie</b> : somme des appareils qui fonctionnent en même temps (§ A.5.1.2), contrôle de la capacité tampon.</p><p><b>Tertiaire</b> : même règle que la chaufferie, hors domaine du DTU ; la NF EN 1775 (§ 4.5.1, note) admet un débit maximal inférieur à la somme des débits unitaires.</p>" },
    batiment: { titre: "Bâtiment", texte: "<p><b>Habitation</b> : arrêté du 23 février 2018 modifié (art. 10.1) : 4 bar au plus, coupure de sur-débit au-delà de 400 mbar en collectif, 50 mbar au plus dans les logements des collectifs.</p><p><b>Petit ERP</b> : 5e catégorie sans locaux à sommeil, ou local professionnel d'un immeuble d'habitation ou de bureaux, au plus 19 personnes du public (PE 2 § 3) : arrêté de 2018, l'établissement étant assimilé à un logement, et 2,16 bar au plus à l'intérieur (PE 10 B § 1 a).</p><p><b>ERP</b> : règlement ERP (GZ 5 § 4 : 4 bar ; au-delà de 400 mbar, dispositions complémentaires) et guide CNPG IG ERP (coupure automatique, polyéthylène, cuivre limité à 28 mm au-delà de 400 mbar, diamètres admis à l'intérieur).</p><p>Hors habitation, le NF DTU 61.1 s'applique par extension.</p>" },
    pression: { titre: "Pression", texte: "<p>Pression effective à l'origine de la zone : sortie du compteur, du poste de livraison ou du détendeur. 21 mbar en gaz naturel H dans les exemples et abaques du DTU. Au-delà de 50 mbar, le calcul passe en moyenne pression (NF DTU 61.1 P1, § 3.72).</p>" },
    dpadm: { titre: "Perte de charge admise", texte: "<p>Perte totale admise entre l'origine de la zone et chaque appareil. Tableau A.7 après compteur : 0,5 ou 1 mbar selon l'immeuble et la place du compteur. Chaufferie : 1 mbar sous 21 mbar, 5 mbar sous 300 mbar. GPL : 5 % de la pression en basse pression, 100 mbar sous 500 mbar.</p>" },
    singulieres: { titre: "Singularités", texte: "<p><b>Forfait</b> : longueur réelle majorée de 20 % (§ A.4.1.1, note ; § A.6.2).</p><p><b>Tableau A.20</b> : chaque accessoire compté en longueur équivalente, selon le calibre.</p><p><b>GPL</b> : 1 m de canalisation par coude ou robinet (§ A.4.1.2).</p>" },
    simultane: { titre: "Fonctionnement simultané", texte: "<p>En chaufferie, le débit pris en compte est celui des appareils susceptibles de fonctionner en même temps (§ A.5.1.2). Décocher un appareil de secours : il ne compte plus dans les débits, sauf sur son propre tronçon.</p>" },
    qn: { titre: "Débit nominal du poste", texte: "<p>Débit nominal du poste de livraison, mesuré sous la pression aval maximale de service. La canalisation entre le poste et la chaufferie doit offrir une capacité tampon de Qn/500 m³ jusqu'à 50 mbar (tableau A.12), Qn/1000 m³ de 50 à 400 mbar (tableau A.16).</p>" },
    pose: { titre: "Pose", texte: "<p>Le polyéthylène est interdit à l'intérieur des bâtiments, en aérien (sauf remontée en façade protégée) et enterré sous un bâtiment (arrêté du 23 février 2018 modifié, art. 10.1.2). En ERP, il sert seulement aux canalisations enterrées extérieures aux bâtiments, avec une remontée protégée d'au plus 2 m le long d'une façade (guide CNPG IG ERP, GZ 7.1.3.1).</p><p>En ERP, une canalisation posée à l'intérieur est comparée aux diamètres intérieurs admis avant les locaux d'utilisation (GZ 7.2.1).</p>" },
    tube: { titre: "Tube", texte: "<p>Automatique : le plus petit tube du tableau A.2 qui tient la perte admise. Un tube imposé est gardé tel quel ; si la perte devient trop forte, une alerte le dit.</p>" },
    debit: { titre: "Débit calorifique", texte: "<p>Débit calorifique nominal de l'appareil, rapporté au PCS, donné par le fabricant (kW). Pour une chaudière décrite par sa puissance utile, choisir plutôt \"Chauffage\" : le tableau A.9 compte 1,3 kW par kW de puissance nominale.</p>" },
    nombre: { titre: "Nombre", texte: "<p>Appareils identiques desservis depuis ce point : chacun compte comme un appareil dans les débits.</p>" }
  };

  /* ---------------- démarrage */
  CHARTE.poserIcones();
  CHARTE.initTheme();
  CHARTE.initAide(AIDES_PAGE);
  CHARTE.initModales({ apropos: APROPOS, synthese });
  if (!reseau.parametres.etages || !reseau.parametres.etages.length) reseau.parametres.etages = [{ nom: "RDC", altitude: 0 }];
  completerAltitudes();
  initAffaire();
  parametres();
  syn.normaliser();
  if (!syn.sel) { const s = reseau.noeuds.find(n => n.type === "source"); if (s) syn.sel = { type: "noeud", id: s.id }; }
  recalculer(false);
  panneau();
  CHARTE.initOnglets("calculette_gaz_onglet", id => { if (id === "reseau" && !cadre) { cadre = true; requestAnimationFrame(() => syn.cadrer()); } });

  /* ---------------- pilotage par une IA : window.B27 et outils WebMCP (src/api_ia.js, convention
     b27-outil 1). Un agent lit, charge ou calcule un réseau et produit la note. */
  function affaireIA(champs) {
    reseau.affaire = NB.affaireParDefaut(reseau.affaire);
    for (const [k] of NB.CHAMPS_AFFAIRE) if (champs[k] != null) reseau.affaire[k] = String(champs[k]);
    if (champs.projet != null) reseau.projet = reseau.affaire.projet;
    memoriser(); initAffaire();
  }
  if (window.B27_IA) window.B27_IA.brancherPage({
    cle: CLE, versionTrace: Synoptique.VERSION_TRACE,
    reseau: () => reseau, resultat: () => resultat,
    installer: (r, disposer) => { reseau = r; const k = disposer ? syn.disposer() : 0; remplacer(r); return k; },
    pret: () => !!(resultat && reseau.troncons.length && !resultat.erreurs.length),
    affaire: affaireIA,
    note: () => noteGaz()
  });
})();
