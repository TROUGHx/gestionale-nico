"use client";

import { useMemo, useState } from "react";
import Modal from "./Modal";
import { annullaInvio, segnaInviato } from "@/actions";
import { chiaveSettimana, settimanaISO } from "@/lib/date";
import type { Invio } from "@/lib/db";
import { type Destinatario, destinatariSettimana } from "@/lib/messaggio";
import { type Cliente, type Config, type Sessione, nomeCompleto } from "@/lib/types";

/** Stato di un destinatario rispetto a quello che gli e' gia' stato mandato. */
type Stato = "da-avvisare" | "avvisato" | "orari-cambiati";

function quandoLeggibile(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function InvioModal({
  clienti,
  sessioni,
  lunediIso,
  config,
  invii,
  onClose,
}: {
  clienti: Cliente[];
  sessioni: Sessione[];
  lunediIso: string;
  config: Config;
  invii: Record<string, Invio>;
  onClose: () => void;
}) {
  const lunedi = useMemo(() => new Date(`${lunediIso}T00:00:00`), [lunediIso]);
  const settimana = chiaveSettimana(lunedi);
  const dest = useMemo(
    () => destinatariSettimana(clienti, sessioni, lunedi, config),
    [clienti, sessioni, lunedi, config]
  );

  // Copia locale degli invii: la spunta compare subito, il database la conferma.
  const [locali, setLocali] = useState<Record<string, string>>({});
  const [apertoTesto, setApertoTesto] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const s = settimanaISO(lunedi);

  function avvisa(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  }

  function statoDi(d: Destinatario): Stato {
    const impronta = locali[d.cliente.id] ?? invii[d.cliente.id]?.impronta;
    if (!impronta) return "da-avvisare";
    return impronta === d.impronta ? "avvisato" : "orari-cambiati";
  }

  async function segna(d: Destinatario) {
    setLocali((p) => ({ ...p, [d.cliente.id]: d.impronta }));
    const fd = new FormData();
    fd.set("settimana", settimana);
    fd.set("cliente", d.cliente.id);
    fd.set("impronta", d.impronta);
    try {
      await segnaInviato(fd);
    } catch {
      avvisa("Spunta non salvata: riprova.");
    }
  }

  async function togliSpunta(d: Destinatario) {
    setLocali((p) => {
      const copia = { ...p };
      delete copia[d.cliente.id];
      return copia;
    });
    const fd = new FormData();
    fd.set("settimana", settimana);
    fd.set("cliente", d.cliente.id);
    try {
      await annullaInvio(fd);
    } catch {
      avvisa("Non sono riuscito a togliere la spunta.");
    }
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

  const daFare = dest.filter((d) => statoDi(d) !== "avvisato");
  const fatti = dest.filter((d) => statoDi(d) === "avvisato");
  const senzaNumero = daFare.filter((d) => !d.numero).length;

  function riga(d: Destinatario) {
    const stato = statoDi(d);
    const gia = invii[d.cliente.id];

    return (
      <div key={d.cliente.id} className={`sendrow${stato === "avvisato" ? " done" : ""}`}>
        <div className="si">
          <div className="n">
            <span>{nomeCompleto(d.cliente)}</span>
            {stato === "avvisato" ? <span className="tick">✓ inviato</span> : null}
            {stato === "orari-cambiati" ? (
              <span className="tick warn">orari cambiati</span>
            ) : null}
          </div>
          <div className={`m${d.numero ? "" : " missing"}`}>
            {d.sedute} {d.sedute === 1 ? "seduta" : "sedute"} ·{" "}
            {d.numero ? `+${d.numero}` : "numero mancante"}
            {stato === "avvisato" && gia ? ` · ${quandoLeggibile(gia.inviatoIl)}` : ""}
          </div>
        </div>

        <button
          className="btn sm ghost"
          type="button"
          onClick={() => setApertoTesto(d.cliente.id)}
        >
          Testo
        </button>

        {stato === "avvisato" ? (
          <button className="btn sm ghost" type="button" onClick={() => togliSpunta(d)}>
            Togli spunta
          </button>
        ) : null}

        {d.numero ? (
          <a
            className={`btn sm ${stato === "avvisato" ? "" : "wa"}`}
            target="_blank"
            rel="noopener noreferrer"
            href={`https://wa.me/${d.numero}?text=${encodeURIComponent(d.testo)}`}
            onClick={() => segna(d)}
          >
            {stato === "avvisato" ? "Riapri" : stato === "orari-cambiati" ? "Reinvia" : "WhatsApp"}
          </a>
        ) : (
          <button
            className="btn sm"
            type="button"
            onClick={() => {
              copia(d.testo);
              segna(d);
            }}
          >
            Copia
          </button>
        )}
      </div>
    );
  }

  return (
    <Modal
      titolo={`Invio orari · settimana ${s.num}`}
      onClose={onClose}
      footer={
        <>
          <span className="hint">
            {fatti.length} di {dest.length} avvisati
          </span>
          <div className="sp" />
          {daFare.length ? (
            <button
              className="btn"
              type="button"
              onClick={() =>
                copia(
                  daFare
                    .map(
                      (d) =>
                        `— ${nomeCompleto(d.cliente)}${d.numero ? ` (+${d.numero})` : ""} —\n${d.testo}`
                    )
                    .join("\n\n")
                )
              }
            >
              Copia i rimanenti
            </button>
          ) : null}
          <button className="btn primary" type="button" onClick={onClose}>
            Fine
          </button>
        </>
      }
    >
      {daFare.length === 0 ? (
        <div className="banner ok" style={{ margin: 0 }}>
          Avvisati tutti per la settimana {s.num}. Se cambi un allenamento, chi è
          coinvolto ricompare qui da solo.
        </div>
      ) : (
        <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
          Da avvisare: <strong style={{ color: "var(--ink)" }}>{daFare.length}</strong>.
          Chi hai già contattato resta segnato anche se chiudi e riapri.
        </p>
      )}

      {senzaNumero ? (
        <div className="banner" style={{ margin: 0 }}>
          {senzaNumero === 1
            ? "1 persona non ha il numero: puoi solo copiare il testo."
            : `${senzaNumero} persone non hanno il numero: puoi solo copiare il testo.`}
        </div>
      ) : null}

      {daFare.length ? <div className="sendlist">{daFare.map(riga)}</div> : null}

      {fatti.length ? (
        <>
          <div className="sezione">Già avvisati ({fatti.length})</div>
          <div className="sendlist">{fatti.map(riga)}</div>
        </>
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </Modal>
  );
}
