# CLAUDE.md — mémoire du projet « garde-alternee »

Guide de maintenance pour les agents (Claude, etc.). À lire avant toute
modification. Les règles métier font foi dans `CONTRAINTES.md` ; l'usage dans
`README.md`. **Toute évolution des règles doit mettre à jour les trois :
`core.js`, `CONTRAINTES.md` et, si visible pour l'utilisateur, `README.md`.**

## Le projet en une phrase

Éditeur web statique (HTML + JS vanilla, aucun build, aucune dépendance npm)
qui **calcule** un planning de garde alternée Papa / Maman à partir de règles
strictes (pas d'édition jour par jour, pas d'optimisation), l'affiche en
calendrier annuel, et l'exporte en PDF, ICS et JSON. Publié sur GitHub Pages.

## Conventions

- **Tout en français** : code (noms de variables/fonctions), commentaires,
  interface, messages de commit, docs. Garder ce style (`calculer`,
  `normaliser`, `parent`, `jours`, `echange`…).
- Parents codés `"P"` (Papa, 1ᵉʳ parent) et `"M"` (Maman, 2ᵈ parent).
  Maman a toujours l'inverse de Papa ; les réglages sont exprimés pour Papa
  (d'où les clés `semainesPapa`, `etePapa`… qu'on ne renomme pas).
- **Noms affichés modifiables, propres à chaque planning** (`p.noms`) : le
  planning 2 peut concerner deux autres personnes. Ne jamais écrire
  « Papa » / « Maman » en dur dans un texte affiché (UI, PDF, ICS,
  `texteRegles`) : utiliser `p.noms.P` / `p.noms.M` du planning concerné.
  `G.NOM` = noms par défaut seulement. Dans l'éditeur, `nom(p, x)` =
  `esc(p.noms[x])` pour le HTML. Quand un texte couvre les deux plannings
  (légende, comparaison, signatures PDF), joindre les noms distincts (« Papa / Léa »).
- JS vanilla, `"use strict"`, IIFE exportant à la fois pour le navigateur
  (`window.Garde`, `window.Impression`) et node (`module.exports`). Pas de
  modules ES, pas de framework, pas de bundler : `editeur.html` doit
  fonctionner ouvert en `file://`.
- Style compact (fonctions fléchées, lignes longues ~120-130 car.), JSDoc
  courts en français.
- Typographie française dans les textes UI : espace avant `:` `;` `?` `!`,
  guillemets « », `1ʳᵉ`/`1re`, apostrophes droites dans le code.
- Git : branche `devops/<sujet>` → PR vers `master` (pas de commit direct sur
  master). Messages de commit courts, en français, en minuscules
  (ex. « export ICS », « ajout alerte si semaine courte »).
- Les PDF à la racine sont des exports personnels, ignorés (`*.pdf` dans
  `.gitignore`) : ne pas les versionner ni les modifier.
- Aucune donnée personnelle ni dépôt privé (l'ancien `garde-alternee-data` a
  été retiré) : le dépôt est public via Pages.

## Arborescence

| Fichier | Rôle |
|---|---|
| `outil/core.js` | Moteur pur (sans DOM) : dates, vacances, fériés, normalisation de config, `calculer`, ICS. API `window.Garde`. |
| `outil/editeur.html` | Interface complète (CSS + JS inline) : état, localStorage, rendu, onglets, import/export, téléchargement data.gouv. |
| `outil/impression.js` | Mise en page PDF en liste d'opérations abstraites (repère 0..1), puis rendu jsPDF. API `window.Impression`. |
| `outil/jspdf.umd.min.js` | jsPDF vendored (ne pas modifier). |
| `CONTRAINTES.md` | Spécification des règles (source de vérité métier). |
| `.github/workflows/tests.yml` | `node --test` (node 18 et 22) sur chaque PR vers `master` et push sur `master`. |
| `tests/` | Tests unitaires `node:test` (voir « Tests / vérification »). |
| `.github/workflows/pages.yml` | Déploiement Pages sur push `master` touchant `outil/**`, après `node --test` (job `tests`) : copie les 4 fichiers dans `_site/` (`editeur.html` → `index.html` aussi). Ajouter tout nouveau fichier de `outil/` à la liste `cp`. |

