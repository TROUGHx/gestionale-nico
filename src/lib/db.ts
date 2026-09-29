import { neon } from "@neondatabase/serverless";
import { env } from "./env";
import {
  CONFIG_DEFAULT,
  TEMPLATE_DEFAULT,
  nomeBreve,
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

export async function leggiClienti(trainerId: string): Promise<Cliente[]> {
  const sql = client();
  const righe = (await sql`
    select id, nome, cognome, telefono, note, prezzo
    from clienti
    where trainer_id = ${trainerId}
    order by lower(trim(nome || ' ' || cognome))
  `) as Record<string, unknown>[];
  return righe.map((r) => ({
    id: String(r.id),
    nome: String(r.nome ?? ""),
    cognome: String(r.cognome ?? ""),
    telefono: String(r.telefono ?? ""),
    note: String(r.note ?? ""),
    prezzo: r.prezzo == null ? null : Number(r.prezzo),
  }));
}

export async function leggiSessioni(trainerId: string, settimana: string): Promise<Sessione[]> {
  const sql = client();
  const righe = (await sql`
    select s.id, s.settimana, s.data, s.giorno, s.ora, s.durata, s.note, s.minimo,
           coalesce(
             array_agg(sc.cliente_id) filter (where sc.cliente_id is not null),
             '{}'
           ) as clienti
    from sessioni s
    left join sessione_clienti sc on sc.sessione_id = s.id
    where s.trainer_id = ${trainerId} and s.settimana = ${settimana}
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
    minimo: Number(r.minimo ?? 0),
  }));
}

export async function leggiConfig(trainerId: string): Promise<Config> {
  const sql = client();
  const righe = (await sql`
    select nome_pt, prefisso, ora_inizio, ora_fine, template, auto_conferma,
           ore_disdetta, prezzo_default, credito_obbligatorio, minimo_partecipanti
    from config where trainer_id = ${trainerId}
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
    oreDisdetta: Number(r.ore_disdetta ?? 12),
    prezzoDefault: Number(r.prezzo_default ?? 3000),
    creditoObbligatorio: r.credito_obbligatorio === true,
    minimoPartecipanti: Number(r.minimo_partecipanti ?? 0),
  };
}

export { client as sql };

export type Invio = { impronta: string; inviatoIl: string };

/** Chi e' gia' stato avvisato per questa settimana, con cosa gli era stato mandato. */
export async function leggiInvii(trainerId: string, settimana: string): Promise<Record<string, Invio>> {
  const sql = client();
  const righe = (await sql`
    select cliente_id, impronta, inviato_il
    from invii where trainer_id = ${trainerId} and settimana = ${settimana}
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
export async function leggiDisponibilita(trainerId: string): Promise<Disponibilita[]> {
  const sql = client();
  const righe = (await sql`
    select id, giorno, ora, durata, posti from disponibilita
    where trainer_id = ${trainerId} order by giorno, ora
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
export async function leggiRichieste(trainerId: string): Promise<Prenotazione[]> {
  const sql = client();
  const righe = (await sql`
    select * from prenotazioni
    where trainer_id = ${trainerId} and stato = 'attesa'
    order by data, ora, creato
  `) as Record<string, unknown>[];
  return righe.map(mappaPrenotazione);
}

/** Quante richieste aspettano una risposta: serve per il contatore nel menu. */
export async function contaRichieste(trainerId: string): Promise<number> {
  const sql = client();
  const righe = (await sql`
    select count(*)::int as n from prenotazioni
    where trainer_id = ${trainerId} and stato = 'attesa'
  `) as { n: number }[];
  return righe[0]?.n ?? 0;
}

/** Richieste in attesa di una settimana: occupano posti sul link pubblico. */
export async function leggiAttesaSettimana(trainerId: string, settimane: string[]): Promise<Prenotazione[]> {
  if (!settimane.length) return [];
  const sql = client();
  const righe = (await sql`
    select * from prenotazioni
    where trainer_id = ${trainerId} and stato = 'attesa' and settimana = any(${settimane})
  `) as Record<string, unknown>[];
  return righe.map(mappaPrenotazione);
}

/** Quante persone sono gia' iscritte a ogni fascia, per piu' settimane insieme. */
export async function leggiOccupazione(
  trainerId: string,
  settimane: string[]
): Promise<Record<string, number>> {
  if (!settimane.length) return {};
  const sql = client();
  const righe = (await sql`
    select s.settimana, s.giorno, s.ora, count(sc.cliente_id)::int as persone
    from sessioni s
    left join sessione_clienti sc on sc.sessione_id = s.id
    where s.trainer_id = ${trainerId} and s.settimana = any(${settimane})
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
  trainerId: string;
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
    trainerId: String(r.trainer_id ?? ""),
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
    select id, trainer_id, nome, cognome, email, telefono, cliente_id, creato
    from utenti where id = ${id}
  `) as Record<string, unknown>[];
  return righe.length ? mappaUtente(righe[0]) : null;
}

export async function leggiUtenti(trainerId: string): Promise<Utente[]> {
  const sql = client();
  const righe = (await sql`
    select id, trainer_id, nome, cognome, email, telefono, cliente_id, creato
    from utenti where trainer_id = ${trainerId}
    order by lower(trim(nome || ' ' || cognome))
  `) as Record<string, unknown>[];
  return righe.map(mappaUtente);
}

/** Le prenotazioni di un singolo account, dalla piu' recente. */
export async function leggiPrenotazioniUtente(
  trainerId: string,
  utenteId: string
): Promise<Prenotazione[]> {
  const sql = client();
  const righe = (await sql`
    select * from prenotazioni
    where trainer_id = ${trainerId} and utente_id = ${utenteId}
    order by data desc, ora desc
  `) as Record<string, unknown>[];
  return righe.map(mappaPrenotazione);
}

export type Iscritto = { nome: string; data: string; stato: "in agenda" | "in attesa" };

/**
 * Chi e' prenotato su ciascuna fascia settimanale, da oggi in avanti: sia chi
 * e' gia' in agenda, sia chi aspetta una risposta. La chiave e' `giorno|ora`,
 * la stessa con cui sono identificate le disponibilita'.
 */
export async function leggiIscrittiPerFascia(
  trainerId: string
): Promise<Record<string, Iscritto[]>> {
  const sql = client();

  const [inAgenda, inAttesa] = (await Promise.all([
    sql`
      select s.giorno, s.ora, s.data, trim(c.nome || ' ' || c.cognome) as nome
      from sessioni s
      join sessione_clienti sc on sc.sessione_id = s.id
      join clienti c on c.id = sc.cliente_id
      where s.trainer_id = ${trainerId} and s.data >= current_date
      order by s.data
    `,
    sql`
      select giorno, ora, data, nome from prenotazioni
      where trainer_id = ${trainerId} and stato = 'attesa' and data >= current_date
      order by data
    `,
  ])) as Record<string, unknown>[][];

  const out: Record<string, Iscritto[]> = {};
  const aggiungi = (r: Record<string, unknown>, stato: Iscritto["stato"]) => {
    const k = `${Number(r.giorno)}|${String(r.ora).slice(0, 5)}`;
    (out[k] ??= []).push({
      nome: String(r.nome ?? "").trim() || "Senza nome",
      data: soloData(r.data),
      stato,
    });
  };
  for (const r of inAgenda) aggiungi(r, "in agenda");
  for (const r of inAttesa) aggiungi(r, "in attesa");
  return out;
}

/**
 * Chi c'e' gia' in ciascuna fascia, per il link pubblico. I nomi vengono
 * accorciati a nome piu' iniziale del cognome ("Marco R."): basta a far
 * riconoscere un compagno di allenamento senza esporre il nome per intero a
 * chiunque abbia il link. Numeri, email e note non escono mai di qui.
 */
export async function leggiNomiPerFascia(
  trainerId: string,
  settimane: string[]
): Promise<Record<string, string[]>> {
  if (!settimane.length) return {};
  const sql = client();

  const accorcia = (nome: string, cognome: string) => nomeBreve({ nome, cognome });

  const [inAgenda, inAttesa] = (await Promise.all([
    sql`
      select s.settimana, s.giorno, s.ora, c.nome, c.cognome
      from sessioni s
      join sessione_clienti sc on sc.sessione_id = s.id
      join clienti c on c.id = sc.cliente_id
      where s.trainer_id = ${trainerId} and s.settimana = any(${settimane})
    `,
    sql`
      select settimana, giorno, ora, nome from prenotazioni
      where trainer_id = ${trainerId} and stato = 'attesa' and settimana = any(${settimane})
    `,
  ])) as Record<string, unknown>[][];

  const out: Record<string, string[]> = {};
  for (const r of inAgenda) {
    const k = `${r.settimana}|${r.giorno}|${String(r.ora).slice(0, 5)}`;
    (out[k] ??= []).push(accorcia(String(r.nome ?? ""), String(r.cognome ?? "")));
  }
  for (const r of inAttesa) {
    const k = `${r.settimana}|${r.giorno}|${String(r.ora).slice(0, 5)}`;
    (out[k] ??= []).push(accorcia(String(r.nome ?? ""), ""));
  }
  return out;
}

export type Eccezione = {
  id: string;
  settimana: string;
  giorno: number;
  ora: string;
  tipo: "chiusa" | "aperta";
  durata: number;
  posti: number;
};

/** Gli scostamenti dalla settimana tipo, per le settimane indicate. */
export async function leggiEccezioni(trainerId: string, settimane: string[]): Promise<Eccezione[]> {
  if (!settimane.length) return [];
  const sql = client();
  const righe = (await sql`
    select id, settimana, giorno, ora, tipo, durata, posti
    from eccezioni where trainer_id = ${trainerId} and settimana = any(${settimane})
  `) as Record<string, unknown>[];
  return righe.map((r) => ({
    id: String(r.id),
    settimana: String(r.settimana),
    giorno: Number(r.giorno),
    ora: String(r.ora).slice(0, 5),
    tipo: String(r.tipo) as Eccezione["tipo"],
    durata: Number(r.durata),
    posti: Number(r.posti),
  }));
}

/**
 * Le fasce che una persona occupa gia', come chiave `settimana|giorno|ora`:
 * sia per una richiesta (in attesa o accettata) sia perche' il trainer l'ha
 * messa in agenda a mano. Serve a non farle prenotare due volte la stessa ora.
 */
export async function leggiFasceOccupateDa(
  trainerId: string,
  utenteId: string,
  clienteId: string | null,
  settimane: string[]
): Promise<string[]> {
  if (!settimane.length) return [];
  const sql = client();
  const chiavi = new Set<string>();

  // Solo le richieste ancora in attesa: quelle accettate sono gia' diventate
  // sedute, e la seduta e' l'unica fonte di verita'. Contarle entrambe
  // significherebbe dire "sei prenotato" anche dopo che il trainer ha
  // cancellato l'allenamento dall'agenda.
  const richieste = (await sql`
    select settimana, giorno, ora from prenotazioni
    where trainer_id = ${trainerId} and utente_id = ${utenteId} and stato = 'attesa'
      and settimana = any(${settimane})
  `) as Record<string, unknown>[];
  for (const r of richieste) {
    chiavi.add(`${r.settimana}|${r.giorno}|${String(r.ora).slice(0, 5)}`);
  }

  if (clienteId) {
    const sedute = (await sql`
      select s.settimana, s.giorno, s.ora
      from sessioni s
      join sessione_clienti sc on sc.sessione_id = s.id
      where s.trainer_id = ${trainerId} and sc.cliente_id = ${clienteId}
        and s.settimana = any(${settimane})
    `) as Record<string, unknown>[];
    for (const r of sedute) {
      chiavi.add(`${r.settimana}|${r.giorno}|${String(r.ora).slice(0, 5)}`);
    }
  }

  return [...chiavi];
}

export type AllenamentoMio = {
  id: string;
  data: string;
  giorno: number;
  ora: string;
  durata: number;
  note: string;
  stato: "confermato" | "in attesa" | "serve gente";
  /** Solo per "serve gente": quanti manca ancora. */
  mancano?: number;
};

/**
 * Gli allenamenti di una persona da oggi in avanti, visti dal suo lato:
 * quelli confermati si leggono dall'agenda vera, cosi' compaiono anche
 * quando e' il trainer a inserirli a mano; a questi si aggiungono le sue
 * richieste ancora in attesa, che in agenda non ci sono ancora.
 */
export async function leggiAllenamentiUtente(
  trainerId: string,
  utenteId: string,
  clienteId: string | null
): Promise<AllenamentoMio[]> {
  const sql = client();
  const out: AllenamentoMio[] = [];

  if (clienteId) {
    const sedute = (await sql`
      select s.id, s.data, s.giorno, s.ora, s.durata, s.note, s.minimo,
             count(tutti.cliente_id)::int as iscritti
      from sessioni s
      join sessione_clienti sc on sc.sessione_id = s.id
      left join sessione_clienti tutti on tutti.sessione_id = s.id
      where s.trainer_id = ${trainerId} and sc.cliente_id = ${clienteId}
        and s.data >= current_date
      group by s.id
      order by s.data, s.ora
    `) as Record<string, unknown>[];
    for (const r of sedute) {
      // Sotto il minimo la lezione c'e' ma non e' detta: chi si e' prenotato
      // deve saperlo prima di presentarsi.
      const minimo = Number(r.minimo ?? 0);
      const iscritti = Number(r.iscritti ?? 0);
      const scarso = minimo > 0 && iscritti < minimo;
      out.push({
        id: String(r.id),
        data: soloData(r.data),
        giorno: Number(r.giorno),
        ora: String(r.ora).slice(0, 5),
        durata: Number(r.durata),
        note: String(r.note ?? ""),
        stato: scarso ? "serve gente" : "confermato",
        ...(scarso ? { mancano: minimo - iscritti } : {}),
      });
    }
  }

  const attesa = (await sql`
    select id, data, giorno, ora, durata, note from prenotazioni
    where trainer_id = ${trainerId} and utente_id = ${utenteId}
      and stato = 'attesa' and data >= current_date
    order by data, ora
  `) as Record<string, unknown>[];
  for (const r of attesa) {
    out.push({
      id: String(r.id),
      data: soloData(r.data),
      giorno: Number(r.giorno),
      ora: String(r.ora).slice(0, 5),
      durata: Number(r.durata),
      note: String(r.note ?? ""),
      stato: "in attesa",
    });
  }

  return out.sort((a, b) => a.data.localeCompare(b.data) || a.ora.localeCompare(b.ora));
}

/** Le disdette degli ultimi giorni, per farle notare al trainer. */
export async function leggiDisdette(trainerId: string, giorni = 14): Promise<Prenotazione[]> {
  const sql = client();
  const righe = (await sql`
    select * from prenotazioni
    where trainer_id = ${trainerId} and stato = 'annullata'
      and creato > now() - (${giorni} || ' days')::interval
    order by creato desc
    limit 20
  `) as Record<string, unknown>[];
  return righe.map(mappaPrenotazione);
}

export type Presenze = { totale: number; mese: number; ultima: string | null };

/**
 * Le presenze si ricavano dall'agenda: un allenamento gia' passato e ancora
 * in agenda vuol dire che la persona c'era. Chi non si presenta viene tolto
 * dalla seduta, e quindi non conta. Cosi' il trainer non deve segnare niente
 * in piu' rispetto a quello che gia' fa.
 *
 * Il confronto con "adesso" e il primo del mese arrivano dall'applicazione,
 * in ora locale: il database ragiona in UTC e vicino a mezzanotte
 * sposterebbe le sedute di un giorno.
 */
export async function leggiPresenze(trainerId: string): Promise<Record<string, Presenze>> {
  const sql = client();
  const ora = new Date();
  const p2 = (n: number) => (n < 10 ? `0${n}` : String(n));
  const adesso =
    `${ora.getFullYear()}-${p2(ora.getMonth() + 1)}-${p2(ora.getDate())}` +
    ` ${p2(ora.getHours())}:${p2(ora.getMinutes())}:00`;
  const inizioMese = `${ora.getFullYear()}-${p2(ora.getMonth() + 1)}-01 00:00:00`;

  const righe = (await sql`
    select sc.cliente_id,
           count(*)::int as totale,
           count(*) filter (
             where (s.data::timestamp + s.ora::time) >= ${inizioMese}::timestamp
           )::int as mese,
           max(s.data) as ultima
    from sessioni s
    join sessione_clienti sc on sc.sessione_id = s.id
    where s.trainer_id = ${trainerId}
      and (s.data::timestamp + s.ora::time + (s.durata || ' minutes')::interval)
          < ${adesso}::timestamp
    group by sc.cliente_id
  `) as Record<string, unknown>[];

  const out: Record<string, Presenze> = {};
  for (const r of righe) {
    out[String(r.cliente_id)] = {
      totale: Number(r.totale),
      mese: Number(r.mese),
      ultima: r.ultima ? soloData(r.ultima) : null,
    };
  }
  return out;
}

export type Pagamento = {
  id: string;
  clienteId: string;
  importo: number;
  data: string;
  nota: string;
};

export type Conto = {
  /** Somma degli allenamenti gia' fatti, in centesimi. */
  dovuto: number;
  /** Somma dei pagamenti ricevuti, in centesimi. */
  pagato: number;
  /** Positivo = deve dare, negativo = ha credito. */
  saldo: number;
  /**
   * Allenamenti gia' fissati ma non ancora fatti, piu' le richieste in attesa
   * di risposta: soldi non ancora dovuti, ma gia' impegnati.
   */
  impegnato: number;
  /**
   * Quanto resta davvero da spendere: i versamenti meno tutto il resto. Mai
   * negativo. E' questo il numero che decide se si puo' prenotare, perche'
   * il saldo da solo lascerebbe prenotare dieci volte lo stesso credito.
   */
  credito: number;
};

/**
 * Il conto di ogni cliente: quanto hanno prodotto gli allenamenti gia' fatti
 * meno quanto ha pagato. Un solo meccanismo copre chi paga ogni volta (saldo
 * sempre a zero), chi paga ogni tanto (saldo a debito) e chi paga in anticipo
 * (saldo a credito, che gli allenamenti consumano).
 */
export async function leggiConti(trainerId: string): Promise<Record<string, Conto>> {
  const sql = client();
  const ora = new Date();
  const p2 = (n: number) => (n < 10 ? `0${n}` : String(n));
  const adesso =
    `${ora.getFullYear()}-${p2(ora.getMonth() + 1)}-${p2(ora.getDate())}` +
    ` ${p2(ora.getHours())}:${p2(ora.getMinutes())}:00`;

  const [dovuti, pagati, futuri, attese] = (await Promise.all([
    sql`
      select sc.cliente_id, coalesce(sum(sc.prezzo), 0)::int as totale
      from sessioni s
      join sessione_clienti sc on sc.sessione_id = s.id
      where s.trainer_id = ${trainerId} and not sc.pagata
        and (s.data::timestamp + s.ora::time + (s.durata || ' minutes')::interval)
            < ${adesso}::timestamp
      group by sc.cliente_id
    `,
    sql`
      select cliente_id, coalesce(sum(importo), 0)::int as totale from pagamenti
      where trainer_id = ${trainerId} group by cliente_id
    `,
    // Gia' in agenda ma non ancora fatti: non sono dovuti, pero' il credito
    // che li coprira' e' impegnato e non si puo' spendere due volte.
    sql`
      select sc.cliente_id, coalesce(sum(sc.prezzo), 0)::int as totale
      from sessioni s
      join sessione_clienti sc on sc.sessione_id = s.id
      where s.trainer_id = ${trainerId} and not sc.pagata
        and (s.data::timestamp + s.ora::time + (s.durata || ' minutes')::interval)
            >= ${adesso}::timestamp
      group by sc.cliente_id
    `,
    // Richieste che aspettano una risposta: il posto e' impegnato, e anche i
    // soldi. Il prezzo e' quello del cliente, o il listino.
    sql`
      select u.cliente_id,
             (count(*) * coalesce(c.prezzo, cf.prezzo_default, 3000))::int as totale
      from prenotazioni p
      join utenti u on u.id = p.utente_id
      join clienti c on c.id = u.cliente_id
      left join config cf on cf.trainer_id = ${trainerId}
      where p.trainer_id = ${trainerId} and p.stato = 'attesa'
      group by u.cliente_id, c.prezzo, cf.prezzo_default
    `,
  ])) as Record<string, unknown>[][];

  const out: Record<string, Conto> = {};
  const tocca = (id: string) =>
    (out[id] ??= { dovuto: 0, pagato: 0, saldo: 0, impegnato: 0, credito: 0 });
  for (const r of dovuti) tocca(String(r.cliente_id)).dovuto = Number(r.totale);
  for (const r of pagati) tocca(String(r.cliente_id)).pagato = Number(r.totale);
  for (const r of futuri) tocca(String(r.cliente_id)).impegnato = Number(r.totale);
  for (const r of attese) tocca(String(r.cliente_id)).impegnato += Number(r.totale);
  for (const c of Object.values(out)) {
    c.saldo = c.dovuto - c.pagato;
    c.credito = Math.max(0, c.pagato - c.dovuto - c.impegnato);
  }
  return out;
}

/**
 * Lo stesso conto, per una persona sola: lo usa la pagina pubblica, dove
 * serve solo sapere quanto puo' ancora spendere chi sta prenotando.
 */
export async function leggiConto(trainerId: string, clienteId: string | null): Promise<Conto> {
  const vuoto: Conto = { dovuto: 0, pagato: 0, saldo: 0, impegnato: 0, credito: 0 };
  if (!clienteId) return vuoto;
  const tutti = await leggiConti(trainerId);
  return tutti[clienteId] ?? vuoto;
}

/** La tariffa di una persona: la sua, oppure il listino del trainer. */
export async function leggiTariffa(trainerId: string, clienteId: string | null): Promise<number> {
  const sql = client();
  const righe = (await sql`
    select coalesce(
      (select c.prezzo from clienti c where c.id = ${clienteId} and c.trainer_id = ${trainerId}),
      (select cf.prezzo_default from config cf where cf.trainer_id = ${trainerId}),
      3000
    )::int as prezzo
  `) as { prezzo: number }[];
  return Number(righe[0]?.prezzo ?? 3000);
}

/** Gli ultimi pagamenti di un cliente, dal piu' recente. */
export async function leggiPagamenti(trainerId: string, clienteId: string): Promise<Pagamento[]> {
  const sql = client();
  const righe = (await sql`
    select id, cliente_id, importo, data, nota from pagamenti
    where trainer_id = ${trainerId} and cliente_id = ${clienteId}
    order by data desc, creato desc limit 30
  `) as Record<string, unknown>[];
  return righe.map((r) => ({
    id: String(r.id),
    clienteId: String(r.cliente_id),
    importo: Number(r.importo),
    data: soloData(r.data),
    nota: String(r.nota ?? ""),
  }));
}

export type VoceStorico = {
  sessioneId: string;
  data: string;
  ora: string;
  durata: number;
  prezzo: number;
  pagata: boolean;
};

/** Gli allenamenti gia' fatti da una persona, dal piu' recente. */
export async function leggiStorico(trainerId: string, clienteId: string): Promise<VoceStorico[]> {
  const sql = client();
  const ora = new Date();
  const p2 = (n: number) => (n < 10 ? `0${n}` : String(n));
  const adesso =
    `${ora.getFullYear()}-${p2(ora.getMonth() + 1)}-${p2(ora.getDate())}` +
    ` ${p2(ora.getHours())}:${p2(ora.getMinutes())}:00`;

  const righe = (await sql`
    select s.id, s.data, s.ora, s.durata, coalesce(sc.prezzo, 0)::int as prezzo, sc.pagata
    from sessioni s
    join sessione_clienti sc on sc.sessione_id = s.id
    where s.trainer_id = ${trainerId} and sc.cliente_id = ${clienteId}
      and (s.data::timestamp + s.ora::time + (s.durata || ' minutes')::interval)
          < ${adesso}::timestamp
    order by s.data desc, s.ora desc
    limit 400
  `) as Record<string, unknown>[];

  return righe.map((r) => ({
    sessioneId: String(r.id),
    data: soloData(r.data),
    ora: String(r.ora).slice(0, 5),
    durata: Number(r.durata),
    prezzo: Number(r.prezzo),
    pagata: r.pagata === true,
  }));
}

export type Trainer = {
  id: string;
  nome: string;
  email: string;
  slug: string;
  amministratore: boolean;
  attivo: boolean;
};

function mappaTrainer(r: Record<string, unknown>): Trainer {
  return {
    id: String(r.id),
    nome: String(r.nome ?? ""),
    email: String(r.email ?? ""),
    slug: String(r.slug ?? ""),
    amministratore: r.amministratore === true,
    attivo: r.attivo === true,
  };
}

export async function leggiTrainer(id: string): Promise<Trainer | null> {
  const sql = client();
  const righe = (await sql`
    select id, nome, email, slug, amministratore, attivo from trainer where id = ${id}
  `) as Record<string, unknown>[];
  return righe.length ? mappaTrainer(righe[0]) : null;
}

/** Il trainer dietro a un link pubblico, cercato per il suo pezzo di indirizzo. */
export async function leggiTrainerDaSlug(slug: string): Promise<Trainer | null> {
  const sql = client();
  const righe = (await sql`
    select id, nome, email, slug, amministratore, attivo from trainer
    where slug = ${slug} and attivo
  `) as Record<string, unknown>[];
  return righe.length ? mappaTrainer(righe[0]) : null;
}

export async function leggiTrainers(): Promise<Trainer[]> {
  const sql = client();
  const righe = (await sql`
    select id, nome, email, slug, amministratore, attivo from trainer order by nome
  `) as Record<string, unknown>[];
  return righe.map(mappaTrainer);
}

/** Quanti clienti e quante sedute ha ciascun trainer: per la pagina di gestione. */
export async function leggiRiepilogoTrainer(): Promise<Record<string, { clienti: number; sedute: number }>> {
  const sql = client();
  const [c, s] = (await Promise.all([
    sql`select trainer_id, count(*)::int as n from clienti group by trainer_id`,
    sql`select trainer_id, count(*)::int as n from sessioni group by trainer_id`,
  ])) as Record<string, unknown>[][];

  const out: Record<string, { clienti: number; sedute: number }> = {};
  const tocca = (id: string) => (out[id] ??= { clienti: 0, sedute: 0 });
  for (const r of c) tocca(String(r.trainer_id)).clienti = Number(r.n);
  for (const r of s) tocca(String(r.trainer_id)).sedute = Number(r.n);
  return out;
}
