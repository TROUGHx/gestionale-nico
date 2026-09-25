import { neon } from "@neondatabase/serverless";
import { env } from "./env";
import {
  CONFIG_DEFAULT,
  TEMPLATE_DEFAULT,
  type Cliente,
  type Config,
  type Sessione,
} from "./types";

function client() {
  const url = env("DATABASE_URL");
  if (!url) {
    throw new Error(
      "DATABASE_URL non è impostata. In locale mettila in .env.local, su Vercel nelle Environment Variables del progetto."
    );
  }
  return neon(url);
}

export async function leggiClienti(): Promise<Cliente[]> {
  const sql = client();
  const righe = (await sql`
    select id, nome, cognome, telefono, note
    from clienti
    order by lower(trim(nome || ' ' || cognome))
  `) as Record<string, unknown>[];
  return righe.map((r) => ({
    id: String(r.id),
    nome: String(r.nome ?? ""),
    cognome: String(r.cognome ?? ""),
    telefono: String(r.telefono ?? ""),
    note: String(r.note ?? ""),
  }));
}

export async function leggiSessioni(settimana: string): Promise<Sessione[]> {
  const sql = client();
  const righe = (await sql`
    select s.id, s.settimana, s.data, s.giorno, s.ora, s.durata, s.note,
           coalesce(
             array_agg(sc.cliente_id) filter (where sc.cliente_id is not null),
             '{}'
           ) as clienti
    from sessioni s
    left join sessione_clienti sc on sc.sessione_id = s.id
    where s.settimana = ${settimana}
    group by s.id
    order by s.giorno, s.ora
  `) as Record<string, unknown>[];

  return righe.map((r) => ({
    id: String(r.id),
    settimana: String(r.settimana),
    // `data` torna come Date dal driver: la riporto a YYYY-MM-DD.
    data:
      r.data instanceof Date
        ? r.data.toISOString().slice(0, 10)
        : String(r.data).slice(0, 10),
    giorno: Number(r.giorno),
    ora: String(r.ora).slice(0, 5),
    durata: Number(r.durata),
    note: String(r.note ?? ""),
    clienti: (r.clienti as string[]) ?? [],
  }));
}

export async function leggiConfig(): Promise<Config> {
  const sql = client();
  const righe = (await sql`
    select nome_pt, prefisso, ora_inizio, ora_fine, template
    from config where id = 1
  `) as Record<string, unknown>[];

  if (!righe.length) return { ...CONFIG_DEFAULT };
  const r = righe[0];
  return {
    nomePt: String(r.nome_pt ?? CONFIG_DEFAULT.nomePt),
    prefisso: String(r.prefisso ?? CONFIG_DEFAULT.prefisso),
    oraInizio: Number(r.ora_inizio ?? CONFIG_DEFAULT.oraInizio),
    oraFine: Number(r.ora_fine ?? CONFIG_DEFAULT.oraFine),
    template: String(r.template || TEMPLATE_DEFAULT),
  };
}

export { client as sql };

export type Invio = { impronta: string; inviatoIl: string };

/** Chi e' gia' stato avvisato per questa settimana, con cosa gli era stato mandato. */
export async function leggiInvii(settimana: string): Promise<Record<string, Invio>> {
  const sql = client();
  const righe = (await sql`
    select cliente_id, impronta, inviato_il
    from invii where settimana = ${settimana}
  `) as Record<string, unknown>[];

  const out: Record<string, Invio> = {};
  for (const r of righe) {
    out[String(r.cliente_id)] = {
      impronta: String(r.impronta),
      inviatoIl:
        r.inviato_il instanceof Date
          ? r.inviato_il.toISOString()
          : String(r.inviato_il),
    };
  }
  return out;
}
