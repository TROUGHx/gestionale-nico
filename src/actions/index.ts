"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { leggiLezioniDi, leggiTrainerDaSlug, sql } from "@/lib/db";
import { COOKIE, COOKIE_OPTS, creaToken } from "@/lib/auth";
import { sessioneCorrente } from "@/lib/sessione";
import {
  COOKIE_UTENTE,
  COOKIE_UTENTE_OPTS,
  emailNormalizzata,
  emailValida,
  improntaPassword,
  passwordCombacia,
  tokenUtente,
  utenteDalToken,
} from "@/lib/utenti";
import { addGiorni, chiaveSettimana, iso, lunediDaChiave, minuti, orario } from "@/lib/date";
import { type Config } from "@/lib/types";

/** Come in lib/db: una colonna date torna come Date a mezzanotte locale. */
function soloDataLocale(v: unknown): string {
  if (v instanceof Date) {
    const m = v.getMonth() + 1;
    const g = v.getDate();
    return `${v.getFullYear()}-${m < 10 ? "0" : ""}${m}-${g < 10 ? "0" : ""}${g}`;
  }
  return String(v).slice(0, 10);
}

/** La tariffa da congelare su un'iscrizione: quella del cliente, o quella predefinita. */
function id() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function testo(v: FormDataEntryValue | null, max = 300) {
  return String(v ?? "").trim().slice(0, max);
}

/* ---------------- accesso ---------------- */

export async function entra(_stato: string | null, form: FormData) {
  const email = emailNormalizzata(String(form.get("email") ?? ""));
  const password = String(form.get("password") ?? "");
  if (!email || !password) return "Inserisci email e password.";

  const righe = (await sql()`
    select id, impronta, amministratore, attivo from trainer where email = ${email}
  `) as { id: string; impronta: string; amministratore: boolean; attivo: boolean }[];

  // Stesso messaggio in ogni caso: non si rivela quali email esistono.
  if (!righe.length || !(await passwordCombacia(password, righe[0].impronta))) {
    return "Email o password non corretti.";
  }
  if (!righe[0].attivo) return "Questo accesso è stato disattivato.";

  let token: string;
  try {
    token = await creaToken({
      trainerId: righe[0].id,
      amministratore: righe[0].amministratore === true,
    });
  } catch {
    return "Accesso non configurato: manca AUTH_SECRET sul server (serve una stringa di almeno 16 caratteri). Impostala fra le variabili d'ambiente e rilancia il deploy.";
  }

  const store = await cookies();
  store.set(COOKIE, token, COOKIE_OPTS);

  const da = String(form.get("da") ?? "/");
  // Solo percorsi interni: un "da" arrivato dall'esterno non deve poter
  // spedire altrove chi fa il login.
  redirect(da.startsWith("/") && !da.startsWith("//") ? da : "/");
}

export async function esci() {
  const store = await cookies();
  store.delete(COOKIE);
  redirect("/login");
}

/* ---------------- clienti ---------------- */

/**
 * Crea la scheda in rubrica e, se sono state compilate email e password, anche
 * l'account con cui la persona entra dal link pubblico. I due campi sono
 * facoltativi: chi non li usa ottiene una scheda come prima.
 */
export async function creaCliente(_stato: string | null, form: FormData): Promise<string> {
  const nome = testo(form.get("nome"), 80);
  const cognome = testo(form.get("cognome"), 80);
  if (!nome && !cognome) return "Serve almeno il nome.";

  const telefono = testo(form.get("telefono"), 40);
  const email = emailNormalizzata(String(form.get("email") ?? ""));
  const password = String(form.get("password") ?? "");

  // O tutti e due, o nessuno dei due: un account a metà non servirebbe.
  if (email && !password) return "Per creare l'accesso serve anche una password.";
  if (password && !email) return "Per creare l'accesso serve anche l'email.";
  if (email && !emailValida(email)) return "Controlla l'indirizzo email.";
  if (password && password.length < 8) return "La password deve avere almeno 8 caratteri.";

  const { trainerId } = await sessioneCorrente();
  const db = sql();
  if (email) {
    const gia = (await db`
      select id from utenti where email = ${email} and trainer_id = ${trainerId}
    `) as { id: string }[];
    if (gia.length) return "Esiste già un account con questa email.";
  }

  const cid = id();
  await db`
    insert into clienti (id, trainer_id, nome, cognome, telefono, note)
    values (${cid}, ${trainerId}, ${nome}, ${cognome}, ${telefono},
            ${testo(form.get("note"))})
  `;

  if (email) {
    await db`
      insert into utenti (id, trainer_id, nome, cognome, email, telefono, impronta, cliente_id)
      values (${id()}, ${trainerId}, ${nome}, ${cognome}, ${email}, ${telefono},
              ${await improntaPassword(password)}, ${cid})
    `;
  }

  revalidatePath("/", "layout");
  return "ok";
}

/**
 * Aggiorna la scheda e, nella stessa passata, l'accesso online: crea
 * l'account se non c'e' ancora, cambia l'email, e imposta la password quando
 * ne viene scritta una nuova. La password si lascia vuota per non toccarla.
 */
export async function aggiornaCliente(
  _stato: string | null,
  form: FormData
): Promise<string> {
  const cid = testo(form.get("id"), 40);
  if (!cid) return "Cliente non trovato.";

  const nome = testo(form.get("nome"), 80);
  const cognome = testo(form.get("cognome"), 80);
  const telefono = testo(form.get("telefono"), 40);
  const email = emailNormalizzata(String(form.get("email") ?? ""));
  const password = String(form.get("password") ?? "");

  if (email && !emailValida(email)) return "Controlla l'indirizzo email.";
  if (password && password.length < 8) return "La password deve avere almeno 8 caratteri.";

  const { trainerId } = await sessioneCorrente();
  const db = sql();
  const conti = (await db`
    select id, email from utenti
    where cliente_id = ${cid} and trainer_id = ${trainerId} limit 1
  `) as { id: string; email: string }[];
  const conto = conti[0];

  if (!conto && password && !email) return "Per creare l'accesso serve anche l'email.";
  if (!conto && email && !password) return "Per creare l'accesso serve anche una password.";

  if (email) {
    const altrui = (await db`
      select id from utenti
      where email = ${email} and trainer_id = ${trainerId}
        and cliente_id is distinct from ${cid}
    `) as { id: string }[];
    if (altrui.length) return "Questa email è già usata da un altro account.";
  }

  await db`
    update clienti
    set nome = ${nome}, cognome = ${cognome}, telefono = ${telefono},
        note = ${testo(form.get("note"))}
    where id = ${cid} and trainer_id = ${trainerId}
  `;

  if (conto) {
    if (email && email !== conto.email) {
      await db`update utenti set email = ${email} where id = ${conto.id}`;
    }
    if (password) {
      await db`update utenti set impronta = ${await improntaPassword(password)} where id = ${conto.id}`;
    }
    await db`
      update utenti set nome = ${nome}, cognome = ${cognome}, telefono = ${telefono}
      where id = ${conto.id}
    `;
  } else if (email && password) {
    await db`
      insert into utenti (id, trainer_id, nome, cognome, email, telefono, impronta, cliente_id)
      values (${id()}, ${trainerId}, ${nome}, ${cognome}, ${email}, ${telefono},
              ${await improntaPassword(password)}, ${cid})
    `;
  }

  revalidatePath("/", "layout");
  return "ok";
}

