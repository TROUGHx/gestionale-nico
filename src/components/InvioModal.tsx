"use client";

import { useMemo, useState } from "react";
import Modal from "./Modal";
import { settimanaISO } from "@/lib/date";
import { destinatariSettimana } from "@/lib/messaggio";
import { type Cliente, type Config, type Sessione, nomeCompleto } from "@/lib/types";

export default function InvioModal({
  clienti,
  sessioni,
  lunediIso,
  config,
  onClose,
}: {
  clienti: Cliente[];
  sessioni: Sessione[];
  lunediIso: string;
  config: Config;
  onClose: () => void;
}) {
  const lunedi = useMemo(() => new Date(`${lunediIso}T00:00:00`), [lunediIso]);
  const dest = useMemo(
    () => destinatariSettimana(clienti, sessioni, lunedi, config),
    [clienti, sessioni, lunedi, config]
  );

  const [fatti, setFatti] = useState<Record<string, boolean>>({});
  const [apertoTesto, setApertoTesto] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const s = settimanaISO(lunedi);

  function avvisa(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  async function copia(testo: string) {
    try {
      await navigator.clipboard.writeText(testo);
      avvisa("Testo copiato.");
    } catch {
      avvisa("Copia non riuscita: seleziona il testo a mano.");
    }
  }

  if (!dest.length) {
    return (
      <Modal
        titolo="Niente da inviare"
        onClose={onClose}
        footer={
          <>
            <div className="sp" />
            <button className="btn primary" type="button" onClick={onClose}>
              Chiudi
            </button>
          </>
        }
      >
        <p style={{ margin: 0, color: "var(--muted)" }}>
          In questa settimana non c&apos;è nessun cliente inserito negli allenamenti. Piazza le
          persone nelle fasce orarie e riprova.
        </p>
      </Modal>
    );
  }

  const aperto = dest.find((d) => d.cliente.id === apertoTesto);
  if (aperto) {
    return (
      <Modal
        titolo={`Messaggio per ${nomeCompleto(aperto.cliente)}`}
        onClose={() => setApertoTesto(null)}
        footer={
          <>
            <div className="sp" />
            <button className="btn" type="button" onClick={() => copia(aperto.testo)}>
              Copia
            </button>
            <button className="btn primary" type="button" onClick={() => setApertoTesto(null)}>
              Indietro
            </button>
          </>
        }
      >
        <div className="preview">{aperto.testo}</div>
        {toast ? <div className="toast">{toast}</div> : null}
      </Modal>
    );
  }

  const senzaNumero = dest.filter((d) => !d.numero).length;
  const conteggio = dest.filter((d) => fatti[d.cliente.id]).length;

  return (
    <Modal
      titolo={`Invio orari · settimana ${s.num}`}
      onClose={onClose}
      footer={
        <>
          <span className="hint">
            {conteggio} di {dest.length} aperti
          </span>
          <div className="sp" />
          <button
            className="btn"
            type="button"
            onClick={() =>
              copia(
                dest
                  .map(
                    (d) =>
                      `— ${nomeCompleto(d.cliente)}${d.numero ? ` (+${d.numero})` : ""} —\n${d.testo}`
                  )
                  .join("\n\n")
              )
            }
          >
            Copia tutti
          </button>
          <button className="btn primary" type="button" onClick={onClose}>
            Fine
          </button>
        </>
      }
    >
      <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
        Un messaggio per cliente con i suoi orari della settimana {s.num}. Il tasto apre
        WhatsApp con il testo già scritto: ti resta da premere invio.
      </p>

      {senzaNumero ? (
        <div className="banner" style={{ margin: 0 }}>
          {senzaNumero === 1
            ? "1 cliente non ha il numero: puoi solo copiare il testo."
            : `${senzaNumero} clienti non hanno il numero: puoi solo copiare il testo.`}
        </div>
      ) : null}

      <div className="sendlist">
        {dest.map((d) => {
          const fatto = !!fatti[d.cliente.id];
          return (
            <div key={d.cliente.id} className={`sendrow${fatto ? " done" : ""}`}>
              <div className="si">
                <div className="n">
                  <span>{nomeCompleto(d.cliente)}</span>
                  {fatto ? <span className="tick">✓</span> : null}
                </div>
                <div className={`m${d.numero ? "" : " missing"}`}>
                  {d.sedute} {d.sedute === 1 ? "seduta" : "sedute"} ·{" "}
                  {d.numero ? `+${d.numero}` : "numero mancante"}
                </div>
              </div>
              <button
                className="btn sm ghost"
                type="button"
                onClick={() => setApertoTesto(d.cliente.id)}
              >
                Testo
              </button>
              {d.numero ? (
                <a
                  className="btn wa sm"
                  target="_blank"
                  rel="noopener noreferrer"
                  href={`https://wa.me/${d.numero}?text=${encodeURIComponent(d.testo)}`}
                  onClick={() => setFatti((p) => ({ ...p, [d.cliente.id]: true }))}
                >
                  {fatto ? "Riapri" : "WhatsApp"}
                </a>
              ) : (
                <button
                  className="btn sm"
                  type="button"
                  onClick={() => {
                    copia(d.testo);
                    setFatti((p) => ({ ...p, [d.cliente.id]: true }));
                  }}
                >
                  Copia
                </button>
              )}
            </div>
          );
        })}
      </div>

      {toast ? <div className="toast">{toast}</div> : null}
    </Modal>
  );
}
