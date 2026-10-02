import { NextResponse, type NextRequest } from "next/server";
import { leggiRicariche } from "@/lib/db";
import { sessioneCorrente } from "@/lib/sessione";

/**
 * Le ricariche di lezioni di un cliente. Si caricano quando si apre la
 * finestra, non a ogni visita alla pagina: servono di rado. Sta dietro al
 * middleware, quindi la vede solo chi ha fatto accesso.
 */
export async function GET(req: NextRequest) {
  const cliente = req.nextUrl.searchParams.get("cliente") ?? "";
  if (!cliente) return NextResponse.json({ ricariche: [] });
  try {
    const { trainerId } = await sessioneCorrente();
    const ricariche = await leggiRicariche(trainerId, cliente);
    return NextResponse.json({ ricariche });
  } catch {
    return NextResponse.json({ ricariche: [] }, { status: 500 });
  }
}