export async function eliminaCliente(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const cid = testo(form.get("id"), 40);
  if (!cid) return;
  // sessione_clienti ha la cascata: il cliente sparisce anche dagli allenamenti.
  await sql()`delete from clienti where id = ${cid} and trainer_id = ${trainerId}`;
  revalidatePath("/", "layout");
}

/* ---------------- sessioni ---------------- */

export async function salvaSessione(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const settimana = testo(form.get("settimana"), 10);
  const lunedi = lunediDaChiave(settimana);
  if (!lunedi) return;

  const giorno = Math.min(6, Math.max(0, Number(form.get("giorno") ?? 0)));
  const ora = /^\d{2}:\d{2}$/.test(String(form.get("ora"))) ? String(form.get("ora")) : "18:00";
  const durata = Math.min(240, Math.max(15, Number(form.get("durata") ?? 60)));
  const note = testo(form.get("note"));
  // Le voci che iniziano per "u:" sono account registrati dal link che non
  // hanno ancora una scheda in rubrica: gliela si crea qui e la si collega.
  const scelti = form
    .getAll("clienti")
    .map((v) => String(v))
    .filter(Boolean)
    .slice(0, 40);

  const clienti: string[] = [];
  for (const voce of scelti) {
    if (!voce.startsWith("u:")) {
      clienti.push(voce);
      continue;
    }
    const uid = voce.slice(2);
    const righe = (await sql()`
      select nome, cognome, telefono from utenti
      where id = ${uid} and trainer_id = ${trainerId}
    `) as { nome: string; cognome: string; telefono: string }[];
    if (!righe.length) continue;

    const cid = await trovaOCreaCliente(trainerId, {
      nome: righe[0].nome,
      cognome: righe[0].cognome,
      telefono: righe[0].telefono,
      note: "Registrato dal link pubblico",
    });
    await sql()`update utenti set cliente_id = ${cid} where id = ${uid}`;
    clienti.push(cid);
  }

  const db = sql();

  // L'id della seduta arriva dal modulo: prima di riscriverla bisogna
  // accertarsi che sia davvero di chi la sta salvando. Un id che non esiste
  // e' una seduta nuova; un id di un collega non si tocca.
  const richiesto = testo(form.get("id"), 40);
  if (richiesto) {
    const sua = (await db`
      select trainer_id from sessioni where id = ${richiesto}
    `) as { trainer_id: string | null }[];
    if (sua.length && sua[0].trainer_id !== trainerId) return;
  }

  const sid = richiesto || id();
  const data = iso(addGiorni(lunedi, giorno));

  await db`
    insert into sessioni (id, trainer_id, settimana, data, giorno, ora, durata, note)
    values (${sid}, ${trainerId}, ${settimana}, ${data}, ${giorno}, ${ora}, ${durata}, ${note})
    on conflict (id) do update set
      settimana = excluded.settimana, data = excluded.data, giorno = excluded.giorno,
      ora = excluded.ora, durata = excluded.durata, note = excluded.note
    where sessioni.trainer_id = ${trainerId}
  `;

  // Stesso giorno e stessa ora: invece di lasciare due righe affiancate in
  // agenda, le persone confluiscono in un'unica seduta. Quella appena
  // salvata sopravvive con la sua durata e la sua nota, e assorbe le altre.
  const gemelle = (await db`
    select id from sessioni
    where trainer_id = ${trainerId} and settimana = ${settimana}
      and giorno = ${giorno} and ora = ${ora} and id <> ${sid}
  `) as { id: string }[];

  // Anche gli id dei clienti arrivano dal modulo: si tengono solo quelli in
  // rubrica da questo trainer.
  const suoi = clienti.length
    ? ((await db`
        select id from clienti where trainer_id = ${trainerId} and id = any(${clienti})
      `) as { id: string }[]).map((r) => r.id)
    : [];

  const assorbiti = new Set(suoi);
  for (const g of gemelle) {
    const dentro = (await db`
      select cliente_id from sessione_clienti where sessione_id = ${g.id}
    `) as { cliente_id: string }[];
    for (const r of dentro) assorbiti.add(r.cliente_id);
    // La cascata su sessione_clienti pulisce da sé le iscrizioni.
    await db`delete from sessioni where id = ${g.id}`;
  }

  await db`delete from sessione_clienti where sessione_id = ${sid}`;
  for (const cid of assorbiti) {
    await db`
      insert into sessione_clienti (sessione_id, cliente_id)
      values (${sid}, ${cid})
      on conflict do nothing
    `;
  }
  revalidatePath("/", "layout");
}

export async function eliminaSessione(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const sid = testo(form.get("id"), 40);
  if (!sid) return;

  const db = sql();
  // Le richieste accettate che avevano prodotto questa seduta vanno chiuse:
  // altrimenti restano appese, e chi le aveva fatte risulta prenotato a un
  // allenamento che in agenda non esiste piu'.
  await db`
    update prenotazioni p set stato = 'annullata'
    from sessioni s
    where s.id = ${sid} and s.trainer_id = ${trainerId} and p.stato = 'accettata'
      and p.trainer_id = ${trainerId}
      and p.settimana = s.settimana and p.giorno = s.giorno and p.ora = s.ora
  `;
  await db`delete from sessioni where id = ${sid} and trainer_id = ${trainerId}`;
  revalidatePath("/", "layout");
}

/**
 * La lezione non ha raggiunto il minimo ma il trainer decide di farla
 * comunque: azzerando il minimo diventa effettiva, e ci resta anche se
 * qualcuno poi disdice.
 */
export async function confermaSessione(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const sid = testo(form.get("id"), 40);
  if (!sid) return;
  await sql()`
    update sessioni set minimo = 0 where id = ${sid} and trainer_id = ${trainerId}
  `;
  revalidatePath("/", "layout");
}

/* ---------------- impostazioni ---------------- */

