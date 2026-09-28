import AccessoPubblico from "@/components/AccessoPubblico";
import PrenotaClient from "@/components/PrenotaClient";
import { utenteCorrente } from "@/actions";
import {
  leggiAttesaSettimana,
  leggiConfig,
  leggiConto,
  leggiTariffa,
  leggiDisponibilita,
  leggiEccezioni,
  leggiAllenamentiUtente,
  leggiFasceOccupateDa,
  leggiOccupazione,
  leggiNomiPerFascia,
  leggiTrainerDaSlug,
  leggiUtente,
} from "@/lib/db";
import { addGiorni, chiaveSettimana, iso, lunediDi } from "@/lib/date";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Prenota un allenamento",
  description: "Scegli una fascia libera e manda la richiesta.",
  robots: { index: false, follow: false },
};

/** Quante settimane in avanti si possono prenotare. */
const SETTIMANE = 3;

export default async function Pagina({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const lunedi = lunediDi(new Date());
  const settimane = Array.from({ length: SETTIMANE }, (_, i) =>
    chiaveSettimana(addGiorni(lunedi, i * 7))
  );

  try {
    // Il trainer lo decide l'indirizzo: da qui in giu' non si legge e non si
    // scrive niente che non sia suo.
    const trainer = await leggiTrainerDaSlug(slug);
    if (!trainer) notFound();

    const uid = await utenteCorrente();
    const config = await leggiConfig(trainer.id);

    const utente = uid ? await leggiUtente(uid) : null;
    // Un account appartiene a un trainer solo: con il link di un collega si
    // riparte dall'accesso, non si entra con la sessione sbagliata.
    if (!utente || utente.trainerId !== trainer.id) {
      return <AccessoPubblico nomePt={config.nomePt} slug={trainer.slug} />;
    }

    const [fasce, occupazione, attesa, mie, nomi, eccezioni, gia, conto, tariffa] =
      await Promise.all([
      leggiDisponibilita(trainer.id),
      leggiOccupazione(trainer.id, settimane),
      leggiAttesaSettimana(trainer.id, settimane),
      leggiAllenamentiUtente(trainer.id, utente.id, utente.clienteId),
      leggiNomiPerFascia(trainer.id, settimane),
      leggiEccezioni(trainer.id, settimane),
      leggiFasceOccupateDa(trainer.id, utente.id, utente.clienteId, settimane),
      leggiConto(trainer.id, utente.clienteId),
      leggiTariffa(trainer.id, utente.clienteId),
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
        slug={trainer.slug}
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
        credito={conto.credito}
        tariffa={tariffa}
        creditoObbligatorio={config.creditoObbligatorio}
      />
    );
  } catch (e) {
    // notFound() lavora lanciando: non va inghiottito insieme agli errori veri.
    if (e && typeof e === "object" && "digest" in e) throw e;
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
