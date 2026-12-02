import { createAdminSupabaseClient } from "../supabase/admin.ts";
import {
  exportOverrides,
  importOverrides,
  type FassjagdOverrides,
} from "./store.ts";

const STATE_ID = 1;

function asRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === "string" && k) out[k] = v;
  }
  return out;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((x): x is string => typeof x === "string");
}

function asDailyCounts(value: unknown): Record<string, Record<string, number>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: Record<string, Record<string, number>> = {};
  for (const [day, groups] of Object.entries(value as Record<string, unknown>)) {
    if (!groups || typeof groups !== "object" || Array.isArray(groups)) continue;
    const inner: Record<string, number> = {};
    for (const [name, n] of Object.entries(groups as Record<string, unknown>)) {
      if (typeof n === "number" && Number.isFinite(n)) inner[name] = n;
    }
    out[day] = inner;
  }
  return out;
}

function isEmptyRecord(value: Record<string, unknown> | undefined): boolean {
  return !value || Object.keys(value).length === 0;
}

/** JSON aus der DB → Store-Form (unbekannte Felder werden ignoriert). */
export function overridesFromJson(value: unknown): Partial<FassjagdOverrides> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const row = value as Record<string, unknown>;
  const next: Partial<FassjagdOverrides> = {};
  if ("aliases" in row) next.aliases = asRecord(row.aliases);
  if ("excluded" in row) next.excluded = asStringArray(row.excluded);
  if ("personGroups" in row) next.personGroups = asRecord(row.personGroups);
  if (typeof row.manualFreeze === "boolean") next.manualFreeze = row.manualFreeze;
  if ("freezeSnapshot" in row) {
    next.freezeSnapshot = row.freezeSnapshot
      ? (row.freezeSnapshot as FassjagdOverrides["freezeSnapshot"])
      : null;
  }
  if ("dailyCounts" in row) next.dailyCounts = asDailyCounts(row.dailyCounts);
  return next;
}

/**
 * Verbindet RAM-Stand und DB-Stand zum Schreiben.
 * Leere RAM-Maps (Aliase, Personen-Gruppen, Tagesstände) dürfen DB-Werte
 * nicht überschreiben. Nach erfolgreichem Hydrate ist der RAM der
 * Quellstand für personGroups (damit Zuweisungen auch gelöscht werden können).
 */
export function mergeOverridesForPersist(
  existing: unknown,
  ram: FassjagdOverrides,
  hydrateOk: boolean,
): FassjagdOverrides {
  const db = overridesFromJson(existing);
  const dbAliases = db.aliases ?? {};
  const dbGroups = db.personGroups ?? {};
  const dbCounts = db.dailyCounts ?? {};
  const dbExcluded = db.excluded ?? [];

  const aliases = isEmptyRecord(ram.aliases)
    ? dbAliases
    : { ...dbAliases, ...ram.aliases };

  const personGroups = hydrateOk
    ? ram.personGroups
    : isEmptyRecord(ram.personGroups)
      ? dbGroups
      : { ...dbGroups, ...ram.personGroups };

  const excluded =
    hydrateOk || ram.excluded.length > 0 ? ram.excluded : dbExcluded;

  const dailyCounts = isEmptyRecord(ram.dailyCounts)
    ? dbCounts
    : { ...dbCounts, ...ram.dailyCounts };

  const useRamFreeze = hydrateOk || ram.manualFreeze || ram.freezeSnapshot;
  return {
    aliases,
    excluded,
    personGroups,
    manualFreeze: useRamFreeze ? ram.manualFreeze : (db.manualFreeze ?? false),
    freezeSnapshot: useRamFreeze
      ? ram.freezeSnapshot
      : (db.freezeSnapshot ?? null),
    dailyCounts,
  };
}

let lastHydrateOk = false;
/** true, sobald diese Instanz den DB-Stand mindestens einmal geladen hat (RAM ist dann brauchbar). */
let everHydrated = false;
let lastPersistError: string | null = null;

export function hasFassjagdStateInMemory(): boolean {
  return everHydrated;
}

