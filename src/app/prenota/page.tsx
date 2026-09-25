import PrenotaClient from "@/components/PrenotaClient";
import {
  leggiAttesaSettimana,
  leggiConfig,
  leggiDisponibilita,
  leggiOccupazione,
} from "@/lib/db";
import { addGiorni, chiaveSettimana, iso, lunediDi } from "@/lib/date";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Prenota un allenamento",
  description: "Scegli una fascia libera e manda la richiesta.",
  robots: { index: false, follow: false },
};

/** Quante settimane in avanti si possono prenotare. */
const SETTIMANE = 3;

export default async function Pagina() {
  const lunedi = lunediDi(new Date());
  const settimane = Array.from({ length: SETTIMANE }, (_, i) =>
    chiaveSettimana(addGiorni(lunedi, i * 7))
  );

  try {
    const [config, fasce, occupazione, attesa] = await Promise.all([
      leggiConfig(),
      leggiDisponibilita(),
      leggiOccupazione(settimane),
      leggiAttesaSettimana(settimane),
    ]);

    // In attesa: contano come posto occupato, ma nessun dato di chi ha
    // prenotato lascia il server — solo il conteggio per fascia.
    const inAttesa: Record<string, number> = {};
    for (const p of attesa) {
      const k = `${p.settimana}|${p.giorno}|${p.ora}`;
      inAttesa[k] = (inAttesa[k] ?? 0) + 1;
    }

    return (
      <PrenotaClient
        nomePt={config.nomePt}
        lunediIso={iso(lunedi)}
        settimane={settimane}
        fasce={fasce}
        occupazione={occupazione}
        inAttesa={inAttesa}
      />
    );
  } catch {
    return (
      <div className="loginwrap">
        <div className="card logincard">
          <div className="lg">Prenotazioni non disponibili</div>
          <p className="ls">
            Le prenotazioni online sono momentaneamente irraggiungibili. Riprova fra poco,
            oppure contatta direttamente il tuo trainer.
          </p>
        </div>
      </div>
    );
  }
}
