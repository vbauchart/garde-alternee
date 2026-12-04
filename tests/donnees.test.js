/* Données externes (data.gouv.fr) : lecture du calendrier scolaire et des
 * jours fériés téléchargés. chargerVacances / chargerFeries modifient l'état
 * du module : ces tests sont dans leur propre fichier (node --test lance
 * chaque fichier dans un processus séparé) et s'exécutent dans l'ordre.
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const G = require("../outil/core.js");

// Lignes au format de l'API Opendatasoft : minuit heure de Paris, en UTC.
const ligne = (description, debut, fin, zone, population = "-") => ({
  description, zones: `Zone ${zone}`, population,
  start_date: `${debut}T${heureUtc(debut)}:00:00+00:00`, end_date: fin ? `${fin}T${heureUtc(fin)}:00:00+00:00` : null,
});
// veille 22h UTC en été (UTC+2), 23h UTC en hiver (UTC+1)
const veille = (iso) => G.versIso(G.versJour(iso) - 1);
const heureUtc = (iso) => (iso.slice(5, 7) >= "04" && iso.slice(5, 7) <= "10" ? "22" : "23");
const LIGNES = [];
const pourZones = (desc, du, reprise) => {
  for (const z of ["A", "B", "C"]) LIGNES.push(ligne(desc, veille(du), reprise && veille(reprise), z));
};
pourZones("Vacances de Printemps", "2025-04-05", "2025-04-22");
pourZones("Vacances d'Été", "2025-07-05", "2025-09-01");
pourZones("Vacances de la Toussaint", "2025-10-18", "2025-11-03");
pourZones("Vacances de Noël", "2025-12-20", "2026-01-05");
pourZones("Vacances d'Hiver", "2026-02-07", "2026-02-23");
pourZones("Vacances de Printemps", "2026-04-04", "2026-04-20");
pourZones("Pont de l'Ascension", "2026-05-14", "2026-05-18");
pourZones("Vacances d'Été", "2026-07-04", null);
LIGNES.push(ligne("Vacances de Noël", veille("2025-12-20"), veille("2026-01-06"), "C", "Enseignants"));

test("lireCalendrierOfficiel : dates de Paris, reprise exclue, ponts et enseignants ignorés", () => {
  const c = G.lireCalendrierOfficiel(LIGNES, 2026, 2025);
  assert.deepEqual(c.vacances.C.map((v) => [v.nom, v.du, v.au]), [
    ["Printemps", "2025-04-05", "2025-04-21"],
    ["Été", "2025-07-05", "2025-08-31"],
    ["Toussaint", "2025-10-18", "2025-11-02"],
    ["Noël", "2025-12-20", "2026-01-04"], // pas le 05/01 des enseignants
    ["Hiver", "2026-02-07", "2026-02-22"],
    ["Printemps", "2026-04-04", "2026-04-19"],
    ["Été", "2026-07-04", "2026-08-31"], // fin non publiée : 31 août
  ]);
  assert.equal(c.connuJusqua, "2026-08-31");
  assert.deepEqual(c.annees, [2026]);
  assert.deepEqual(c.anneesScolaires, [2025]);
});

test("lireCalendrierOfficiel : années proposées selon le minimum demandé", () => {
  assert.deepEqual(G.lireCalendrierOfficiel(LIGNES, 2026, 2026).anneesScolaires, []); // 2026-2027 non connue
  assert.deepEqual(G.lireCalendrierOfficiel(LIGNES, 2026).anneesScolaires, [2025]); // défaut : anneeMin - 1
  assert.equal(G.lireCalendrierOfficiel(LIGNES, 2027), null); // aucune année calendaire couverte
  // sans l'été qui la précède, l'année scolaire 2025-2026 n'est pas couverte (marge de 70 jours)
  assert.deepEqual(G.lireCalendrierOfficiel(LIGNES.slice(6), 2026, 2025).anneesScolaires, []);
});

test("lireCalendrierOfficiel : doublons gardés une fois, avec la fin la plus tardive", () => {
  const l = [...LIGNES, ligne("Vacances de Printemps", veille("2026-04-04"), veille("2026-04-21"), "A")];
  const c = G.lireCalendrierOfficiel(l, 2026);
  assert.deepEqual(c.vacances.A.filter((v) => v.nom === "Printemps" && v.du.startsWith("2026")).map((v) => v.au), ["2026-04-20"]);
});

test("lireCalendrierOfficiel : données inutilisables -> null", () => {
  assert.equal(G.lireCalendrierOfficiel(null, 2026), null);
  assert.equal(G.lireCalendrierOfficiel({}, 2026), null);
  assert.equal(G.lireCalendrierOfficiel(LIGNES.filter((l) => l.zones !== "Zone B"), 2026), null); // zone manquante
});

test("chargerVacances remplace le calendrier intégré (lu par les getters)", () => {
  assert.equal(G.SOURCE_VACANCES.type, "integre");
  assert.equal(G.chargerVacances([], "2026-12-04", 2026), false);
  assert.equal(G.SOURCE_VACANCES.type, "integre");
  assert.equal(G.chargerVacances(LIGNES, "2026-12-04", 2026, 2025), true);
  assert.deepEqual([G.SOURCE_VACANCES.type, G.CALENDRIER_CONNU_JUSQUA], ["data.gouv", "2026-08-31"]);
  assert.deepEqual([G.ANNEES, G.ANNEES_SCOLAIRES, G.annees("scolaire")], [[2026], [2025], [2025]]);
  const r = G.calculer({}, 2026);
  assert.equal(r.incomplet, true);
  assert.ok(r.blocs.some((b) => b.vacances === "Hiver 2026"));
});

test("chargerFeries : rejette les données invalides", () => {
  assert.equal(G.chargerFeries(null), false);
  assert.equal(G.chargerFeries([]), false);
  assert.equal(G.chargerFeries({ "2027-01-01": "Jour de l'an" }), false); // moins de 10 dates
  assert.equal(G.SOURCE_FERIES.type, "calcul");
});

test("chargerFeries : jours téléchargés, calcul au-delà des années publiées", () => {
  const d = {};
  for (const y of [2026, 2027]) for (const f of G.feriesCalcules(y)) d[f.date] = f.nom;
  d["2027-01-13"] = "Férié de test"; d["2027-01-14"] = "Férié de test 2";
  d["pas une date"] = "x";
  assert.equal(G.chargerFeries(d, "2026-12-04"), true);
  assert.equal(G.SOURCE_FERIES.jusqua, 2027);
  assert.ok(G.feriesFrance(2027).some((f) => f.date === "2027-01-13"));
  assert.deepEqual(G.feriesFrance(2030), G.feriesCalcules(2030));
});

test("échange un jour férié suivi d'un autre férié : reporté jusqu'au premier jour ouvré", () => {
  G.chargerVacances(LIGNES, "2026-12-04", 2026, 2025); // déjà fait ci-dessus, explicite
  const r = G.calculer({}, 2027);
  const j = (iso) => r.jours.find((d) => d.iso === iso);
  assert.equal(j("2027-01-13").echange, null); // mercredi férié
  assert.equal(j("2027-01-14").echange, null); // jeudi férié
  assert.deepEqual([j("2027-01-15").echange.rend, j("2027-01-15").echange.recoit, j("2027-01-15").echange.heure], ["M", "P", "18h"]);
  assert.equal(j("2027-01-14").parent, "M");
});