export function wasFassjagdHydrated(): boolean {
  return lastHydrateOk;
}

export function lastFassjagdPersistError(): string | null {
  return lastPersistError;
}

export async function readFassjagdOverridesFromDb(): Promise<{
  ok: boolean;
  overrides: Partial<FassjagdOverrides>;
  raw: unknown;
}> {
  const supabase = createAdminSupabaseClient();
  if (!supabase) return { ok: false, overrides: {}, raw: null };
  try {
    const { data, error } = await supabase
      .from("fassjagd_state")
      .select("overrides")
      .eq("id", STATE_ID)
      .maybeSingle();
    // Nur ein echter Lesefehler zählt als "nicht gelesen". Fehlt die Zeile, ist der Stand leer.
    if (error) return { ok: false, overrides: {}, raw: null };
    if (!data) return { ok: true, overrides: {}, raw: {} };
    const raw = (data as { overrides?: unknown }).overrides;
    return { ok: true, overrides: overridesFromJson(raw), raw: raw ?? {} };
  } catch {
    return { ok: false, overrides: {}, raw: null };
  }
}

export async function hydrateFassjagdFromDb(): Promise<boolean> {
  const read = await readFassjagdOverridesFromDb();
  if (!read.ok) {
    lastHydrateOk = false;
    return false;
  }
  importOverrides(read.overrides);
  lastHydrateOk = true;
  everHydrated = true;
  return true;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Wie hydrate, versucht es bei einem Lesefehler (z. B. kurzer 401/Netzfehler bei Lastspitzen
 * auf einer kalten Instanz) noch zweimal. Ohne Supabase-Konfiguration gibt es nichts zu laden.
 */
export async function hydrateFassjagdFromDbWithRetry(): Promise<boolean> {
  if (!createAdminSupabaseClient()) return false;
  for (const wait of [0, 250, 700]) {
    if (wait) await sleep(wait);
    if (await hydrateFassjagdFromDb()) return true;
  }
  return false;
}

export async function persistFassjagdToDb(): Promise<boolean> {
  lastPersistError = null;
  const supabase = createAdminSupabaseClient();
  if (!supabase) {
    lastPersistError = "Supabase-Admin ist nicht konfiguriert.";
    return false;
  }
  try {
    const read = await readFassjagdOverridesFromDb();
    if (!read.ok) {
      // Ohne gelesenen DB-Stand darf nie geschrieben werden: sonst überschreibt ein leerer
      // RAM-Stand (kalte Instanz, Lesefehler) Personen-Gruppen und Aliase in der Datenbank.
      lastPersistError = "Datenbank nicht lesbar – nichts überschrieben.";
      return false;
    }
    if (!lastHydrateOk) {
      // RAM-Änderungen behalten, fehlende Keys aus der DB ergänzen.
      const ram = exportOverrides();
      const db = read.overrides;
      importOverrides({
        aliases: { ...(db.aliases ?? {}), ...ram.aliases },
        personGroups: { ...(db.personGroups ?? {}), ...ram.personGroups },
        excluded: ram.excluded.length > 0 ? ram.excluded : (db.excluded ?? []),
        dailyCounts: { ...(db.dailyCounts ?? {}), ...ram.dailyCounts },
        manualFreeze: ram.manualFreeze || db.manualFreeze,
        freezeSnapshot: ram.freezeSnapshot ?? db.freezeSnapshot ?? null,
      });
      lastHydrateOk = true;
    }

    const merged = mergeOverridesForPersist(read.raw ?? {}, exportOverrides(), lastHydrateOk);
    const existing =
      read.raw && typeof read.raw === "object" && !Array.isArray(read.raw)
        ? (read.raw as Record<string, unknown>)
        : {};
    const { error } = await supabase.from("fassjagd_state").upsert({
      id: STATE_ID,
      overrides: { ...existing, ...merged },
      updated_at: new Date().toISOString(),
    });
    if (error) {
      lastPersistError = error.message || "Speichern in der Datenbank fehlgeschlagen.";
      return false;
    }
    importOverrides(merged);
    return true;
  } catch (e) {
    lastPersistError = e instanceof Error ? e.message : "Speichern in der Datenbank fehlgeschlagen.";
    return false;
  }
}

type StateRow = { overrides?: unknown; updated_at?: string | null };

/** Minimal-Schnittstelle des Supabase-Clients, die der Tageszähler braucht (für Tests ersetzbar). */
export type FassjagdStateClient = {
  from(table: string): {
    select(columns: string): {
      eq(column: string, value: number): {
        maybeSingle(): PromiseLike<{ data: StateRow | null; error: { message?: string } | null }>;
      };
    };
    update(values: Record<string, unknown>): {
      eq(column: string, value: number | string): {
        eq(column: string, value: number | string): {
          select(columns: string): PromiseLike<{ data: unknown[] | null; error: { message?: string } | null }>;
        };
      };
    };
  };
};

export function mergeDailyCounts(
  dbCounts: Record<string, Record<string, number>>,
  ramCounts: Record<string, Record<string, number>>,
  now = new Date(),
): Record<string, Record<string, number>> {
  const cutoff = new Date(now);
  cutoff.setUTCDate(cutoff.getUTCDate() - 16);
  const minDay = cutoff.toISOString().slice(0, 10);
  const merged: Record<string, Record<string, number>> = { ...ramCounts, ...dbCounts };
  for (const day of Object.keys(merged)) {
    if (day < minDay) delete merged[day];
  }
  return merged;
}

/**
 * Hintergrund-Speichern beim normalen Seitenaufruf: ändert NUR dailyCounts.
 * Personen-Gruppen, Aliase usw. bleiben genau wie in der DB. Geschrieben wird nur, wenn sich
 * dailyCounts wirklich ändern (ein neuer Tag), und nur, wenn die Zeile seit dem Lesen
 * unverändert ist (updated_at als Sperre). Lesefehler führen nie zu einem Schreibvorgang.
 */
export async function persistFassjagdDailyCountsToDb(
  client: FassjagdStateClient | null = createAdminSupabaseClient() as unknown as FassjagdStateClient | null,
  now = new Date(),
): Promise<boolean> {
  if (!client) return false;
  try {
    const { data, error } = await client
      .from("fassjagd_state")
      .select("overrides, updated_at")
      .eq("id", STATE_ID)
      .maybeSingle();
    if (error || !data || !data.updated_at) return false;
    const existing =
      data.overrides && typeof data.overrides === "object" && !Array.isArray(data.overrides)
        ? (data.overrides as Record<string, unknown>)
        : {};
    const dbCounts = asDailyCounts(existing.dailyCounts);
    const ram = exportOverrides();
    const merged = mergeDailyCounts(dbCounts, ram.dailyCounts, now);
    // Zeitgesteuerter Freeze (Anmeldeschluss): Snapshot einmalig sichern, nie überschreiben.
    const snapshotToSave = ram.freezeSnapshot && !existing.freezeSnapshot ? ram.freezeSnapshot : null;
    if (!snapshotToSave && JSON.stringify(sortCounts(merged)) === JSON.stringify(sortCounts(dbCounts))) {
      return true;
    }

    const { data: rows, error: writeError } = await client
      .from("fassjagd_state")
      .update({
        overrides: {
          ...existing,
          dailyCounts: merged,
          ...(snapshotToSave ? { freezeSnapshot: snapshotToSave } : {}),
        },
        updated_at: now.toISOString(),
      })
      .eq("id", STATE_ID)
      .eq("updated_at", data.updated_at)
      .select("id");
    if (writeError) return false;
    return Array.isArray(rows) && rows.length > 0;
  } catch {
    return false;
  }
}

function sortCounts(counts: Record<string, Record<string, number>>) {
  const out: Record<string, Record<string, number>> = {};
  for (const day of Object.keys(counts).sort()) {
    out[day] = {};
    for (const name of Object.keys(counts[day]).sort()) out[day][name] = counts[day][name];
  }
  return out;
}
