/* Relations entre réglages (tests « métamorphiques ») : on ne vérifie pas un
 * résultat précis, mais comment le planning doit réagir quand on change un
 * réglage. Elles tiennent pour toutes les combinaisons essayées et repèrent
 * les régressions qui favorisent un parent, ou qui font dépendre le planning
 * d'un réglage qui ne devrait pas compter.
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const G = require("../outil/core.js");

const CONFIGS = [];
for (const zone of G.ZONES) {
  for (const hj of ["lundi", "mercredi", "jeudi", "samedi", "dimanche"]) {
    for (const vj of ["samedi", "mercredi", "lundi"]) {
      for (const [hc, vc] of [["rend", "rend"], ["recoit", "rend"], ["rend", "recoit"]]) {
        CONFIGS.push({ zone, fusionMax: [0, 2, 3, 6][(hj.length + vj.length + hc.length) % 4],
          hors: { jour: hj, heure: "18h", compte: hc }, vacances: { jour: vj, heure: "10h", compte: vc } });
      }
    }
  }
}
const ANNEES = [["calendaire", 2027], ["calendaire", 2028], ["scolaire", 2027]];
const nom = (p) => `zone ${p.zone}, hors ${p.hors.jour}/${p.hors.compte}, vacances ${p.vacances.jour}/${p.vacances.compte}, ` +
  `fusion ${p.fusionMax}${p.typeAnnee ? ", " + p.typeAnnee : ""}`;
const avec = (p, modif) => Object.assign({}, p, modif);

const X = (x) => (x === "P" ? "M" : x === "M" ? "P" : x);
/** Résultat de calculer avec Papa et Maman échangés partout. */
const miroir = (r) => Object.assign({}, r, {
  jours: r.jours.map((d) => Object.assign({}, d, {
    parent: X(d.parent), echange: d.echange && Object.assign({}, d.echange, { rend: X(d.echange.rend), recoit: X(d.echange.recoit) }) })),
  total: { P: r.total.M, M: r.total.P, ecart: r.total.ecart, mois: r.total.mois.map((m) => ({ P: m.M, M: m.P })) },
  blocs: r.blocs.map((b) => Object.assign({}, b, { parent: X(b.parent) })),
  courtes: r.courtes.map((c) => Object.assign({}, c, { parent: X(c.parent) })),
  fusions: r.fusions.map((f) => Object.assign({}, f, { parent: X(f.parent), au_profit: X(f.au_profit) })),
});
/** Les trois réglages de partage, inversés : Maman a ce que Papa avait. */
const inverse = (p) => avec(p, {
  semainesPapa: G.normaliser(p).semainesPapa === "paires" ? "impaires" : "paires",
  petitesVacancesPapa: G.normaliser(p).petitesVacancesPapa === 1 ? 2 : 1,
  etePapa: G.normaliser(p).etePapa === "1-3" ? "2-4" : "1-3",
});

test("miroir : inverser les réglages de partage inverse tout le planning (jours, totaux, blocs, fusions, alertes)", () => {
  for (const base of CONFIGS) {
    for (const [typeAnnee, annee] of ANNEES) {
      const p = avec(base, { typeAnnee });
      assert.deepEqual(G.calculer(inverse(p), annee), miroir(G.calculer(p, annee)), `${nom(p)}, ${annee}`);
    }
  }
});

test("miroir : l'agenda de Papa devient celui de Maman", () => {
  for (const p of CONFIGS.filter((_, k) => k % 5 === 0)) {
    for (const [typeAnnee, annee] of ANNEES) {
      const q = avec(p, { typeAnnee });
      assert.deepEqual(G.periodes(inverse(q), annee, "M"), G.periodes(q, annee, "P"), `${nom(q)}, ${annee}`);
    }
  }
});

test("miroir : inverser deux fois redonne le planning d'origine", () => {
  for (const p of CONFIGS.slice(0, 10)) {
    assert.deepEqual(G.normaliser(inverse(inverse(p))), G.normaliser(p));
  }
});

/** Vacances 10h < hors 18h  ->  autres heures dans le même ordre : même planning attendu. */
function memeOrdre(paires) {
  for (const p of CONFIGS) {
    const a = G.calculer(p, 2027);
    for (const [hv, hh] of paires) {
      const b = G.calculer(avec(p, { hors: avec(p.hors, { heure: hh }), vacances: avec(p.vacances, { heure: hv }) }), 2027);
      a.jours.forEach((d, k) => {
        assert.equal(b.jours[k].parent, d.parent, `${nom(p)}, ${hv}/${hh}, ${d.iso}`);
        assert.equal(!!b.jours[k].echange, !!d.echange, `${nom(p)}, ${hv}/${hh}, ${d.iso}`);
      });
      assert.deepEqual(b.fusions, a.fusions);
    }
  }
}

test("heures : seul l'ordre des deux heures d'échange compte, pas leur valeur", () => {
  memeOrdre([["8h", "19h30"], ["6h", "7h15"], ["1h", "23h"], ["13h", "13h01"]]);
});

// Bug connu : avec un échange à 0h, une période qui se termine à minuit pile ne
// recouvre pas le jour qui lui est compté ; la fusion ne trouve pas d'échange à
// supprimer et s'arrête (break) pour toute l'année. Ex. : zone A, hors dimanche,
// vacances lundi 0h, fusion 2 -> 0 fusion et 5 périodes courtes au lieu de 5 fusions.
test("heures : échange à minuit (0h)", { todo: "bug : la fusion s'arrête quand une période finit à 0h" }, () => {
  memeOrdre([["0h", "23h59"]]);
});

test("compte : sans fusion, passer de « rend » à « reçoit » ne change que les jours d'échange", () => {
  const bascule = (r) => avec(r, { compte: r.compte === "rend" ? "recoit" : "rend" });
  for (const base of CONFIGS) {
    const p = avec(base, { fusionMax: 0 });
    const a = G.calculer(p, 2027), b = G.calculer(avec(p, { hors: bascule(p.hors), vacances: bascule(p.vacances) }), 2027);
    a.jours.forEach((d, k) => {
      const e = b.jours[k];
      assert.deepEqual([e.echange && e.echange.rend, e.echange && e.echange.recoit], [d.echange && d.echange.rend, d.echange && d.echange.recoit]);
      if (d.echange) assert.notEqual(e.parent, d.parent, `${nom(p)}, ${d.iso}`);
      else assert.equal(e.parent, d.parent, `${nom(p)}, ${d.iso}`);
    });
  }
});

test("zone : loin des vacances (plus de 14 jours), changer de zone ne change rien", () => {
  for (const base of CONFIGS) {
    const p = avec(base, { fusionMax: 0 }), z2 = p.zone === "A" ? "B" : "A";
    const a = G.calculer(p, 2027).jours, b = G.calculer(avec(p, { zone: z2 }), 2027).jours;
    const proches = [...G.VACANCES[p.zone], ...G.VACANCES[z2]].map((v) => [G.versJour(v.du) - 14, G.versJour(v.au) + 14]);
    let loin = 0;
    a.forEach((d, k) => {
      const j = G.versJour(d.iso);
      if (proches.some(([du, au]) => j >= du && j <= au)) return;
      loin++;
      assert.equal(b[k].parent, d.parent, `${nom(p)} -> zone ${z2}, ${d.iso}`);
    });
    assert.ok(loin > 30); // le test porte bien sur des jours
  }
});
