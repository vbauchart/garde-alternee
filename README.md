# Garde alternée

Éditeur web du planning de garde Papa / Maman. Le planning est **calculé par
des règles strictes** (jour et heure d'échange hors vacances et en vacances,
zone de vacances, parité des semaines, partage des vacances selon la parité
de l'année). Les règles sont décrites dans [`CONTRAINTES.md`](CONTRAINTES.md).

## Utilisation

Ouvrir `outil/editeur.html` dans un navigateur (ou la version publiée sur
GitHub Pages).

- **Planning 1** : les noms des parents (à la place de « Papa » et
  « Maman »), les règles du planning, et les colonnes (Papa, Maman ou
  les deux) affichées pour ce planning dans le calendrier et le PDF.
  Le réglage « Année » choisit une année **calendaire** (janvier à décembre)
  ou **scolaire** (septembre à août, ex. 2027-2028) pour le calendrier, les
  totaux et les exports ; il vaut pour les deux plannings.
- **Planning 2** (facultatif) : une variante ou le planning de deux autres
  personnes (avec leurs propres noms), réglé de la même façon et
  affichée à côté du planning 1 dans le calendrier (jours différents marqués
  « • », totaux comparés).
- **Calendrier** : l'année choisie, jour par jour, avec les échanges, les
  vacances des trois zones et les jours fériés (en rouge dans les colonnes
  A, B, C). Vacances et fériés sont téléchargés depuis data.gouv.fr à
  l'ouverture (calendrier intégré et fériés calculés en secours hors ligne) ;
  les années proposées sont celles que couvrent les vacances.
- **Télécharger le PDF** : 2 pages A4 paysage (calendrier, règles, totaux,
  signatures).
- **Exporter l'agenda (ICS)…** : choisir le planning (1 ou 2), le parent et
  l'année ; télécharge `garde_<nom du parent>_<année>.ics`, avec un événement
  « Enfants chez … » par période de garde, d'un échange au suivant (heure de
  Paris). Les périodes à cheval sur deux années sont coupées au 1er janvier
  (au 1er septembre en année scolaire).
- **Exporter le JSON / Ouvrir…** : sauvegarder ou recharger la configuration
  (`garde_<année>.json`). Les réglages sont aussi gardés dans le navigateur ;
  « Remettre à zéro » les efface.

## Arborescence

```
outil/editeur.html      Interface (calendrier, réglages, export)
outil/core.js           Calcul du planning par les règles + calendrier scolaire
                        (intégré, ou chargé depuis data.gouv.fr)
outil/impression.js     Mise en page du PDF
outil/jspdf.umd.min.js  Bibliothèque jsPDF
CONTRAINTES.md          Règles du planning
tests/                  Tests unitaires (node --test)
```

`core.js` et `impression.js` fonctionnent aussi avec node. Tests unitaires
(dossier `tests/`, node 18 ou plus, aucune dépendance) :

```bash
node --test
MAJ_REFERENCES=1 node --test tests/references.test.js   # après un changement voulu des résultats
node -e 'const G = require("./outil/core.js"); console.log(G.calculer({}, 2027).total)'
```
