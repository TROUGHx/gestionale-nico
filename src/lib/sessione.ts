import { cookies } from "next/headers";
import { COOKIE, sessioneDalToken, type Sessione } from "./auth";

/**
 * La sessione del trainer che sta usando il gestionale. Le pagine stanno
 * dietro al middleware, quindi qui c'e' sempre: se manca, e' un errore di
 * programmazione e va gridato subito invece di restituire dati a caso.
 */
export async function sessioneCorrente(): Promise<Sessione> {
  const store = await cookies();
  const s = await sessioneDalToken(store.get(COOKIE)?.value);
  if (!s) throw new Error("Sessione assente: la pagina dovrebbe stare dietro al middleware.");
  return s;
}

/** Come sopra, ma senza esplodere: per i punti che possono non avere sessione. */
export async function sessioneSeCe(): Promise<Sessione | null> {
  const store = await cookies();
  return sessioneDalToken(store.get(COOKIE)?.value);
}
