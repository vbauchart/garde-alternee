/* Fichiers de référence : le planning complet de quelques configurations types
 * est enregistré en texte dans tests/references/ et comparé à chaque exécution.
 * Tout changement de résultat, même là où aucun autre test ne regarde, fait
 * échouer le test et montre les lignes qui diffèrent.
 *
 * Changement voulu (règle modifiée, nouveau calendrier intégré) : régénérer avec
 *   MAJ_REFERENCES=1 node --test tests/references.test.js
 * puis relire le diff (git diff tests/references) avant de committer.
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const G = require("../outil/core.js");

const DOSSIER = path.join(__dirname, "references");
const MAJ = process.env.MAJ_REFERENCES === "1";
const MAINTENANT = new Date(Date.UTC(2026, 11, 4, 10, 0, 0)); // DTSTAMP fixe pour l'ICS

const CAS = [
  ["defaut-2027", "réglages par défaut", {}, 2027],
  ["defaut-2028", "réglages par défaut, année incomplète (calendrier connu jusqu'au 31/08/2028)", {}, 2028],
  ["scolaire-2027-2028", "réglages par défaut, année scolaire", { typeAnnee: "scolaire" }, 2027],
  ["fusion3-2027", "fusion à 3 jours (exemples de CONTRAINTES.md)", { fusionMax: 3 }, 2027],
  ["zone-a-recoit-2027", "zone A, jour compté à celui qui reçoit, partage inversé, sans fusion", {
    zone: "A", hors: { jour: "vendredi", heure: "9h30", compte: "recoit" }, vacances: { jour: "dimanche", heure: "17h", compte: "recoit" },
    semainesPapa: "impaires", petitesVacancesPapa: 2, etePapa: "2-4", fusionMax: 0, noms: { P: "Léa", M: "Tom" } }, 2027],
  ["zone-a-cascade-scolaire-2027-2028", "fusions en cascade (fusion 6, lundi 18h / mardi 10h)", {
    zone: "A", fusionMax: 6, typeAnnee: "scolaire",
    hors: { jour: "lundi", heure: "18h", compte: "rend" }, vacances: { jour: "mardi", heure: "10h", compte: "rend" } }, 2027],
  ["zone-a-minuit-2027", "échange à minuit (dimanche 23h59 / lundi 0h), fusion 2", {
    zone: "A", fusionMax: 2, hors: { jour: "dimanche", heure: "23h59", compte: "rend" }, vacances: { jour: "lundi", heure: "0h", compte: "rend" } }, 2027],
  ["zone-b-2028", "zone B, lundi 8h / vendredi 18h, fusion 1", {
    zone: "B", fusionMax: 1, hors: { jour: "lundi", heure: "8h", compte: "rend" }, vacances: { jour: "vendredi", heure: "18h", compte: "recoit" } }, 2028],
];

const JS = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];
const date = (x) => `${JS[x.js]} ${x.iso} ${x.heure}`;

/** Planning complet en texte, une ligne par jour : lisible et facile à comparer. */
function texte(description, p, annee) {
  const q = G.normaliser(p), r = G.calculer(q, annee), n = q.noms;
  const L = [
    `# ${description}`,
    `# ${G.libelleAnnee(q.typeAnnee, annee)} (${q.typeAnnee})${r.incomplet ? ", incomplète" : ""}`,
    `réglages ${JSON.stringify(q)}`,
    "", "## Règles", ...G.texteRegles(q).map((s) => "- " + s),
    "", "## Totaux",
    `${n.P} ${r.total.P}, ${n.M} ${r.total.M}, écart ${r.total.ecart}`,
    ...G.ordreMois(q.typeAnnee).map((m) => `${G.MOIS[m].padEnd(10)} P ${String(r.total.mois[m].P).padStart(2)}  M ${String(r.total.mois[m].M).padStart(2)}`),
    "", "## Blocs de vacances",
    ...r.blocs.map((b) => `${b.vacances} n°${b.numero}${b.ete ? " (été)" : ""} : ${b.parent}, ${date(b.du)} -> ${date(b.au)}`),
    "", "## Fusions",
    ...r.fusions.map((f) => `${f.du} -> ${f.au} : ${f.jours} j de ${f.parent} rendus à ${f.au_profit}`),
    "", "## Périodes courtes",
    ...r.courtes.map((c) => `${c.du} -> ${c.au} : ${c.jours} j chez ${c.parent}`),
    "", "## Jours",
    ...r.jours.map((d) => [
      `${d.iso} ${JS[d.js]} ${d.parent}`,
      d.echange ? `échange ${d.echange.rend}->${d.echange.recoit} ${d.echange.heure} (${d.echange.compte})` : "",
      d.ferie ? `férié : ${d.ferie}` : "", d.court ? "court" : "", d.fusionne ? "fusionné" : "",
    ].filter(Boolean).join("  ")),
  ];
  return L.join("\n") + "\n";
}

/** Compare au fichier de référence (ou le réécrit en mode MAJ_REFERENCES=1). */
function comparer(fichier, texteObtenu) {
  const obtenu = texteObtenu.replace(/\r\n/g, "\n"); // CRLF de l'ICS : vérifié dans ics.test.js
  const chemin = path.join(DOSSIER, fichier);
  if (MAJ) { fs.mkdirSync(DOSSIER, { recursive: true }); fs.writeFileSync(chemin, obtenu); return; }
  assert.ok(fs.existsSync(chemin), `${fichier} absent : lancer MAJ_REFERENCES=1 node --test tests/references.test.js`);
  const attendu = fs.readFileSync(chemin, "utf8").replace(/\r\n/g, "\n");
  if (attendu === obtenu) return;
  const a = attendu.split("\n"), b = obtenu.split("\n"), diff = [];
  for (let k = 0; k < Math.max(a.length, b.length) && diff.length < 12; k++) {
    if (a[k] !== b[k]) diff.push(`  ligne ${k + 1}\n    attendu : ${a[k] ?? "(fin)"}\n    obtenu  : ${b[k] ?? "(fin)"}`);
  }
  assert.fail(`${fichier} : le résultat a changé (premières différences ci-dessous). Si c'est voulu : ` +
    `MAJ_REFERENCES=1 node --test tests/references.test.js, puis relire git diff.\n${diff.join("\n")}`);
}

for (const [fichier, description, p, annee] of CAS) {
  test(`référence ${fichier} : ${description}`, () => comparer(`${fichier}.txt`, texte(description, p, annee)));
}

test("référence agenda ICS : réglages par défaut, Papa, 2027", () => {
  comparer("defaut-2027-papa.ics", G.icalendar({}, 2027, "P", MAINTENANT));
});

test("aucun fichier de référence orphelin", { skip: MAJ }, () => {
  const attendus = new Set([...CAS.map((c) => `${c[0]}.txt`), "defaut-2027-papa.ics"]);
  assert.deepEqual(fs.readdirSync(DOSSIER).filter((f) => !attendus.has(f)), []);
});
