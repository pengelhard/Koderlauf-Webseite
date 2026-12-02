import { NextResponse } from "next/server";
import { FassjagdStateUnavailableError, loadFassjagdBoard } from "@/lib/fassjagd/load";

export const dynamic = "force-dynamic";

/** GET /api/fassjagd – Tafel inkl. Teamnamen für Namenssuche */
export async function GET() {
  let board;
  try {
    board = await loadFassjagdBoard();
  } catch (e) {
    if (e instanceof FassjagdStateUnavailableError) {
      return NextResponse.json(
        { error: "Fassjagd-Daten gerade nicht verfügbar" },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    throw e;
  }
  return NextResponse.json(board, {
    headers: {
      "Cache-Control": board.frozen
        ? "public, s-maxage=3600, stale-while-revalidate=86400"
        : "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
