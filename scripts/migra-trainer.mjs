/**
 * Passaggio a piu' trainer. Si lancia una volta sola:
 *   npm run db:trainer
 *
 * Crea la tabella dei trainer, aggiunge il proprietario a ogni tabella e
 * assegna tutti i dati esistenti al primo trainer, ricavato da com'e'
 * configurata l'app adesso. La password e' quella con cui si entra oggi
 * (APP_PASSWORD), cosi' nessuno resta chiuso fuori.
 *
 * Rieseguibile: se il trainer c'e' gia', non lo duplica.
 */
import { readFile } from "node:fs/promises";
import { webcrypto as crypto } from "node:crypto";
import { neon } from "@neondatabase/serverless";

async function caricaEnv() {
  if (process.env.DATABASE_URL && process.env.APP_PASSWORD) return;
  for (const file of [".env.local", ".env"]) {
    try {
      const testo = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
      for (const riga of testo.split("\n")) {
        const m = riga.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (!m) continue;
        if (!process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    } catch {
      /* il file puo' non esserci */
    }
  }
}

/** Stessa impronta usata per gli account dei clienti. */
async function impronta(password) {
  const sale = crypto.getRandomValues(new Uint8Array(16));
  const chiave = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: sale, iterations: 210000, hash: "SHA-256" },
    chiave,
    256
  );
  const b64 = (b) => Buffer.from(b).toString("base64");
  return `pbkdf2$210000$${b64(sale)}$${b64(new Uint8Array(bits))}`;
}

function idNuovo() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function slugDa(nome) {
  return (
    String(nome ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "trainer"
  );
}

await caricaEnv();
if (!process.env.DATABASE_URL) {
  console.error("Manca DATABASE_URL.");
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const esegui = (testo) => {
  const p = [testo];
  p.raw = [testo];
  return sql(p);
};

// 1. struttura
const schema = await readFile(new URL("./multi-trainer.sql", import.meta.url), "utf8");
for (const istruzione of schema
  .split("\n")
  .map((r) => (r.trim().startsWith("--") ? "" : r))
  .join("\n")
  .split(";")
  .map((s) => s.trim())
  .filter(Boolean)) {
  await esegui(istruzione);
}
console.log("Struttura pronta.");

// 2. il primo trainer, da com'e' configurata l'app adesso
const conf = await sql`select nome_pt from config where id = 1`;
const nome = conf[0]?.nome_pt?.trim() || "Trainer";
const slug = slugDa(nome);
const email = process.env.TRAINER_EMAIL?.trim().toLowerCase() || `${slug}@gestionale.local`;

let esistenti = await sql`select id from trainer limit 1`;
let trainerId;

if (esistenti.length) {
  trainerId = esistenti[0].id;
  console.log("Trainer gia' presente, riuso quello.");
} else {
  const password = process.env.APP_PASSWORD;
  if (!password) {
    console.error("Manca APP_PASSWORD: serve per dare una password al primo trainer.");
    process.exit(1);
  }
  trainerId = idNuovo();
  await sql`
    insert into trainer (id, nome, email, impronta, slug, amministratore)
    values (${trainerId}, ${nome}, ${email}, ${await impronta(password)}, ${slug}, true)
  `;
  console.log(`Creato il trainer "${nome}"  ·  email ${email}  ·  link /prenota/${slug}`);
  console.log("La password e' quella con cui entri adesso.");
}

// 3. tutto quello che c'e' diventa suo
for (const t of [
  "clienti",
  "sessioni",
  "disponibilita",
  "eccezioni",
  "prenotazioni",
  "invii",
  "pagamenti",
  "utenti",
  "config",
]) {
  const r = await esegui(
    `update ${t} set trainer_id = '${trainerId}' where trainer_id is null`
  );
  const n = Array.isArray(r) ? r.length : 0;
  console.log(`  ${t.padEnd(15)} assegnata a ${nome}${n ? "" : ""}`);
}

const conteggi = {};
for (const t of ["clienti", "sessioni", "prenotazioni", "utenti"]) {
  const r = await esegui(
    `select count(*)::int as n from ${t} where trainer_id is null`
  );
  conteggi[t] = r[0].n;
}
console.log("Righe rimaste senza trainer:", JSON.stringify(conteggi));
console.log("Fatto.");
