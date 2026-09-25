import ClientiClient from "@/components/ClientiClient";
import Shell from "@/components/Shell";
import ErroreDb from "@/components/ErroreDb";
import {
  contaRichieste,
  leggiClienti,
  leggiConfig,
  leggiConti,
  leggiPresenze,
  leggiSessioni,
  leggiUtenti,
} from "@/lib/db";
import { chiaveSettimana, lunediDi } from "@/lib/date";

export const dynamic = "force-dynamic";

export default async function Pagina() {
  const settimana = chiaveSettimana(lunediDi(new Date()));

  try {
    const [clienti, sessioni, config, richieste, utenti, presenze, conti] =
      await Promise.all([
      leggiClienti(),
      leggiSessioni(settimana),
      leggiConfig(),
      contaRichieste(),
      leggiUtenti(),
      leggiPresenze(),
      leggiConti(),
      ]);

    // Quante sedute ha ciascuno nella settimana in corso.
    const sedute: Record<string, number> = {};
    for (const s of sessioni) {
      for (const id of s.clienti) sedute[id] = (sedute[id] ?? 0) + 1;
    }

    return (
      <Shell nomePt={config.nomePt} richieste={richieste}>
        <ClientiClient
          clienti={clienti}
          sedute={sedute}
          settimana={settimana}
          utenti={utenti}
          presenze={presenze}
          conti={conti}
          prezzoDefault={config.prezzoDefault}
        />
      </Shell>
    );
  } catch (e) {
    return <ErroreDb errore={e} />;
  }
}
