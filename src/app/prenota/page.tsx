import AccessoPubblico from "@/components/AccessoPubblico";
import PrenotaClient from "@/components/PrenotaClient";
import { utenteCorrente } from "@/actions";
import {
  leggiAttesaSettimana,
  leggiConfig,
  leggiDisponibilita,
  leggiEccezioni,
  leggiAllenamentiUtente,
  leggiFasceOccupateDa,
  leggiOccupazione,
  leggiNomiPerFascia,
  leggiUtente,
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
    const uid = await utenteCorrente();
    const config = await leggiConfig();

    const utente = uid ? await leggiUtente(uid) : null;
    if (!utente) return <AccessoPubblico nomePt={config.nomePt} />;

    const [fasce, occupazione, attesa, mie, nomi, eccezioni, gia] = await Promise.all([
      leggiDisponibilita(),
      leggiOccupazione(settimane),
      leggiAttesaSettimana(settimane),
      leggiAllenamentiUtente(utente.id, utente.clienteId),
      leggiNomiPerFascia(settimane),
      leggiEccezioni(settimane),
      leggiFasceOccupateDa(utente.id, utente.clienteId, settimane),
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
        eccezioni={eccezioni}
        gia={gia}
        occupazione={occupazione}
        inAttesa={inAttesa}
        utente={utente}
        mie={mie}
        autoConferma={config.autoConferma}
        nomi={nomi}
        oreDisdetta={config.oreDisdetta}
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
