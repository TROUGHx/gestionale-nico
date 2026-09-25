import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";

export const COOKIE_UTENTE = "gest_utente";
const DURATA_GIORNI = 60;

/**
 * Le password si conservano come impronta PBKDF2-SHA256, mai in chiaro.
 * Si usa la Web Crypto, presente sia in Node sia sul runtime Edge, per non
 * dipendere da moduli nativi che su Vercel andrebbero compilati.
 * Il numero di giri segue la raccomandazione OWASP per SHA-256.
 */
const GIRI = 210000;

function base64(b: ArrayBuffer | Uint8Array) {
  const bytes = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (const x of bytes) s += String.fromCharCode(x);
  return btoa(s);
}

function daBase64(s: string) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriva(password: string, sale: Uint8Array, giri: number) {
  const chiave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: sale as BufferSource, iterations: giri, hash: "SHA-256" },
    chiave,
    256
  );
  return new Uint8Array(bits);
}

/** Impronta nel formato `pbkdf2$giri$sale$hash`, tutto in base64. */
export async function improntaPassword(password: string) {
  const sale = crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriva(password, sale, GIRI);
  return `pbkdf2$${GIRI}$${base64(sale)}$${base64(hash)}`;
}

/** Confronto a tempo costante fra la password inserita e l'impronta salvata. */
export async function passwordCombacia(password: string, impronta: string) {
  const parti = String(impronta ?? "").split("$");
  if (parti.length !== 4 || parti[0] !== "pbkdf2") return false;

  const giri = Number(parti[1]);
  if (!Number.isFinite(giri) || giri < 1000 || giri > 5000000) return false;

  let atteso: Uint8Array;
  let sale: Uint8Array;
  try {
    sale = daBase64(parti[2]);
    atteso = daBase64(parti[3]);
  } catch {
    return false;
  }

  const ottenuto = await deriva(password, sale, giri);
  if (ottenuto.length !== atteso.length) return false;
  let diff = 0;
  for (let i = 0; i < atteso.length; i++) diff |= ottenuto[i] ^ atteso[i];
  return diff === 0;
}

/** Password leggibile che il trainer passa a voce o su WhatsApp. */
export function passwordProvvisoria() {
  const alfabeto = "abcdefghijkmnopqrstuvwxyz23456789";
  const scelte = crypto.getRandomValues(new Uint8Array(10));
  let out = "";
  for (const n of scelte) out += alfabeto[n % alfabeto.length];
  return `${out.slice(0, 5)}-${out.slice(5)}`;
}

function segreto() {
  const s = env("AUTH_SECRET");
  if (!s || s.length < 16) throw new Error("AUTH_SECRET mancante o troppo corta.");
  return new TextEncoder().encode(s);
}

export async function tokenUtente(id: string) {
  return new SignJWT({ uid: id, ruolo: "cliente" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DURATA_GIORNI}d`)
    .sign(segreto());
}

/** Restituisce l'id dell'utente, oppure null se il cookie non vale. */
export async function utenteDalToken(token: string | undefined) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, segreto());
    if (payload.ruolo !== "cliente") return null;
    const uid = payload.uid;
    return typeof uid === "string" && uid ? uid : null;
  } catch {
    return null;
  }
}

export const COOKIE_UTENTE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: DURATA_GIORNI * 24 * 60 * 60,
};

export function emailNormalizzata(v: string) {
  return String(v ?? "").trim().toLowerCase();
}

export function emailValida(v: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
}
