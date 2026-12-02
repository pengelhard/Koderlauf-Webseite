import assert from "node:assert/strict";
import test from "node:test";
import {
  mergeDailyCounts,
  mergeOverridesForPersist,
  overridesFromJson,
  persistFassjagdDailyCountsToDb,
  type FassjagdStateClient,
} from "./persist.ts";
import { importOverrides } from "./store.ts";
import type { FassjagdOverrides } from "./store.ts";

const emptyRam = (): FassjagdOverrides => ({
  aliases: {},
  excluded: [],
  personGroups: {},
  manualFreeze: false,
  freezeSnapshot: null,
  dailyCounts: {},
});

test("overridesFromJson liest Aliase, Ausschlüsse und Personen-Gruppen", () => {
  const next = overridesFromJson({
    aliases: { svo: "SV Obermögersheim" },
    excluded: ["Hausherr"],
    personGroups: { "rr:1": "Laufgruppe Test" },
    manualFreeze: false,
    freezeSnapshot: null,
    dailyCounts: { "2026-09-01": { "Laufgruppe Test": 3 } },
  });
  assert.equal(next.aliases?.svo, "SV Obermögersheim");
  assert.deepEqual(next.excluded, ["Hausherr"]);
  assert.equal(next.personGroups?.["rr:1"], "Laufgruppe Test");
  assert.equal(next.manualFreeze, false);
  assert.equal(next.freezeSnapshot, null);
  assert.equal(next.dailyCounts?.["2026-09-01"]?.["Laufgruppe Test"], 3);
});

test("overridesFromJson ignoriert Schrott", () => {
  assert.deepEqual(overridesFromJson(null), {});
  assert.deepEqual(overridesFromJson("x"), {});
  const next = overridesFromJson({ aliases: ["nope"], excluded: "x", personGroups: 1 });
  assert.deepEqual(next.aliases, {});
  assert.deepEqual(next.excluded, []);
  assert.deepEqual(next.personGroups, {});
});

test("leere RAM-Aliase und personGroups überschreiben die DB nicht", () => {
  const existing = {
    aliases: { "ali schlicker": "Schlickeria" },
    personGroups: { "rr:19": "Schlickeria" },
    excluded: ["Test"],
    dailyCounts: { "2026-11-23": { Schlickeria: 3 } },
    manualFreeze: false,
    freezeSnapshot: null,
  };
  const merged = mergeOverridesForPersist(existing, emptyRam(), false);
  assert.equal(merged.aliases["ali schlicker"], "Schlickeria");
  assert.equal(merged.personGroups["rr:19"], "Schlickeria");
  assert.deepEqual(merged.excluded, ["Test"]);
  assert.equal(merged.dailyCounts["2026-11-23"]?.Schlickeria, 3);
});

test("RAM-Aliase werden ergänzt, bestehende DB-Aliase bleiben", () => {
  const existing = { aliases: { svo: "SV Obermögersheim" }, personGroups: { "rr:1": "Alt" } };
  const ram = emptyRam();
  ram.aliases = { "tv 1860 gz": "TV 1860 Gunzenhausen" };
  ram.personGroups = { "rr:2": "Neu" };
  const merged = mergeOverridesForPersist(existing, ram, false);
  assert.equal(merged.aliases.svo, "SV Obermögersheim");
  assert.equal(merged.aliases["tv 1860 gz"], "TV 1860 Gunzenhausen");
  assert.equal(merged.personGroups["rr:1"], "Alt");
  assert.equal(merged.personGroups["rr:2"], "Neu");
});

test("nach Hydrate dürfen gelöschte Personen-Gruppen aus dem RAM verschwinden", () => {
  const existing = { personGroups: { "rr:1": "A", "rr:2": "B" }, aliases: { a: "A" } };
  const ram = emptyRam();
  ram.personGroups = { "rr:2": "B" };
  ram.aliases = { a: "A" };
  const merged = mergeOverridesForPersist(existing, ram, true);
  assert.deepEqual(merged.personGroups, { "rr:2": "B" });
  assert.equal(merged.aliases.a, "A");
});

type Call = { kind: "select" | "update"; values?: Record<string, unknown>; filters: Array<[string, unknown]> };