export async function salvaConfig(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const cfg: Config = {
    nomePt: testo(form.get("nomePt"), 60),
    prefisso: testo(form.get("prefisso"), 6) || "+39",
    oraInizio: Math.min(23, Math.max(0, Number(form.get("oraInizio") ?? 7))),
    oraFine: Math.min(24, Math.max(1, Number(form.get("oraFine") ?? 22))),
    template: String(form.get("template") ?? "").slice(0, 2000),
    autoConferma: form.get("autoConferma") === "on",
    oreDisdetta: Math.min(168, Math.max(0, Number(form.get("oreDisdetta") ?? 12))),
    creditoObbligatorio: form.get("creditoObbligatorio") === "on",
    minimoPartecipanti: Math.min(40, Math.max(0, Number(form.get("minimoPartecipanti") ?? 0))),
  };
  if (cfg.oraFine <= cfg.oraInizio) cfg.oraFine = cfg.oraInizio + 1;

  await sql()`
    insert into config (trainer_id, nome_pt, prefisso, ora_inizio, ora_fine, template,
                        auto_conferma, ore_disdetta, credito_obbligatorio,
                        minimo_partecipanti)
    values (${trainerId}, ${cfg.nomePt}, ${cfg.prefisso}, ${cfg.oraInizio}, ${cfg.oraFine},
            ${cfg.template}, ${cfg.autoConferma}, ${cfg.oreDisdetta},
            ${cfg.creditoObbligatorio}, ${cfg.minimoPartecipanti})
    on conflict (trainer_id) do update set
      nome_pt = excluded.nome_pt, prefisso = excluded.prefisso,
      ora_inizio = excluded.ora_inizio, ora_fine = excluded.ora_fine,
      template = excluded.template, auto_conferma = excluded.auto_conferma,
      ore_disdetta = excluded.ore_disdetta,
      credito_obbligatorio = excluded.credito_obbligatorio,
      minimo_partecipanti = excluded.minimo_partecipanti
  `;
  revalidatePath("/", "layout");
}

/* ---------------- dati di esempio ---------------- */

export async function caricaEsempio(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const settimana = testo(form.get("settimana"), 10) || chiaveSettimana(new Date());
  const lunedi = lunediDaChiave(settimana);
  if (!lunedi) return;

  const db = sql();
  const esempi = [
    { nome: "Giulia", cognome: "Ferrari (esempio)", note: "Ricomposizione, 2 sedute a settimana" },
    { nome: "Marco", cognome: "Rossi (esempio)", note: "Forza, richiamo spalla destra" },
    { nome: "Sara", cognome: "Bianchi (esempio)", note: "Preparazione mezza maratona" },
  ];
  const ids: string[] = [];
  for (const e of esempi) {
    const cid = id();
    ids.push(cid);
    await db`
      insert into clienti (id, trainer_id, nome, cognome, telefono, note)
      values (${cid}, ${trainerId}, ${e.nome}, ${e.cognome}, '', ${e.note})
    `;
  }

  const sedute = [
    { giorno: 0, ora: "18:00", durata: 60, clienti: [ids[0]], note: "" },
    { giorno: 1, ora: "07:30", durata: 45, clienti: [ids[1]], note: "" },
    { giorno: 2, ora: "18:00", durata: 60, clienti: [ids[0], ids[2]], note: "" },
    { giorno: 4, ora: "19:00", durata: 60, clienti: ids, note: "sala pesi" },
  ];
  for (const s of sedute) {
    const sid = id();
    await db`
      insert into sessioni (id, trainer_id, settimana, data, giorno, ora, durata, note)
      values (${sid}, ${trainerId}, ${settimana}, ${iso(addGiorni(lunedi, s.giorno))},
              ${s.giorno}, ${s.ora}, ${s.durata}, ${s.note})
    `;
    for (const cid of s.clienti) {
      await db`
        insert into sessione_clienti (sessione_id, cliente_id)
        values (${sid}, ${cid})
      `;
    }
  }
  revalidatePath("/", "layout");
}

/* ---------------- invii su WhatsApp ---------------- */

/** Registra che una persona e' stata avvisata, con gli orari che le sono arrivati. */
export async function segnaInviato(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const settimana = testo(form.get("settimana"), 10);
  const cliente = testo(form.get("cliente"), 40);
  const impronta = testo(form.get("impronta"), 20);
  if (!settimana || !cliente || !impronta) return;

  await sql()`
    insert into invii (trainer_id, settimana, cliente_id, impronta, inviato_il)
    values (${trainerId}, ${settimana}, ${cliente}, ${impronta}, now())
    on conflict (settimana, cliente_id) do update set
      impronta = excluded.impronta, inviato_il = excluded.inviato_il
  `;
  revalidatePath("/", "layout");
}

/** Toglie la spunta: la persona torna fra quelle da avvisare. */
export async function annullaInvio(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const settimana = testo(form.get("settimana"), 10);
  const cliente = testo(form.get("cliente"), 40);
  if (!settimana || !cliente) return;

  await sql()`
    delete from invii
    where trainer_id = ${trainerId} and settimana = ${settimana} and cliente_id = ${cliente}
  `;
  revalidatePath("/", "layout");
}

/* ---------------- disponibilita' (le fasce che il trainer apre) ---------------- */

/**
 * Apre in un colpo solo tutte le fasce di un intervallo, su uno o piu' giorni:
 * "luned\u00ec e mercoled\u00ec dalle 9 alle 12, da 60 minuti" diventa sei fasce. Le ore
 * gia' aperte vengono saltate, cosi' il tasto si puo' premere due volte senza
 * creare doppioni.
 */
export async function apriFasce(form: FormData): Promise<string> {
  const { trainerId } = await sessioneCorrente();
  const giorni = form
    .getAll("giorni")
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  if (!giorni.length) return "Scegli almeno un giorno.";

  const dalle = String(form.get("dalle") ?? "");
  const alle = String(form.get("alle") ?? "");
  if (!/^\d{2}:\d{2}$/.test(dalle) || !/^\d{2}:\d{2}$/.test(alle)) {
    return "Controlla gli orari di inizio e fine.";
  }

  const durata = Math.min(240, Math.max(15, Number(form.get("durata") ?? 60)));
  const posti = Math.min(40, Math.max(1, Number(form.get("posti") ?? 5)));

  const inizio = minuti(dalle);
  const fine = minuti(alle);
  if (fine - inizio < durata) return "L'intervallo è più corto di una singola fascia.";

  const quante = Math.floor((fine - inizio) / durata);
  if (quante * giorni.length > 120) return "Troppe fasce in una volta: restringi l'intervallo.";

  const db = sql();
  const esistenti = (await db`
    select giorno, ora from disponibilita where trainer_id = ${trainerId}
  `) as { giorno: number; ora: string }[];
  const gia = new Set(esistenti.map((e) => `${e.giorno}|${String(e.ora).slice(0, 5)}`));

  let aggiunte = 0;
  for (const giorno of giorni) {
    for (let k = 0; k < quante; k++) {
      const ora = orario(inizio + k * durata);
      if (gia.has(`${giorno}|${ora}`)) continue;
      gia.add(`${giorno}|${ora}`);
      await db`
        insert into disponibilita (id, trainer_id, giorno, ora, durata, posti)
        values (${id()}, ${trainerId}, ${giorno}, ${ora}, ${durata}, ${posti})
      `;
      aggiunte++;
    }
  }

  revalidatePath("/", "layout");
  if (!aggiunte) return "Quelle fasce erano già aperte.";
  return "ok";
}

