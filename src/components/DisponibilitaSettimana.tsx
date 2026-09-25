"use client";

import { useState } from "react";
import Modal from "./Modal";
import {
  apriFasce,
  apriSoloQui,
  chiudiSoloQui,
  eliminaDisponibilita,
  riapriSoloQui,
  salvaAutoConferma,
  svuotaGiorno,
} from "@/actions";
import { DAYS, DAYS_S, addGiorni, chiaveSettimana, ddmm, lunediDaChiave, lunediDi, minuti, orario } from "@/lib/date";
import type { Disponibilita, Eccezione, Iscritto } from "@/lib/db";
import { fasceDellaSettimana } from "@/lib/fasce";

/** Una fascia come appare nella griglia: quelle aperte solo in una settimana
 *  portano il segno `straordinaria`. */
type FasciaMostrata = Disponibilita & { straordinaria?: boolean };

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
  eccezioni,
  slug,
  dentroFinestra = false,
}: {
  fasce: Disponibilita[];
  autoConferma: boolean;
  iscritti: Record<string, Iscritto[]>;
  eccezioni: Eccezione[];
  /** Il pezzo di indirizzo del trainer: il link pubblico e' solo suo. */
  slug: string;
  /** Dentro una finestra il riquadro esterno e il titolo sono gia' li'. */
  dentroFinestra?: boolean;
}) {
  const [giorni, setGiorni] = useState<number[]>([0]);
  const [esito, setEsito] = useState<string | null>(null);
  const [copiato, setCopiato] = useState(false);
  const [daChiudere, setDaChiudere] = useState<DaChiudere | null>(null);

  // "" = la settimana tipo, quella ricorrente. Altrimenti la chiave di una
  // settimana precisa, dove si lavora solo sugli scostamenti.
  const [settimana, setSettimana] = useState("");
  const tipo = settimana === "";

  const lunediBase = lunediDi(new Date());
  const settimaneVicine = [0, 1, 2, 3].map((i) => {
    const l = addGiorni(lunediBase, i * 7);
    return { chiave: chiaveSettimana(l), lunedi: l, indice: i };
  });
  const lunediScelto = tipo ? null : (lunediDaChiave(settimana) ?? lunediBase);

  // Quello che si sta guardando: la settimana tipo, o quella con gli scostamenti.
  const visibili: FasciaMostrata[] = tipo
    ? fasce
    : fasceDellaSettimana(fasce, eccezioni, settimana);
  const chiuseQui = tipo
    ? []
    : eccezioni.filter((e) => e.settimana === settimana && e.tipo === "chiusa");

  const prenotatiSu = (f: FasciaMostrata) => iscritti[`${f.giorno}|${f.ora}`] ?? [];
  const prenotatiNelGiorno = (g: number) =>
    fasce.filter((f) => f.giorno === g).flatMap(prenotatiSu);

  const link =
    typeof window === "undefined" ? "" : `${window.location.origin}/prenota/${slug}`;
  const ore = oreDelGiorno();

  const perGiorno: FasciaMostrata[][] = DAYS.map((_, g) =>
    visibili.filter((f) => f.giorno === g).sort((a, b) => minuti(a.ora) - minuti(b.ora))
  );
  const postiTotali = visibili.reduce((n, f) => n + f.posti, 0);

  function alterna(g: number) {
    setGiorni((p) => (p.includes(g) ? p.filter((x) => x !== g) : [...p, g].sort()));
    setEsito(null);
  }

  return (
    <div className={dentroFinestra ? "" : "card"} style={dentroFinestra ? undefined : { padding: 14, marginTop: 14 }}>
      {dentroFinestra ? null : <h2 style={{ fontSize: 16 }}>Prenotazioni dal link pubblico</h2>}
      <p className="hint" style={{ marginTop: dentroFinestra ? 0 : 5 }}>
        Chi apre il link si registra, poi vede queste fasce, quanti posti restano e chi si
        è già prenotato in ciascuna, come nome e iniziale del cognome («Marco R.»).
        Restano fuori telefoni, email, note e gli allenamenti in fasce diverse da quella
        che sta guardando.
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
          <strong>Accetta le prenotazioni in automatico</strong>
          <span className={`stato ${autoConferma ? "acceso" : ""}`}>
            {autoConferma
              ? "Acceso: chi prenota entra dritto in agenda, senza passare da te."
              : "Spento: ogni richiesta arriva in Richieste e la accetti tu."}
          </span>
          <span className="hint">
            {autoConferma
              ? "Più comodo, ma non puoi filtrare chi entra."
              : "Finché non rispondi, il posto resta impegnato e non lo vede nessun altro."}
          </span>
        </div>
      </form>

      {/* ---- quale settimana si sta modificando ---- */}
      <div className="scelta-settimana">
        <span className="sezione" style={{ margin: 0 }}>
          Stai modificando
        </span>
        <div className="chips">
          <button
            type="button"
            className="chip"
            aria-pressed={tipo}
            onClick={() => {
              setSettimana("");
              setEsito(null);
            }}
          >
            Settimana tipo
          </button>
          {settimaneVicine.map((s) => (
            <button
              key={s.chiave}
              type="button"
              className="chip"
              aria-pressed={settimana === s.chiave}
              onClick={() => {
                setSettimana(s.chiave);
                setEsito(null);
              }}
            >
              {s.indice === 0 ? "Questa" : `+${s.indice}`} · {ddmm(s.lunedi)}
            </button>
          ))}
        </div>
        <p className="hint" style={{ margin: 0 }}>
          {tipo ? (
            <>
              Gli orari della <strong>settimana tipo</strong> valgono{" "}
              <strong>ogni settimana</strong>, da qui in avanti. Per cambiare solo una
              settimana — ferie, un festivo, un extra — scegli quella settimana qui sopra.
            </>
          ) : (
            <>
              Stai lavorando solo sulla settimana{" "}
              <strong>
                {ddmm(lunediScelto!)}–{ddmm(addGiorni(lunediScelto!, 6))}
              </strong>
              . Quello che cambi qui non tocca le altre settimane.
            </>
          )}
        </p>
      </div>

      {/* ---- apertura di un intervallo ---- */}
      <form
        className="apri"
        action={async (fd) => {
          const r = tipo ? await apriFasce(fd) : await apriSoloQui(fd);
          setEsito(r === "ok" ? null : r);
        }}
      >
        {tipo ? null : <input type="hidden" name="settimana" value={settimana} />}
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
            {tipo ? "Apri le fasce" : "Apri solo in questa settimana"}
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
          {tipo
            ? "La tua settimana tipo"
            : `Settimana ${ddmm(lunediScelto!)}–${ddmm(addGiorni(lunediScelto!, 6))}`}
        </span>
        <span className="hint">
          {visibili.length
            ? `${visibili.length} ${visibili.length === 1 ? "fascia" : "fasce"} · ${postiTotali} ${postiTotali === 1 ? "posto" : "posti"}${tipo ? " a settimana" : ""}`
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
                {tipo ? null : (
                  <span className="dd">{ddmm(addGiorni(lunediScelto!, g))}</span>
                )}
                {sue.length && tipo ? (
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
                      <li
                        key={f.id}
                        className={[
                          persone.length ? "occupata" : "",
                          f.straordinaria ? "extra" : "",
                        ]
                          .filter(Boolean)
                          .join(" ") || undefined}
                      >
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
                        {persone.length && tipo ? (
                          <button
                            type="button"
                            aria-label={`Chiudi ${nome} alle ${f.ora}`}
                            onClick={() => setDaChiudere({ tipo: "fascia", fascia: f, persone })}
                          >
                            ✕
                          </button>
                        ) : tipo ? (
                          <form action={eliminaDisponibilita}>
                            <input type="hidden" name="id" value={f.id} />
                            <button type="submit" aria-label={`Chiudi ${nome} alle ${f.ora}`}>
                              ✕
                            </button>
                          </form>
                        ) : (
                          <form action={chiudiSoloQui}>
                            <input type="hidden" name="settimana" value={settimana} />
                            <input type="hidden" name="giorno" value={f.giorno} />
                            <input type="hidden" name="ora" value={f.ora} />
                            <button
                              type="submit"
                              aria-label={`Chiudi ${nome} alle ${f.ora} solo in questa settimana`}
                              title="Chiudi solo in questa settimana"
                            >
                              ✕
                            </button>
                          </form>
                        )}
                      </li>
                    );
                  })}
                  {chiuseQui
                    .filter((e) => e.giorno === g)
                    .map((e) => (
                      <li key={e.id} className="chiusa">
                        <span className="oraf mono">{e.ora}</span>
                        <span className="det">chiusa</span>
                        <form action={riapriSoloQui}>
                          <input type="hidden" name="settimana" value={settimana} />
                          <input type="hidden" name="giorno" value={e.giorno} />
                          <input type="hidden" name="ora" value={e.ora} />
                          <button type="submit" title="Rimetti questa fascia">
                            ↺
                          </button>
                        </form>
                      </li>
                    ))}
                </ul>
              ) : chiuseQui.some((e) => e.giorno === g) ? (
                <ul>
                  {chiuseQui
                    .filter((e) => e.giorno === g)
                    .map((e) => (
                      <li key={e.id} className="chiusa">
                        <span className="oraf mono">{e.ora}</span>
                        <span className="det">chiusa</span>
                        <form action={riapriSoloQui}>
                          <input type="hidden" name="settimana" value={settimana} />
                          <input type="hidden" name="giorno" value={e.giorno} />
                          <input type="hidden" name="ora" value={e.ora} />
                          <button type="submit" title="Rimetti questa fascia">
                            ↺
                          </button>
                        </form>
                      </li>
                    ))}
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
