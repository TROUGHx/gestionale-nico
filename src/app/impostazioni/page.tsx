import ImpostazioniClient from "@/components/ImpostazioniClient";
import Shell from "@/components/Shell";
import ErroreDb from "@/components/ErroreDb";
import {
  contaRichieste,
  leggiClienti,
  leggiConfig,
  leggiDisponibilita,
  leggiSessioni,
} from "@/lib/db";
import { chiaveSettimana, iso, lunediDi } from "@/lib/date";

export const dynamic = "force-dynamic";

export default async function Pagina() {
  const lunedi = lunediDi(new Date());
  const settimana = chiaveSettimana(lunedi);

  try {
    const [clienti, sessioni, config, richieste, fasce] = await Promise.all([
      leggiClienti(),
      leggiSessioni(settimana),
      leggiConfig(),
      contaRichieste(),
      leggiDisponibilita(),
    ]);

    return (
      <Shell nomePt={config.nomePt} richieste={richieste}>
        <ImpostazioniClient
          config={config}
          clienti={clienti}
          sessioni={sessioni}
          lunediIso={iso(lunedi)}
          fasce={fasce}
        />
      </Shell>
    );
  } catch (e) {
    return <ErroreDb errore={e} />;
  }
}
