import RichiesteClient from "@/components/RichiesteClient";
import Shell from "@/components/Shell";
import ErroreDb from "@/components/ErroreDb";
import {
  contaRichieste,
  leggiClienti,
  leggiConfig,
  leggiDisdette,
  leggiRichieste,
} from "@/lib/db";
import { sessioneCorrente } from "@/lib/sessione";

export const dynamic = "force-dynamic";

export default async function Pagina() {
  try {
    const sessione = await sessioneCorrente();
    const trainerId = sessione.trainerId;
    const [richieste, config, clienti, quante, disdette] = await Promise.all([
      leggiRichieste(trainerId),
      leggiConfig(trainerId),
      leggiClienti(trainerId),
      contaRichieste(trainerId),
      leggiDisdette(trainerId),
    ]);

    // Chi ha gia' una scheda con lo stesso numero: utile da mostrare, cosi'
    // si sa che accettando non nasce un doppione.
    const soloCifre = (t: string) => t.replace(/\D/g, "");
    const noti: Record<string, string> = {};
    for (const r of richieste) {
      const n = soloCifre(r.telefono);
      if (!n) continue;
      const c = clienti.find((x) => soloCifre(x.telefono) === n);
      if (c) noti[r.id] = `${c.nome} ${c.cognome}`.trim();
    }

    return (
      <Shell
        nomePt={config.nomePt}
        richieste={quante}
        amministratore={sessione.amministratore}
      >
        <RichiesteClient richieste={richieste} giaClienti={noti} disdette={disdette} />
      </Shell>
    );
  } catch (e) {
    return <ErroreDb errore={e} />;
  }
}
