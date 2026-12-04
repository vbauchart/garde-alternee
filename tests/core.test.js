const { test } = require("node:test");
const assert = require("node:assert/strict");
const G = require("../outil/core.js");
const jour = (r, iso) => r.jours.find((d) => d.iso === iso);

test("semaineIso : années à 53 semaines", () => {
  assert.equal(G.semaineIso(G.versJour("2026-12-31")), 53);
  assert.equal(G.semaineIso(G.versJour("2027-01-04")), 1);
});
test("référence 2027 (réglages par défaut)", () => {
  const r = G.calculer({}, 2027);
  assert.equal(r.jours.length, 365);
  assert.deepEqual([r.total.P, r.total.M, r.fusions.length], [167, 198, 3]);
});
test("férié : échange du sam. 25/12/2027 reporté au dim. 26/12", () => {
  const r = G.calculer({}, 2027);
  assert.equal(jour(r, "2027-12-25").echange, null);
  assert.equal(jour(r, "2027-12-26").echange.heure, "18h");
});
test("année scolaire = mêmes jours que les années calendaires", () => {
  const s = G.calculer({ typeAnnee: "scolaire" }, 2027);
  const c = [...G.calculer({}, 2027).jours, ...G.calculer({}, 2028).jours];
  for (const d of s.jours) assert.equal(d.parent, c.find((x) => x.iso === d.iso).parent, d.iso);
});
test("normaliser est tolérante", () => {
  const p = G.normaliser({ zone: "z", fusionCourtes: false, afficher: { P: false, M: false }, typeAnnee: 3 });
  assert.deepEqual([p.zone, p.fusionMax, p.afficher, p.typeAnnee], ["C", 0, { P: true, M: true }, "calendaire"]);
});
