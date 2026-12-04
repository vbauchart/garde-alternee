/* Export agenda : périodes de garde et fichier iCalendar (RFC 5545). */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const G = require("../outil/core.js");

const t = (x) => G.versJour(x.iso) * 1440 + x.min;
const MAINTENANT = new Date(Date.UTC(2026, 11, 4, 10, 0, 0));

test("periodes : celles des deux parents se suivent sans trou ni chevauchement, de bout en bout de l'année", () => {
  for (const p of [{}, { typeAnnee: "scolaire" }, { hors: { jour: "vendredi", heure: "9:30", compte: "recoit" }, fusionMax: 0 }]) {
    for (const annee of [2027, 2028]) {
      const b = G.bornes(G.normaliser(p).typeAnnee, annee);
      const per = ["P", "M"].flatMap((x) => G.periodes(p, annee, x).map((y) => Object.assign({ x }, y))).sort((a, c) => t(a.du) - t(c.du));
      assert.equal(t(per[0].du), G.versJour(b.du) * 1440);
      assert.equal(t(per.at(-1).au), (G.versJour(b.au) + 1) * 1440);
      for (let k = 1; k < per.length; k++) {
        assert.equal(t(per[k].du), t(per[k - 1].au), JSON.stringify(per[k]));
        assert.notEqual(per[k].x, per[k - 1].x); // alternance Papa / Maman
      }
      for (const y of per) assert.ok(t(y.au) > t(y.du));
    }
  }
});

test("periodes : cohérentes avec les échanges du calendrier", () => {
  const r = G.calculer({}, 2027), per = G.periodes({}, 2027, "P");
  const recus = r.jours.filter((d) => d.echange && d.echange.recoit === "P").map((d) => d.iso);
  assert.deepEqual(per.map((y) => y.du.iso).filter((iso) => iso !== "2027-01-01"), recus);
  assert.ok(per.some((y) => y.du.iso === "2027-01-13" && y.du.min === 18 * 60 && y.au.iso === "2027-01-20"));
});

test("icalendar : format RFC 5545 (CRLF, lignes de 75 octets au plus, un VEVENT par période)", () => {
  const p = { nom: "Planning de garde très long avec des accents éèàçô", noms: { P: "Ève-Léonie", M: "Maman" } };
  const ics = G.icalendar(p, 2027, "P", MAINTENANT);
  assert.ok(ics.endsWith("\r\n"));
  assert.ok(!/[^\r]\n/.test(ics), "fin de ligne sans CR");
  for (const l of ics.split("\r\n")) assert.ok(Buffer.byteLength(l, "utf8") <= 75, l);
  const deplie = ics.replace(/\r\n /g, "");
  assert.equal((deplie.match(/BEGIN:VEVENT/g) || []).length, G.periodes(p, 2027, "P").length);
  assert.match(deplie, /^BEGIN:VCALENDAR\r\nVERSION:2.0\r\n/);
  assert.match(deplie, /X-WR-CALNAME:Garde Ève-Léonie 2027\r\n/);
  assert.match(deplie, /DTSTART;TZID=Europe\/Paris:20270113T180000\r\nDTEND;TZID=Europe\/Paris:20270120T180000/);
  assert.match(deplie, /DTSTAMP:20261204T100000Z/);
  assert.match(deplie, /SUMMARY:Enfants chez Ève-Léonie/);
});

test("icalendar : UID stables d'un export à l'autre, texte échappé", () => {
  const p = { nom: "A, B; C\\D" };
  const a = G.icalendar(p, 2027, "M", MAINTENANT), b = G.icalendar(p, 2027, "M", new Date(0));
  const uids = (s) => s.replace(/\r\n /g, "").match(/^UID:.*$/gm);
  assert.deepEqual(uids(a), uids(b));
  assert.equal(new Set(uids(a)).size, uids(a).length);
  assert.match(a.replace(/\r\n /g, ""), /DESCRIPTION:A\\, B\\; C\\\\D \(zone C\)/);
});

test("icalendar : année scolaire coupée au 1er septembre", () => {
  const ics = G.icalendar({ typeAnnee: "scolaire" }, 2027, "P", MAINTENANT);
  assert.match(ics, /X-WR-CALNAME:Garde Papa 2027-2028/);
  assert.match(ics, /DTSTART;TZID=Europe\/Paris:20270901T000000/);
});
