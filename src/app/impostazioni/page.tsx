import ImpostazioniClient from "@/components/ImpostazioniClient";
import Shell from "@/components/Shell";
import ErroreDb from "@/components/ErroreDb";
import {
  contaRichieste,
  leggiClienti,
  leggiConfig,
  leggiSessioni,
  leggiTrainer,
} from "@/lib/db";
import { chiaveSettimana, iso, lunediDi } from "@/lib/date";
import { sessioneCorrente } from "@/lib/sessione";

export const dynamic = "force-dynamic";

export default async function Pagina() {
  const lunedi = lunediDi(new Date());
  const settimana = chiaveSettimana(lunedi);

  try {
    const sessione = await sessioneCorrente();
    const trainerId = sessione.trainerId;
    const [clienti, sessioni, config, richieste, trainer] = await Promise.all([
      leggiClienti(trainerId),
      leggiSessioni(trainerId, settimana),
      leggiConfig(trainerId),
      contaRichieste(trainerId),
      leggiTrainer(trainerId),
    ]);

    return (
      <Shell nomePt={config.nomePt} richieste={richieste}>
        <ImpostazioniClient
          config={config}
          clienti={clienti}
          sessioni={sessioni}
          lunediIso={iso(lunedi)}
          slug={trainer?.slug ?? ""}
          amministratore={sessione.amministratore}
        />
      </Shell>
    );
  } catch (e) {
    return <ErroreDb errore={e} />;
  }
}
