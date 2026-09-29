export type Cliente = {
  id: string;
  nome: string;
  cognome: string;
  telefono: string;
  note: string;
  /** Tariffa in centesimi. null = si usa quella predefinita. */
  prezzo: number | null;
};

export type Sessione = {
  id: string;
  settimana: string;
  data: string; // YYYY-MM-DD
  giorno: number; // 0 = lunedì … 6 = domenica
  ora: string; // HH:MM
  durata: number; // minuti
  note: string;
  clienti: string[]; // id dei clienti iscritti
  /**
   * Quante persone servono perche' la lezione sia effettiva. 0 = e' effettiva
   * comunque, o perche' non c'e' minimo, o perche' il trainer l'ha confermata.
   */
  minimo: number;
};

export type Config = {
  nomePt: string;
  prefisso: string;
  oraInizio: number;
  oraFine: number;
  template: string;
  /** Link pubblico: le prenotazioni entrano da sole, senza conferma. */
  autoConferma: boolean;
  /** Ore di preavviso entro cui un cliente puo' disdire da solo. 0 = mai. */
  oreDisdetta: number;
  /** Tariffa predefinita di un allenamento, in centesimi. */
  prezzoDefault: number;
  /** Dal link pubblico si prenota solo avendo credito a sufficienza. */
  creditoObbligatorio: boolean;
  /** Iscritti minimi perche' una lezione presa dal link sia effettiva. 0 = nessuno. */
  minimoPartecipanti: number;
};

export const DURATE = [30, 45, 60, 75, 90, 120];

export const TEMPLATE_DEFAULT =
  "Ciao {nome}! 💪\n\nEcco i tuoi allenamenti della settimana {settimana}:\n\n{orari}\n\n" +
  "Se hai bisogno di spostare un orario scrivimi pure.\n{pt}";

export const CONFIG_DEFAULT: Config = {
  nomePt: "Nico",
  prefisso: "+39",
  oraInizio: 7,
  oraFine: 22,
  template: TEMPLATE_DEFAULT,
  autoConferma: false,
  oreDisdetta: 12,
  prezzoDefault: 3000,
  creditoObbligatorio: false,
  minimoPartecipanti: 0,
};

export function nomeCompleto(c: Pick<Cliente, "nome" | "cognome">) {
  return `${c.nome ?? ""} ${c.cognome ?? ""}`.trim() || "Senza nome";
}

/**
 * Nome piu' iniziale del cognome: "Marco R.". Serve dove i nomi stanno in
 * poco spazio o accanto ad altri, come i blocchi dell'agenda, dove il solo
 * nome di battesimo non basta a distinguere due persone.
 */
export function nomeBreve(c: Pick<Cliente, "nome" | "cognome">) {
  const n = String(c.nome ?? "").trim();
  const cog = String(c.cognome ?? "").trim();
  if (cog) return `${n} ${cog[0].toUpperCase()}.`;
  // Nessun cognome a parte: se il nome ne contiene gia' uno, si accorcia quello.
  const pezzi = n.split(/\s+/).filter(Boolean);
  if (pezzi.length > 1) return `${pezzi[0]} ${pezzi[1][0].toUpperCase()}.`;
  return n || "Senza nome";
}

/** Da centesimi a testo leggibile: 3000 -> "30 €", 2550 -> "25,50 €". */
export function inEuro(centesimi: number) {
  const v = Math.round(centesimi) / 100;
  return `${v.toLocaleString("it-IT", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
}

/** Da quello che si scrive ("25,50" o "25.5") a centesimi. */
export function inCentesimi(testo: string): number | null {
  const pulito = String(testo ?? "").trim().replace(",", ".");
  if (!pulito) return null;
  const n = Number(pulito);
  if (!Number.isFinite(n) || n < 0 || n > 100000) return null;
  return Math.round(n * 100);
}
