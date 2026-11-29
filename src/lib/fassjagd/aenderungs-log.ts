import { createAdminSupabaseClient } from "../supabase/admin.ts";

export const AENDERUNGS_QUELLE_FASSJAGD_ADMIN = "Fassjagd-Admin";
export const AENDERUNGS_FELD_VEREIN = "Verein/Gruppe";
export const AENDERUNGS_FELD_ALIAS = "Alias";
export const AENDERUNGS_TABLE = "racesolution_aenderungen";

export type Aenderungseintrag = {
  datum: string;
  startnr: string;
  name: string;
  feld: string;
  alt: string;
  neu: string;
  quelle: string;
  personId?: string;
};

export type LogAenderungResult =
  | { ok: true }
  | { ok: false; skipped: string };

const EMPTY_LABELS = new Set(["", "(leer)", "ohne angabe", "keine angabe", "–", "-", "—", "?"]);

/** Kalendertag in Europe/Berlin als YYYY-MM-DD. */
export function berlinDate(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
}

export function displayEmpty(value: string | undefined | null): string {
  const t = (value ?? "").trim();
  return t ? t : "(leer)";
}

export function isEmptyValue(value: string | undefined | null): boolean {
  return EMPTY_LABELS.has((value ?? "").trim().toLowerCase());
}

export function sameAenderungValue(a: string | undefined | null, b: string | undefined | null): boolean {
  if (isEmptyValue(a) && isEmptyValue(b)) return true;
  return (a ?? "").trim().toLocaleLowerCase("de") === (b ?? "").trim().toLocaleLowerCase("de");
}

export function personDisplayName(p: { vorname?: string; nachname?: string }): string {
  return `${(p.vorname ?? "").trim()} ${(p.nachname ?? "").trim()}`.trim();
}

export function startnrFromPerson(p: { bib?: number; id?: string }): string {
  if (typeof p.bib === "number" && Number.isFinite(p.bib) && p.bib > 0) {
    return String(p.bib);
  }
  const m = /^rr:(\d+)$/i.exec((p.id ?? "").trim());
  return m ? m[1] : "?";
}

export function buildAenderungseintrag(input: {
  person?: { bib?: number; id?: string; vorname?: string; nachname?: string };
  personId?: string;
  feld: string;
  alt: string;
  neu: string;
  quelle?: string;
  now?: Date;
}): Aenderungseintrag | null {
  if (sameAenderungValue(input.alt, input.neu)) return null;
  const person = input.person ?? {};
  return {
    datum: berlinDate(input.now),
    startnr: startnrFromPerson({ bib: person.bib, id: person.id ?? input.personId }),
    name: personDisplayName(person) || (input.personId ?? "").trim(),
    feld: input.feld,
    alt: displayEmpty(input.alt),
    neu: displayEmpty(input.neu),
    quelle: input.quelle ?? AENDERUNGS_QUELLE_FASSJAGD_ADMIN,
    personId: input.personId ?? person.id,
  };
}

function isMissingTableError(error: { code?: string; message?: string; details?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const text = `${error.message ?? ""} ${error.details ?? ""}`.toLowerCase();
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    code === "PGRST204" ||
    text.includes("does not exist") ||
    text.includes("schema cache") ||
    text.includes("could not find the table")
  );
}

/**
 * Schreibt einen Eintrag in racesolution_aenderungen.
 * Fehlt die Tabelle (Migration noch nicht eingespielt), wird das still übersprungen,
 * die Gruppen-Zuweisung selbst bleibt davon unberührt.
 */
export async function logFassjagdAenderung(entry: Aenderungseintrag): Promise<LogAenderungResult> {
  const supabase = createAdminSupabaseClient();
  if (!supabase) {
    return { ok: false, skipped: "Supabase-Admin ist nicht konfiguriert." };
  }
  try {
    const { error } = await supabase.from(AENDERUNGS_TABLE).insert({
      geaendert_am: entry.datum,
      startnr: entry.startnr || null,
      name: entry.name,
      feld: entry.feld,
      alt: entry.alt,
      neu: entry.neu,
      quelle: entry.quelle,
      person_id: entry.personId ?? null,
    });
    if (error) {
      if (isMissingTableError(error)) {
        return {
          ok: false,
          skipped: "Tabelle racesolution_aenderungen fehlt (Migration noch nicht eingespielt).",
        };
      }
      return { ok: false, skipped: error.message || "Insert fehlgeschlagen." };
    }
    return { ok: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Insert fehlgeschlagen.";
    if (isMissingTableError({ message })) {
      return {
        ok: false,
        skipped: "Tabelle racesolution_aenderungen fehlt (Migration noch nicht eingespielt).",
      };
    }
    return { ok: false, skipped: message };
  }
}
