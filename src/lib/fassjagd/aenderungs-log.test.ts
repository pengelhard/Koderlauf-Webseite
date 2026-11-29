import assert from "node:assert/strict";
import test from "node:test";
import {
  berlinDate,
  buildAenderungseintrag,
  displayEmpty,
  personDisplayName,
  sameAenderungValue,
  startnrFromPerson,
  AENDERUNGS_FELD_VEREIN,
  AENDERUNGS_QUELLE_FASSJAGD_ADMIN,
} from "./aenderungs-log.ts";

test("berlinDate liefert YYYY-MM-DD", () => {
  assert.match(berlinDate(new Date("2026-11-24T13:41:00Z")), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(berlinDate(new Date("2026-11-24T13:41:00Z")), "2026-11-24");
  // 00:30 UTC am 25.11. ist in Berlin schon der 25. (UTC+1)
  assert.equal(berlinDate(new Date("2026-11-24T23:30:00Z")), "2026-11-25");
});

test("displayEmpty und Vergleich behandeln leere Varianten gleich", () => {
  assert.equal(displayEmpty(""), "(leer)");
  assert.equal(displayEmpty("  "), "(leer)");
  assert.equal(displayEmpty("Schlickeria"), "Schlickeria");
  assert.equal(sameAenderungValue("", "(leer)"), true);
  assert.equal(sameAenderungValue("ohne Angabe", ""), true);
  assert.equal(sameAenderungValue("ASV Vach", "asv vach"), true);
  assert.equal(sameAenderungValue("ASV Vach", "Schlickeria"), false);
});

test("Startnummer kommt von der Bib, sonst aus rr:Id", () => {
  assert.equal(startnrFromPerson({ bib: 19, id: "rr:19" }), "19");
  assert.equal(startnrFromPerson({ id: "rr:13" }), "13");
  assert.equal(startnrFromPerson({ id: "n:x" }), "?");
});

test("buildAenderungseintrag baut den Protokoll-Satz und lässt No-Ops weg", () => {
  const row = buildAenderungseintrag({
    person: { bib: 2, id: "rr:2", vorname: "Paula", nachname: "Schlicker" },
    personId: "rr:2",
    feld: AENDERUNGS_FELD_VEREIN,
    alt: "SV Obermögersheim",
    neu: "Schlickeria",
    now: new Date("2026-11-24T13:41:00Z"),
  });
  assert.deepEqual(row, {
    datum: "2026-11-24",
    startnr: "2",
    name: "Paula Schlicker",
    feld: AENDERUNGS_FELD_VEREIN,
    alt: "SV Obermögersheim",
    neu: "Schlickeria",
    quelle: AENDERUNGS_QUELLE_FASSJAGD_ADMIN,
    personId: "rr:2",
  });
  assert.equal(personDisplayName({ vorname: "Lukas", nachname: "Schlicker" }), "Lukas Schlicker");
  assert.equal(
    buildAenderungseintrag({
      feld: AENDERUNGS_FELD_VEREIN,
      alt: "Schlickeria",
      neu: "Schlickeria",
    }),
    null,
  );
});
