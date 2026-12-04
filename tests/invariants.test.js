/* Propriétés du calcul vérifiées sur de nombreuses combinaisons de réglages :
 * elles doivent rester vraies quelle que soit l'évolution des règles, et
 * repèrent les régressions que les exemples chiffrés ne couvrent pas
 * (autres jours d'échange, compte rend/reçoit, fusion, zones, années).
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const G = require("../outil/core.js");

const CONFIGS = [];
for (const zone of G.ZONES) {
  for (const hj of ["lundi", "mercredi", "vendredi", "dimanche"]) {
    for (const vj of ["samedi", "mercredi", "lundi"]) {
      for (const [hc, vc] of [["rend", "rend"], ["recoit", "rend"], ["rend", "recoit"], ["recoit", "recoit"]]) {
        const fusionMax = (hj.length + vj.length) % 3 === 0 ? 0 : hc === vc ? 3 : 6;
        CONFIGS.push({
          zone, fusionMax,
          hors: { jour: hj, heure: "18h", compte: hc }, vacances: { jour: vj, heure: vj === hj ? "10h" : "18h30", compte: vc },
          semainesPapa: hj === "vendredi" ? "impaires" : "paires",
          petitesVacancesPapa: vj === "lundi" ? 2 : 1, etePapa: zone === "B" ? "2-4" : "1-3",
        });
      }
    }
  }
}
const nom = (p) => `zone ${p.zone}, hors ${p.hors.jour}/${p.hors.compte}, vacances ${p.vacances.jour}/${p.vacances.compte}, fusion ${p.fusionMax}`;
const CAS = CONFIGS.flatMap((p) => [2027, 2028].map((annee) => ({ p, annee, r: G.calculer(p, annee) })));
const minutes = (h) => { const m = h.match(/^(\d+)h(\d*)$/); return +m[1] * 60 + +(m[2] || 0); };

/** Suites de jours consécutifs chez le même parent : [{ parent, du, au, n }] (indices dans r.jours). */
function suites(r) {
  const out = [];
  for (let k = 0, s = 0; k < r.jours.length; k++) {
    if (k + 1 < r.jours.length && r.jours[k + 1].parent === r.jours[k].parent) continue;
    out.push({ parent: r.jours[k].parent, du: s, au: k, n: k - s + 1 }); s = k + 1;
  }
  return out;
}

test("totaux : chaque jour compté une fois, par parent et par mois", () => {
  for (const { p, annee, r } of CAS) {
    const n = r.jours.length;
    assert.equal(n, annee % 4 ? 365 : 366);
    assert.equal(r.total.P + r.total.M, n, nom(p));
    assert.equal(r.total.ecart, Math.abs(r.total.P - r.total.M));
    assert.equal(r.total.mois.reduce((s, m) => s + m.P + m.M, 0), n);
    for (let m = 0; m < 12; m++) {
      assert.equal(r.total.mois[m].P, r.jours.filter((d) => d.mois === m && d.parent === "P").length);
    }
  }
});

test("continuité : le parent ne change que par un échange, compté selon la règle", () => {
  for (const { p, annee, r } of CAS) {
    for (let k = 1; k < r.jours.length; k++) {
      const a = r.jours[k - 1], d = r.jours[k], apres = a.echange ? a.echange.recoit : a.parent;
      const ctx = `${nom(p)}, ${d.iso}`;
      if (d.echange) {
        const e = d.echange;
        assert.notEqual(e.rend, e.recoit, ctx); // pas d'aller-retour affiché
        assert.equal(e.rend, apres, ctx);
        assert.equal(d.parent, e.compte === "rend" ? e.rend : e.recoit, ctx);
        assert.ok([p.hors.heure, p.vacances.heure].map(G.heureNorm).includes(e.heure), ctx);
        assert.ok(minutes(e.heure) >= 0);
      } else {
        assert.equal(d.parent, apres, ctx);
      }
    }
  }
});

test("échanges : jamais un jour férié, toujours un jour d'échange (ou son report)", () => {
  for (const { p, r } of CAS) {
    const jours = [p.hors.jour, p.vacances.jour].map((j) => G.JOURS.indexOf(j));
    for (const [k, d] of r.jours.entries()) {
      if (!d.echange) continue;
      assert.equal(d.ferie, null, `${nom(p)}, ${d.iso}`);
      // jour d'échange, ou reporté depuis un férié la veille (ou l'avant-veille)
      const ok = jours.includes(d.js) || [1, 2].some((n) => r.jours[k - n] && r.jours[k - n].ferie && jours.includes(r.jours[k - n].js));
      assert.ok(ok, `${nom(p)}, ${d.iso}`);
    }
  }
});