Ordre de chargement dans le HTML : `core.js`, `impression.js`, `jspdf.umd.min.js`.

## Modèle de données

### Configuration d'un planning (`PLANNING_DEFAUT`, passée par `normaliser`)

```js
{
  nom: "Planning 1",
  zone: "C",                                            // "A" | "B" | "C"
  hors:     { jour: "mercredi", heure: "18h", compte: "rend" }, // échange hors vacances
  vacances: { jour: "samedi",   heure: "18h", compte: "rend" }, // échange en vacances
  semainesPapa: "paires",       // "paires" | "impaires" (n° ISO de la semaine de l'échange qui ouvre la semaine)
  petitesVacancesPapa: 1,       // 1 | 2 : semaine de Papa aux petites vacances, années PAIRES
  etePapa: "1-3",               // "1-3" | "2-4" : quinzaines de Papa l'été, années PAIRES
  fusionMax: 2,                 // 0..FUSION_LIMITE(6) ; 0 = jamais de fusion
  noms: { P: "Papa", M: "Maman" }, // noms affichés (30 car. max, vide → défaut)
  afficher: { P: true, M: true }, // colonnes affichées (calendrier + PDF), au moins une ; sans effet sur le calcul
  typeAnnee: "calendaire",      // "calendaire" | "scolaire" ; réglé par le planning 1, imposé au planning 2
}
```

- **Année calendaire ou scolaire** : `annee` (entier) désigne l'année
  calendaire N ou l'année scolaire N-N+1 (1/09/N → 31/08/N+1) selon
  `typeAnnee`. Helpers : `G.bornes(t, annee)` → `{du, au}`,
  `G.libelleAnnee(t, annee)` → `"2027"` / `"2027-2028"`, `G.ordreMois(t)`
  (ordre d'affichage), `G.annees(t)` (années proposées : `ANNEES` ou
  `ANNEES_SCOLAIRES`). Dans l'éditeur, `type()` = type du planning 1 et
  `aligner()` le recopie dans le planning 2 (import, changement) ;
  `impression.contenu` l'impose aussi. Ne jamais supposer janvier → décembre :
  passer par ces helpers (`total.mois` reste indexé 0..11 par mois civil).

- `jour` ∈ `JOURS` (minuscules, lundi…dimanche) ; `heure` normalisée
  `"18h"`, `"18h30"` (`heureNorm`, accepte `9:15`, `18`…) ; `compte` ∈
  `"rend" | "recoit"` (sans cédille).
- `normaliser` doit rester **tolérante** : toute config (import JSON,
  localStorage ancien) est complétée/corrigée, jamais rejetée. Compat :
  ancienne case `fusionCourtes` (true → 3, false → 0) ; `afficher` absent →
  les deux colonnes, les deux à `false` → les deux à `true`.
- `G.colonnes(p)` → `["P","M"]`, `["P"]` ou `["M"]` : seule source pour
  savoir quelles colonnes dessiner (éditeur **et** PDF, qui doivent rester
  homogènes). Dans le formulaire, la dernière case cochée est désactivée.
- Ajouter un réglage = l'ajouter à `PLANNING_DEFAUT`, `normaliser`,
  `texteRegles`, au formulaire `rendrePlanning` (attribut `data-champ`,
  `a.b` pour les sous-objets), à `CONTRAINTES.md` (tableau des réglages).

### Résultat de `calculer(p, annee)`

```
{ annee,
  jours: [{ iso, js (0=lundi), quantieme, mois (0..11), parent "P"|"M",
            echange: null | { rend, recoit, heure, compte },
            ferie: nom|null, court: bool, fusionne: bool }],   // 365/366 entrées
  total: { P, M, ecart, mois: [{P, M}×12] },
  blocs: [{ vacances: "Noël 2026", numero, ete, debut, fin (minutes), parent, du, au: {iso, js, heure} }],
  courtes: [{ parent, du, au, jours }],     // périodes < COURT_MIN (3) jours → alerte bandeau rouge
  fusions: [{ parent, au_profit, du, au, jours }],
  incomplet: bool }                          // fin d'année au-delà du calendrier scolaire connu
```

