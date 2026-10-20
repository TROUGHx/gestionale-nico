import AbbonamentiClient from "@/components/AbbonamentiClient";
import Shell from "@/components/Shell";
import ErroreDb from "@/components/ErroreDb";
import { contaRichieste, leggiAbbonamenti, leggiConfig } from "@/lib/db";
import { iso } from "@/lib/date";
import { sessioneCorrente } from "@/lib/sessione";

export const dynamic = "force-dynamic";

export default async function Pagina() {
  try {
    const sessione = await sessioneCorrente();
    const trainerId = sessione.trainerId;
    const [abbonamenti, config, richieste] = await Promise.all([
      leggiAbbonamenti(trainerId),
      leggiConfig(trainerId),
      contaRichieste(trainerId),
    ]);

    return (
      <Shell nomePt={config.nomePt} richieste={richieste}>
        {/* "Oggi" arriva dal server: il client lo userebbe in ora diversa e
            al primo caricamento i giorni non combacerebbero. */}
        <AbbonamentiClient abbonamenti={abbonamenti} oggi={iso(new Date())} />
      </Shell>
    );
  } catch (e) {
    return <ErroreDb errore={e} />;
  }
}
