import Link from "next/link";
import { redirect } from "next/navigation";
import { leggiTrainers, type Trainer } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Prenota un allenamento",
  robots: { index: false, follow: false },
};

/**
 * Il vecchio indirizzo senza nome. Finche' c'e' un trainer solo si va dritti
 * da lui, cosi' i link gia' in giro continuano a funzionare; quando sono
 * piu' di uno bisogna scegliere.
 */
export default async function Pagina() {
  let trainers: Trainer[];
  try {
    trainers = (await leggiTrainers()).filter((t) => t.attivo);
  } catch {
    trainers = [];
  }

  if (trainers.length === 1) redirect(`/prenota/${trainers[0].slug}`);

  return (
    <div className="loginwrap">
      <div className="card logincard">
        <div className="lg">Con chi ti alleni?</div>
        {trainers.length ? (
          <>
            <p className="ls">Scegli il tuo trainer per aprire le sue prenotazioni.</p>
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {trainers.map((t) => (
                <Link key={t.id} className="btn" href={`/prenota/${t.slug}`}>
                  {t.nome}
                </Link>
              ))}
            </div>
          </>
        ) : (
          <p className="ls">
            Le prenotazioni online non sono disponibili. Contatta direttamente il tuo
            trainer.
          </p>
        )}
      </div>
    </div>
  );
}
