# Règles du planning de garde

Le planning n'est plus construit à la main ni optimisé : il est **entièrement
calculé** à partir de règles strictes. Pour changer le planning, on change les
règles. Le calcul est dans `outil/core.js` (`calculer`).

Deux plannings peuvent être réglés (onglets « Planning 1 » et « Planning 2 ») :
le planning 2 est une variante, affichée à côté du planning 1 dans le
calendrier pour comparer.

## Réglages d'un planning

| Réglage | Valeurs | Par défaut |
|---|---|---|
| Zone de vacances | A, B ou C | C |
| Échange hors vacances | jour, heure, jour compté pour celui qui rend / reçoit | mercredi 18h, rend |
| Échange en vacances | jour, heure, jour compté pour celui qui rend / reçoit | samedi 18h, rend |
| Semaines hors vacances | Papa a les semaines paires ou impaires | paires |
| Petites vacances | les années paires, Papa a la 1ʳᵉ ou la 2ᵉ semaine | 1ʳᵉ |
| Été | les années paires, Papa a les quinzaines 1 et 3 ou 2 et 4 | 1 et 3 |
| Fusion des périodes courtes | nombre de jours, de 0 (jamais) à 6 | 2 |
| Noms des parents | texte libre (30 caractères au plus) | Papa, Maman |
| Colonnes affichées | Papa et/ou Maman (au moins une) ; affichage seul, sans effet sur le calcul | les deux |
| Année | calendaire (1er janvier - 31 décembre) ou scolaire (1er septembre - 31 août) ; réglée dans le planning 1, commune aux deux | calendaire |

Maman a toujours l'inverse de Papa. Les années impaires, le partage des
vacances est inversé.

Les noms « Papa » et « Maman » sont modifiables **pour chaque planning**
(encadré « Parents ») : le planning 2 peut concerner deux autres personnes.
Ils remplacent ces mots partout (calendrier, PDF, agenda). Les règles
restent exprimées pour le 1ᵉʳ parent (« Papa »).

## Année calendaire ou scolaire

Le réglage « Année » du planning 1 fixe la période de tous les calculs et
affichages : calendrier (12 mois de janvier à décembre, ou de septembre à
août), totaux, alertes, fusions listées, PDF (« septembre à février » /
« mars à août »), agenda ICS (périodes coupées au 1er septembre) et noms des
fichiers exportés (`garde_2027-2028.pdf`). Il est commun aux deux plannings :
grisé dans le planning 2, qui suit le planning 1.

- L'année scolaire **2027-2028** va du mer. 1/09/2027 au jeu. 31/08/2028.
- Les règles ne changent pas : un jour donné a le même parent en année
  calendaire et en année scolaire. Seule la période comptée change.
- La parité des vacances reste celle de l'année de **début** des vacances :
  en 2027-2028, Toussaint et Noël 2027 sont des vacances d'année impaire,
  hiver, printemps et été 2028 d'année paire.
- Années scolaires proposées : à partir de l'année scolaire en cours, tant
  que le calendrier scolaire est connu au 1er septembre (calendrier intégré :
  2027-2028 seulement).
- Exemple (réglages par défaut, zone C, 2027-2028) : Papa 189 jours,
  Maman 177.

## Définitions

- **Semaine (hors vacances)** : du jour d'échange hors vacances (à l'heure
  d'échange) au jour d'échange suivant. Elle est **paire** si l'échange qui
  l'ouvre tombe une semaine ISO 8601 de numéro pair.
  - Exemple (mercredi 18h, Papa = paires) : du mer. 13/01/2027 18h (S2) au
    mer. 20/01 18h → Papa ; du mer. 20/01 (S3) au mer. 27/01 → Maman.
  - Les années à 53 semaines ISO (2026) donnent deux semaines impaires
    d'affilée (S53 puis S1) : le même parent a deux semaines de suite. La
    règle s'applique telle quelle (en pratique, cela tombe pendant Noël).