/** Chiude tutte le fasce di un giorno. */
export async function svuotaGiorno(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const giorno = Number(form.get("giorno") ?? -1);
  if (!Number.isInteger(giorno) || giorno < 0 || giorno > 6) return;
  await sql()`
    delete from disponibilita where giorno = ${giorno} and trainer_id = ${trainerId}
  `;
  revalidatePath("/", "layout");
}

export async function eliminaDisponibilita(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const did = testo(form.get("id"), 40);
  if (!did) return;
  await sql()`delete from disponibilita where id = ${did} and trainer_id = ${trainerId}`;
  revalidatePath("/", "layout");
}

/* ---------------- prenotazioni ---------------- */

/**
 * Trova la scheda in rubrica con lo stesso numero, oppure la crea. Serve sia
 * quando si accetta una prenotazione sia quando il trainer mette in agenda un
 * utente registrato che non ha ancora una scheda.
 */
async function trovaOCreaCliente(
  trainerId: string,
  dati: { nome: string; cognome?: string; telefono: string; note: string }
) {
  const db = sql();
  const solocifre = dati.telefono.replace(/\D/g, "");

  // La ricerca per numero resta dentro il trainer: due trainer diversi
  // possono benissimo seguire la stessa persona, e non devono condividerne
  // la scheda.
  if (solocifre) {
    const trovati = (await db`
      select id from clienti
      where trainer_id = ${trainerId}
        and regexp_replace(telefono, '[^0-9]', '', 'g') = ${solocifre}
      limit 1
    `) as { id: string }[];
    if (trovati.length) return trovati[0].id;
  }

  const cid = id();
  await db`
    insert into clienti (id, trainer_id, nome, cognome, telefono, note)
    values (${cid}, ${trainerId}, ${dati.nome}, ${dati.cognome ?? ""}, ${dati.telefono},
            ${dati.note})
  `;
  return cid;
}


/**
 * Porta una prenotazione dentro l'agenda: trova o crea la scheda cliente,
 * trova o crea la seduta a quel giorno e a quell'ora, iscrive la persona.
 * La usano sia l'accettazione manuale sia la conferma automatica, cosi' i due
 * percorsi non possono divergere.
 */
async function confermaInAgenda(p: {
  trainerId: string;
  settimana: string;
  giorno: number;
  ora: string;
  durata: number;
  nome: string;
  telefono: string;
  note: string;
  utenteId: string;
}) {
  const db = sql();
  const clienteId = await trovaOCreaCliente(p.trainerId, {
    nome: p.nome,
    telefono: p.telefono,
    note: p.note ? `Dal link pubblico: ${p.note}` : "Arrivato dal link pubblico",
  });

  const lunedi = lunediDaChiave(p.settimana);
  if (!lunedi) return;
  const data = iso(addGiorni(lunedi, p.giorno));

  const esistenti = (await db`
    select id from sessioni
    where trainer_id = ${p.trainerId} and settimana = ${p.settimana}
      and giorno = ${p.giorno} and ora = ${p.ora}
    limit 1
  `) as { id: string }[];

  let sessioneId = esistenti[0]?.id ?? "";
  if (!sessioneId) {
    // Quante persone servono perche' questa lezione sia effettiva. Il minimo
    // del trainer non puo' superare i posti della fascia, altrimenti una
    // fascia da un posto non si confermerebbe mai.
    const conf = (await db`
      select minimo_partecipanti from config where trainer_id = ${p.trainerId}
    `) as { minimo_partecipanti: number }[];
    const voluto = Number(conf[0]?.minimo_partecipanti ?? 0);

    let minimo = 0;
    if (voluto > 1) {
      const fasce = (await db`
        select posti from eccezioni
        where trainer_id = ${p.trainerId} and settimana = ${p.settimana}
          and giorno = ${p.giorno} and ora = ${p.ora} and tipo = 'aperta'
        union all
        select posti from disponibilita
        where trainer_id = ${p.trainerId} and giorno = ${p.giorno} and ora = ${p.ora}
      `) as { posti: number }[];
      const posti = Number(fasce[0]?.posti ?? voluto);
      minimo = Math.min(voluto, Math.max(1, posti));
    }

    sessioneId = id();
    await db`
      insert into sessioni (id, trainer_id, settimana, data, giorno, ora, durata, note, minimo)
      values (${sessioneId}, ${p.trainerId}, ${p.settimana}, ${data}, ${p.giorno}, ${p.ora},
              ${p.durata}, '', ${minimo})
    `;
  }
  await db`
    insert into sessione_clienti (sessione_id, cliente_id)
    values (${sessioneId}, ${clienteId})
    on conflict do nothing
  `;

  // L'account punta d'ora in poi alla sua scheda in rubrica.
  if (p.utenteId) {
    await db`update utenti set cliente_id = ${clienteId} where id = ${p.utenteId}`;
  }
}



/**
 * Chiamata dalla pagina pubblica, quindi da chiunque abbia il link: ogni
 * dato va trattato come non fidato e i posti vanno ricontrolati qui, non
 * solo a video.
 */
