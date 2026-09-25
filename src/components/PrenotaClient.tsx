"use client";

import { useActionState, useMemo, useState } from "react";
import Modal from "./Modal";
import { creaPrenotazione } from "@/actions";
import { DAYS, addGiorni, ddmm, iso, lunediDaChiave, minuti, orario } from "@/lib/date";
import type { Disponibilita } from "@/lib/db";

type Scelta = { settimana: string; giorno: number; ora: string; durata: number };

export default function PrenotaClient({
  nomePt,
  lunediIso,
  settimane,
  fasce,
  occupazione,
  inAttesa,
}: {
  nomePt: string;
  lunediIso: string;
  settimane: string[];
  fasce: Disponibilita[];
  occupazione: Record<string, number>;
  inAttesa: Record<string, number>;
}) {
  const [indice, setIndice] = useState(0);
  const [scelta, setScelta] = useState<Scelta | null>(null);
  const [fatto, setFatto] = useState<Scelta | null>(null);

  const settimana = settimane[indice];
  const lunedi = useMemo(
    () => lunediDaChiave(settimana) ?? new Date(`${lunediIso}T00:00:00`),
    [settimana, lunediIso]
  );
  const adesso = Date.now();

  function postiLiberi(giorno: number, ora: string, posti: number) {
    const k = `${settimana}|${giorno}|${ora}`;
    return Math.max(0, posti - (occupazione[k] ?? 0) - (inAttesa[k] ?? 0));
  }

  /** Una fascia gia' passata non e' prenotabile. */
  function passata(giorno: number, ora: string) {
    const d = addGiorni(lunedi, giorno);
    d.setHours(Math.floor(minuti(ora) / 60), minuti(ora) % 60, 0, 0);
    return d.getTime() < adesso;
  }

  if (!fasce.length) {
    return (
      <div className="loginwrap">
        <div className="card logincard">
          <div className="lg">Nessun orario aperto</div>
          <p className="ls">
            {nomePt || "Il trainer"} non ha ancora aperto fasce prenotabili. Riprova più
            tardi o contattalo direttamente.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <div className="topbar">
        <div className="topbar-in">
          <div className="brand">
            <span className="brand-mark">
              {nomePt ? `Allenamenti con ${nomePt}` : "Prenota un allenamento"}
            </span>
            <span className="brand-sub">prenotazioni</span>
          </div>
        </div>
      </div>

      <main className="main">
        <div className="weekbar">
          <div className="stepper">
            <button
              className="icon-btn"
              type="button"
              aria-label="Settimana precedente"
              disabled={indice === 0}
              onClick={() => setIndice((i) => Math.max(0, i - 1))}
            >
              ‹
            </button>
            <button
              className="icon-btn"
              type="button"
              aria-label="Settimana successiva"
              disabled={indice >= settimane.length - 1}
              onClick={() => setIndice((i) => Math.min(settimane.length - 1, i + 1))}
            >
              ›
            </button>
          </div>
          <div className="weeklabel">
            <span className="wk">{indice === 0 ? "Questa settimana" : `Fra ${indice} settiman${indice === 1 ? "a" : "e"}`}</span>
            <span className="wr">
              {ddmm(lunedi)} – {ddmm(addGiorni(lunedi, 6))}
            </span>
          </div>
        </div>

        <p className="hint" style={{ marginBottom: 14 }}>
          Scegli una fascia libera e manda la richiesta. Ti confermerà{" "}
          {nomePt || "il trainer"}: finché non lo fa, il posto non è tuo.
        </p>

        {DAYS.map((nome, g) => {
          const delGiorno = fasce
            .filter((f) => f.giorno === g)
            .sort((a, b) => minuti(a.ora) - minuti(b.ora));
          if (!delGiorno.length) return null;

          const data = addGiorni(lunedi, g);
          return (
            <div key={g} className={`card daycard${iso(data) === iso(new Date()) ? " today" : ""}`}>
              <header>
                <span className="dn">{nome}</span>
                <span className="dd">{ddmm(data)}</span>
              </header>
              {delGiorno.map((f) => {
                const liberi = postiLiberi(g, f.ora, f.posti);
                const fuoriTempo = passata(g, f.ora);
                const pieno = liberi === 0;

                return (
                  <button
                    key={f.id}
                    type="button"
                    className="slot"
                    disabled={pieno || fuoriTempo}
                    onClick={() =>
                      setScelta({ settimana, giorno: g, ora: f.ora, durata: f.durata })
                    }
                  >
                    <span className="t">{f.ora}</span>
                    <span className="b">
                      <span className="n">
                        {f.ora}–{orario(minuti(f.ora) + f.durata)} · {f.durata} min
                      </span>
                      <span className="m">
                        {fuoriTempo
                          ? "orario passato"
                          : pieno
                            ? "al completo"
                            : f.posti === 1
                              ? "libero"
                              : `${liberi} ${liberi === 1 ? "posto" : "posti"} su ${f.posti}`}
                      </span>
                    </span>
                    {!pieno && !fuoriTempo ? <span className="scegli">Prenota</span> : null}
                  </button>
                );
              })}
            </div>
          );
        })}
      </main>

      {scelta ? (
        <FormPrenotazione
          scelta={scelta}
          lunedi={lunedi}
          onClose={() => setScelta(null)}
          onFatto={(s) => {
            setScelta(null);
            setFatto(s);
          }}
        />
      ) : null}

      {fatto ? (
        <Modal
          titolo="Richiesta inviata"
          onClose={() => setFatto(null)}
          footer={
            <>
              <div className="sp" />
              <button className="btn primary" type="button" onClick={() => setFatto(null)}>
                Chiudi
              </button>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            <strong>
              {DAYS[fatto.giorno]} {ddmm(addGiorni(lunedi, fatto.giorno))} alle {fatto.ora}
            </strong>
          </p>
          <p style={{ margin: 0, color: "var(--muted)" }}>
            {nomePt || "Il trainer"} riceve la richiesta e ti conferma lui. Il posto è
            impegnato in attesa della sua risposta.
          </p>
        </Modal>
      ) : null}
    </div>
  );
}

function FormPrenotazione({
  scelta,
  lunedi,
  onClose,
  onFatto,
}: {
  scelta: Scelta;
  lunedi: Date;
  onClose: () => void;
  onFatto: (s: Scelta) => void;
}) {
  const [errore, azione, inCorso] = useActionState(
    async (stato: string | null, form: FormData) => {
      const esito = await creaPrenotazione(stato, form);
      if (esito === "ok") {
        onFatto(scelta);
        return null;
      }
      return esito;
    },
    null
  );

  return (
    <Modal titolo="I tuoi dati" onClose={onClose}>
      <p style={{ margin: 0 }}>
        <strong>
          {DAYS[scelta.giorno]} {ddmm(addGiorni(lunedi, scelta.giorno))} alle {scelta.ora}
        </strong>{" "}
        <span style={{ color: "var(--muted)" }}>· {scelta.durata} min</span>
      </p>

      <form id="formPrenota" action={azione} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
        <input type="hidden" name="settimana" value={scelta.settimana} />
        <input type="hidden" name="giorno" value={scelta.giorno} />
        <input type="hidden" name="ora" value={scelta.ora} />

        {/* Campo esca contro i moduli compilati dai bot: nascosto alle persone. */}
        <input
          type="text"
          name="azienda"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }}
        />

        <div className="field">
          <label htmlFor="pNome">Nome e cognome</label>
          <input id="pNome" name="nome" type="text" required autoFocus autoComplete="name" />
        </div>
        <div className="field">
          <label htmlFor="pTel">Telefono</label>
          <input id="pTel" name="telefono" type="tel" required autoComplete="tel" />
          <span className="hint">Serve al trainer per confermarti l&apos;allenamento.</span>
        </div>
        <div className="field">
          <label htmlFor="pNote">Qualcosa da segnalare (facoltativo)</label>
          <input id="pNote" name="note" type="text" placeholder="es. primo allenamento" />
        </div>

        {errore ? <div className="err">{errore}</div> : null}
      </form>

      <footer style={{ display: "flex", gap: 9, paddingTop: 4, flexWrap: "wrap" }}>
        <div style={{ flex: 1 }} />
        <button className="btn" type="button" onClick={onClose}>
          Annulla
        </button>
        <button className="btn primary" type="submit" form="formPrenota" disabled={inCorso}>
          {inCorso ? "Invio…" : "Manda la richiesta"}
        </button>
      </footer>
    </Modal>
  );
}