- **Vacances** : celles de la zone choisie (calendrier officiel). Elles
  commencent au **premier jour d'échange vacances compris dans les vacances
  officielles** et se déroulent en blocs d'un échange vacances au suivant :
  - **petites vacances** (Toussaint, Noël, hiver, printemps) : 2 semaines ;
  - **été** : jusqu'à 4 quinzaines (autant qu'il en tient).
  - Un bloc se termine au plus tard le jour de la reprise des cours.
  - Avant le premier bloc et après le dernier, le **rythme hors vacances**
    s'applique (parité de la semaine en cours).
  - Exemple (hiver 2027, zone C, du sam. 6/02 au dim. 21/02) : rythme hors
    vacances jusqu'au sam. 6/02 18h, 1ʳᵉ semaine jusqu'au sam. 13/02 18h,
    2ᵉ semaine jusqu'au sam. 20/02 18h, puis rythme hors vacances.
- **Année paire / impaire** : année du **début** des vacances (Noël
  2026-2027 → 2026 → année paire).
- **Jour d'échange** : compté pour le parent qui **rend** les enfants ou pour
  celui qui les **reçoit**, selon le réglage de l'échange (hors vacances ou
  vacances).
- **Fusion des périodes courtes** : une période de **N jours ou moins**
  (jours comptés ; N réglable, 2 par défaut) chez un parent, coincée entre
  deux périodes de l'autre parent, est **rendue à l'autre parent** : les deux
  échanges qui l'encadrent sont supprimés et les trois périodes n'en font
  plus qu'une. N = 0 : jamais de fusion ; N = 1 : seul un jour isolé est
  fusionné. Les anciennes configurations (case à cocher) sont reprises :
  cochée = 3, décochée = 0.
  - Cela arrive surtout au début ou à la fin des vacances, quand le jour
    d'échange des vacances diffère du jour d'échange hors vacances.
  - Exemple (2027, fusion réglée à 3 jours) : Papa aurait les enfants du
    mer. 30/06 18h au sam. 3/07 18h, soit 3 jours comptés (début de l'été,
    1ʳᵉ quinzaine à Maman) ; avec la fusion, Maman les garde du mer. 23/06
    au sam. 17/07. Avec le réglage par défaut (2 jours), ces 3 jours restent
    à Papa.
  - Les fusions sont faites de la plus courte à la plus longue. Elles ne
    compensent pas les jours perdus : l'écart Papa / Maman peut augmenter.
  - C'est vrai quelle que soit l'heure d'échange, minuit (0h) compris.
  - Les jours fusionnés sont hachurés dans le calendrier et listés à gauche.
- **Jour férié** : un échange qui tombe un jour férié est **reporté au
  lendemain**, à la même heure (ex. sam. 25/12/2027 → dim. 26/12 18h).

## Données

- **Vacances scolaires** : calendrier officiel des zones A, B et C,
  téléchargé à l'ouverture de l'éditeur depuis le jeu de données
  [« Le calendrier scolaire »](https://www.data.gouv.fr/datasets/le-calendrier-scolaire)
  (API de data.education.gouv.fr). Le dernier téléchargement est gardé dans
  le navigateur ; sans réseau ni cache, le calendrier intégré à
  `outil/core.js` (`VACANCES`, de Noël 2026-2027 à l'été 2028) sert de
  secours. La source et la date des téléchargements (vacances et fériés)
  sont affichées à côté du choix de l'année (détail au survol).
  - Les années proposées sont celles que le calendrier couvre, à partir de
    l'année en cours.
  - Dates des élèves (pas celles des enseignants) ; les ponts (Ascension) ne
    sont pas des vacances au sens des règles et sont ignorés.
  - Quand seul le début de l'été est publié, l'été est arrêté au 31 août, et
    les vacances suivantes manquent (l'éditeur l'indique).
- **Jours fériés** (métropole) : téléchargés à l'ouverture de l'éditeur
  depuis le jeu de données
  [« Jours fériés en France »](https://www.data.gouv.fr/datasets/jours-feries-en-france)
  (API `calendrier.api.gouv.fr`), gardés en cache comme les vacances. Au-delà
  des années publiées (2031 aujourd'hui), ou sans réseau ni cache, ils sont
  calculés (`feriesCalcules`, Pâques par l'algorithme de Meeus). Ils sont
  marqués en rouge dans les colonnes A, B, C du calendrier.
- Les deux zones non choisies sont affichées **à titre indicatif**.
