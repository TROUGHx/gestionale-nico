"use client";

import { useState } from "react";
import Modal from "./Modal";
import { apriFasce, eliminaDisponibilita, salvaAutoConferma, svuotaGiorno } from "@/actions";
import { DAYS, DAYS_S, minuti, orario } from "@/lib/date";
import type { Disponibilita, Iscritto } from "@/lib/db";

/** Cosa si sta per chiudere, quando c'e' gente prenotata da avvisare. */
type DaChiudere =
  | { tipo: "fascia"; fascia: Disponibilita; persone: Iscritto[] }
  | { tipo: "giorno"; giorno: number; persone: Iscritto[] };

function giornoMese(data: string) {
  const [, m, g] = data.split("-");
  return `${g}/${m}`;
}

const DURATE = [30, 45, 60, 75, 90, 120];

/** Mezz'ore da 06:00 a 22:00, per i due menu dell'intervallo. */
function oreDelGiorno() {
  const out: string[] = [];
  for (let m = 6 * 60; m <= 22 * 60; m += 30) out.push(orario(m));
  return out;
}

export default function DisponibilitaSettimana({
  fasce,
  autoConferma,
  iscritti,
  dentroFinestra = false,
}: {
  fasce: Disponibilita[];
  autoConferma: boolean;
  iscritti: Record<string, Iscritto[]>;
  /** Dentro una finestra il riquadro esterno e il titolo sono gia' li'. */
  dentroFinestra?: boolean;
}) {
  const [giorni, setGiorni] = useState<number[]>([0]);
  const [esito, setEsito] = useState<string | null>(null);
  const [copiato, setCopiato] = useState(false);
  const [daChiudere, setDaChiudere] = useState<DaChiudere | null>(null);

  const prenotatiSu = (f: Disponibilita) => iscritti[`${f.giorno}|${f.ora}`] ?? [];
  const prenotatiNelGiorno = (g: number) =>
    fasce.filter((f) => f.giorno === g).flatMap(prenotatiSu);

  const link = typeof window === "undefined" ? "" : `${window.location.origin}/prenota`;
  const ore = oreDelGiorno();

  const perGiorno = DAYS.map((_, g) =>
    fasce.filter((f) => f.giorno === g).sort((a, b) => minuti(a.ora) - minuti(b.ora))
  );
  const postiTotali = fasce.reduce((n, f) => n + f.posti, 0);

  function alterna(g: number) {
    setGiorni((p) => (p.includes(g) ? p.filter((x) => x !== g) : [...p, g].sort()));
    setEsito(null);
  }

  return (
    <div className={dentroFinestra ? "" : "card"} style={dentroFinestra ? undefined : { padding: 14, marginTop: 14 }}>
      {dentroFinestra ? null : <h2 style={{ fontSize: 16 }}>Prenotazioni dal link pubblico</h2>}
      <p className="hint" style={{ marginTop: dentroFinestra ? 0 : 5 }}>
        Chi apre il link si registra, poi vede solo queste fasce e quanti posti restano.
        Nomi, numeri e allenamenti dei tuoi clienti non compaiono mai.
      </p>

      {/* ---- il link ---- */}
      <div className="field" style={{ marginTop: 12 }}>
        <label htmlFor="linkPubblico">Link da dare alle persone</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            id="linkPubblico"
            type="text"
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            style={{ flex: "1 1 220px" }}
          />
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

      {/* ---- come si comportano le richieste ---- */}
      <form action={salvaAutoConferma} className="interruttore">
        <input type="hidden" name="valore" value={autoConferma ? "off" : "on"} />
        <button
          type="submit"
          role="switch"
          aria-checked={autoConferma}
          aria-label="Accetta le prenotazioni in automatico"
          className="switch"
        >
          <span className="pomello" />
        </button>
        <div className="testo">
          <strong>
            {autoConferma
              ? "Le prenotazioni entrano da sole in agenda"
              : "Le prenotazioni aspettano la tua conferma"}
          </strong>
          <span className="hint">
            {autoConferma
              ? "Chi prenota occupa subito il posto e finisce fra i tuoi clienti. Comodo, ma non puoi filtrare chi entra."
              : "Ogni richiesta arriva in Richieste e decidi tu. Finché non rispondi, il posto resta impegnato."}
          </span>
        </div>
      </form>

      {/* ---- apertura di un intervallo ---- */}
      <form
        className="apri"
        action={async (fd) => {
          const r = await apriFasce(fd);
          setEsito(r === "ok" ? null : r);
        }}
      >
        <div className="field">
          <label>Giorni da aprire</label>
          <div className="chips">
            {DAYS_S.map((d, g) => (
              <button
                key={g}
                type="button"
                className="chip"
                aria-pressed={giorni.includes(g)}
                onClick={() => alterna(g)}
              >
                {d}
              </button>
            ))}
          </div>
          {giorni.map((g) => (
            <input key={g} type="hidden" name="giorni" value={g} />
          ))}
          <span className="hint" aria-live="polite">
            {giorni.length
              ? `Stai aprendo: ${giorni.map((g) => DAYS[g]).join(", ")}`
              : "Tocca i giorni su cui vuoi aprire gli orari."}
          </span>
        </div>

        <div className="row">
          <div className="field">
            <label htmlFor="dDalle">Dalle</label>
            <select id="dDalle" name="dalle" defaultValue="09:00">
              {ore.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dAlle">Alle</label>
            <select id="dAlle" name="alle" defaultValue="12:00">
              {ore.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dDurata">Ogni</label>
            <select id="dDurata" name="durata" defaultValue={60}>
              {DURATE.map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="dPosti">Posti</label>
            <input id="dPosti" name="posti" type="number" min={1} max={40} defaultValue={5} />
          </div>
        </div>

        {esito ? <div className="err">{esito}</div> : null}

        <div style={{ display: "flex", gap: 9, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn primary" type="submit" disabled={!giorni.length}>
            Apri le fasce
          </button>
          <span className="hint">
            Riempie l&apos;intervallo con fasce una dopo l&apos;altra. Le ore già aperte
            vengono saltate.
          </span>
        </div>
      </form>

      {/* ---- la settimana ---- */}
      <div className="settimana-head">
        <span className="sezione" style={{ margin: 0 }}>
          La tua settimana
        </span>
        <span className="hint">
          {fasce.length
            ? `${fasce.length} ${fasce.length === 1 ? "fascia" : "fasce"} · ${postiTotali} ${postiTotali === 1 ? "posto" : "posti"} a settimana`
            : "nessuna fascia aperta"}
        </span>
      </div>

      <div className="settimana">
        {DAYS.map((nome, g) => {
          const sue = perGiorno[g];
          return (
            <div key={g} className={`giorno${sue.length ? "" : " vuoto"}`}>
              <header>
                <span className="dn">{DAYS_S[g]}</span>
                {sue.length ? (
                  prenotatiNelGiorno(g).length ? (
                    <button
                      className="chiudi-giorno"
                      type="button"
                      title={`Chiudi tutto il ${nome}`}
                      onClick={() =>
                        setDaChiudere({ tipo: "giorno", giorno: g, persone: prenotatiNelGiorno(g) })
                      }
                    >
                      chiudi
                    </button>
                  ) : (
                    <form action={svuotaGiorno}>
                      <input type="hidden" name="giorno" value={g} />
                      <button
                        className="chiudi-giorno"
                        type="submit"
                        title={`Chiudi tutto il ${nome}`}
                      >
                        chiudi
                      </button>
                    </form>
                  )
                ) : null}
              </header>

              {sue.length ? (
                <ul>
                  {sue.map((f) => {
                    const persone = prenotatiSu(f);
                    return (
                      <li key={f.id} className={persone.length ? "occupata" : undefined}>
                        <span className="oraf mono">{f.ora}</span>
                        <span className="det">
                          {f.durata}′ · {f.posti}
                          <span aria-hidden="true"> p</span>
                          {persone.length ? (
                            <span className="quanti" title={`${persone.length} già prenotati`}>
                              {" "}
                              · {persone.length}★
                            </span>
                          ) : null}
                        </span>
                        {persone.length ? (
                          <button
                            type="button"
                            aria-label={`Chiudi ${nome} alle ${f.ora}`}
                            onClick={() => setDaChiudere({ tipo: "fascia", fascia: f, persone })}
                          >
                            ✕
                          </button>
                        ) : (
                          <form action={eliminaDisponibilita}>
                            <input type="hidden" name="id" value={f.id} />
                            <button type="submit" aria-label={`Chiudi ${nome} alle ${f.ora}`}>
                              ✕
                            </button>
                          </form>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="niente">riposo</p>
              )}
            </div>
          );
        })}
      </div>

      {daChiudere ? (
        <ConfermaChiusura daChiudere={daChiudere} onAnnulla={() => setDaChiudere(null)} />
      ) : null}
    </div>
  );
}

/* ---------------- conferma quando c'e' gente prenotata ---------------- */

function ConfermaChiusura({
  daChiudere,
  onAnnulla,
}: {
  daChiudere: DaChiudere;
  onAnnulla: () => void;
}) {
  const persone = daChiudere.persone;
  const cosa =
    daChiudere.tipo === "fascia"
      ? `${DAYS[daChiudere.fascia.giorno]} alle ${daChiudere.fascia.ora}`
      : `tutto il ${DAYS[daChiudere.giorno]}`;

  return (
    <Modal
      titolo={daChiudere.tipo === "fascia" ? "Chiudere questa fascia?" : "Chiudere il giorno?"}
      onClose={onAnnulla}
      footer={
        <>
          <div className="sp" />
          <button className="btn" type="button" onClick={onAnnulla}>
            Annulla
          </button>
          <form
            action={daChiudere.tipo === "fascia" ? eliminaDisponibilita : svuotaGiorno}
            onSubmit={() => setTimeout(onAnnulla, 0)}
          >
            {daChiudere.tipo === "fascia" ? (
              <input type="hidden" name="id" value={daChiudere.fascia.id} />
            ) : (
              <input type="hidden" name="giorno" value={daChiudere.giorno} />
            )}
            <button className="btn danger" type="submit">
              Chiudi comunque
            </button>
          </form>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        Stai chiudendo <strong>{cosa}</strong>, ma{" "}
        <strong>
          {persone.length === 1 ? "c'è una persona" : `ci sono ${persone.length} persone`}
        </strong>{" "}
        con un allenamento già preso.
      </p>

      <div className="sendlist">
        {persone.map((p, i) => (
          <div key={`${p.nome}-${p.data}-${i}`} className="sendrow">
            <div className="si">
              <div className="n">
                <span>{p.nome}</span>
                <span className={`tick ${p.stato === "in agenda" ? "neutro" : "attesa"}`}>
                  {p.stato}
                </span>
              </div>
              <div className="m">{giornoMese(p.data)}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="banner" style={{ margin: 0 }}>
        Chiudere la fascia <strong>non disdice</strong> questi allenamenti: restano in
        agenda e vanno spostati o eliminati da lì. Quello che cambia è che nessuno potrà
        più prenotarsi a quell&apos;ora dal link pubblico.
      </div>
    </Modal>
  );
}
