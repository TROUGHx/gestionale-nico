import { NextResponse, type NextRequest } from "next/server";
import { leggiPagamenti } from "@/lib/db";

/**
 * I pagamenti di un cliente, caricati quando si apre la finestra invece che
 * su ogni visita alla pagina: servono di rado e sono tanti.
 * La rotta sta dietro al middleware, quindi la vede solo chi ha fatto accesso.
 */
export async function GET(req: NextRequest) {
  const cliente = req.nextUrl.searchParams.get("cliente") ?? "";
  if (!cliente) return NextResponse.json([]);
  try {
    return NextResponse.json(await leggiPagamenti(cliente));
  } catch {
    return NextResponse.json([], { status: 500 });
  }
}
