# Calculette Gaz

Calculette web autonome, sans serveur ni build : dimensionnement des conduites de gaz en aval du compteur, du poste de livraison ou du détendeur, jusqu'aux appareils, selon le NF DTU 61.1 P7 (décembre 2008), annexe A. Saisie sur un synoptique, résultats, alertes et note de calcul à la charte B27.

Ouvrir `index.html` (ou `start.bat` pour un serveur local). Tests : `node tests/test_dtu611.js` et `node tests/test_ia.js`. Pilotage par une IA : `llms.txt` et `b27-outil.json`. La fiche du projet est `FICHE.md`.
