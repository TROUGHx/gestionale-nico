import { NextResponse, type NextRequest } from "next/server";
import { leggiPagamenti, leggiStorico } from "@/lib/db";
import { sessioneCorrente } from "@/lib/sessione";

/**
 * Storico degli allenamenti e versamenti di un cliente. Si carica quando si
 * apre la finestra, non a ogni visita alla pagina: sono tanti e servono di
 * rado. Sta dietro al middleware, quindi la vede solo chi ha fatto accesso.
 */
export async function GET(req: NextRequest) {
  const cliente = req.nextUrl.searchParams.get("cliente") ?? "";
  if (!cliente) return NextResponse.json({ storico: [], pagamenti: [] });
  try {
    const { trainerId } = await sessioneCorrente();
    const [storico, pagamenti] = await Promise.all([
      leggiStorico(trainerId, cliente),
      leggiPagamenti(trainerId, cliente),
    ]);
    return NextResponse.json({ storico, pagamenti });
  } catch {
    return NextResponse.json({ storico: [], pagamenti: [] }, { status: 500 });
  }
}
