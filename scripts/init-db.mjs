// Crea le tabelle sul database Neon. Si lancia una volta sola, con:
//   npm run db:init
// Legge DATABASE_URL da .env.local (oppure dall'ambiente).

import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

async function caricaEnv() {
  if (process.env.DATABASE_URL) return;
  for (const file of [".env.local", ".env"]) {
    try {
      const testo = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
      for (const riga of testo.split("\n")) {
        const m = riga.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (!m) continue;
        const valore = m[2].replace(/^["']|["']$/g, "");
        if (!process.env[m[1]]) process.env[m[1]] = valore;
      }
    } catch {
      /* il file può non esserci */
    }
  }
}

await caricaEnv();

if (!process.env.DATABASE_URL) {
  console.error(
    "\nManca DATABASE_URL.\n" +
      "Copia .env.example in .env.local e incollaci la connection string di Neon.\n"
  );
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");

// Il driver serverless accetta una istruzione per volta: spezzo sui punti e virgola.
const istruzioni = schema
  .split(";")
  .map((s) => s.trim())
  .filter((s) => s && !s.split("\n").every((r) => r.trim().startsWith("--")));

// Il driver espone solo il tag di template, non un metodo query(): per una
// istruzione fissa costruisco a mano l'array di stringhe che il tag si aspetta.
function esegui(testo) {
  const parti = [testo];
  parti.raw = [testo];
  return sql(parti);
}

for (const istruzione of istruzioni) {
  await esegui(istruzione);
}

console.log(`Database pronto: ${istruzioni.length} istruzioni eseguite.`);
