import ImpostazioniClient from "@/components/ImpostazioniClient";
import Shell from "@/components/Shell";
import ErroreDb from "@/components/ErroreDb";
import { leggiClienti, leggiConfig, leggiSessioni } from "@/lib/db";
import { chiaveSettimana, iso, lunediDi } from "@/lib/date";

export const dynamic = "force-dynamic";

export default async function Pagina() {
  const lunedi = lunediDi(new Date());
  const settimana = chiaveSettimana(lunedi);

  try {
    const [clienti, sessioni, config] = await Promise.all([
      leggiClienti(),
      leggiSessioni(settimana),
      leggiConfig(),
    ]);

    return (
      <Shell nomePt={config.nomePt}>
        <ImpostazioniClient
          config={config}
          clienti={clienti}
          sessioni={sessioni}
          lunediIso={iso(lunedi)}
        />
      </Shell>
    );
  } catch (e) {
    return <ErroreDb errore={e} />;
  }
}
