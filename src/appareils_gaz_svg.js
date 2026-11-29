/* Pictogrammes des appareils à gaz, au trait sur une grille de 24 (même manière que les icônes de la
   charte et que les appareils sanitaires de l'eau froide). Une catégorie du tableau A.9 du
   NF DTU 61.1 P7 par pictogramme. Global APPAREILS_GAZ_SVG. */
(function (racine) {
  "use strict";
  // Petite flamme, dessinée pour la grille de 24 (centre vers 12, 13)
  const flamme = (dx, dy, k) => `<path transform="translate(${dx} ${dy}) scale(${k})" d="M12 18c-2.5 0-4-1.8-4-3.9 0-1.8 1.1-3 2.2-4.2.8-.9 1.5-2 1.8-3.6 1.1 1 1.9 2 2.5 3.2.7 1.4 1.5 2.6 1.5 4.3 0 2.4-1.6 4.2-4 4.2z"/>`;
  const TRACES = {
    // table de cuisson vue en plan : quatre brûleurs
    cuisson: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.2" cy="8.2" r="2.6"/><circle cx="15.8" cy="8.2" r="2.6"/><circle cx="8.2" cy="15.8" r="2.6"/><circle cx="15.8" cy="15.8" r="2.6"/>',
    // chauffe-eau mural, vu de face : caisson, flamme, deux raccords
    chauffe_eau: '<rect x="6" y="2.5" width="12" height="15" rx="2"/>' + flamme(3.6, 2.2, 0.7) + '<path d="M9.5 17.5V21.5M14.5 17.5V21.5"/>',
    // chauffe-bains : caisson plus large, trois raccords
    chauffe_bains: '<rect x="4" y="2.5" width="16" height="15" rx="2"/>' + flamme(3.6, 2.2, 0.7) + '<path d="M8 17.5V21.5M12 17.5V21.5M16 17.5V21.5"/>',
    // accumulateur : ballon vertical, flamme en pied
    accu: '<rect x="7" y="2" width="10" height="17" rx="4"/><path d="M7 7h10"/>' + flamme(5.4, 9, 0.55) + '<path d="M9 19v2.5M15 19v2.5"/>',
    // chaudière : caisson, bandeau de commande, flamme, départ et retour
    chauffage: '<rect x="5" y="2" width="14" height="17" rx="2"/><path d="M8 5.5h8"/>' + flamme(3.6, 3.4, 0.7) + '<path d="M9 19v2.5M15 19v2.5"/>',
    // appareil défini par son fabricant : caisson bas, flamme
    fabricant: '<rect x="3" y="6" width="18" height="14" rx="2"/>' + flamme(3.6, 3.2, 0.7) + '<path d="M7 3.5h10"/>'
  };
  // Catégorie du moteur vers son pictogramme
  const CATEGORIE = { cuisson: "cuisson", chauffe_eau: "chauffe_eau", chauffe_bains_17: "chauffe_bains", chauffe_bains_23: "chauffe_bains",
    chauffe_bains_28: "chauffe_bains", accu_normal: "accu", accu_rapide: "accu", chauffage: "chauffage", fabricant: "fabricant" };
  function trace(categorie) { return TRACES[CATEGORIE[categorie] || "fabricant"]; }
  function svg(categorie, taille) {
    const t = taille || 24;
    return `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${trace(categorie)}</svg>`;
  }
  racine.APPAREILS_GAZ_SVG = { TRACES, CATEGORIE, trace, svg };
})(this);