export async function creaPrenotazione(
  _stato: string | null,
  form: FormData
): Promise<string> {
  // Campo esca: i moduli compilati dai bot lo riempiono, le persone no.
  if (testo(form.get("azienda"), 100)) return "ok";

  // Si prenota solo da account: nome e telefono si prendono da li', non dal
  // modulo, cosi' nessuno puo' prenotare a nome di un altro.
  const uid = await utenteCorrente();
  if (!uid) return "Accedi per prenotare.";

  const suoi = (await sql()`
    select nome, cognome, telefono, trainer_id from utenti where id = ${uid}
  `) as { nome: string; cognome: string; telefono: string; trainer_id: string }[];
  if (!suoi.length) return "Accedi per prenotare.";
  const nome = `${suoi[0].nome} ${suoi[0].cognome}`.trim();
  const telefono = suoi[0].telefono;
  // Il trainer non arriva mai dal modulo: e' quello a cui l'account e'
  // iscritto, altrimenti dal link pubblico si potrebbe scrivere nell'agenda
  // di un collega.
  const trainerId = suoi[0].trainer_id;

  const note = testo(form.get("note"), 200);
  const settimana = testo(form.get("settimana"), 10);
  const ora = String(form.get("ora") ?? "");
  const giorno = Number(form.get("giorno") ?? -1);

  const lunedi = lunediDaChiave(settimana);
  if (!lunedi || giorno < 0 || giorno > 6 || !/^\d{2}:\d{2}$/.test(ora)) {
    return "Orario non valido: ricarica la pagina e riprova.";
  }

  const db = sql();

  // La fascia dev'essere una di quelle aperte dal trainer.
  const fasce = (await db`
    select durata, posti from disponibilita
    where trainer_id = ${trainerId} and giorno = ${giorno} and ora = ${ora}
  `) as { durata: number; posti: number }[];
  if (!fasce.length) return "Questo orario non è più disponibile.";
  const { durata, posti } = fasce[0];

  // Niente prenotazioni per settimane gia' passate.
  const fineSettimana = addGiorni(lunedi, 6);
  fineSettimana.setHours(23, 59, 59, 999);
  if (fineSettimana.getTime() < Date.now()) return "Questa settimana è già passata.";

  // Stessa persona, stessa fascia: non si prenota due volte. Vanno contate
  // anche le richieste gia' accettate e le sedute in cui il trainer l'ha
  // messa a mano, non solo quelle ancora in attesa.
  const gia = (await db`
    select id from prenotazioni
    where trainer_id = ${trainerId} and settimana = ${settimana}
      and giorno = ${giorno} and ora = ${ora}
      and utente_id = ${uid} and stato = 'attesa'
  `) as { id: string }[];
  if (gia.length) return "Hai già una richiesta in attesa per questo orario.";

  const suaScheda = (await db`select cliente_id from utenti where id = ${uid}`) as {
    cliente_id: string | null;
  }[];
  const clienteId = suaScheda[0]?.cliente_id;
  if (clienteId) {
    const dentro = (await db`
      select 1 as c from sessioni s
      join sessione_clienti sc on sc.sessione_id = s.id
      where sc.cliente_id = ${clienteId} and s.trainer_id = ${trainerId}
        and s.settimana = ${settimana} and s.giorno = ${giorno} and s.ora = ${ora}
      limit 1
    `) as unknown[];
    if (dentro.length) return "Sei già prenotato a quest'ora.";
  }

  // Posti: iscritti in agenda + richieste in attesa.
  const iscritti = (await db`
    select count(sc.cliente_id)::int as n
    from sessioni s left join sessione_clienti sc on sc.sessione_id = s.id
    where s.trainer_id = ${trainerId} and s.settimana = ${settimana}
      and s.giorno = ${giorno} and s.ora = ${ora}
  `) as { n: number }[];
  const attesa = (await db`
    select count(*)::int as n from prenotazioni
    where trainer_id = ${trainerId} and settimana = ${settimana}
      and giorno = ${giorno} and ora = ${ora} and stato = 'attesa'
  `) as { n: number }[];
  if ((iscritti[0]?.n ?? 0) + (attesa[0]?.n ?? 0) >= posti) {
    return "Qualcuno ha appena preso l'ultimo posto: scegli un altro orario.";
  }

  // Interruttore in Agenda > Gestisci orari: o la richiesta aspetta il
  // trainer, o entra dritta in agenda. In entrambi i casi resta registrata,
  // cosi' il trainer vede sempre da dove arriva una persona.
  const impostazioni = (await db`
    select auto_conferma, credito_obbligatorio from config where trainer_id = ${trainerId}
  `) as { auto_conferma: boolean; credito_obbligatorio: boolean }[];
  const automatica = impostazioni[0]?.auto_conferma === true;

  // Si prenota solo con una lezione a disposizione. Le lezioni gia' fissate
  // sono gia' scalate, quindi la stessa lezione non puo' coprire due
  // prenotazioni.
  if (impostazioni[0]?.credito_obbligatorio === true) {
    const lezioni = await leggiLezioniDi(trainerId, clienteId ?? null);
    if (lezioni.restano < 1) {
      return "Hai finito le lezioni: chiedi al tuo trainer di caricartene altre.";
    }
  }

  await db`
    insert into prenotazioni (id, trainer_id, settimana, data, giorno, ora, durata,
                              nome, telefono, note, utente_id, stato)
    values (${id()}, ${trainerId}, ${settimana}, ${iso(addGiorni(lunedi, giorno))},
            ${giorno}, ${ora}, ${durata}, ${nome}, ${telefono}, ${note}, ${uid},
            ${automatica ? "accettata" : "attesa"})
  `;

  if (automatica) {
    await confermaInAgenda({
      trainerId, settimana, giorno, ora, durata, nome, telefono, note, utenteId: uid,
    });
  }

  revalidatePath("/", "layout");
  return "ok";
}

/** Il trainer accetta: la persona entra fra i clienti e nell'allenamento. */
export async function accettaPrenotazione(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const pid = testo(form.get("id"), 40);
  if (!pid) return;

  const db = sql();
  const righe = (await db`
    select * from prenotazioni
    where id = ${pid} and trainer_id = ${trainerId} and stato = 'attesa'
  `) as Record<string, unknown>[];
  if (!righe.length) return;
  const p = righe[0];

  await confermaInAgenda({
    trainerId,
    settimana: String(p.settimana),
    giorno: Number(p.giorno),
    ora: String(p.ora).slice(0, 5),
    durata: Number(p.durata),
    nome: String(p.nome ?? ""),
    telefono: String(p.telefono ?? ""),
    note: String(p.note ?? ""),
    utenteId: p.utente_id ? String(p.utente_id) : "",
  });

  await db`update prenotazioni set stato = 'accettata' where id = ${pid}`;
  revalidatePath("/", "layout");
}

export async function rifiutaPrenotazione(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const pid = testo(form.get("id"), 40);
  if (!pid) return;
  await sql()`
    update prenotazioni set stato = 'rifiutata'
    where id = ${pid} and trainer_id = ${trainerId}
  `;
  revalidatePath("/", "layout");
}

/* ---------------- account di chi si prenota ---------------- */

/** L'account collegato al cookie pubblico, oppure null. */
export async function utenteCorrente() {
  const store = await cookies();
  return utenteDalToken(store.get(COOKIE_UTENTE)?.value);
}

