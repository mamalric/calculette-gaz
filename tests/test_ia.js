// Tests du pilotage par une IA : node tests/test_ia.js
// Module des outils (src/api_ia.js), description publiée (b27-outil.json) et serveur MCP
// (src/mcp_serveur.js) piloté comme le ferait un client : ancienne poignée de main initialize,
// puis MCP 2026-07-28 sans état. Repris des tests de la Calculette Eau froide.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const IA = require("../src/api_ia.js");
const D = require("../src/dtu611.js");
let n = 0;
async function test(nom, f) { await f(); n++; console.log("ok -", nom); }
const proche = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} attendu ${b}`);

// Client MCP minimal : un message JSON par ligne, réponse retrouvée par son id.
function client() {
  const p = spawn(process.execPath, [path.join(__dirname, "..", "src", "mcp_serveur.js")], { stdio: ["pipe", "pipe", "pipe"] });
  let tampon = "", id = 0;
  const attente = {}, recus = [];
  p.stdout.setEncoding("utf8");
  p.stdout.on("data", d => {
    tampon += d; let i;
    while ((i = tampon.indexOf("\n")) >= 0) {
      const m = JSON.parse(tampon.slice(0, i)); tampon = tampon.slice(i + 1); recus.push(m);
      if (attente[m.id]) { attente[m.id](m); delete attente[m.id]; }
    }
  });
  return {
    demander: (method, params) => new Promise(ok => { const k = ++id; attente[k] = ok; p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: k, method, ...(params ? { params } : {}) }) + "\n"); }),
    notifier: method => p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method }) + "\n"),
    fermer: () => new Promise(ok => { p.on("exit", code => ok({ code, recus })); p.stdin.end(); })
  };
}
const META = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {}, "io.modelcontextprotocol/clientInfo": { name: "test", version: "1" } };

(async () => {
  await test("exemple des figures A.19 et A.20 : mêmes tubes que le moteur, conforme", () => {
    const r = IA.calculer(IA.exemple()).resume;
    assert.strictEqual(r.conforme, true, r.verdict);
    proche(r.points_alimentation[0].q_kw, 50.5, 1e-9, "débit");
    assert.strictEqual(r.points_alimentation[0].compteur, "G6");
    assert.deepStrictEqual(r.troncons.map(t => t.calibre), [25, 20, 20, 15, 15]);
    const brut = D.calculer(IA.exemple());
    for (const t of r.troncons) proche(t.dp_mbar, brut.troncons[t.id].dp, 1e-4, t.id);
    assert.strictEqual(r.point_critique.nom, "Four");
    assert.ok(r.point_critique.chemin.length === 3);
  });
  await test("réseau incomplet : erreurs lisibles avec les valeurs admises, rien n'est inventé", () => {
    const r = IA.calculer({ noeuds: [{ id: "C", type: "source" }, { id: "A", type: "appareil", categorie: "chauffage" }, { id: "B", type: "appareil", categorie: "jacuzzi" }],
      troncons: [{ de: "C", vers: "A", longueur: 5, tube: "99x1" }, { de: "C", vers: "X" }] }).resume;
    assert.strictEqual(r.conforme, false);
    assert.ok(/invalide/.test(r.verdict));
    assert.ok(r.erreurs.some(e => /puissance nominale/.test(e)));
    assert.ok(r.erreurs.some(e => /jacuzzi/.test(e) && /chauffe_eau/.test(e)), "catégorie inconnue, avec la liste");
    assert.ok(r.erreurs.some(e => /99x1/.test(e) && /22x1/.test(e)), "tube hors catalogue, avec la liste");
    assert.ok(r.erreurs.some(e => /X introuvable/.test(e)));
    assert.ok(r.erreurs.some(e => /longueur/.test(e)));
    assert.ok(r.completions.some(c => /cas = "logement_limite"/.test(c)), "cas par défaut signalé");
  });
  await test("gaz différent du cas : pression proposée pour ce gaz, perte admise signalée", () => {
    const c = IA.completer({ parametres: { cas: "logement_limite", gaz: "propane" }, noeuds: [], troncons: [] });
    assert.strictEqual(c.reseau.parametres.pression, 37);
    assert.ok(c.ajouts.some(a => /perte admise/.test(a) && /gpl_/.test(a)));
  });
  await test("cas de chaufferie : valeurs du cas, simultanéité par défaut, capacité tampon", () => {
    const r = IA.calculer({ parametres: { cas: "chaufferie_300" },
      noeuds: [{ id: "P", nom: "Poste", type: "source", qnPoste: 60 }, { id: "R", type: "detente", pression: 21, dpAdm: 1 }, { id: "K", nom: "Chaudière", type: "appareil", categorie: "fabricant", debit: 300 }],
      troncons: [{ de: "P", vers: "R", longueur: 60 }, { de: "R", vers: "K", longueur: 6 }] }).resume;
    assert.strictEqual(r.conforme, true, r.verdict);
    assert.strictEqual(r.zones.length, 2);
    assert.strictEqual(r.zones.find(z => z.id === "P").regime, "moyenne pression");
    assert.ok(r.points_alimentation[0].capacite_tampon && r.points_alimentation[0].capacite_tampon.a_prevoir_l === 60);
    assert.strictEqual(r.appareils.find(a => a.id === "K").simultane, true);
    assert.ok(r.completions.some(c => /simultane = true/.test(c)));
    assert.ok(r.completions.some(c => /materiau = "acier" \(valeur du cas chaufferie_300\)/.test(c)));
  });
  await test("perte trop forte : non conforme, alerte haute", () => {
    const e = IA.exemple(); e.troncons[0].tube = "16x1";
    const r = IA.calculer(e).resume;
    assert.strictEqual(r.conforme, false);
    assert.ok(r.alertes.some(a => a.niveau === "haute" && /admis/.test(a.texte)));
    assert.strictEqual(r.troncons[0].tube_impose, true);
  });
  await test("ERP sur deux niveaux : contrôles ERP, altitude complétée, effet de la hauteur dans le résumé", () => {
    const e = IA.exemple();
    e.parametres = { cas: "erp", etages: [{ nom: "RDC", altitude: 0 }, { nom: "R+1" }] };
    e.noeuds.forEach(x => { if (x.type === "appareil") x.etage = 1; });
    const { reseau, resume } = IA.calculer(e);
    assert.deepStrictEqual(resume.erreurs, []);
    assert.strictEqual(reseau.parametres.batiment, "erp");
    assert.strictEqual(reseau.parametres.etages[1].altitude, 3);
    assert.ok(resume.completions.some(c => /etages\[1\]\.altitude = 3 m/.test(c)));
    assert.ok(resume.alertes.some(a => a.niveau === "info" && /recevant du public/.test(a.texte)));
    const ap = resume.appareils.find(x => x.type === "appareil");
    assert.strictEqual(ap.denivele_m, 3);
    assert.ok(ap.effet_hauteur_mbar > 0); // gaz naturel qui monte : la pression augmente
    assert.ok(IA.calculer(Object.assign(IA.exemple(), { parametres: { batiment: "erp_petit" } })).resume.erreurs.length === 0);
  });
  await test("schéma : énumérations tirées du moteur, l'exemple n'emploie que des valeurs admises", () => {
    const s = IA.schema();
    assert.deepStrictEqual(s.properties.parametres.properties.batiment.enum, Object.keys(D.BATIMENTS));
    assert.deepStrictEqual(s.properties.parametres.properties.cas.enum, D.CAS.map(c => c.id));
    assert.deepStrictEqual(s.properties.noeuds.items.properties.categorie.enum, D.APPAREILS.map(a => a.id));
    assert.deepStrictEqual(Object.keys(s.properties.troncons.items.properties.accessoires.properties), Object.keys(D.A20));
    for (const x of IA.exemple().noeuds) if (x.categorie) assert.ok(D.APP[x.categorie], x.categorie);
    for (const o of IA.description().outils) assert.ok(/^gaz_[a-z_]+$/.test(o.name) && o.description && o.inputSchema.type === "object", o.name);
  });
  await test("b27-outil.json à jour (node src/mcp_serveur.js --description > b27-outil.json)", () => {
    const publie = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "b27-outil.json"), "utf8"));
    assert.deepStrictEqual(publie, JSON.parse(JSON.stringify(IA.description())));
  });
  await test("serveur MCP, ancienne poignée de main (clients 2025-11-25)", async () => {
    const c = client();
    const ini = await c.demander("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    assert.strictEqual(ini.result.protocolVersion, "2025-11-25");
    assert.ok(ini.result.capabilities.tools && ini.result.serverInfo.name === "calculette-gaz" && ini.result.instructions);
    c.notifier("notifications/initialized");
    const l = await c.demander("tools/list");
    assert.deepStrictEqual(l.result.tools.map(t => t.name), ["gaz_catalogue", "gaz_exemple", "gaz_calculer"]);
    assert.ok(l.result.tools.every(t => t.annotations.readOnlyHint === true && !("lieu" in t)));
    const ex = await c.demander("tools/call", { name: "gaz_exemple", arguments: {} });
    const r = await c.demander("tools/call", { name: "gaz_calculer", arguments: { reseau: ex.result.structuredContent } });
    assert.strictEqual(r.result.isError, false);
    assert.deepStrictEqual(JSON.parse(r.result.content[0].text), r.result.structuredContent, "texte = JSON du contenu structuré");
    proche(r.result.structuredContent.points_alimentation[0].q_kw, 50.5, 1e-9);
    const mauvais = await c.demander("tools/call", { name: "gaz_calculer", arguments: { reseau: { noeuds: [], troncons: [{ de: "A", vers: "B" }] } } });
    assert.strictEqual(mauvais.result.isError, true, "réseau invalide signalé à l'agent");
    const inconnu = await c.demander("tools/call", { name: "gaz_note", arguments: {} });
    assert.strictEqual(inconnu.error.code, -32602, "la note ne se produit que dans la page");
    const methode = await c.demander("resources/list");
    assert.strictEqual(methode.error.code, -32601);
    const fin = await c.fermer();
    assert.strictEqual(fin.code, 0, "fin propre à la fermeture de stdin");
    assert.ok(!fin.recus.some(m => m.id === undefined), "aucune réponse à une notification");
  });
  await test("serveur MCP 2026-07-28 : server/discover, _meta à chaque requête", async () => {
    const c = client();
    const d = await c.demander("server/discover", {});
    assert.deepStrictEqual(d.result.supportedVersions, ["2026-07-28"]);
    assert.strictEqual(d.result.resultType, "complete");
    assert.ok(d.result._meta["io.modelcontextprotocol/serverInfo"].name === "calculette-gaz");
    const l = await c.demander("tools/list", { _meta: META });
    assert.strictEqual(l.result.resultType, "complete");
    assert.strictEqual(l.result.tools.length, 3);
    const r = await c.demander("tools/call", { name: "gaz_calculer", arguments: { reseau: IA.exemple() }, _meta: META });
    assert.strictEqual(r.result.resultType, "complete");
    assert.strictEqual(r.result.structuredContent.conforme, true);
    const v = await c.demander("tools/list", { _meta: { ...META, "io.modelcontextprotocol/protocolVersion": "2099-01-01" } });
    assert.strictEqual(v.error.code, -32022);
    assert.deepStrictEqual(v.error.data, { supported: ["2026-07-28"], requested: "2099-01-01" });
    await c.fermer();
  });
  await test("WebMCP : outils déclarés par registerTool et exécutés comme window.B27", async () => {
    // navigateur simulé : document.modelContext (brouillon W3C) et une page minimale
    const declares = [];
    global.document = { modelContext: { registerTool: o => { declares.push(o); } } };
    const stock = {};
    global.localStorage = { getItem: k => (k in stock ? stock[k] : null), setItem: (k, v) => { stock[k] = String(v); } };
    let reseau = { parametres: { cas: "logement_limite" }, noeuds: [{ id: "C", type: "source", x: 0, y: -75 }], troncons: [] }, resultat = D.calculer(reseau);
    const page = { cle: "essai", versionTrace: 3, reseau: () => reseau, resultat: () => resultat, pret: () => !!(resultat && reseau.troncons.length && !resultat.erreurs.length),
      installer: (r, disposer) => { reseau = r; if (disposer) r.noeuds.forEach((x, i) => { x.x = i * 180; x.y = -75; }); resultat = D.calculer(r); return 0; },
      affaire: () => {}, note: () => { throw new Error("pas de note hors navigateur"); } };
    const B27 = IA.brancherPage(page);
    try {
      assert.deepStrictEqual(declares.map(o => o.name), ["gaz_catalogue", "gaz_exemple", "gaz_calculer", "gaz_lire", "gaz_charger", "gaz_restaurer", "gaz_note"]);
      assert.strictEqual(B27.webmcp, 7);
      assert.ok(declares.every(o => typeof o.execute === "function" && o.inputSchema && typeof o.annotations.readOnlyHint === "boolean"));
      assert.strictEqual(declares.find(o => o.name === "gaz_charger").annotations.readOnlyHint, false);
      const note0 = await B27.appeler("gaz_note", {});
      assert.strictEqual(note0.ok, false, "pas de note sans réseau");
      const ch = await declares.find(o => o.name === "gaz_charger").execute({ reseau: IA.exemple() });
      assert.strictEqual(ch.ok, true); assert.strictEqual(ch.disposition, "automatique");
      proche(ch.resume.points_alimentation[0].q_kw, 50.5, 1e-9);
      assert.ok(JSON.parse(stock.essai_avant_ia).noeuds.length === 1, "réseau remplacé gardé");
      const refus = await B27.appeler("gaz_charger", { reseau: { noeuds: [{ id: "C", type: "compteur" }], troncons: [] } });
      assert.strictEqual(refus.ok, false); assert.ok(refus.erreurs.some(e => /compteur/.test(e)));
      assert.strictEqual(reseau.noeuds.length, 6, "un réseau refusé ne remplace rien");
      const re = await B27.appeler("gaz_restaurer", {});
      assert.strictEqual(re.ok, true); assert.strictEqual(reseau.noeuds.length, 1, "réseau d'avant remis");
      const lu = B27.lire();
      assert.strictEqual(lu.reseau.noeuds.length, 1);
      await assert.rejects(B27.appeler("eau_froide_cvc_calculer", {}), /inconnu ici/);
    } finally { delete global.document; delete global.localStorage; }
  });
  console.log(`${n} tests passés`);
})().catch(e => { console.error(e); process.exit(1); });
