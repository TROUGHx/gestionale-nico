"use client";

import { accettaPrenotazione, rifiutaPrenotazione } from "@/actions";
import { DAYS } from "@/lib/date";
import type { Prenotazione } from "@/lib/db";

function quando(p: Prenotazione) {
  const [a, m, g] = p.data.split("-");
  return `${DAYS[p.giorno]} ${g}/${m}/${a} alle ${p.ora}`;
}

function arrivata(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function RichiesteClient({
  richieste,
  giaClienti,
  disdette,
}: {
  richieste: Prenotazione[];
  giaClienti: Record<string, string>;
  disdette: Prenotazione[];
}) {
  if (!richieste.length) {
    return (
      <>
      <div className="card empty">
        <h3>Nessuna richiesta in attesa</h3>
        <p>
          Quando qualcuno si prenota dal link pubblico lo trovi qui, e decidi tu se
          accettarlo.
        </p>
        <p>
          Il link da dare alle persone, gli orari che apri e l&apos;interruttore per
          accettare in automatico stanno in <strong>Agenda → Gestisci orari</strong>.
        </p>
        </div>
        <Disdette disdette={disdette} />
      </>
    );
  }

  return (
    <>
      <p className="hint" style={{ marginBottom: 14 }}>
        {richieste.length}{" "}
        {richieste.length === 1 ? "persona aspetta una risposta" : "persone aspettano una risposta"}.
        Finché non decidi, il loro posto resta impegnato e non lo vede nessun altro.
      </p>

      <div className="sendlist">
        {richieste.map((p) => {
          const noto = giaClienti[p.id];
          return (
            <div key={p.id} className="sendrow">
              <div className="si">
                <div className="n">
                  <span>{p.nome}</span>
                  {noto ? <span className="tick neutro">già cliente: {noto}</span> : null}
                </div>
                <div className="m">
                  {quando(p)} · {p.durata} min
                </div>
                <div className="m">
                  {p.telefono || "numero mancante"}
                  {p.note ? ` · ${p.note}` : ""} · arrivata il {arrivata(p.creato)}
                </div>
              </div>

              <form action={rifiutaPrenotazione}>
                <input type="hidden" name="id" value={p.id} />
                <button className="btn sm danger" type="submit">
                  Rifiuta
                </button>
              </form>
              <form action={accettaPrenotazione}>
                <input type="hidden" name="id" value={p.id} />
                <button className="btn sm primary" type="submit">
                  Accetta
                </button>
              </form>
            </div>
          );
        })}
      </div>

      <p className="hint" style={{ marginTop: 12 }}>
        Accettando, la persona entra in agenda a quell&apos;ora e finisce fra i clienti. Se
        ha lo stesso numero di una scheda già presente, viene riusata quella invece di
        crearne una nuova. Se non vuoi più decidere ogni volta, in{" "}
        <strong>Agenda → Gestisci orari</strong> puoi far entrare le prenotazioni da sole.
      </p>

      <Disdette disdette={disdette} />
    </>
  );
}

/**
 * Chi si e' tolto da un allenamento. Una fascia che si svuota in silenzio
 * manderebbe il trainer a presentarsi senza sapere che non c'e' piu' nessuno.
 */
function Disdette({ disdette }: { disdette: Prenotazione[] }) {
  if (!disdette.length) return null;

  return (
    <>
      <div className="sezione" style={{ marginTop: 22, marginBottom: 8 }}>
        Disdette recenti ({disdette.length})
      </div>
      <div className="sendlist">
        {disdette.map((p) => (
          <div key={p.id} className="sendrow">
            <div className="si">
              <div className="n">
                <span>{p.nome}</span>
                <span className="tick warn">si è tolto</span>
              </div>
              <div className="m">
                {quando(p)} · {p.durata} min
                {p.telefono ? ` · ${p.telefono}` : ""}
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
