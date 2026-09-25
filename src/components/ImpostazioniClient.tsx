"use client";

import { useState } from "react";
import { eliminaDisponibilita, salvaConfig, salvaDisponibilita } from "@/actions";
import { DAYS, DAYS_S, addGiorni, ddmm, minuti, orario, p2 } from "@/lib/date";
import type { Disponibilita } from "@/lib/db";
import { componiMessaggio, destinatariSettimana } from "@/lib/messaggio";
import {
  TEMPLATE_DEFAULT,
  type Cliente,
  type Config,
  type Sessione,
} from "@/lib/types";

export default function ImpostazioniClient({
  config,
  clienti,
  sessioni,
  lunediIso,
  fasce,
}: {
  config: Config;
  clienti: Cliente[];
  sessioni: Sessione[];
  lunediIso: string;
  fasce: Disponibilita[];
}) {
  const lunedi = new Date(`${lunediIso}T00:00:00`);
  const [bozza, setBozza] = useState<Config>(config);
  const [salvato, setSalvato] = useState(false);

  const ore: number[] = [];
  for (let h = 5; h <= 23; h++) ore.push(h);

  // L'anteprima usa un cliente vero della settimana, se c'è.
  const reali = destinatariSettimana(clienti, sessioni, lunedi, bozza);
  const anteprima = reali.length
    ? reali[0].testo
    : componiMessaggio(
        "Giulia",
        [
          `• ${DAYS_S[0]} ${ddmm(lunedi)} · 18:00–19:00`,
          `• ${DAYS_S[2]} ${ddmm(addGiorni(lunedi, 2))} · 18:00–19:00`,
        ],
        lunedi,
        bozza
      );

  function campo<K extends keyof Config>(k: K, v: Config[K]) {
    setBozza((p) => ({ ...p, [k]: v }));
    setSalvato(false);
  }

  return (
    <>
      <form
        className="card addform"
        action={async (fd) => {
          await salvaConfig(fd);
          setSalvato(true);
        }}
      >
        <h2 style={{ fontSize: 16 }}>Studio</h2>
        <div className="row">
          <div className="field">
            <label htmlFor="cfgPT">Nome del trainer</label>
            <input
              id="cfgPT"
              name="nomePt"
              type="text"
              value={bozza.nomePt}
              onChange={(e) => campo("nomePt", e.target.value)}
            />
            <span className="hint">Firma i messaggi e dà il nome all&apos;agenda.</span>
          </div>
          <div className="field">
            <label htmlFor="cfgPref">Prefisso internazionale</label>
            <input
              id="cfgPref"
              name="prefisso"
              type="text"
              value={bozza.prefisso}
              onChange={(e) => campo("prefisso", e.target.value)}
            />
            <span className="hint">Usato quando il numero del cliente non ne ha uno.</span>
          </div>
        </div>

        <div className="row">
          <div className="field">
            <label htmlFor="cfgOi">Agenda dalle</label>
            <select
              id="cfgOi"
              name="oraInizio"
              value={bozza.oraInizio}
              onChange={(e) => campo("oraInizio", Number(e.target.value))}
            >
              {ore.map((h) => (
                <option key={h} value={h}>
                  {p2(h)}:00
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="cfgOf">Fino alle</label>
            <select
              id="cfgOf"
              name="oraFine"
              value={bozza.oraFine}
              onChange={(e) => campo("oraFine", Number(e.target.value))}
            >
              {ore.map((h) => (
                <option key={h} value={h}>
                  {p2(h)}:00
                </option>
              ))}
            </select>
          </div>
        </div>

        <h2 style={{ fontSize: 16, marginTop: 6 }}>Messaggio settimanale</h2>
        <div className="field">
          <label htmlFor="cfgTpl">Testo</label>
          <textarea
            id="cfgTpl"
            name="template"
            rows={9}
            value={bozza.template}
            onChange={(e) => campo("template", e.target.value)}
          />
          <span className="hint">
            Segnaposto: {"{nome}"} · {"{orari}"} · {"{settimana}"} · {"{pt}"}
          </span>
        </div>

        <div style={{ display: "flex", gap: 9, flexWrap: "wrap", alignItems: "center" }}>
          <button className="btn primary" type="submit">
            Salva impostazioni
          </button>
          <button
            className="btn"
            type="button"
            onClick={() => campo("template", TEMPLATE_DEFAULT)}
          >
            Ripristina messaggio predefinito
          </button>
          {salvato ? <span className="hint">Salvato.</span> : null}
        </div>
      </form>

      <div className="card" style={{ padding: 14, marginTop: 14 }}>
        <h2 style={{ fontSize: 16, marginBottom: 9 }}>Anteprima</h2>
        <div className="preview">{anteprima}</div>
      </div>

      <Disponibilita fasce={fasce} />
    </>
  );
}

/* ---------------- fasce aperte alle prenotazioni ---------------- */

function Disponibilita({ fasce }: { fasce: Disponibilita[] }) {
  const [copiato, setCopiato] = useState(false);
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/prenota`;

  const ore: string[] = [];
  for (let m = 6 * 60; m <= 22 * 60; m += 30) ore.push(orario(m));

  return (
    <div className="card addform" style={{ marginTop: 14 }}>
      <h2 style={{ fontSize: 16 }}>Prenotazioni dal link pubblico</h2>
      <p className="hint" style={{ marginTop: -4 }}>
        Chi apre questo link vede solo le fasce qui sotto e quanti posti restano. Nomi,
        numeri e allenamenti dei tuoi clienti non compaiono mai. Le richieste arrivano in
        Richieste e decidi tu.
      </p>

      <div className="field">
        <label htmlFor="linkPubblico">Link da dare alle persone</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input id="linkPubblico" type="text" readOnly value={link} style={{ flex: "1 1 200px" }} />
          <button
            className="btn"
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopiato(true);
                setTimeout(() => setCopiato(false), 2200);
              } catch {
                setCopiato(false);
              }
            }}
          >
            {copiato ? "Copiato" : "Copia link"}
          </button>
        </div>
      </div>

      <form action={salvaDisponibilita} style={{ display: "flex", flexDirection: "column", gap: 11 }}>
        <div className="row">
          <div className="field">
            <label htmlFor="dGiorno">Giorno</label>
            <select id="dGiorno" name="giorno" defaultValue={0}>
              {DAYS.map((n, i) => (
                <option key={i} value={i}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dOra">Ora</label>
            <select id="dOra" name="ora" defaultValue="18:00">
              {ore.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dDurata">Durata</label>
            <select id="dDurata" name="durata" defaultValue={60}>
              {[30, 45, 60, 75, 90, 120].map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dPosti">Posti</label>
            <input id="dPosti" name="posti" type="number" min={1} max={40} defaultValue={1} />
          </div>
        </div>
        <div>
          <button className="btn primary" type="submit">
            Apri questa fascia
          </button>
        </div>
      </form>

      {fasce.length ? (
        <div className="sendlist">
          {fasce.map((f) => (
            <div key={f.id} className="sendrow">
              <div className="si">
                <div className="n">{DAYS[f.giorno]}</div>
                <div className="m">
                  {f.ora}–{orario(minuti(f.ora) + f.durata)} · {f.durata} min ·{" "}
                  {f.posti === 1 ? "1 posto" : `${f.posti} posti`}
                </div>
              </div>
              <form action={eliminaDisponibilita}>
                <input type="hidden" name="id" value={f.id} />
                <button className="btn sm danger" type="submit">
                  Chiudi
                </button>
              </form>
            </div>
          ))}
        </div>
      ) : (
        <p className="hint">
          Nessuna fascia aperta: per ora il link pubblico non mostra niente da prenotare.
        </p>
      )}
    </div>
  );
}
