"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { sql } from "@/lib/db";
import { COOKIE, COOKIE_OPTS, creaToken, passwordCorretta } from "@/lib/auth";
import { addGiorni, chiaveSettimana, iso, lunediDaChiave } from "@/lib/date";
import { type Config } from "@/lib/types";

function id() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function testo(v: FormDataEntryValue | null, max = 300) {
  return String(v ?? "").trim().slice(0, max);
}

/* ---------------- accesso ---------------- */

export async function entra(_stato: string | null, form: FormData) {
  const password = String(form.get("password") ?? "");
  if (!passwordCorretta(password)) {
    return "Password sbagliata.";
  }

  // Password giusta ma chiave di firma assente o troppo corta: e' un errore di
  // configurazione del server, non dell'utente. Senza questo controllo la
  // pagina si limiterebbe a schiantarsi con "server-side exception".
  let token: string;
  try {
    token = await creaToken();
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

export async function creaCliente(form: FormData) {
  const nome = testo(form.get("nome"), 80);
  const cognome = testo(form.get("cognome"), 80);
  if (!nome && !cognome) return;

  await sql()`
    insert into clienti (id, nome, cognome, telefono, note)
    values (${id()}, ${nome}, ${cognome}, ${testo(form.get("telefono"), 40)}, ${testo(form.get("note"))})
  `;
  revalidatePath("/", "layout");
}

export async function aggiornaCliente(form: FormData) {
  const cid = testo(form.get("id"), 40);
  if (!cid) return;

  await sql()`
    update clienti
    set nome     = ${testo(form.get("nome"), 80)},
        cognome  = ${testo(form.get("cognome"), 80)},
        telefono = ${testo(form.get("telefono"), 40)},
        note     = ${testo(form.get("note"))}
    where id = ${cid}
  `;
  revalidatePath("/", "layout");
}

export async function eliminaCliente(form: FormData) {
  const cid = testo(form.get("id"), 40);
  if (!cid) return;
  // sessione_clienti ha la cascata: il cliente sparisce anche dagli allenamenti.
  await sql()`delete from clienti where id = ${cid}`;
  revalidatePath("/", "layout");
}

/* ---------------- sessioni ---------------- */

export async function salvaSessione(form: FormData) {
  const settimana = testo(form.get("settimana"), 10);
  const lunedi = lunediDaChiave(settimana);
  if (!lunedi) return;

  const giorno = Math.min(6, Math.max(0, Number(form.get("giorno") ?? 0)));
  const ora = /^\d{2}:\d{2}$/.test(String(form.get("ora"))) ? String(form.get("ora")) : "18:00";
  const durata = Math.min(240, Math.max(15, Number(form.get("durata") ?? 60)));
  const note = testo(form.get("note"));
  const clienti = form
    .getAll("clienti")
    .map((v) => String(v))
    .filter(Boolean)
    .slice(0, 40);

  const sid = testo(form.get("id"), 40) || id();
  const data = iso(addGiorni(lunedi, giorno));

  const db = sql();
  await db`
    insert into sessioni (id, settimana, data, giorno, ora, durata, note)
    values (${sid}, ${settimana}, ${data}, ${giorno}, ${ora}, ${durata}, ${note})
    on conflict (id) do update set
      settimana = excluded.settimana, data = excluded.data, giorno = excluded.giorno,
      ora = excluded.ora, durata = excluded.durata, note = excluded.note
  `;

  // Stesso giorno e stessa ora: invece di lasciare due righe affiancate in
  // agenda, le persone confluiscono in un'unica seduta. Quella appena
  // salvata sopravvive con la sua durata e la sua nota, e assorbe le altre.
  const gemelle = (await db`
    select id from sessioni
    where settimana = ${settimana} and giorno = ${giorno} and ora = ${ora} and id <> ${sid}
  `) as { id: string }[];

  const assorbiti = new Set(clienti);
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
  const sid = testo(form.get("id"), 40);
  if (!sid) return;
  await sql()`delete from sessioni where id = ${sid}`;
  revalidatePath("/", "layout");
}

/* ---------------- impostazioni ---------------- */

export async function salvaConfig(form: FormData) {
  const cfg: Config = {
    nomePt: testo(form.get("nomePt"), 60),
    prefisso: testo(form.get("prefisso"), 6) || "+39",
    oraInizio: Math.min(23, Math.max(0, Number(form.get("oraInizio") ?? 7))),
    oraFine: Math.min(24, Math.max(1, Number(form.get("oraFine") ?? 22))),
    template: String(form.get("template") ?? "").slice(0, 2000),
  };
  if (cfg.oraFine <= cfg.oraInizio) cfg.oraFine = cfg.oraInizio + 1;

  await sql()`
    insert into config (id, nome_pt, prefisso, ora_inizio, ora_fine, template)
    values (1, ${cfg.nomePt}, ${cfg.prefisso}, ${cfg.oraInizio}, ${cfg.oraFine}, ${cfg.template})
    on conflict (id) do update set
      nome_pt = excluded.nome_pt, prefisso = excluded.prefisso,
      ora_inizio = excluded.ora_inizio, ora_fine = excluded.ora_fine,
      template = excluded.template
  `;
  revalidatePath("/", "layout");
}

/* ---------------- dati di esempio ---------------- */

export async function caricaEsempio(form: FormData) {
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
      insert into clienti (id, nome, cognome, telefono, note)
      values (${cid}, ${e.nome}, ${e.cognome}, '', ${e.note})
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
      insert into sessioni (id, settimana, data, giorno, ora, durata, note)
      values (${sid}, ${settimana}, ${iso(addGiorni(lunedi, s.giorno))}, ${s.giorno},
              ${s.ora}, ${s.durata}, ${s.note})
    `;
    for (const cid of s.clienti) {
      await db`insert into sessione_clienti (sessione_id, cliente_id) values (${sid}, ${cid})`;
    }
  }
  revalidatePath("/", "layout");
}

/* ---------------- invii su WhatsApp ---------------- */

/** Registra che una persona e' stata avvisata, con gli orari che le sono arrivati. */
export async function segnaInviato(form: FormData) {
  const settimana = testo(form.get("settimana"), 10);
  const cliente = testo(form.get("cliente"), 40);
  const impronta = testo(form.get("impronta"), 20);
  if (!settimana || !cliente || !impronta) return;

  await sql()`
    insert into invii (settimana, cliente_id, impronta, inviato_il)
    values (${settimana}, ${cliente}, ${impronta}, now())
    on conflict (settimana, cliente_id) do update set
      impronta = excluded.impronta, inviato_il = excluded.inviato_il
  `;
  revalidatePath("/", "layout");
}

/** Toglie la spunta: la persona torna fra quelle da avvisare. */
export async function annullaInvio(form: FormData) {
  const settimana = testo(form.get("settimana"), 10);
  const cliente = testo(form.get("cliente"), 40);
  if (!settimana || !cliente) return;

  await sql()`delete from invii where settimana = ${settimana} and cliente_id = ${cliente}`;
  revalidatePath("/", "layout");
}