export async function registrati(_stato: string | null, form: FormData): Promise<string> {
  if (testo(form.get("azienda"), 100)) return "ok"; // campo esca per i bot

  // Un account nasce sempre dentro il link pubblico di un trainer: e' quello
  // che decide di chi si diventa cliente.
  const trainer = await leggiTrainerDaSlug(testo(form.get("trainer"), 40));
  if (!trainer) return "Link non valido: chiedi al tuo trainer quello giusto.";

  const nome = testo(form.get("nome"), 60);
  const cognome = testo(form.get("cognome"), 60);
  const email = emailNormalizzata(String(form.get("email") ?? ""));
  const telefono = testo(form.get("telefono"), 30);
  const password = String(form.get("password") ?? "");

  if (nome.length < 2) return "Scrivi il tuo nome.";
  if (!emailValida(email)) return "Controlla l'indirizzo email.";
  if (telefono.replace(/\D/g, "").length < 8) return "Serve un numero di telefono valido.";
  if (password.length < 8) return "La password deve avere almeno 8 caratteri.";

  const db = sql();
  const gia = (await db`
    select id from utenti where trainer_id = ${trainer.id} and lower(email) = ${email}
  `) as { id: string }[];
  if (gia.length) return "Esiste già un account con questa email: accedi invece di registrarti.";

  // Chi si registra e' gia' un cliente: la scheda in rubrica nasce adesso,
  // non alla prima richiesta accettata. Cosi' il trainer lo vede subito fra i
  // clienti e puo' caricargli il credito prima ancora che prenoti.
  const clienteId = await trovaOCreaCliente(trainer.id, {
    nome,
    cognome,
    telefono,
    note: "Registrato dal link pubblico",
  });

  const uid = id();
  await db`
    insert into utenti (id, trainer_id, nome, cognome, email, telefono, impronta, cliente_id)
    values (${uid}, ${trainer.id}, ${nome}, ${cognome}, ${email}, ${telefono},
            ${await improntaPassword(password)}, ${clienteId})
  `;

  const store = await cookies();
  store.set(COOKIE_UTENTE, await tokenUtente(uid), COOKIE_UTENTE_OPTS);
  revalidatePath("/prenota", "layout");
  return "ok";
}

export async function accedi(_stato: string | null, form: FormData): Promise<string> {
  const trainer = await leggiTrainerDaSlug(testo(form.get("trainer"), 40));
  if (!trainer) return "Link non valido: chiedi al tuo trainer quello giusto.";

  const email = emailNormalizzata(String(form.get("email") ?? ""));
  const password = String(form.get("password") ?? "");
  if (!email || !password) return "Inserisci email e password.";

  const righe = (await sql()`
    select id, impronta from utenti
    where trainer_id = ${trainer.id} and lower(email) = ${email}
  `) as { id: string; impronta: string }[];

  // Stesso messaggio in entrambi i casi: non si rivela quali email esistono.
  if (!righe.length || !(await passwordCombacia(password, righe[0].impronta))) {
    return "Email o password non corretti.";
  }

  const store = await cookies();
  store.set(COOKIE_UTENTE, await tokenUtente(righe[0].id), COOKIE_UTENTE_OPTS);
  revalidatePath("/prenota", "layout");
  return "ok";
}

export async function esciUtente(form: FormData) {
  const store = await cookies();
  store.delete(COOKIE_UTENTE);
  const slug = testo(form?.get("trainer") ?? null, 40);
  redirect(slug ? `/prenota/${slug}` : "/prenota");
}

/* ---------------- eccezioni su una singola settimana ---------------- */

/** Toglie una fascia ricorrente, ma solo nella settimana indicata. */
export async function chiudiSoloQui(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const settimana = testo(form.get("settimana"), 10);
  const giorno = Number(form.get("giorno") ?? -1);
  const ora = String(form.get("ora") ?? "");
  if (!lunediDaChiave(settimana) || giorno < 0 || giorno > 6 || !/^\d{2}:\d{2}$/.test(ora)) return;

  const db = sql();
  // Se era una fascia aperta solo qui, la si elimina invece di chiuderla.
  const straordinarie = (await db`
    select id from eccezioni
    where trainer_id = ${trainerId} and settimana = ${settimana}
      and giorno = ${giorno} and ora = ${ora} and tipo = 'aperta'
  `) as { id: string }[];
  if (straordinarie.length) {
    await db`delete from eccezioni where id = ${straordinarie[0].id}`;
  } else {
    await db`
      insert into eccezioni (id, trainer_id, settimana, giorno, ora, tipo)
      values (${id()}, ${trainerId}, ${settimana}, ${giorno}, ${ora}, 'chiusa')
    `;
  }
  revalidatePath("/", "layout");
}

/** Rimette una fascia della settimana tipo che era stata chiusa qui. */
export async function riapriSoloQui(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const settimana = testo(form.get("settimana"), 10);
  const giorno = Number(form.get("giorno") ?? -1);
  const ora = String(form.get("ora") ?? "");
  if (!settimana || giorno < 0 || giorno > 6) return;
  await sql()`
    delete from eccezioni
    where trainer_id = ${trainerId} and settimana = ${settimana}
      and giorno = ${giorno} and ora = ${ora} and tipo = 'chiusa'
  `;
  revalidatePath("/", "layout");
}

/** Apre fasce in piu' valide solo in questa settimana. */
export async function apriSoloQui(form: FormData): Promise<string> {
  const { trainerId } = await sessioneCorrente();
  const settimana = testo(form.get("settimana"), 10);
  const lunedi = lunediDaChiave(settimana);
  if (!lunedi) return "Settimana non valida.";

  const giorni = form
    .getAll("giorni")
    .map((v) => Number(v))
    .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  if (!giorni.length) return "Scegli almeno un giorno.";

  const dalle = String(form.get("dalle") ?? "");
  const alle = String(form.get("alle") ?? "");
  if (!/^\d{2}:\d{2}$/.test(dalle) || !/^\d{2}:\d{2}$/.test(alle)) {
    return "Controlla gli orari di inizio e fine.";
  }

  const durata = Math.min(240, Math.max(15, Number(form.get("durata") ?? 60)));
  const posti = Math.min(40, Math.max(1, Number(form.get("posti") ?? 5)));
  const inizio = minuti(dalle);
  const fine = minuti(alle);
  if (fine - inizio < durata) return "L'intervallo è più corto di una singola fascia.";

  const quante = Math.floor((fine - inizio) / durata);
  if (quante * giorni.length > 120) return "Troppe fasce in una volta: restringi l'intervallo.";

  const db = sql();
  const ricorrenti = (await db`
    select giorno, ora from disponibilita where trainer_id = ${trainerId}
  `) as { giorno: number; ora: string }[];
  const gia = new Set(ricorrenti.map((e) => `${e.giorno}|${String(e.ora).slice(0, 5)}`));
  const straordinarie = (await db`
    select giorno, ora from eccezioni
    where trainer_id = ${trainerId} and settimana = ${settimana} and tipo = 'aperta'
  `) as { giorno: number; ora: string }[];
  for (const e of straordinarie) gia.add(`${e.giorno}|${String(e.ora).slice(0, 5)}`);

  let aggiunte = 0;
  for (const giorno of giorni) {
    for (let k = 0; k < quante; k++) {
      const ora = orario(inizio + k * durata);
      if (gia.has(`${giorno}|${ora}`)) continue;
      gia.add(`${giorno}|${ora}`);
      await db`
        insert into eccezioni (id, trainer_id, settimana, giorno, ora, tipo, durata, posti)
        values (${id()}, ${trainerId}, ${settimana}, ${giorno}, ${ora}, 'aperta',
                ${durata}, ${posti})
      `;
      aggiunte++;
      // Una fascia aperta a mano annulla un'eventuale chiusura sulla stessa ora.
      await db`
        delete from eccezioni
        where trainer_id = ${trainerId} and settimana = ${settimana}
          and giorno = ${giorno} and ora = ${ora} and tipo = 'chiusa'
      `;
    }
  }

  revalidatePath("/", "layout");
  return aggiunte ? "ok" : "Quelle fasce erano già aperte in questa settimana.";
}

