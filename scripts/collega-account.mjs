/**
 * Da' una scheda in rubrica agli account registrati dal link pubblico che non
 * ce l'hanno ancora. Si lancia con:
 *   npm run db:collega
 *
 * Serviva una volta sola, al cambio di regola: prima la scheda nasceva quando
 * il trainer accettava la prima richiesta, adesso nasce alla registrazione.
 * Rieseguibile: chi ha gia' la scheda viene saltato, e chi ha lo stesso
 * numero di una scheda esistente viene collegato a quella invece di
 * ritrovarsi doppione.
 */
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

async function caricaEnv() {
  if (process.env.DATABASE_URL) return;
  for (const file of [".env.local", ".env"]) {
    try {
      const testo = await readFile(new URL(`../${file}`, import.meta.url), "utf8");
      for (const riga of testo.split("\n")) {
        const m = riga.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    } catch {
      /* il file puo' non esserci */
    }
  }
}

function idNuovo() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

await caricaEnv();
if (!process.env.DATABASE_URL) {
  console.error("Manca DATABASE_URL.");
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);

const senzaScheda = await sql`
  select id, trainer_id, nome, cognome, telefono
  from utenti where cliente_id is null and trainer_id is not null
  order by creato
`;

if (!senzaScheda.length) {
  console.log("Nessun account da collegare: hanno gia' tutti la loro scheda.");
  process.exit(0);
}

let collegati = 0;
let creati = 0;

for (const u of senzaScheda) {
  const cifre = String(u.telefono ?? "").replace(/\D/g, "");

  // Stesso numero, stesso trainer: e' la stessa persona, non se ne fa un'altra.
  const gia = cifre
    ? await sql`
        select id from clienti
        where trainer_id = ${u.trainer_id}
          and regexp_replace(telefono, '[^0-9]', '', 'g') = ${cifre}
        limit 1
      `
    : [];

  let clienteId = gia[0]?.id;
  if (clienteId) {
    collegati += 1;
  } else {
    clienteId = idNuovo();
    await sql`
      insert into clienti (id, trainer_id, nome, cognome, telefono, note)
      values (${clienteId}, ${u.trainer_id}, ${u.nome ?? ""}, ${u.cognome ?? ""},
              ${u.telefono ?? ""}, 'Registrato dal link pubblico')
    `;
    creati += 1;
  }

  await sql`update utenti set cliente_id = ${clienteId} where id = ${u.id}`;
  console.log(`  ${`${u.nome ?? ""} ${u.cognome ?? ""}`.trim() || u.id}`);
}

console.log(`\nSchede nuove: ${creati} · collegate a una gia' esistente: ${collegati}`);
