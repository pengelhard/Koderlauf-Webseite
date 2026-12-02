import { fetchAnmeldungen2027 } from "@/lib/anmeldungen/fetch-2027";
import { emptyStats2027 } from "@/lib/anmeldungen/aggregate";
import { listFassjagdPeople } from "@/lib/fassjagd/person";
import { buildFassjagdBoard } from "@/lib/fassjagd/ranking";
import {
  hasFassjagdStateInMemory,
  hydrateFassjagdFromDbWithRetry,
  persistFassjagdDailyCountsToDb,
} from "@/lib/fassjagd/persist";
import { hasAdminSupabaseConfig } from "@/lib/supabase/admin";
import type { FassjagdBoard, FassjagdPerson } from "@/lib/fassjagd/types";

export class FassjagdStateUnavailableError extends Error {
  constructor() {
    super("Fassjagd-Gruppen konnten nicht aus der Datenbank geladen werden.");
    this.name = "FassjagdStateUnavailableError";
  }
}

export async function loadFassjagdBoard(): Promise<FassjagdBoard> {
  const { board } = await loadFassjagdAdmin();
  return board;
}

export async function loadFassjagdAdmin(): Promise<{
  board: FassjagdBoard;
  people: FassjagdPerson[];
}> {
  const hydrated = await hydrateFassjagdFromDbWithRetry();
  if (!hydrated && hasAdminSupabaseConfig() && !hasFassjagdStateInMemory()) {
    // Lieber ein Fehler (wird nicht gecacht) als eine Tafel ohne Gruppen-Zuweisungen,
    // die 5 Minuten im CDN liegen bliebe.
    throw new FassjagdStateUnavailableError();
  }
  try {
    const stats = await fetchAnmeldungen2027();
    const participants = stats.participants ?? [];
    const lastUpdated = stats.lastUpdated || new Date().toISOString();
    const board = buildFassjagdBoard(participants, lastUpdated);
    await persistFassjagdDailyCountsToDb();
    return {
      board,
      people: listFassjagdPeople(participants),
    };
  } catch {
    const empty = emptyStats2027();
    return {
      board: buildFassjagdBoard([], empty.lastUpdated || new Date().toISOString()),
      people: [],
    };
  }
}
