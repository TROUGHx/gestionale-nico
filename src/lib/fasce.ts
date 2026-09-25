import { minuti } from "./date";
import type { Disponibilita, Eccezione } from "./db";

/**
 * Le fasce realmente valide in una settimana: la settimana tipo, meno quelle
 * chiuse solo lì, più quelle aperte solo lì. È l'unico posto dove le due cose
 * si combinano, così la pagina pubblica e quella di gestione non possono
 * mostrare cose diverse.
 */
export function fasceDellaSettimana(
  base: Disponibilita[],
  eccezioni: Eccezione[],
  settimana: string
): (Disponibilita & { straordinaria?: boolean })[] {
  const sue = eccezioni.filter((e) => e.settimana === settimana);
  const chiuse = new Set(
    sue.filter((e) => e.tipo === "chiusa").map((e) => `${e.giorno}|${e.ora}`)
  );

  const out: (Disponibilita & { straordinaria?: boolean })[] = base
    .filter((f) => !chiuse.has(`${f.giorno}|${f.ora}`))
    .map((f) => ({ ...f }));

  for (const e of sue) {
    if (e.tipo !== "aperta") continue;
    if (out.some((f) => f.giorno === e.giorno && f.ora === e.ora)) continue;
    out.push({
      id: e.id,
      giorno: e.giorno,
      ora: e.ora,
      durata: e.durata,
      posti: e.posti,
      straordinaria: true,
    });
  }

  return out.sort((a, b) => a.giorno - b.giorno || minuti(a.ora) - minuti(b.ora));
}
