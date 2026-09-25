import { DAYS_S, addGiorni, ddmm, minuti, orario, settimanaISO } from "./date";
import { type Cliente, type Config, type Sessione, nomeCompleto } from "./types";

/** Numero in formato wa.me: sole cifre, con prefisso internazionale. */
export function numeroWa(tel: string, prefisso: string) {
  let t = String(tel ?? "").replace(/[^\d+]/g, "");
  if (!t) return "";
  if (t.startsWith("00")) t = `+${t.slice(2)}`;
  if (!t.startsWith("+")) {
    let pre = String(prefisso || "+39").replace(/[^\d+]/g, "");
    if (!pre.startsWith("+")) pre = `+${pre}`;
    if (t.startsWith("0")) t = t.slice(1); // lo zero interurbano cade davanti al prefisso
    t = pre + t;
  }
  return t.replace(/\D/g, "");
}

export function componiMessaggio(
  nome: string,
  righe: string[],
  lunedi: Date,
  config: Config
) {
  const s = settimanaISO(lunedi);
  const etichetta = `n. ${s.num} (${ddmm(lunedi)}–${ddmm(addGiorni(lunedi, 6))})`;
  return (config.template || "")
    .replace(/\{nome\}/g, nome)
    .replace(/\{orari\}/g, righe.join("\n"))
    .replace(/\{settimana\}/g, etichetta)
    .replace(/\{pt\}/g, config.nomePt ?? "");
}

export type Destinatario = {
  cliente: Cliente;
  sedute: number;
  numero: string;
  testo: string;
  /** Riassunto degli orari: cambia se cambia anche solo un allenamento. */
  impronta: string;
};

/** Hash corto e stabile delle righe di orario (djb2). */
export function improntaOrari(righe: string[]) {
  let h = 5381;
  const s = righe.join("\n");
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Un messaggio per ogni cliente che compare almeno una volta nella settimana. */
export function destinatariSettimana(
  clienti: Cliente[],
  sessioni: Sessione[],
  lunedi: Date,
  config: Config
): Destinatario[] {
  const perCliente = new Map<string, Sessione[]>();
  for (const s of sessioni) {
    for (const id of s.clienti) {
      const lista = perCliente.get(id) ?? [];
      lista.push(s);
      perCliente.set(id, lista);
    }
  }

  const out: Destinatario[] = [];
  for (const c of clienti) {
    const sue = perCliente.get(c.id);
    if (!sue?.length) continue;

    sue.sort((a, b) => a.giorno - b.giorno || minuti(a.ora) - minuti(b.ora));
    const righe = sue.map((s) => {
      const fine = orario(minuti(s.ora) + s.durata);
      const nota = s.note ? ` (${s.note})` : "";
      return `• ${DAYS_S[s.giorno]} ${ddmm(addGiorni(lunedi, s.giorno))} · ${s.ora}–${fine}${nota}`;
    });

    out.push({
      cliente: c,
      sedute: sue.length,
      numero: numeroWa(c.telefono, config.prefisso),
      testo: componiMessaggio(c.nome || nomeCompleto(c), righe, lunedi, config),
      impronta: improntaOrari(righe),
    });
  }
  return out;
}