test("fusion : plus aucune période interne de fusionMax jours ou moins", () => {
  for (const { p, r } of CAS) {
    const internes = suites(r).slice(1, -1); // la 1re et la dernière sont tronquées par l'année
    if (p.fusionMax) assert.ok(!internes.some((s) => s.n <= p.fusionMax), nom(p));
    else assert.equal(r.fusions.length, 0);
    for (const f of r.fusions) {
      assert.ok(f.jours <= p.fusionMax && f.jours >= 1);
      assert.equal(f.au_profit, f.parent === "P" ? "M" : "P");
      assert.equal(G.versJour(f.au) - G.versJour(f.du) + 1, f.jours);
    }
  }
});

test("courtes : exactement les périodes internes de moins de COURT_MIN jours", () => {
  for (const { p, r } of CAS) {
    const internes = suites(r).slice(1, -1).filter((s) => s.n < G.COURT_MIN);
    const listees = r.courtes.filter((c) => c.du > r.jours[0].iso && c.au < r.jours.at(-1).iso);
    assert.deepEqual(listees.map((c) => [c.du, c.au, c.parent]),
      internes.map((s) => [r.jours[s.du].iso, r.jours[s.au].iso, s.parent]), nom(p));
    for (const d of r.jours) if (d.court) assert.equal(d.fusionne, false);
  }
});

test("blocs de vacances : dans les vacances officielles, alternés, durée fixe", () => {
  for (const { p, r } of CAS) {
    const parVac = new Map();
    for (const b of r.blocs) parVac.set(b.vacances, [...(parVac.get(b.vacances) || []), b]);
    for (const [vac, blocs] of parVac) {
      const v = G.VACANCES[p.zone].find((x) => `${x.nom} ${x.du.slice(0, 4)}` === vac);
      assert.ok(v, vac);
      const ete = v.nom === "Été", duree = ete ? 14 : 7;
      assert.ok(blocs.length <= (ete ? 4 : 2), `${nom(p)}, ${vac}`);
      blocs.forEach((b, k) => {
        assert.equal(b.numero, blocs[0].numero + k); // blocs qui recoupent l'année seulement
        assert.ok(b.du.iso >= v.du, `${nom(p)}, ${vac} commence avant les vacances`);
        if (k) assert.notEqual(b.parent, blocs[k - 1].parent, `${nom(p)}, ${vac} non alterné`);
        if (k) assert.equal(b.du.iso, blocs[k - 1].au.iso);
        const j = G.versJour(b.au.iso) - G.versJour(b.du.iso);
        assert.ok(j >= duree - 2 && j <= duree + 2, `${nom(p)}, ${vac} bloc ${k + 1} : ${j} j`); // ± reports fériés
      });
      // premier bloc : premier jour d'échange vacances dans les vacances (sauf report férié)
      if (blocs[0].numero !== 1) continue;
      const premier = G.versJour(blocs[0].du.iso) - G.versJour(v.du);
      assert.ok(premier >= 0 && premier <= 8, `${nom(p)}, ${vac}`);
    }
  }
});

test("années consécutives : 31 décembre et 1er janvier cohérents", () => {
  for (const p of CONFIGS) {
    const a = G.calculer(p, 2027).jours.at(-1), b = G.calculer(p, 2028).jours[0];
    const apres = a.echange ? a.echange.recoit : a.parent;
    const attendu = b.echange ? (b.echange.compte === "rend" ? b.echange.rend : b.echange.recoit) : apres;
    assert.equal(b.parent, attendu, nom(p));
  }
});

test("année scolaire : mêmes jours et échanges que les deux années calendaires", () => {
  for (const p of CONFIGS) {
    const s = G.calculer(Object.assign({}, p, { typeAnnee: "scolaire" }), 2027);
    const c = new Map([...G.calculer(p, 2027).jours, ...G.calculer(p, 2028).jours].map((d) => [d.iso, d]));
    for (const d of s.jours) {
      const x = c.get(d.iso);
      assert.deepEqual([d.parent, d.echange, d.court, d.fusionne], [x.parent, x.echange, x.court, x.fusionne], `${nom(p)}, ${d.iso}`);
    }
  }
});

test("le planning ne dépend pas des réglages d'affichage", () => {
  const base = JSON.stringify(G.calculer({}, 2027).jours);
  for (const v of [{ afficher: { P: false, M: true } }, { noms: { P: "Léa", M: "Tom" } }, { nom: "Autre" }]) {
    assert.equal(JSON.stringify(G.calculer(v, 2027).jours), base);
  }
});

test("Papa a les semaines paires <-> impaires : planning hors vacances inversé", () => {
  const a = G.calculer({ semainesPapa: "paires", fusionMax: 0 }, 2027), b = G.calculer({ semainesPapa: "impaires", fusionMax: 0 }, 2027);
  const vac = G.joursVacances("C", 2027);
  for (let k = 0; k < a.jours.length; k++) {
    const d = a.jours[k];
    if (!vac.has(d.iso) && !d.echange && d.iso > "2027-01-10") assert.notEqual(d.parent, b.jours[k].parent, d.iso);
  }
});
