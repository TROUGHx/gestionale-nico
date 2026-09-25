export type Cliente = {
  id: string;
  nome: string;
  cognome: string;
  telefono: string;
  note: string;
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
};

export type Config = {
  nomePt: string;
  prefisso: string;
  oraInizio: number;
  oraFine: number;
  template: string;
  /** Link pubblico: le prenotazioni entrano da sole, senza conferma. */
  autoConferma: boolean;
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
};

export function nomeCompleto(c: Pick<Cliente, "nome" | "cognome">) {
  return `${c.nome ?? ""} ${c.cognome ?? ""}`.trim() || "Senza nome";
}
