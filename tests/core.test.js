/* Tests du moteur (core.js) : dates, heures, fériés calculés, configuration,
 * et exemples chiffrés de CONTRAINTES.md (réglages par défaut, données intégrées).
 * Lancer : node --test
 */
const { test, describe } = require("node:test");
const assert = require("node:assert/strict");
const G = require("../outil/core.js");

const jour = (r, iso) => r.jours.find((d) => d.iso === iso);
const echange = (r, iso) => { const e = jour(r, iso).echange; return e && [e.rend, e.recoit, e.heure, e.compte]; };
const parents = (r, du, au) => r.jours.filter((d) => d.iso >= du && d.iso <= au).map((d) => d.parent).join("");
const R2027 = G.calculer({}, 2027);
const F3 = G.calculer({ fusionMax: 3 }, 2027); // exemples de fusion de CONTRAINTES.md (fusion à 3 jours)

describe("dates (jours depuis 1970, UTC)", () => {
  test("versJour / versIso sont inverses, y compris années bissextiles", () => {
    for (const iso of ["1970-01-01", "2024-02-29", "2027-12-31", "2028-02-29", "2100-03-01"]) {
      assert.equal(G.versIso(G.versJour(iso)), iso);
    }
    assert.equal(G.versJour("2028-03-01") - G.versJour("2028-02-28"), 2);
  });
  test("jourSemaine : 0 = lundi", () => {
    assert.equal(G.jourSemaine(G.versJour("1970-01-01")), 3); // jeudi
    assert.equal(G.jourSemaine(G.versJour("2027-01-01")), 4); // vendredi
    assert.equal(G.jourSemaine(G.versJour("2027-01-04")), 0); // lundi
    assert.equal(G.jourSemaine(G.versJour("1969-12-29")), 0); // lundi, avant 1970 (modulo négatif)
  });
  test("semaineIso : années à 53 semaines et semaines à cheval", () => {
    assert.equal(G.semaineIso(G.versJour("2026-12-28")), 53);
    assert.equal(G.semaineIso(G.versJour("2027-01-03")), 53); // dimanche, encore S53 de 2026
    assert.equal(G.semaineIso(G.versJour("2027-01-04")), 1);
    assert.equal(G.semaineIso(G.versJour("2027-01-13")), 2);
    assert.equal(G.semaineIso(G.versJour("2027-12-31")), 52);
    assert.equal(G.semaineIso(G.versJour("2024-12-30")), 1); // lundi, déjà S1 de 2025
  });
});

describe("heures", () => {
  test("heureNorm accepte plusieurs formats et borne les valeurs", () => {
    assert.equal(G.heureNorm("9:15"), "9h15");
    assert.equal(G.heureNorm("18"), "18h");
    assert.equal(G.heureNorm("18h00"), "18h");
    assert.equal(G.heureNorm(" 7 h 30 "), "7h30");
    assert.equal(G.heureNorm("25h"), "23h");
    assert.equal(G.heureNorm("abc"), "18h"); // illisible : 18h
    assert.equal(G.heureNorm(""), "18h");
  });
});

describe("jours fériés calculés (Pâques, Meeus)", () => {
  const dates = (y) => G.feriesCalcules(y).map((f) => f.date);
  test("fêtes mobiles 2024, 2027, 2028", () => {
    assert.ok(dates(2024).includes("2024-04-01")); // lundi de Pâques
    assert.deepEqual(dates(2027).filter((d) => ["03", "04", "05", "06"].includes(d.slice(5, 7)) && !/-05-0[18]$/.test(d)),
      ["2027-03-29", "2027-05-06", "2027-05-17"]);
    assert.deepEqual(dates(2028).filter((d) => ["03", "04", "05", "06"].includes(d.slice(5, 7)) && !/-05-0[18]$/.test(d)),
      ["2028-04-17", "2028-05-25", "2028-06-05"]);
  });
  test("11 fériés triés", () => {
    for (const y of [2026, 2027, 2028, 2035]) {
      const d = dates(y);
      assert.equal(d.length, 11);
      assert.deepEqual([...d].sort(), d);
    }
  });
});