/* ---------------- disdetta da parte del cliente ---------------- */

/**
 * Il cliente si toglie da un allenamento. Vale entro il preavviso scelto dal
 * trainer, ricontrollato qui e non solo a video. Resta sempre traccia della
 * disdetta: una fascia che si svuota in silenzio manderebbe il trainer a
 * presentarsi senza sapere che non c'e' piu' nessuno.
 */
export async function disdiciAllenamento(
  _stato: string | null,
  form: FormData
): Promise<string> {
  const uid = await utenteCorrente();
  if (!uid) return "Accedi per disdire.";

  const riferimento = testo(form.get("id"), 40);
  const genere = String(form.get("genere") ?? "");
  if (!riferimento) return "Allenamento non trovato.";

  const db = sql();
  const suoi = (await db`
    select nome, cognome, telefono, cliente_id, trainer_id from utenti where id = ${uid}
  `) as {
    nome: string;
    cognome: string;
    telefono: string;
    cliente_id: string | null;
    trainer_id: string;
  }[];
  if (!suoi.length) return "Accedi per disdire.";
  const io = suoi[0];

  // Il preavviso lo decide il trainer con cui ci si allena, non un altro.
  const conf = (await db`
    select ore_disdetta from config where trainer_id = ${io.trainer_id}
  `) as { ore_disdetta: number }[];
  const ore = Number(conf[0]?.ore_disdetta ?? 12);
  if (ore <= 0) return "Le disdette online sono disattivate: scrivi al tuo trainer.";

  /** Quanto manca all'allenamento, in ore. */
  const mancanoOre = (data: string, ora: string) => {
    const lunedi = new Date(`${data}T00:00:00`);
    lunedi.setHours(Math.floor(minuti(ora) / 60), minuti(ora) % 60, 0, 0);
    return (lunedi.getTime() - Date.now()) / 3600000;
  };

  if (genere === "attesa") {
    const righe = (await db`
      select id, data, ora from prenotazioni
      where id = ${riferimento} and utente_id = ${uid} and stato = 'attesa'
    `) as Record<string, unknown>[];
    if (!righe.length) return "Questa richiesta non esiste più.";
    await db`update prenotazioni set stato = 'annullata' where id = ${riferimento}`;
    revalidatePath("/", "layout");
    return "ok";
  }

  // Allenamento gia' in agenda: serve la scheda collegata all'account.
  if (!io.cliente_id) return "Questo allenamento non risulta tuo.";

  const sedute = (await db`
    select s.id, s.settimana, s.data, s.giorno, s.ora, s.durata
    from sessioni s
    join sessione_clienti sc on sc.sessione_id = s.id
    where s.id = ${riferimento} and sc.cliente_id = ${io.cliente_id}
      and s.trainer_id = ${io.trainer_id}
  `) as Record<string, unknown>[];
  if (!sedute.length) return "Questo allenamento non risulta tuo.";
  const s = sedute[0];

  const data = soloDataLocale(s.data);
  const ora = String(s.ora).slice(0, 5);
  const manca = mancanoOre(data, ora);
  if (manca < ore) {
    return manca < 0
      ? "Questo allenamento è già passato."
      : `Si può disdire fino a ${ore} ore prima. Ormai è troppo tardi: scrivi al tuo trainer.`;
  }

  await db`
    delete from sessione_clienti
    where sessione_id = ${String(s.id)} and cliente_id = ${io.cliente_id}
  `;

  // Seduta rimasta senza nessuno: si toglie, cosi' la fascia torna libera
  // invece di restare in agenda come slot vuoto.
  const restano = (await db`
    select count(*)::int as n from sessione_clienti where sessione_id = ${String(s.id)}
  `) as { n: number }[];
  if ((restano[0]?.n ?? 0) === 0) {
    await db`delete from sessioni where id = ${String(s.id)}`;
  }

  // Traccia per il trainer: la disdetta deve vedersi, non sparire e basta.
  const esistente = (await db`
    select id from prenotazioni
    where utente_id = ${uid} and settimana = ${String(s.settimana)}
      and giorno = ${Number(s.giorno)} and ora = ${ora} and stato = 'accettata'
  `) as { id: string }[];

  if (esistente.length) {
    await db`update prenotazioni set stato = 'annullata' where id = ${esistente[0].id}`;
  } else {
    await db`
      insert into prenotazioni (id, trainer_id, settimana, data, giorno, ora, durata,
                                nome, telefono, note, utente_id, stato)
      values (${id()}, ${io.trainer_id}, ${String(s.settimana)}, ${data}, ${Number(s.giorno)},
              ${ora}, ${Number(s.durata)}, ${`${io.nome} ${io.cognome}`.trim()},
              ${io.telefono}, '', ${uid}, 'annullata')
    `;
  }

  revalidatePath("/", "layout");
  return "ok";
}

/* ---------------- lezioni ---------------- */

/**
 * Mette lezioni a disposizione di una persona. La quantita' puo' essere
 * negativa: serve a correggere senza cancellare, cosi' resta traccia.
 */
export async function caricaLezioni(
  _stato: string | null,
  form: FormData
): Promise<string> {
  const { trainerId } = await sessioneCorrente();
  const cid = testo(form.get("cliente"), 40);
  const quantita = Math.trunc(Number(form.get("quantita") ?? 0));

  if (!cid) return "Cliente non trovato.";
  if (!Number.isFinite(quantita) || quantita === 0) return "Scrivi quante lezioni.";
  if (Math.abs(quantita) > 500) return "Sono troppe: al massimo 500 per volta.";

  // L'id arriva dal modulo, quindi non basta fidarsi: dev'essere un proprio
  // cliente.
  const suo = (await sql()`
    select id from clienti where id = ${cid} and trainer_id = ${trainerId}
  `) as { id: string }[];
  if (!suo.length) return "Cliente non trovato.";

  const giorno = String(form.get("data") ?? "");
  const data = /^\d{4}-\d{2}-\d{2}$/.test(giorno) ? giorno : iso(new Date());

  await sql()`
    insert into ricariche (id, trainer_id, cliente_id, quantita, data, nota)
    values (${id()}, ${trainerId}, ${cid}, ${quantita}, ${data}, ${testo(form.get("nota"), 120)})
  `;
  revalidatePath("/", "layout");
  return "ok";
}