function fakeClient(opts: {
  row: { overrides: unknown; updated_at: string | null } | null;
  readError?: boolean;
  updatedRows?: unknown[];
}) {
  const calls: Call[] = [];
  const client: FassjagdStateClient = {
    from() {
      return {
        select() {
          const call: Call = { kind: "select", filters: [] };
          calls.push(call);
          return {
            eq(col, val) {
              call.filters.push([col, val]);
              return {
                maybeSingle: async () =>
                  opts.readError
                    ? { data: null, error: { message: "Invalid API key" } }
                    : { data: opts.row, error: null },
              };
            },
          };
        },
        update(values) {
          const call: Call = { kind: "update", values, filters: [] };
          calls.push(call);
          return {
            eq(c1, v1) {
              call.filters.push([c1, v1]);
              return {
                eq(c2, v2) {
                  call.filters.push([c2, v2]);
                  return { select: async () => ({ data: opts.updatedRows ?? [{ id: 1 }], error: null }) };
                },
              };
            },
          };
        },
      };
    },
  };
  return { client, calls };
}

const NOW = new Date("2026-12-02T12:00:00Z");
const DB_ROW = {
  updated_at: "2026-12-02T01:00:00+00:00",
  overrides: {
    aliases: { svo: "SV Obermögersheim" },
    personGroups: { "rr:2": "Schlickeria", "rr:13": "Schlickeria", "rr:19": "Schlickeria" },
    excluded: [],
    manualFreeze: false,
    freezeSnapshot: null,
    dailyCounts: { "2026-12-01": { Schlickeria: 21 } },
  },
};

test("Tageszähler: Lesefehler führt nie zu einem Schreibvorgang", async () => {
  importOverrides({ personGroups: {}, dailyCounts: { "2026-12-02": { Schlickeria: 18 } } });
  const { client, calls } = fakeClient({ row: null, readError: true });
  assert.equal(await persistFassjagdDailyCountsToDb(client, NOW), false);
  assert.equal(calls.filter((c) => c.kind === "update").length, 0);
});

test("Tageszähler: fehlende Zeile wird nicht angelegt oder überschrieben", async () => {
  const { client, calls } = fakeClient({ row: null });
  assert.equal(await persistFassjagdDailyCountsToDb(client, NOW), false);
  assert.equal(calls.filter((c) => c.kind === "update").length, 0);
});

test("Tageszähler: unveränderte Zähler schreiben nichts", async () => {
  importOverrides({ personGroups: {}, dailyCounts: { "2026-12-01": { Schlickeria: 21 } } });
  const { client, calls } = fakeClient({ row: DB_ROW });
  assert.equal(await persistFassjagdDailyCountsToDb(client, NOW), true);
  assert.equal(calls.filter((c) => c.kind === "update").length, 0);
});

test("Tageszähler: neuer Tag ergänzt nur dailyCounts, Personen-Gruppen bleiben aus der DB", async () => {
  // RAM ist leer (kalte Instanz ohne Hydrate) – darf die DB-Gruppen trotzdem nicht berühren.
  importOverrides({ personGroups: {}, aliases: {}, dailyCounts: { "2026-12-02": { Schlickeria: 21 } } });
  const { client, calls } = fakeClient({ row: DB_ROW });
  assert.equal(await persistFassjagdDailyCountsToDb(client, NOW), true);
  const update = calls.find((c) => c.kind === "update");
  assert.ok(update);
  const written = update.values?.overrides as Record<string, unknown>;
  assert.deepEqual(written.personGroups, DB_ROW.overrides.personGroups);
  assert.deepEqual(written.aliases, DB_ROW.overrides.aliases);
  assert.deepEqual(Object.keys(written.dailyCounts as object).sort(), ["2026-12-01", "2026-12-02"]);
  // Sperre: nur schreiben, wenn die Zeile seit dem Lesen unverändert ist.
  assert.deepEqual(update.filters, [
    ["id", 1],
    ["updated_at", DB_ROW.updated_at],
  ]);
});

test("Tageszähler: geänderte Zeile (parallel geschrieben) wird nicht überschrieben", async () => {
  importOverrides({ personGroups: {}, dailyCounts: { "2026-12-02": { Schlickeria: 21 } } });
  const { client } = fakeClient({ row: DB_ROW, updatedRows: [] });
  assert.equal(await persistFassjagdDailyCountsToDb(client, NOW), false);
});

test("mergeDailyCounts: DB-Tage haben Vorrang, alte Tage fallen raus", () => {
  const merged = mergeDailyCounts(
    { "2026-12-01": { A: 1 }, "2026-10-01": { A: 9 } },
    { "2026-12-01": { A: 5 }, "2026-12-02": { A: 2 } },
    NOW,
  );
  assert.deepEqual(merged, { "2026-12-01": { A: 1 }, "2026-12-02": { A: 2 } });
});
