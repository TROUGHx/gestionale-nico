import Shell from "@/components/Shell";
import ErroreDb from "@/components/ErroreDb";
import TrainerClient from "@/components/TrainerClient";
import { contaRichieste, leggiConfig, leggiRiepilogoTrainer, leggiTrainers } from "@/lib/db";
import { sessioneCorrente } from "@/lib/sessione";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function Pagina() {
  try {
    const sessione = await sessioneCorrente();
    // Chi non amministra non deve nemmeno sapere che questa pagina esiste.
    if (!sessione.amministratore) notFound();

    const [trainers, riepilogo, config, richieste] = await Promise.all([
      leggiTrainers(),
      leggiRiepilogoTrainer(),
      leggiConfig(sessione.trainerId),
      contaRichieste(sessione.trainerId),
    ]);

    return (
      <Shell nomePt={config.nomePt} richieste={richieste} amministratore>
        <TrainerClient
          trainers={trainers}
          riepilogo={riepilogo}
          ioSono={sessione.trainerId}
        />
      </Shell>
    );
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e;
    return <ErroreDb errore={e} />;
  }
}
