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


/**
 * Una colonna `date` torna dal driver come Date a mezzanotte LOCALE:
 * toISOString() la sposta in UTC e a est di Greenwich fa tornare indietro di
 * un giorno. Qui si leggono i pezzi della data locale, che sono il giorno
 * che il database ha davvero registrato.
 */
function soloData(v: unknown): string {
  if (v instanceof Date) {
    const m = v.getMonth() + 1;
    const g = v.getDate();
    return `${v.getFullYear()}-${m < 10 ? "0" : ""}${m}-${g < 10 ? "0" : ""}${g}`;
  }
  return String(v).slice(0, 10);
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
    data: soloData(r.data),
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
    select nome_pt, prefisso, ora_inizio, ora_fine, template, auto_conferma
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
    autoConferma: r.auto_conferma === true,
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

export type Disponibilita = {
  id: string;
  giorno: number;
  ora: string;
  durata: number;
  posti: number;
};

export type Prenotazione = {
  id: string;
  settimana: string;
  data: string;
  giorno: number;
  ora: string;
  durata: number;
  nome: string;
  telefono: string;
  note: string;
  stato: "attesa" | "accettata" | "rifiutata";
  creato: string;
};

/** Le fasce aperte alle prenotazioni, in ordine di giorno e ora. */
export async function leggiDisponibilita(): Promise<Disponibilita[]> {
  const sql = client();
  const righe = (await sql`
    select id, giorno, ora, durata, posti from disponibilita order by giorno, ora
  `) as Record<string, unknown>[];
  return righe.map((r) => ({
    id: String(r.id),
    giorno: Number(r.giorno),
    ora: String(r.ora).slice(0, 5),
    durata: Number(r.durata),
    posti: Number(r.posti),
  }));
}

function mappaPrenotazione(r: Record<string, unknown>): Prenotazione {
  return {
    id: String(r.id),
    settimana: String(r.settimana),
    data: soloData(r.data),
    giorno: Number(r.giorno),
    ora: String(r.ora).slice(0, 5),
    durata: Number(r.durata),
    nome: String(r.nome ?? ""),
    telefono: String(r.telefono ?? ""),
    note: String(r.note ?? ""),
    stato: String(r.stato) as Prenotazione["stato"],
    creato: r.creato instanceof Date ? r.creato.toISOString() : String(r.creato),
  };
}

/** Richieste ancora da decidere, la piu' vecchia per prima. */
export async function leggiRichieste(): Promise<Prenotazione[]> {
  const sql = client();
  const righe = (await sql`
    select * from prenotazioni where stato = 'attesa' order by data, ora, creato
  `) as Record<string, unknown>[];
  return righe.map(mappaPrenotazione);
}

/** Quante richieste aspettano una risposta: serve per il contatore nel menu. */
export async function contaRichieste(): Promise<number> {
  const sql = client();
  const righe = (await sql`
    select count(*)::int as n from prenotazioni where stato = 'attesa'
  `) as { n: number }[];
  return righe[0]?.n ?? 0;
}

/** Richieste in attesa di una settimana: occupano posti sul link pubblico. */
export async function leggiAttesaSettimana(settimane: string[]): Promise<Prenotazione[]> {
  if (!settimane.length) return [];
  const sql = client();
  const righe = (await sql`
    select * from prenotazioni
    where stato = 'attesa' and settimana = any(${settimane})
  `) as Record<string, unknown>[];
  return righe.map(mappaPrenotazione);
}

/** Quante persone sono gia' iscritte a ogni fascia, per piu' settimane insieme. */
export async function leggiOccupazione(
  settimane: string[]
): Promise<Record<string, number>> {
  if (!settimane.length) return {};
  const sql = client();
  const righe = (await sql`
    select s.settimana, s.giorno, s.ora, count(sc.cliente_id)::int as persone
    from sessioni s
    left join sessione_clienti sc on sc.sessione_id = s.id
    where s.settimana = any(${settimane})
    group by s.settimana, s.giorno, s.ora
  `) as Record<string, unknown>[];

  const out: Record<string, number> = {};
  for (const r of righe) {
    out[`${r.settimana}|${r.giorno}|${String(r.ora).slice(0, 5)}`] = Number(r.persone);
  }
  return out;
}

export type Utente = {
  id: string;
  nome: string;
  cognome: string;
  email: string;
  telefono: string;
  clienteId: string | null;
  creato: string;
};

function mappaUtente(r: Record<string, unknown>): Utente {
  return {
    id: String(r.id),
    nome: String(r.nome ?? ""),
    cognome: String(r.cognome ?? ""),
    email: String(r.email ?? ""),
    telefono: String(r.telefono ?? ""),
    clienteId: r.cliente_id ? String(r.cliente_id) : null,
    creato: r.creato instanceof Date ? r.creato.toISOString() : String(r.creato),
  };
}

export async function leggiUtente(id: string): Promise<Utente | null> {
  const sql = client();
  const righe = (await sql`
    select id, nome, cognome, email, telefono, cliente_id, creato
    from utenti where id = ${id}
  `) as Record<string, unknown>[];
  return righe.length ? mappaUtente(righe[0]) : null;
}

export async function leggiUtenti(): Promise<Utente[]> {
  const sql = client();
  const righe = (await sql`
    select id, nome, cognome, email, telefono, cliente_id, creato
    from utenti order by lower(trim(nome || ' ' || cognome))
  `) as Record<string, unknown>[];
  return righe.map(mappaUtente);
}

/** Le prenotazioni di un singolo account, dalla piu' recente. */
export async function leggiPrenotazioniUtente(utenteId: string): Promise<Prenotazione[]> {
  const sql = client();
  const righe = (await sql`
    select * from prenotazioni where utente_id = ${utenteId}
    order by data desc, ora desc
  `) as Record<string, unknown>[];
  return righe.map(mappaPrenotazione);
}
