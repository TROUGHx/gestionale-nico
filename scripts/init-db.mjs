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

// L'ordine conta: schema.sql crea le tabelle, multi-trainer.sql aggiunge il
// proprietario e le correzioni ai dati che senza di lui non si potrebbero fare.
const schema = (
  await Promise.all(
    ["./schema.sql", "./multi-trainer.sql"].map((f) =>
      readFile(new URL(f, import.meta.url), "utf8")
    )
  )
).join("\n");

/**
 * Il driver accetta una istruzione per volta, quindi il file va spezzato sui
 * punti e virgola. Prima pero' vanno tolti i commenti: un punto e virgola
 * dentro un commento spezzerebbe l'istruzione a meta'.
 */
function senzaCommenti(sql) {
  // Prima i blocchi, altrimenti un -- dentro un /* ... */ ne taglierebbe via
  // la chiusura e il commento resterebbe aperto per tutto il resto del file.
  const senzaBlocchi = sql.replace(/\/\*[\s\S]*?\*\//g, " ");
  return senzaBlocchi
    .split("\n")
    .map((riga) => {
      const i = riga.indexOf("--");
      if (i < 0) return riga;
      // Un -- dentro una stringa non e' un commento: si guarda se gli apici
      // che lo precedono sono in numero pari.
      const apici = (riga.slice(0, i).match(/'/g) ?? []).length;
      return apici % 2 === 0 ? riga.slice(0, i) : riga;
    })
    .join("\n");
}

const istruzioni = senzaCommenti(schema)
  .split(";")
  .map((s) => s.trim())
  .filter(Boolean);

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