describe("normaliser", () => {
  test("est tolérante", () => {
    const p = G.normaliser({ zone: "z", fusionCourtes: false, afficher: { P: false, M: false }, typeAnnee: 3 });
    assert.deepEqual([p.zone, p.fusionMax, p.afficher, p.typeAnnee], ["C", 0, { P: true, M: true }, "calendaire"]);
  });
  test("complète une configuration vide avec les valeurs par défaut", () => {
    assert.deepEqual(G.normaliser({}), G.normaliser(G.PLANNING_DEFAUT));
    assert.deepEqual(G.normaliser(null), G.normaliser(G.PLANNING_DEFAUT));
  });
  test("est idempotente", () => {
    const p = { zone: "a", hors: { jour: "jeudi", heure: "9:5", compte: "recoit" }, fusionMax: "99", noms: { P: "  Léa  ", M: "" } };
    const n = G.normaliser(p);
    assert.deepEqual(G.normaliser(n), n);
    assert.deepEqual(n.noms, { P: "Léa", M: "Maman" });
  });
  test("fusionMax : bornes et anciennes configurations", () => {
    assert.equal(G.normaliser({ fusionMax: 99 }).fusionMax, G.FUSION_LIMITE);
    assert.equal(G.normaliser({ fusionMax: -2 }).fusionMax, 0);
    assert.equal(G.normaliser({ fusionMax: "2.4" }).fusionMax, 2);
    assert.equal(G.normaliser({ fusionCourtes: true }).fusionMax, 3);
    assert.equal(G.normaliser({ fusionCourtes: "false" }).fusionMax, 0);
    assert.equal(G.normaliser({ fusionMax: 0, fusionCourtes: true }).fusionMax, 0); // fusionMax prime
  });
  test("règle inconnue -> valeurs par défaut de la règle", () => {
    const p = G.normaliser({ hors: { jour: "Mercredi", compte: "reçoit" } });
    assert.deepEqual(p.hors, { jour: "mercredi", heure: "18h", compte: "rend" });
  });
});

describe("année calendaire ou scolaire", () => {
  test("bornes, libellé et ordre des mois", () => {
    assert.deepEqual(G.bornes("scolaire", 2027), { du: "2027-09-01", au: "2028-08-31" });
    assert.deepEqual(G.bornes("calendaire", 2027), { du: "2027-01-01", au: "2027-12-31" });
    assert.deepEqual(G.bornes(undefined, 2027), G.bornes("calendaire", 2027));
    assert.equal(G.libelleAnnee("scolaire", 2027), "2027-2028");
    assert.equal(G.libelleAnnee("calendaire", 2027), "2027");
    assert.deepEqual(G.ordreMois("scolaire").slice(0, 5), [8, 9, 10, 11, 0]);
    assert.deepEqual([...G.ordreMois("scolaire")].sort((a, b) => a - b), G.ordreMois("calendaire"));
  });
  test("une année scolaire couvre du 1er septembre au 31 août (année bissextile : 366 jours)", () => {
    const s = G.calculer({ typeAnnee: "scolaire" }, 2027);
    assert.equal(s.jours[0].iso, "2027-09-01");
    assert.equal(s.jours.at(-1).iso, "2028-08-31");
    assert.equal(s.jours.length, 366);
    assert.equal(s.libelle, "2027-2028");
    assert.deepEqual([s.total.P, s.total.M, s.fusions.length], [189, 177, 0]);
  });
  test("année scolaire = mêmes jours que les années calendaires", () => {
    const s = G.calculer({ typeAnnee: "scolaire" }, 2027);
    const c = [...G.calculer({}, 2027).jours, ...G.calculer({}, 2028).jours];
    for (const d of s.jours) assert.equal(d.parent, c.find((x) => x.iso === d.iso).parent, d.iso);
  });
  test("joursVacances suit les bornes de l'année", () => {
    const cal = G.joursVacances("C", 2027), sco = G.joursVacances("C", 2027, "scolaire");
    assert.ok(cal.has("2027-01-02") && !sco.has("2027-01-02"));
    assert.ok(sco.has("2028-02-14") && !cal.has("2028-02-14"));
    assert.equal(sco.get("2027-10-25"), "Toussaint");
  });
});