### Fichier JSON exporté / localStorage

- Export : `{ format: "garde-alternee/2", annee, plannings: [p1, p2?] }`,
  nom `garde_<année>.json`. Import par bouton ou glisser-déposer.
- Clés localStorage : `garde-alternee.config.v2` (`{annee, plannings, onglet}`),
  `garde-alternee.vacances.v1` et `garde-alternee.feries.v1`
  (`{date, lignes}` = cache brut des API). `garde-alternee.scenarios.v1` est
  une ancienne clé supprimée au démarrage.
- Au plus 2 plannings (`plannings.slice(0, 2)`). Onglets : `"calendrier"`,
  `"0"` (planning 1), `"1"` (planning 2).

## Algorithme (`calculer`, core.js) — points clés

1. Temps en **jours depuis 1970-01-01 UTC** (`versJour`/`versIso`) et en
   **minutes** (`jour*1440 + minutes(heure)`) pour les instants. Jamais
   d'objets `Date` locaux (fuseau) dans le calcul.
2. Marge de **±70 jours** autour de l'année (vacances / semaines à cheval).
3. Fériés des années N-1, N, N+1 ; un échange un jour férié est **reporté au
   lendemain** (boucle tant que férié), même heure.
4. **Blocs de vacances** (zone choisie) : départ au premier jour d'échange
   vacances ≥ début officiel ; blocs de 7 j (petites, max 2) ou 14 j (été,
   max 4) tant que `s + longueur <= au + 1` (fin au plus tard le jour de
   reprise). Parité = année de **début** des vacances. Papa si
   `papaAnneePaire === anneePaire`.
