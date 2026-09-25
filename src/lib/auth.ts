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

/** Confronto a tempo costante, per non far trapelare la password carattere per carattere. */
export function passwordCorretta(inserita: string) {
  const attesa = env("APP_PASSWORD");
  if (!attesa) return false;
  const a = new TextEncoder().encode(inserita);
  const b = new TextEncoder().encode(attesa);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export async function creaToken() {
  return new SignJWT({ ruolo: "pt" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DURATA_GIORNI}d`)
    .sign(segreto());
}

export async function tokenValido(token: string | undefined) {
  if (!token) return false;
  try {
    await jwtVerify(token, segreto());
    return true;
  } catch {
    return false;
  }
}

export const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: DURATA_GIORNI * 24 * 60 * 60,
};
