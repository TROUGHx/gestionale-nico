import AgendaClient from "@/components/AgendaClient";
import Shell from "@/components/Shell";
import ErroreDb from "@/components/ErroreDb";
import {
  contaRichieste,
  leggiClienti,
  leggiConfig,
  leggiDisponibilita,
  leggiEccezioni,
  leggiInvii,
  leggiIscrittiPerFascia,
  leggiSessioni,
  leggiUtenti,
} from "@/lib/db";
import { addGiorni, chiaveSettimana, iso, lunediDaChiave, lunediDi } from "@/lib/date";

export const dynamic = "force-dynamic";

export default async function Pagina({
  searchParams,
}: {
  searchParams: Promise<{ w?: string }>;
}) {
  const { w } = await searchParams;
  const lunedi = lunediDaChiave(w ?? "") ?? lunediDi(new Date());
  const settimana = chiaveSettimana(lunedi);
  // Le prossime settimane servono per gli scostamenti dalla settimana tipo.
  const oggiLunedi = lunediDi(new Date());
  const prossimeSettimane = [0, 1, 2, 3].map((i) =>
    chiaveSettimana(addGiorni(oggiLunedi, i * 7))
  );

  try {
    const [clienti, sessioni, config, invii, richieste, fasce, iscritti, utenti, eccezioni] =
      await Promise.all([
      leggiClienti(),
      leggiSessioni(settimana),
      leggiConfig(),
      leggiInvii(settimana),
      contaRichieste(),
      leggiDisponibilita(),
      leggiIscrittiPerFascia(),
      leggiUtenti(),
      leggiEccezioni(prossimeSettimane),
      ]);

    return (
      <Shell nomePt={config.nomePt} richieste={richieste}>
        <AgendaClient
          lunediIso={iso(lunedi)}
          settimana={settimana}
          clienti={clienti}
          sessioni={sessioni}
          config={config}
          invii={invii}
          fasce={fasce}
          iscritti={iscritti}
          senzaScheda={utenti.filter((u) => !u.clienteId)}
          eccezioni={eccezioni}
        />
      </Shell>
    );
  } catch (e) {
    return <ErroreDb errore={e} />;
  }
}