5. **Semaines hors vacances** : chaque jour d'échange hors vacances ouvre une
   semaine ; parité via `semaineIso` (années à 53 semaines → deux semaines
   impaires d'affilée, voulu).
6. `parentA(t)` : bloc de vacances contenant t, sinon dernière semaine ouverte.
7. **Transitions** = instants candidats (échanges hors vacances + bornes de
   blocs) où le parent change. Jour d'échange compté selon `compte` de la
   règle qui a produit la transition. Aller-retour dans la même journée →
   pas d'échange affiché.
8. **Fusion** : tant qu'il existe une suite de ≤ `fusionMax` jours comptés
   chez un parent (hors première/dernière suite tronquées de la marge), la
   plus courte (puis la plus tôt) est rendue à l'autre parent en supprimant
   les deux transitions qui encadrent la période qui la recouvre le plus
   (bornes comprises, pour les échanges à 0h) ;
   on recalcule. Ne compense pas l'écart.
9. **Courtes** : après fusion, suites < `COURT_MIN` (3) jours → `court: true`.

Référence de non-régression (réglages par défaut, 2027, données intégrées) :
`total.P = 176`, `total.M = 189`, aucune fusion (avec `fusionMax: 3` :
`167 / 198`, 3 fusions) ; année scolaire 2027-2028 : `189 / 177`, aucune
fusion (mêmes jours que 2027 + 2028 calendaires) ; exemples chiffrés dans
`CONTRAINTES.md` (hiver 2027 zone C, été 2027 fusionné, férié 25/12/2027).

## Données externes (data.gouv.fr)

- **Vacances** : API Opendatasoft `data.education.gouv.fr`, dataset
  `fr-en-calendrier-scolaire` (`urlCalendrierOfficiel`). Parsing
  `lireCalendrierOfficiel` : dates UTC +12 h pour tomber sur le jour de
  Paris ; `end_date` = jour de reprise (donc `au = fin - 1`) ; on ignore
  `population` « enseignants » et les « pont » ; un été sans fin → 31 août.
  `annees` = années ≥ année en cours couvertes avec 70 j de marge ;
  `anneesScolaires` = années scolaires ≥ celle en cours (`ANNEE_SCOLAIRE_MIN`),
  70 j de marge avant le 1er septembre (d'où la requête depuis `ANNEE_MIN - 2`).
- **Fériés** : `https://calendrier.api.gouv.fr/jours-feries/metropole.json`
  (`{ "AAAA-MM-JJ": "nom" }`) ; au-delà des années publiées → `feriesCalcules`
  (Pâques, Meeus).
- **Secours hors ligne** : `VACANCES` intégré dans `core.js` (Noël 2026 →
  été 2028, `CALENDRIER_CONNU_JUSQUA = "2028-08-31"`). Le mettre à jour quand
  un nouveau calendrier officiel paraît est optionnel mais souhaitable.
- Séquence dans l'éditeur : cache localStorage d'abord (`donneesEnCache`),
  puis téléchargement (timeout 15 s), re-rendu ; état affiché à côté du
  sélecteur d'année (`texteSource`).
- `VACANCES`, `ANNEES`, `CALENDRIER_CONNU_JUSQUA`, `SOURCE_*` sont mutables :
  exposés par **getters** sur l'API ; toujours les lire via `G.xxx`, jamais
  les copier.

## Interface (editeur.html)

- État global `etat = { annee, plannings, onglet }` ; tout passe par
  `rendre()` puis `sauver()`. Rendu par chaînes HTML (`innerHTML`) : **toujours
  échapper** le texte utilisateur avec `esc()`.
- Thème clair/sombre via variables CSS (`--papa`, `--maman`, `--vacRef`,
  `--vacInd`, `--ferie`, `--court`…) : toute nouvelle couleur doit avoir sa
  variante sombre.
- Calendrier : 12 mois, colonnes Papa/Maman par planning (selon
  `G.colonnes`), puis 3 petites
  colonnes A/B/C (zone de référence jaune, autres violettes, fériés rouges).
  Cellule d'échange : « fin 18h » / « dès 18h », en gras chez le parent
  compté. Rouge = période courte, hachuré = fusionné, « • » = différent entre
  plannings 1 et 2.
- Exports : PDF (`Impression.documentPDF` → `versJsPDF`, fichier
  `garde_<année>.pdf`, `<année>` = `libelleAnnee`), ICS (dialogue planning/parent/année →
  `garde_<nom du parent sans accents>_<année>.ics`, via `fichierNom`), JSON.

## PDF (impression.js)

- 2 pages A4 paysage, 6 mois par page ; opérations `{t:"rect"|"text", x, y, w, h, …}`
  en coordonnées 0..1 (origine bas-gauche) → testable sans jsPDF.
- Police Helvetica standard = **WinAnsi uniquement** : passer tout texte par
  `texteWinAnsi` (et ajouter à `REMPLACEMENTS` tout nouveau symbole Unicode).

## ICS (core.js)

- `periodes(p, annee, parent)` : périodes d'un échange au suivant, coupées
  au 1er janvier. `icalendar` : RFC 5545, CRLF, lignes pliées à 75 octets,
  `VTIMEZONE` Europe/Paris intégré, `TZID=Europe/Paris`, UID stable
  `<parent>-<nom>-<dtstart>@garde-alternee`, `TRANSP:TRANSPARENT`.

## Tests / vérification

Tests unitaires avec le lanceur intégré de node (`node:test`, aucune
dépendance, pas de package.json) : **`node --test`** à la racine (≈ 4 s).
Lancés par GitHub Actions (`.github/workflows/tests.yml`) sur chaque PR vers
`master` et chaque push sur `master`, avec node 18 et 22 ; le déploiement
Pages (`pages.yml`) ne se fait que si les tests passent.

| Fichier | Contenu |
|---|---|
| `tests/core.test.js` | dates, heures, fériés calculés, `normaliser`, année scolaire, exemples chiffrés de `CONTRAINTES.md`, cas limites (fin de bloc le jour de la reprise, seuil des périodes courtes, ordre des fusions) |
| `tests/invariants.test.js` | propriétés vraies pour ~140 combinaisons de réglages × 2 ans : totaux, continuité des échanges, pas d'échange un férié, plus de période ≤ `fusionMax`, `courtes` exactes, blocs alternés, année scolaire = années calendaires |
| `tests/donnees.test.js` | `lireCalendrierOfficiel` (API simulée), `chargerVacances`, `chargerFeries`, report sur fériés consécutifs. **Modifie l'état global** : fichier séparé (un processus par fichier) |
| `tests/miroir.test.js` | relations entre réglages : inverser les réglages de partage inverse tout le résultat (jours, totaux, blocs, fusions, alertes, ICS) ; seul l'ordre des heures d'échange compte ; « rend » ↔ « reçoit » ne change que les jours d'échange ; changer de zone ne change rien loin des vacances |
| `tests/references.test.js` | fichiers de référence `tests/references/*.txt` (+ un `.ics`) : planning complet de 8 configurations types, une ligne par jour (règles affichées, totaux, blocs, fusions, alertes, jours). Tout changement de résultat échoue et montre les lignes qui diffèrent |
| `tests/ics.test.js` | `periodes` (partition de l'année), `icalendar` (CRLF, 75 octets, UID stables, échappement) |
| `tests/impression.test.js` | `documentPDF` (ordre des mois, une ligne par jour, repère 0..1), `texteWinAnsi` |

- Tests en node avec les **données intégrées** (vacances `VACANCES`, fériés
  calculés) : résultats déterministes. Une mise à jour de `VACANCES` peut
  changer les valeurs de référence : les recalculer et vérifier l'écart.
- Une évolution volontaire d'une règle doit faire échouer des tests : mettre
  à jour les valeurs attendues **et** `CONTRAINTES.md` dans le même commit.
- **Fichiers de référence** : après un changement voulu (règle, texte de
  `texteRegles`, `VACANCES` intégré), régénérer avec
  `MAJ_REFERENCES=1 node --test tests/references.test.js`, puis **relire
  `git diff tests/references`** : seuls les jours attendus doivent changer.
  Ne jamais régénérer pour faire passer un test sans comprendre le diff.
  Fins de ligne LF forcées par `.gitattributes`. Ajouter un cas = une ligne
  dans `CAS` puis régénérer.
- **Échange à 0h** : une période qui finit à minuit pile ne recouvre aucune
  minute de son jour compté. La recherche de la période à fusionner compte
  donc les bornes (recouvrement ≥ 0, la plus tôt à égalité) ; si aucune ne
  convient, la suite est ignorée et on passe à la suivante (jamais de `break`
  qui arrêterait toutes les fusions de l'année). Couvert par `miroir.test.js`
  (0h / 23h59) et `core.test.js`.
- La marge de ±70 jours, et l'exclusion des suites tronquées de la marge dans
  la fusion, n'ont aucun effet observable avec les données actuelles (aucun
  test ne les couvre) : ne pas les retirer.

Vérifications rapides :

```bash
node -e 'const G=require("./outil/core.js"); const r=G.calculer({},2027); console.log(r.total, r.fusions)'
node -e 'const G=require("./outil/core.js"); process.stdout.write(G.icalendar({},2027,"P"))' | head
node -e 'const I=require("./outil/impression.js"); console.log(I.documentPDF([{}],2027).pages[0].length)'
```

- Après une modification du calcul, comparer `total` et quelques jours
  d'exemple de `CONTRAINTES.md` avant/après (sur `master` vs branche).
- Pour l'interface : ouvrir `outil/editeur.html` dans un navigateur
  (fonctionne hors ligne avec les données intégrées) ; vérifier thème
  sombre, planning 2, PDF, ICS.
- Node ≥ 18 requis (`TextEncoder`, `URLSearchParams` globaux).

## Pièges connus

- Ne pas introduire de `new Date(y, m, d)` (heure locale) : rester en UTC /
  entiers de jours.
- `jourSemaine` : 0 = lundi (et non dimanche comme `getDay`).
- La parité des vacances dépend de l'année de **début** des vacances, pas de
  l'année affichée (Noël 2026-2027 → paire).
- Le planning 2 est une variante complète (mêmes réglages), pas un delta.
- `core.js` doit rester sans DOM (utilisé par node et par `impression.js`).
