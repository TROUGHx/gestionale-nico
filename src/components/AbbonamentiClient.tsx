"use client";

import { useActionState, useState } from "react";
import Modal from "./Modal";
import {
  confermaAbbonamento,
  disdiciAbbonamento,
  eliminaAbbonamento,
  salvaAbbonamento,
} from "@/actions";
import type { Abbonamento } from "@/lib/db";

/** Dopo quanti giorni senza conferma un abbonamento torna da ricontrollare. */
const GIORNI_CONTROLLO = 30;

const euro = (cent: number) =>
  (cent / 100).toLocaleString("it-IT", { style: "currency", currency: "EUR" });

/** Quanto pesa al mese: gli annuali si spalmano su dodici mesi. */
const alMese = (a: Abbonamento) => (a.periodo === "anno" ? a.costo / 12 : a.costo);

function giorniFra(da: string, a: string) {
  return Math.round((Date.parse(a) - Date.parse(da)) / 86_400_000);
}

/**
 * Il prossimo rinnovo a partire da un giorno qualsiasi: basta scriverne uno
 * una volta, anche vecchio, e si va avanti di un mese o di un anno finche'
 * non si arriva a oggi.
 */
function prossimoRinnovo(a: Abbonamento, oggi: string): string | null {
  if (!a.rinnovo) return null;
  const [y, m, g] = a.rinnovo.split("-").map(Number);
  for (let i = 0; i < 1200; i++) {
    const passi = a.periodo === "anno" ? { y: i, m: 0 } : { y: 0, m: i };
    // Il 31 in un mese corto si ferma all'ultimo giorno del mese.
    const ultimo = new Date(Date.UTC(y + passi.y, m - 1 + passi.m + 1, 0)).getUTCDate();
    const d = new Date(Date.UTC(y + passi.y, m - 1 + passi.m, Math.min(g, ultimo)));
    const s = d.toISOString().slice(0, 10);
    if (s >= oggi) return s;
  }
  return null;
}

function dataBreve(s: string) {
  const [a, m, g] = s.split("-");
  return `${g}/${m}/${a}`;
}

function traQuanto(giorni: number) {
  if (giorni === 0) return "oggi";
  if (giorni === 1) return "domani";
  return `fra ${giorni} giorni`;
}

