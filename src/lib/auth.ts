import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";

export const COOKIE = "gest_sess";
const DURATA_GIORNI = 30;

function segreto() {
  const s = env("AUTH_SECRET");
  if (!s || s.length < 16) {
    throw new Error(
      "AUTH_SECRET mancante o troppo corta. Generane una con: openssl rand -base64 32"
    );
  }
  return new TextEncoder().encode(s);
}

/**
 * Chi sta usando il gestionale. Il cookie porta l'id del trainer: ogni
 * lettura e ogni scrittura passano di qui, cosi' nessuno vede i dati di un
 * collega.
 */
export type Sessione = { trainerId: string; amministratore: boolean };

export async function creaToken(s: Sessione) {
  return new SignJWT({ tid: s.trainerId, admin: s.amministratore })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DURATA_GIORNI}d`)
    .sign(segreto());
}

/** La sessione contenuta nel cookie, oppure null se non vale. */
export async function sessioneDalToken(token: string | undefined): Promise<Sessione | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, segreto());
    const tid = payload.tid;
    if (typeof tid !== "string" || !tid) return null;
    return { trainerId: tid, amministratore: payload.admin === true };
  } catch {
    return null;
  }
}

export const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: DURATA_GIORNI * 24 * 60 * 60,
};
