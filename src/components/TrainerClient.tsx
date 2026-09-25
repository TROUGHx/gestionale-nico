"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import Modal from "./Modal";
import { aggiornaTrainer, creaTrainer } from "@/actions";
import type { Trainer } from "@/lib/db";

type Riepilogo = Record<string, { clienti: number; sedute: number }>;

export default function TrainerClient({
  trainers,
  riepilogo,
  ioSono,
}: {
  trainers: Trainer[];
  riepilogo: Riepilogo;
  /** L'id di chi sta guardando: la sua riga si segnala e non si disattiva. */
  ioSono: string;
}) {
  const [nuovo, setNuovo] = useState(false);
  const [modifica, setModifica] = useState<Trainer | null>(null);

  return (
    <>
      <p className="hint" style={{ margin: "0 0 10px" }}>
        <Link href="/impostazioni">← Impostazioni</Link>
      </p>

      <div className="barra-clienti">
        <h2>Trainer</h2>
        <button className="btn primary" type="button" onClick={() => setNuovo(true)}>
          Nuovo trainer
        </button>
      </div>

      <p className="hint" style={{ margin: "0 0 14px" }}>
        Ogni trainer ha i suoi clienti, la sua agenda, i suoi conti e il suo link
        pubblico: nessuno vede i dati di un altro.
      </p>

      <div className="clientgrid">
        {trainers.map((t) => {
          const r = riepilogo[t.id] ?? { clienti: 0, sedute: 0 };
          return (
            <div key={t.id} className="card clientcard">
              <div className="cn">
                {t.nome}
                {t.id === ioSono ? " · tu" : ""}
              </div>
              <div className="ct mono">{t.email}</div>
              <div className="presenze">
                <strong>{r.clienti}</strong>
                <span>client{r.clienti === 1 ? "e" : "i"}</span>
                <strong>{r.sedute}</strong>
                <span>allenament{r.sedute === 1 ? "o" : "i"}</span>
              </div>
              <div className="cnote">
                Link pubblico: <span className="mono">/prenota/{t.slug}</span>
                {t.amministratore ? " · amministratore" : ""}
                {!t.attivo ? " · accesso disattivato" : ""}
              </div>
              <div className="cbar">
                <button className="btn sm" type="button" onClick={() => setModifica(t)}>
                  Modifica
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {nuovo ? <FinestraNuovo onClose={() => setNuovo(false)} /> : null}
      {modifica ? (
        <FinestraModifica
          trainer={modifica}
          seStesso={modifica.id === ioSono}
          onClose={() => setModifica(null)}
        />
      ) : null}
    </>
  );
}

function FinestraNuovo({ onClose }: { onClose: () => void }) {
  const [errore, azione, inCorso] = useActionState(
    async (stato: string | null, form: FormData) => {
      const esito = await creaTrainer(stato, form);
      if (esito === "ok") onClose();
      return esito === "ok" ? null : esito;
    },
    null
  );

  return (
    <Modal titolo="Nuovo trainer" onClose={onClose}>
      <form id="formTrainer" action={azione} className="addform" style={{ padding: 0, margin: 0, background: "none", border: 0 }}>
        <div className="field">
          <label htmlFor="tNome">Nome</label>
          <input id="tNome" name="nome" type="text" required autoFocus />
          <span className="hint">
            Da qui nasce anche il link pubblico, per esempio /prenota/giulia.
          </span>
        </div>
        <div className="field">
          <label htmlFor="tEmail">Email</label>
          <input id="tEmail" name="email" type="email" required autoComplete="off" />
          <span className="hint">Con questa entra nel gestionale.</span>
        </div>
        <div className="field">
          <label htmlFor="tPass">Password</label>
          <input
            id="tPass"
            name="password"
            type="text"
            required
            minLength={8}
            autoComplete="off"
          />
          <span className="hint">
            Almeno 8 caratteri. Gliela comunichi tu: non viene mandata da nessuna parte.
          </span>
        </div>
        <label className="riga-scelta">
          <input type="checkbox" name="amministratore" />
          <span>Può creare e modificare gli altri trainer</span>
        </label>

        {errore ? <div className="err">{errore}</div> : null}

        <button className="btn primary" type="submit" disabled={inCorso}>
          {inCorso ? "Creo…" : "Crea trainer"}
        </button>
      </form>
    </Modal>
  );
}

function FinestraModifica({
  trainer,
  seStesso,
  onClose,
}: {
  trainer: Trainer;
  seStesso: boolean;
  onClose: () => void;
}) {
  const [errore, azione, inCorso] = useActionState(
    async (stato: string | null, form: FormData) => {
      const esito = await aggiornaTrainer(stato, form);
      if (esito === "ok") onClose();
      return esito === "ok" ? null : esito;
    },
    null
  );

  return (
    <Modal titolo={trainer.nome} onClose={onClose}>
      <form
        action={azione}
        className="addform"
        style={{ padding: 0, margin: 0, background: "none", border: 0 }}
      >
        <input type="hidden" name="id" value={trainer.id} />

        <div className="field">
          <label htmlFor="mNome">Nome</label>
          <input id="mNome" name="nome" type="text" defaultValue={trainer.nome} required />
        </div>
        <div className="field">
          <label htmlFor="mEmail">Email</label>
          <input
            id="mEmail"
            name="email"
            type="email"
            defaultValue={trainer.email}
            required
            autoComplete="off"
          />
        </div>
        <div className="field">
          <label htmlFor="mPass">Nuova password</label>
          <input id="mPass" name="password" type="text" minLength={8} autoComplete="off" />
          <span className="hint">
            Lascia vuoto per non cambiarla. È così che si rimette in piedi chi l&apos;ha
            dimenticata.
          </span>
        </div>

        {seStesso ? (
          <>
            <input type="hidden" name="attivo" value="on" />
            <input type="hidden" name="amministratore" value="on" />
          </>
        ) : (
          <>
            <label className="riga-scelta">
              <input type="checkbox" name="attivo" defaultChecked={trainer.attivo} />
              <span>Può entrare nel gestionale</span>
            </label>
            <label className="riga-scelta">
              <input
                type="checkbox"
                name="amministratore"
                defaultChecked={trainer.amministratore}
              />
              <span>Può creare e modificare gli altri trainer</span>
            </label>
          </>
        )}
        {seStesso ? (
          <p className="hint" style={{ margin: 0 }}>
            Sei tu: non puoi disattivarti né toglierti i diritti, altrimenti resteresti
            fuori dal tuo gestionale.
          </p>
        ) : null}

        <div className="field">
          <label>Link pubblico</label>
          <div className="hint">/prenota/{trainer.slug}</div>
        </div>

        {errore ? <div className="err">{errore}</div> : null}

        <button className="btn primary" type="submit" disabled={inCorso}>
          {inCorso ? "Salvo…" : "Salva"}
        </button>
      </form>
    </Modal>
  );
}
