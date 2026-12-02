import { NextResponse } from "next/server";
import { FROZEN_ANMELDUNGEN_2026 } from "@/lib/data/anmeldungen-2026";
import { fetchAnmeldungen2027 } from "@/lib/anmeldungen/fetch-2027";
import { emptyStats2027 } from "@/lib/anmeldungen/aggregate";
import { hasFassjagdStateInMemory, hydrateFassjagdFromDbWithRetry } from "@/lib/fassjagd/persist";
import { hasAdminSupabaseConfig } from "@/lib/supabase/admin";

/**
 * GET /api/anmeldungen?jahr=2027|2026
 * Default: 2027 (live Race-Result JSON, sobald Env gesetzt).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const jahr = searchParams.get("jahr") ?? "2027";

  if (jahr === "2026") {
    return NextResponse.json({
      ...FROZEN_ANMELDUNGEN_2026,
      source: "frozen-2026",
      participants: undefined,
    });
  }

  try {
    const hydrated = await hydrateFassjagdFromDbWithRetry();
    const stats = await fetchAnmeldungen2027();
    // Konnten die Gruppen-Zuweisungen nicht geladen werden, die Antwort nicht im CDN cachen.
    const groupsMissing = !hydrated && hasAdminSupabaseConfig() && !hasFassjagdStateInMemory();
    return NextResponse.json(stats, {
      headers: {
        "Cache-Control": groupsMissing
          ? "no-store"
          : "public, s-maxage=300, stale-while-revalidate=600",
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Unbekannter Fehler";
    return NextResponse.json(
      { ...emptyStats2027(), error: message },
      { status: 502 },
    );
  }
}
