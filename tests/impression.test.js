/* PDF : mise en page abstraite (sans jsPDF) et texte compatible WinAnsi. */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const G = require("../outil/core.js");
const I = require("../outil/impression.js");

const textes = (ops) => ops.filter((o) => o.t === "text").map((o) => o.s);
const MOIS_EN_TETE = (ops) => textes(ops).filter((s) => G.MOIS.includes(s));

test("2 pages, 6 mois chacune, dans l'ordre de l'année (calendaire ou scolaire)", () => {
  const cal = I.documentPDF([{}], 2027), sco = I.documentPDF([{ typeAnnee: "scolaire" }], 2027);
  assert.equal(cal.fichier, "garde_2027.pdf");
  assert.equal(sco.fichier, "garde_2027-2028.pdf");
  assert.deepEqual(cal.pages.map(MOIS_EN_TETE).flat(), G.MOIS);
  assert.deepEqual(sco.pages.map(MOIS_EN_TETE).flat(), G.ordreMois("scolaire").map((m) => G.MOIS[m]));
});

test("une ligne par jour : autant de lignes que de jours dans l'année", () => {
  for (const [p, n] of [[{}, 365], [{ typeAnnee: "scolaire" }, 366]]) {
    const d = I.documentPDF([p], 2027);
    const jours = d.pages.flatMap((ops) => textes(ops).filter((s) => /^[LMJVSD] \d{1,2}$/.test(s)));
    assert.equal(jours.length, n);
  }
});

test("coordonnées dans le repère 0..1", () => {
  for (const ops of I.documentPDF([{}, { zone: "A", afficher: { P: true, M: false } }], 2027).pages) {
    for (const o of ops) {
      assert.ok(o.x >= 0 && o.x <= 1 && o.y >= 0 && o.y <= 1, JSON.stringify(o));
      if (o.t === "rect") assert.ok(o.x + o.w <= 1.0001 && o.y + o.h <= 1.0001, JSON.stringify(o));
    }
  }
});

test("colonnes et noms propres à chaque planning, type d'année imposé par le planning 1", () => {
  const c = I.contenu([{ noms: { P: "Léa", M: "Tom" } }, { afficher: { P: false, M: true }, typeAnnee: "scolaire" }], 2027);
  assert.deepEqual(c.entetes, ["1·Léa", "1·Tom", "2·Maman", "Zone C"]);
  assert.equal(c.type, "calendaire");
  assert.equal(c.jour(0).length, c.entetes.length);
  assert.ok(c.notes[1].some((s) => s.includes("Signature Léa")) && c.notes[1].some((s) => s.includes("Signature Papa")));
});

test("texteWinAnsi : remplace ce que Helvetica ne sait pas afficher", () => {
  assert.equal(I.texteWinAnsi("Papa → Maman ≤ 3"), "Papa -> Maman <= 3");
  assert.equal(I.texteWinAnsi("Été, Noël, « œuvre » – 1€"), "Été, Noël, « œuvre » – 1€");
  assert.equal(I.texteWinAnsi("1ʳᵉ"), "1??");
  assert.equal(I.texteWinAnsi("Zoë Ōtomo"), "Zoë ?tomo");
  // idempotent : un texte déjà converti n'est plus modifié
  for (const ops of I.documentPDF([{ noms: { P: "Zoë", M: "Ōtomo" } }], 2027).pages) {
    for (const s of textes(ops)) assert.equal(I.texteWinAnsi(I.texteWinAnsi(s)), I.texteWinAnsi(s));
  }
});