describe("calculer : exemples de CONTRAINTES.md (2027, réglages par défaut)", () => {
  test("référence de non-régression (fusion à 2 jours par défaut)", () => {
    assert.equal(G.PLANNING_DEFAUT.fusionMax, 2);
    assert.equal(R2027.jours.length, 365);
    assert.deepEqual([R2027.total.P, R2027.total.M, R2027.total.ecart], [176, 189, 13]);
    assert.deepEqual(R2027.fusions, []);
    assert.equal(R2027.courtes.length, 0);
    assert.equal(R2027.incomplet, false);
  });
  test("référence de non-régression (fusion à 3 jours)", () => {
    assert.deepEqual([F3.total.P, F3.total.M, F3.total.ecart], [167, 198, 31]);
    assert.deepEqual(F3.fusions.map((f) => [f.du, f.au, f.parent, f.au_profit]), [
      ["2027-07-01", "2027-07-03", "P", "M"], ["2027-10-21", "2027-10-23", "P", "M"], ["2027-12-16", "2027-12-18", "P", "M"]]);
    assert.equal(F3.courtes.length, 0);
  });
  test("semaines hors vacances : parité ISO de l'échange qui ouvre la semaine", () => {
    assert.deepEqual(echange(R2027, "2027-01-13"), ["M", "P", "18h", "rend"]); // S2 paire -> Papa
    assert.equal(jour(R2027, "2027-01-13").parent, "M"); // le jour d'échange compte pour celui qui rend
    assert.equal(parents(R2027, "2027-01-14", "2027-01-19"), "PPPPPP");
    assert.deepEqual(echange(R2027, "2027-01-20"), ["P", "M", "18h", "rend"]); // S3 impaire -> Maman
  });
  test("jour d'échange compté pour celui qui reçoit", () => {
    const r = G.calculer({ hors: { jour: "mercredi", heure: "18h", compte: "recoit" } }, 2027);
    assert.equal(jour(r, "2027-01-13").parent, "P");
    assert.equal(jour(r, "2027-01-20").parent, "M");
    assert.equal(r.total.P + r.total.M, 365);
  });
  test("hiver 2027 zone C : départ au 1er samedi des vacances, 2 semaines, 2e semaine à Papa (année impaire)", () => {
    const h = R2027.blocs.filter((b) => b.vacances === "Hiver 2027");
    assert.deepEqual(h.map((b) => [b.numero, b.parent, b.du.iso, b.du.heure, b.au.iso]),
      [[1, "M", "2027-02-06", "18h", "2027-02-13"], [2, "P", "2027-02-13", "18h", "2027-02-20"]]);
  });
  test("parité des vacances = année de début (Noël 2026 paire, Noël 2027 impaire)", () => {
    const noel26 = R2027.blocs.find((b) => b.vacances === "Noël 2026" && b.numero === 2);
    assert.equal(noel26.parent, "M"); // paire : Papa a la 1re semaine, Maman la 2e
    const noel27 = R2027.blocs.filter((b) => b.vacances === "Noël 2027").map((b) => b.parent);
    assert.deepEqual(noel27, ["M", "P"]); // impaire : inversé
  });
  test("réglages de partage : petitesVacancesPapa et etePapa inversent les blocs", () => {
    const r = G.calculer({ petitesVacancesPapa: 2, etePapa: "2-4" }, 2027);
    const par = (rr, nom) => rr.blocs.filter((b) => b.vacances === nom).map((b) => b.parent).join("");
    assert.equal(par(R2027, "Hiver 2027"), "MP");
    assert.equal(par(r, "Hiver 2027"), "PM");
    assert.equal(par(R2027, "Été 2027"), "MPMP");
    assert.equal(par(r, "Été 2027"), "PMPM");
  });
  test("été : 4 quinzaines si elles tiennent avant la reprise, sinon moins", () => {
    assert.equal(R2027.blocs.filter((b) => b.vacances === "Été 2027").length, 4); // 03/07 -> 28/08, reprise 02/09
    // été 2028 arrêté au 31/08 : 08/07 + 4 x 14 j = 02/09 > reprise 01/09
    assert.equal(G.calculer({}, 2028).blocs.filter((b) => b.vacances === "Été 2028").length, 3);
  });
  test("été 2027 fusionné (fusion à 3 jours) : Maman du mer. 23/06 au sam. 17/07", () => {
    assert.deepEqual(echange(F3, "2027-06-23"), ["P", "M", "18h", "rend"]);
    assert.equal(parents(F3, "2027-06-24", "2027-07-16"), "M".repeat(23));
    assert.deepEqual(echange(F3, "2027-07-17"), ["M", "P", "18h", "rend"]);
    assert.equal(jour(F3, "2027-06-30").echange, null); // échange supprimé par la fusion
    assert.equal(jour(F3, "2027-07-02").fusionne, true);
  });
  test("par défaut (2 jours), les 3 jours de Papa début juillet 2027 ne sont pas fusionnés", () => {
    assert.deepEqual(echange(R2027, "2027-06-30"), ["M", "P", "18h", "rend"]);
    assert.equal(parents(R2027, "2027-06-30", "2027-07-04"), "MPPPM");
    assert.ok(!R2027.jours.some((d) => d.fusionne));
  });
  test("sans fusion, la période courte de Papa réapparaît", () => {
    const r = G.calculer({ fusionMax: 0 }, 2027);
    assert.equal(r.fusions.length, 0);
    assert.deepEqual(echange(r, "2027-06-30"), ["M", "P", "18h", "rend"]);
    assert.equal(parents(r, "2027-07-01", "2027-07-02"), "PP");
    assert.ok(!r.jours.some((d) => d.fusionne));
  });
  test("férié : échange du sam. 25/12/2027 reporté au dim. 26/12 18h", () => {
    assert.equal(jour(R2027, "2027-12-25").ferie, "Noël");
    assert.equal(jour(R2027, "2027-12-25").echange, null);
    assert.deepEqual(echange(R2027, "2027-12-26"), ["M", "P", "18h", "rend"]);
    assert.equal(R2027.blocs.find((b) => b.vacances === "Noël 2027" && b.numero === 1).au.iso, "2027-12-26");
  });
  test("un bloc peut se terminer le jour de la reprise, pas après", () => {
    // hiver 2027 zone C : du sam. 06/02 au dim. 21/02, reprise lun. 22/02 ; échange vacances le lundi
    const r = G.calculer({ vacances: { jour: "lundi", heure: "18h", compte: "rend" } }, 2027);
    assert.deepEqual(r.blocs.filter((b) => b.vacances === "Hiver 2027").map((b) => [b.du.iso, b.au.iso]),
      [["2027-02-08", "2027-02-15"], ["2027-02-15", "2027-02-22"]]);
    // échange le mardi : la 2e semaine finirait le 23/02, après la reprise
    const m = G.calculer({ vacances: { jour: "mardi", heure: "18h", compte: "rend" } }, 2027);
    assert.equal(m.blocs.filter((b) => b.vacances === "Hiver 2027").length, 1);
  });
  test("périodes courtes : moins de 3 jours signalés, 3 jours non", () => {
    const sansFusion = (compte) => G.calculer({ fusionMax: 0, vacances: { jour: "samedi", heure: "18h", compte } }, 2027);
    const rend = sansFusion("rend"); // Papa du 01/07 au 03/07 : 3 jours
    assert.equal(rend.courtes.length, 0);
    assert.equal(parents(rend, "2027-06-30", "2027-07-04"), "MPPPM");
    const recoit = sansFusion("recoit"); // le samedi compte pour Maman : 2 jours
    assert.deepEqual(recoit.courtes.map((c) => [c.parent, c.du, c.au, c.jours]),
      [["P", "2027-07-01", "2027-07-02", 2], ["P", "2027-10-21", "2027-10-22", 2], ["P", "2027-12-16", "2027-12-17", 2]]);
    assert.ok(jour(recoit, "2027-07-01").court && !jour(recoit, "2027-07-03").court);
  });
  test("fusions en cascade : la plus courte d'abord, puis la plus tôt", () => {
    // cas où l'ordre change le résultat (fusionMax 6, échanges lundi / mardi, zone A)
    const p = { zone: "A", fusionMax: 6, typeAnnee: "scolaire",
      hors: { jour: "lundi", heure: "18h", compte: "rend" }, vacances: { jour: "mardi", heure: "10h", compte: "rend" } };
    const r = G.calculer(p, 2027);
    assert.deepEqual(r.fusions.map((f) => [f.du, f.au, f.parent]), [
      ["2027-09-01", "2027-09-06", "M"], ["2027-11-03", "2027-11-08", "P"], ["2027-12-29", "2028-01-03", "P"],
      ["2028-03-01", "2028-03-06", "M"], ["2028-04-25", "2028-04-25", "M"], ["2028-06-07", "2028-06-12", "M"],
      ["2028-07-04", "2028-07-04", "M"]]);
    assert.deepEqual([r.total.P, r.total.M], [190, 176]);
  });
  test("échange à minuit (0h) : les périodes courtes sont quand même fusionnées", () => {
    // la période qui finit lundi 0h pile ne recouvre aucune minute du lundi qui lui est compté
    const p = { zone: "A", fusionMax: 2,
      hors: { jour: "dimanche", heure: "23h59", compte: "rend" }, vacances: { jour: "lundi", heure: "0h", compte: "rend" } };
    const r = G.calculer(p, 2027);
    assert.deepEqual(r.fusions.map((f) => [f.du, f.parent, f.jours]), [
      ["2027-02-15", "P", 1], ["2027-04-12", "P", 1], ["2027-07-05", "P", 1], ["2027-10-25", "P", 1], ["2027-12-20", "P", 1]]);
    assert.deepEqual([r.courtes.length, r.total.P, r.total.M], [0, 167, 198]);
  });
  test("au-delà du calendrier connu, l'année est signalée incomplète", () => {
    assert.equal(G.calculer({}, 2028).incomplet, true);
    assert.equal(G.calculer({ typeAnnee: "scolaire" }, 2027).incomplet, false);
  });
});