export default function AbbonamentiClient({
  abbonamenti,
  oggi,
}: {
  abbonamenti: Abbonamento[];
  oggi: string;
}) {
  const [modifica, setModifica] = useState<Abbonamento | "nuovo" | null>(null);

  const attivi = abbonamenti.filter((a) => !a.disdetto);
  const tolti = abbonamenti.filter((a) => a.disdetto);
  const daControllare = (a: Abbonamento) =>
    giorniFra(a.controllato, oggi) >= GIORNI_CONTROLLO;

  // Prima quelli da ricontrollare, poi i piu' cari: sono quelli su cui
  // conviene ragionare.
  const ordinati = [...attivi].sort(
    (a, b) =>
      Number(daControllare(b)) - Number(daControllare(a)) || alMese(b) - alMese(a)
  );

  const mese = attivi.reduce((t, a) => t + alMese(a), 0);
  const risparmio = tolti.reduce((t, a) => t + alMese(a), 0);
  const quantiDaControllare = attivi.filter(daControllare).length;

  return (
    <>
      <div className="barra-clienti">
        <h2>Abbonamenti</h2>
        <button className="btn primary" type="button" onClick={() => setModifica("nuovo")}>
          Aggiungi app
        </button>
      </div>

      {abbonamenti.length ? (
        <div className="card abb-totali">
          <div>
            <span className="sezione">Al mese</span>
            <strong className="mono">{euro(Math.round(mese))}</strong>
          </div>
          <div>
            <span className="sezione">All&apos;anno</span>
            <strong className="mono">{euro(Math.round(mese * 12))}</strong>
          </div>
          <div>
            <span className="sezione">Attivi</span>
            <strong className="mono">{attivi.length}</strong>
          </div>
          {risparmio > 0 ? (
            <div>
              <span className="sezione">Risparmi togliendo</span>
              <strong className="mono risparmio">{euro(Math.round(risparmio))}/mese</strong>
            </div>
          ) : null}
        </div>
      ) : null}

      {quantiDaControllare ? (
        <p className="hint" style={{ margin: "0 0 14px" }}>
          {quantiDaControllare === 1
            ? "1 abbonamento non lo controlli"
            : `${quantiDaControllare} abbonamenti non li controlli`}{" "}
          da più di {GIORNI_CONTROLLO} giorni: chiediti se ti servono ancora. Premendo{" "}
          <strong>Mi serve</strong> il promemoria torna fra un mese.
        </p>
      ) : null}

      {!attivi.length ? (
        <div className="card empty">
          <h3>Nessun abbonamento</h3>
          <p>
            Segna qui le app e i servizi che paghi, con il costo e quando si rinnovano.
            Ogni mese ti viene chiesto se ti servono ancora, così togli quelli che non usi
            prima che si rinnovino.
          </p>
        </div>
      ) : (
        <div className="clientgrid">
          {ordinati.map((a) => {
            const rinnovo = prossimoRinnovo(a, oggi);
            const fra = rinnovo ? giorniFra(oggi, rinnovo) : null;
            const vecchio = daControllare(a);
            return (
              <div key={a.id} className="card clientcard">
                <div className="cn">
                  {a.link ? (
                    <a href={a.link} target="_blank" rel="noopener noreferrer">
                      {a.nome}
                    </a>
                  ) : (
                    a.nome
                  )}
                </div>
                <div className="presenze">
                  <strong>{euro(a.costo)}</strong>
                  <span>al{a.periodo === "anno" ? "l'anno" : " mese"}</span>
                  {a.periodo === "anno" ? (
                    <span className="ultima">≈ {euro(Math.round(alMese(a)))}/mese</span>
                  ) : null}
                </div>
                {rinnovo && fra !== null ? (
                  <div className="cnote">
                    Si rinnova il {dataBreve(rinnovo)}{" "}
                    {fra <= 7 ? (
                      <span className="tick warn">{traQuanto(fra)}</span>
                    ) : (
                      <span>· {traQuanto(fra)}</span>
                    )}
                  </div>
                ) : null}
                {a.nota ? <div className="cnote">{a.nota}</div> : null}
                <div className="cnote">
                  {vecchio ? (
                    <span className="tick warn">da ricontrollare</span>
                  ) : (
                    <>Controllato il {dataBreve(a.controllato)}</>
                  )}
                </div>
                <div className="cbar">
                  <form action={confermaAbbonamento}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className="btn sm" type="submit">
                      Mi serve
                    </button>
                  </form>
                  <form action={disdiciAbbonamento}>
                    <input type="hidden" name="id" value={a.id} />
                    <button className="btn sm danger" type="submit">
                      L&apos;ho tolto
                    </button>
                  </form>
                  <button
                    className="btn sm ghost"
                    type="button"
                    style={{ marginLeft: "auto" }}
                    onClick={() => setModifica(a)}
                  >
                    Modifica
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tolti.length ? (
        <>
          <div className="sezione" style={{ marginTop: 22, marginBottom: 8 }}>
            Tolti ({tolti.length})
          </div>
          <div className="sendlist">
            {tolti.map((a) => (
              <div key={a.id} className="sendrow">
                <div className="si">
                  <div className="n">
                    <span>{a.nome}</span>
                  </div>
                  <div className="m">
                    {euro(a.costo)} al{a.periodo === "anno" ? "l'anno" : " mese"} · tolto il{" "}
                    {dataBreve(a.disdetto!)}
                  </div>
                </div>
                <form action={disdiciAbbonamento}>
                  <input type="hidden" name="id" value={a.id} />
                  <input type="hidden" name="riattiva" value="1" />
                  <button className="btn sm" type="submit">
                    Riattiva
                  </button>
                </form>
                <form
                  action={eliminaAbbonamento}
                  onSubmit={(e) => {
                    if (!window.confirm(`Cancellare ${a.nome} dall'elenco?`)) e.preventDefault();
                  }}
                >
                  <input type="hidden" name="id" value={a.id} />
                  <button className="btn sm ghost" type="submit">
                    Cancella
                  </button>
                </form>
              </div>
            ))}
          </div>
        </>
      ) : null}

      {modifica ? (
        <Finestra
          abbonamento={modifica === "nuovo" ? null : modifica}
          onClose={() => setModifica(null)}
        />
      ) : null}
    </>
  );
}

function Finestra({
  abbonamento: a,
  onClose,
}: {
  abbonamento: Abbonamento | null;
  onClose: () => void;
}) {
  const [errore, azione, inCorso] = useActionState(
    async (stato: string | null, form: FormData) => {
      const esito = await salvaAbbonamento(stato, form);
      if (esito === "ok") onClose();
      return esito === "ok" ? null : esito;
    },
    null
  );

  return (
    <Modal titolo={a ? a.nome : "Nuovo abbonamento"} onClose={onClose}>
      <form
        action={azione}
        className="addform"
        style={{ padding: 0, margin: 0, background: "none", border: 0 }}
      >
        {a ? <input type="hidden" name="id" value={a.id} /> : null}

        <div className="field">
          <label htmlFor="abNome">App o servizio</label>
          <input
            id="abNome"
            name="nome"
            type="text"
            defaultValue={a?.nome}
            placeholder="Higgsfield, Trentrack…"
            required
            autoFocus={!a}
          />
        </div>
        <div className="row">
          <div className="field">
            <label htmlFor="abCosto">Costo (€)</label>
            <input
              id="abCosto"
              name="costo"
              type="text"
              inputMode="decimal"
              defaultValue={a ? (a.costo / 100).toFixed(2).replace(".", ",") : ""}
              placeholder="12,99"
            />
          </div>
          <div className="field">
            <label htmlFor="abPeriodo">Ogni</label>
            <select id="abPeriodo" name="periodo" defaultValue={a?.periodo ?? "mese"}>
              <option value="mese">mese</option>
              <option value="anno">anno</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="abRinnovo">Giorno del rinnovo</label>
          <input id="abRinnovo" name="rinnovo" type="date" defaultValue={a?.rinnovo ?? ""} />
          <span className="hint">
            Anche uno passato va bene, per esempio il giorno in cui ti sei iscritto: il
            prossimo lo calcola da solo.
          </span>
        </div>
        <div className="field">
          <label htmlFor="abLink">Link per gestirlo</label>
          <input
            id="abLink"
            name="link"
            type="text"
            inputMode="url"
            defaultValue={a?.link}
            placeholder="higgsfield.ai/account"
          />
          <span className="hint">La pagina da cui si disdice: così la trovi subito.</span>
        </div>
        <div className="field">
          <label htmlFor="abNota">Note</label>
          <input id="abNota" name="nota" type="text" defaultValue={a?.nota} />
        </div>

        {errore ? <div className="err">{errore}</div> : null}

        <button className="btn primary" type="submit" disabled={inCorso}>
          {inCorso ? "Salvo…" : "Salva"}
        </button>
      </form>
    </Modal>
  );
}