export async function eliminaRicarica(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const rid = testo(form.get("id"), 40);
  if (!rid) return;
  await sql()`delete from ricariche where id = ${rid} and trainer_id = ${trainerId}`;
  revalidatePath("/", "layout");
}

/* ---------------- trainer (solo per l'amministratore) ---------------- */

function slugDa(nome: string) {
  return (
    nome
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "trainer"
  );
}

/** Solo chi e' amministratore puo' toccare gli account dei trainer. */
async function soloAmministratore() {
  const s = await sessioneCorrente();
  if (!s.amministratore) throw new Error("Non autorizzato.");
  return s;
}

export async function creaTrainer(_stato: string | null, form: FormData): Promise<string> {
  await soloAmministratore();

  const nome = testo(form.get("nome"), 60);
  const email = emailNormalizzata(String(form.get("email") ?? ""));
  const password = String(form.get("password") ?? "");
  const amministratore = form.get("amministratore") === "on";

  if (nome.length < 2) return "Scrivi il nome del trainer.";
  if (!emailValida(email)) return "Controlla l'indirizzo email.";
  if (password.length < 8) return "La password deve avere almeno 8 caratteri.";

  const db = sql();
  const gia = (await db`select id from trainer where email = ${email}`) as { id: string }[];
  if (gia.length) return "Esiste già un trainer con questa email.";

  // Il pezzo di indirizzo del link pubblico dev'essere unico.
  const base = slugDa(nome);
  let slug = base;
  for (let i = 2; i < 50; i++) {
    const preso = (await db`select id from trainer where slug = ${slug}`) as { id: string }[];
    if (!preso.length) break;
    slug = `${base}-${i}`;
  }

  const tid = id();
  await db`
    insert into trainer (id, nome, email, impronta, slug, amministratore)
    values (${tid}, ${nome}, ${email}, ${await improntaPassword(password)}, ${slug},
            ${amministratore})
  `;
  // Ogni trainer parte con la sua configurazione.
  await db`insert into config (trainer_id, nome_pt) values (${tid}, ${nome})`;

  revalidatePath("/", "layout");
  return "ok";
}

export async function aggiornaTrainer(
  _stato: string | null,
  form: FormData
): Promise<string> {
  const io = await soloAmministratore();
  const tid = testo(form.get("id"), 40);
  if (!tid) return "Trainer non trovato.";

  const nome = testo(form.get("nome"), 60);
  const email = emailNormalizzata(String(form.get("email") ?? ""));
  const password = String(form.get("password") ?? "");
  const attivo = form.get("attivo") === "on";
  const amministratore = form.get("amministratore") === "on";

  if (nome.length < 2) return "Scrivi il nome del trainer.";
  if (!emailValida(email)) return "Controlla l'indirizzo email.";
  if (password && password.length < 8) return "La password deve avere almeno 8 caratteri.";

  // Nessuno puo' togliersi da solo i diritti o disattivarsi: resterebbe un
  // gestionale senza nessuno che possa amministrarlo.
  const seStesso = tid === io.trainerId;
  if (seStesso && (!attivo || !amministratore)) {
    return "Non puoi togliere a te stesso i diritti di amministratore né disattivarti.";
  }

  const db = sql();
  const altri = (await db`
    select id from trainer where email = ${email} and id <> ${tid}
  `) as { id: string }[];
  if (altri.length) return "Questa email è già usata da un altro trainer.";

  await db`
    update trainer set nome = ${nome}, email = ${email}, attivo = ${attivo},
                       amministratore = ${amministratore}
    where id = ${tid}
  `;
  if (password) {
    await db`update trainer set impronta = ${await improntaPassword(password)} where id = ${tid}`;
  }

  revalidatePath("/", "layout");
  return "ok";
}

/* ---------------- abbonamenti del trainer ---------------- */

/** "12,99" oppure "12.99" oppure "€ 13" in centesimi; null se non e' un importo. */
function centesimi(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").replace(/[€\s]/g, "").replace(",", ".");
  if (!s) return 0;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0 || n > 100000) return null;
  return Math.round(n * 100);
}

function dataOppureNull(v: FormDataEntryValue | null): string | null {
  const s = String(v ?? "");
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
}

/** Crea l'abbonamento se manca l'id, altrimenti lo aggiorna. */
export async function salvaAbbonamento(
  _stato: string | null,
  form: FormData
): Promise<string> {
  const { trainerId } = await sessioneCorrente();
  const aid = testo(form.get("id"), 40);
  const nome = testo(form.get("nome"), 80);
  const costo = centesimi(form.get("costo"));
  const periodo = form.get("periodo") === "anno" ? "anno" : "mese";
  const rinnovo = dataOppureNull(form.get("rinnovo"));
  const nota = testo(form.get("nota"), 300);

  let link = testo(form.get("link"), 300);
  // Un indirizzo scritto senza https:// aprirebbe una pagina del gestionale.
  if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;

  if (!nome) return "Scrivi il nome dell'app.";
  if (costo === null) return "Controlla il costo: per esempio 12,99.";

  if (aid) {
    await sql()`
      update abbonamenti set nome = ${nome}, costo = ${costo}, periodo = ${periodo},
             rinnovo = ${rinnovo}, link = ${link}, nota = ${nota}
      where id = ${aid} and trainer_id = ${trainerId}
    `;
  } else {
    await sql()`
      insert into abbonamenti (id, trainer_id, nome, costo, periodo, rinnovo, link, nota, controllato)
      values (${id()}, ${trainerId}, ${nome}, ${costo}, ${periodo}, ${rinnovo}, ${link}, ${nota},
              ${iso(new Date())})
    `;
  }
  revalidatePath("/abbonamenti");
  return "ok";
}

/** "Mi serve ancora": rimanda il prossimo controllo. */
export async function confermaAbbonamento(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const aid = testo(form.get("id"), 40);
  if (!aid) return;
  await sql()`
    update abbonamenti set controllato = ${iso(new Date())}
    where id = ${aid} and trainer_id = ${trainerId}
  `;
  revalidatePath("/abbonamenti");
}

/** Segna l'abbonamento come tolto, oppure lo rimette fra gli attivi. */
export async function disdiciAbbonamento(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const aid = testo(form.get("id"), 40);
  if (!aid) return;
  const oggi = iso(new Date());
  const riattiva = form.get("riattiva") === "1";
  await sql()`
    update abbonamenti
    set disdetto = ${riattiva ? null : oggi}, controllato = ${oggi}
    where id = ${aid} and trainer_id = ${trainerId}
  `;
  revalidatePath("/abbonamenti");
}

export async function eliminaAbbonamento(form: FormData) {
  const { trainerId } = await sessioneCorrente();
  const aid = testo(form.get("id"), 40);
  if (!aid) return;
  await sql()`delete from abbonamenti where id = ${aid} and trainer_id = ${trainerId}`;
  revalidatePath("/abbonamenti");
}
