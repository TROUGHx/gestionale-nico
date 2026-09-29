"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Modal from "./Modal";
import InvioModal from "./InvioModal";
import DisponibilitaSettimana from "./DisponibilitaSettimana";
import { improntaOrari } from "@/lib/messaggio";
import { caricaEsempio, confermaSessione, eliminaSessione, salvaSessione } from "@/actions";
import type { Disponibilita, Eccezione, Invio, Iscritto, Utente } from "@/lib/db";
import {
  DAYS,
  DAYS_S,
  addGiorni,
  chiaveSettimana,
  ddmm,
  iso,
  minuti,
  orario,
  settimanaISO,
} from "@/lib/date";
import {
  DURATE,
  type Cliente,
  type Config,
  type Sessione,
  nomeBreve,
  nomeCompleto,
} from "@/lib/types";

const PXMIN = 1.25; // pixel per minuto

/**
 * Lezione presa dal link che non ha ancora abbastanza iscritti. Il minimo e'
 * scritto sulla lezione, non letto dalle impostazioni: quelle possono
 * cambiare, la lezione resta alle condizioni con cui e' nata.
 */
function daConfermare(s: { minimo?: number; clienti?: string[] }) {
  const minimo = s.minimo ?? 0;
  return minimo > 0 && (s.clienti?.length ?? 0) < minimo;
}

/** Oltre questo numero di nomi l'elenco si apre solo cercando. */
const SOGLIA_ELENCO = 8;
/** Quanti risultati mostrare al massimo in una volta. */
const MAX_RISULTATI = 10;

type Bozza = { id?: string; giorno: number; ora: string } & Partial<Sessione>;

export default function AgendaClient({
  lunediIso,
  settimana,
  clienti,
  sessioni,
  config,
  invii,
  fasce,
  iscritti,
  senzaScheda,
  eccezioni,
}: {
  lunediIso: string;
  settimana: string;
  clienti: Cliente[];
  sessioni: Sessione[];
  config: Config;
  invii: Record<string, Invio>;
  fasce: Disponibilita[];
  iscritti: Record<string, Iscritto[]>;
  /** Registrati dal link che non hanno ancora una scheda in rubrica. */
  senzaScheda: Utente[];
  eccezioni: Eccezione[];
}) {
  const lunedi = useMemo(() => new Date(`${lunediIso}T00:00:00`), [lunediIso]);
  const [bozza, setBozza] = useState<Bozza | null>(null);
  const [invio, setInvio] = useState(false);
  const [orari, setOrari] = useState(false);
  const [hover, setHover] = useState<{ g: number; m: number } | null>(null);

  const s = settimanaISO(lunedi);
  const oggi = iso(new Date());
  const inizio = config.oraInizio * 60;
  const fine = config.oraFine * 60;
  const altezza = (fine - inizio) * PXMIN;
  const presenze = sessioni.reduce((n, x) => n + x.clienti.length, 0);

  // Quante persone della settimana non hanno ancora ricevuto i loro orari.
  const daAvvisare = useMemo(() => {
    const perCliente = new Map<string, Sessione[]>();
    for (const sess of sessioni) {
      for (const cid of sess.clienti) {
        perCliente.set(cid, [...(perCliente.get(cid) ?? []), sess]);
      }
    }
    let n = 0;
    for (const c of clienti) {
      const sue = perCliente.get(c.id);
      if (!sue?.length) continue;
      const righe = sue
        .sort((a, b) => a.giorno - b.giorno || minuti(a.ora) - minuti(b.ora))
        .map((x) => {
          const fine = orario(minuti(x.ora) + x.durata);
          return `• ${DAYS_S[x.giorno]} ${ddmm(addGiorni(lunedi, x.giorno))} · ${x.ora}–${fine}${x.note ? ` (${x.note})` : ""}`;
        });
      if (invii[c.id]?.impronta !== improntaOrari(righe)) n++;
    }
    return n;
  }, [clienti, sessioni, invii, lunedi]);

  const prec = chiaveSettimana(addGiorni(lunedi, -7));
  const succ = chiaveSettimana(addGiorni(lunedi, 7));

  function etichetta(sess: Sessione) {
    if (!sess.clienti.length) return "Slot libero";
    const nomi = sess.clienti.map((id) => {
      const c = clienti.find((x) => x.id === id);
      return c ? nomeBreve(c) : "—";
    });
    return nomi.length <= 2 ? nomi.join(", ") : `${nomi[0]} +${nomi.length - 1}`;
  }

  function snap(y: number) {
    const m = inizio + Math.round(y / PXMIN / 15) * 15;
    return Math.max(inizio, Math.min(fine - 15, m));
  }

  function delGiorno(g: number) {
    return sessioni
      .filter((x) => x.giorno === g)
      .sort((a, b) => minuti(a.ora) - minuti(b.ora));
  }

  /** Affianca in corsie le sedute che si sovrappongono. */
  function corsie(lista: Sessione[]) {
    const finiCorsia: number[] = [];
    const items = lista.map((sess) => {
      const i0 = minuti(sess.ora);
      const i1 = i0 + sess.durata;
      let lane = 0;
      while (finiCorsia[lane] != null && finiCorsia[lane] > i0) lane++;
      finiCorsia[lane] = i1;
      return { sess, lane };
    });
    return { items, lanes: Math.max(1, finiCorsia.length) };
  }

  const sfondo =
    `repeating-linear-gradient(to bottom,var(--line) 0px,var(--line) 1px,transparent 1px,transparent ${60 * PXMIN}px),` +
    `repeating-linear-gradient(to bottom,color-mix(in srgb,var(--line) 55%,transparent) 0px,color-mix(in srgb,var(--line) 55%,transparent) 1px,transparent 1px,transparent ${30 * PXMIN}px)`;

  const ore: number[] = [];
  for (let h = inizio; h <= fine; h += 60) ore.push(h);

  return (
    <>
      <div className="weekbar">
        <div className="stepper">
          <Link className="icon-btn" href={`/?w=${prec}`} aria-label="Settimana precedente" scroll={false}>
            ‹
          </Link>
          <Link className="icon-btn" href={`/?w=${succ}`} aria-label="Settimana successiva" scroll={false}>
            ›
          </Link>
        </div>
        <div className="weeklabel">
          <span className="wk">Settimana {s.num}</span>
          <span className="wr">
            {ddmm(lunedi)} – {ddmm(addGiorni(lunedi, 6))} {addGiorni(lunedi, 6).getFullYear()}
          </span>
        </div>
        <Link className="btn sm ghost" href="/" scroll={false}>
          Oggi
        </Link>
        <div className="spacer" />
        <span className="pill">
          {presenze} {presenze === 1 ? "presenza" : "presenze"}
        </span>
        <button className="btn" type="button" onClick={() => setOrari(true)}>
          Gestisci orari
          {fasce.length ? <span className="conta scuro">{fasce.length}</span> : null}
        </button>
        <button className="btn wa" type="button" onClick={() => setInvio(true)}>
          Invia orari su WhatsApp
          {daAvvisare > 0 ? <span className="conta">{daAvvisare}</span> : null}
          {daAvvisare === 0 && presenze > 0 ? <span className="conta ok">✓</span> : null}
        </button>
      </div>

      {clienti.length === 0 ? (
        <div className="card empty">
          <h3>Comincia dai clienti</h3>
          <p>
            Aggiungi le persone che segui: poi potrai piazzarle nelle fasce orarie della
            settimana e mandare a ciascuna i propri orari con un tasto.
          </p>
          <div className="row" style={{ justifyContent: "center", gap: 9 }}>
            <Link className="btn primary" href="/clienti" style={{ flex: "0 0 auto" }}>
              Aggiungi un cliente
            </Link>
            <form action={caricaEsempio} style={{ flex: "0 0 auto" }}>
              <input type="hidden" name="settimana" value={settimana} />
              <button className="btn" type="submit">
                Carica dati di esempio
              </button>
            </form>
          </div>
        </div>
      ) : (
        <>
          {/* --- griglia (schermo largo) --- */}
          <div className="grid-wrap">
            <div className="card gridcard">
              <div className="gridscroll">
              <div className="gridhead">
                <div className="corner" />
                {DAYS_S.map((d, i) => {
                  const data = addGiorni(lunedi, i);
                  return (
                    <div key={d} className={`dayhead${iso(data) === oggi ? " today" : ""}`}>
                      <div className="dn">{d}</div>
                      <div className="dd">{ddmm(data)}</div>
                    </div>
                  );
                })}
              </div>
              <div className="gridbody">
                <div className="rail" style={{ height: altezza }}>
                  {ore.map((h) => (
                    <span key={h} className="mono" style={{ top: (h - inizio) * PXMIN }}>
                      {orario(h)}
                    </span>
                  ))}
                </div>
                {DAYS.map((_, g) => {
                  const data = addGiorni(lunedi, g);
                  const pack = corsie(delGiorno(g));
                  return (
                    <div
                      key={g}
                      className={`daycol${iso(data) === oggi ? " today" : ""}`}
                      style={{ height: altezza, backgroundImage: sfondo }}
                      onMouseMove={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        const m = snap(e.clientY - r.top);
                        if (hover?.g !== g || hover?.m !== m) setHover({ g, m });
                      }}
                      onMouseLeave={() => setHover(null)}
                      onClick={(e) => {
                        if (e.target !== e.currentTarget) return;
                        const r = e.currentTarget.getBoundingClientRect();
                        setBozza({ giorno: g, ora: orario(snap(e.clientY - r.top)) });
                      }}
                    >
                      {hover?.g === g ? (
                        <div className="plus" style={{ top: (hover.m - inizio) * PXMIN }}>
                          + {orario(hover.m)}
                        </div>
                      ) : null}
                      {pack.items.map(({ sess, lane }) => {
                        const i0 = minuti(sess.ora);
                        const w = 100 / pack.lanes;
                        return (
                          <button
                            key={sess.id}
                            type="button"
                            className={`sess${sess.clienti.length ? "" : " libero"}${
                              daConfermare(sess) ? " daconfermare" : ""
                            }`}
                            style={{
                              top: (i0 - inizio) * PXMIN,
                              height: Math.max(24, sess.durata * PXMIN - 3),
                              left: `calc(${w * lane}% + 3px)`,
                              width: `calc(${w}% - 6px)`,
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setBozza(sess);
                            }}
                          >
                            <div className="st">
                              {sess.ora}–{orario(i0 + sess.durata)}
                            </div>
                            <div className="sn">{etichetta(sess)}</div>
                            {daConfermare(sess) ? (
                              <div className="sx manca">
                                manca{sess.minimo - sess.clienti.length === 1 ? "" : "no"}{" "}
                                {sess.minimo - sess.clienti.length} su {sess.minimo}
                              </div>
                            ) : sess.note && sess.durata >= 45 ? (
                              <div className="sx">{sess.note}</div>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              </div>
            </div>
          </div>

          {/* --- lista (telefono) --- */}
          <div className="list-wrap">
            {DAYS.map((nome, g) => {
              const data = addGiorni(lunedi, g);
              const ss = delGiorno(g);
              return (
                <div key={g} className={`card daycard${iso(data) === oggi ? " today" : ""}`}>
                  <header>
                    <span className="dn">{nome}</span>
                    <span className="dd">{ddmm(data)}</span>
                    <span className="cnt">
                      {ss.length ? `${ss.length} ${ss.length === 1 ? "sessione" : "sessioni"}` : "libero"}
                    </span>
                  </header>
                  {ss.map((sess) => (
                    <button
                      key={sess.id}
                      type="button"
                      className={`slot${daConfermare(sess) ? " daconfermare" : ""}`}
                      onClick={() => setBozza(sess)}
                    >
                      <span className="t">{sess.ora}</span>
                      <span className="b">
                        <span className="n">{etichetta(sess)}</span>
                        <span className="m">
                          {sess.durata} min{sess.note ? ` · ${sess.note}` : ""}
                        </span>
                        {daConfermare(sess) ? (
                          <span className="m manca">
                            da confermare · {sess.clienti.length} su {sess.minimo}
                          </span>
                        ) : null}
                      </span>
                    </button>
                  ))}
                  <button
                    className="dayadd"
                    type="button"
                    onClick={() => setBozza({ giorno: g, ora: "18:00" })}
                  >
                    + Aggiungi allenamento
                  </button>
                </div>
              );
            })}
          </div>

          {sessioni.length === 0 ? (
            <p className="empty" style={{ paddingTop: 20 }}>
              Settimana ancora vuota — clicca su una fascia oraria per inserire il primo
              allenamento.
            </p>
          ) : null}
        </>
      )}

      {bozza ? (
        <EditorSessione
          bozza={bozza}
          clienti={clienti}
          senzaScheda={senzaScheda}
          config={config}
          lunedi={lunedi}
          settimana={settimana}
          onClose={() => setBozza(null)}
        />
      ) : null}

      {orari ? (
        <Modal
          titolo="Orari aperti alle prenotazioni"
          largo
          onClose={() => setOrari(false)}
          footer={
            <>
              <div className="sp" />
              <button className="btn primary" type="button" onClick={() => setOrari(false)}>
                Fine
              </button>
            </>
          }
        >
          <DisponibilitaSettimana
            fasce={fasce}
            iscritti={iscritti}
            eccezioni={eccezioni}
            dentroFinestra
          />
        </Modal>
      ) : null}

      {invio ? (
        <InvioModal
          clienti={clienti}
          sessioni={sessioni}
          lunediIso={lunediIso}
          config={config}
          invii={invii}
          onClose={() => setInvio(false)}
        />
      ) : null}
    </>
  );
}

/* ---------------- editor di una seduta ---------------- */

function EditorSessione({
  bozza,
  clienti,
  senzaScheda,
  config,
  lunedi,
  settimana,
  onClose,
}: {
  bozza: Bozza;
  clienti: Cliente[];
  senzaScheda: Utente[];
  config: Config;
  lunedi: Date;
  settimana: string;
  onClose: () => void;
}) {
  const nuova = !bozza.id;
  const [scelti, setScelti] = useState<string[]>(bozza.clienti ?? []);
  const [cerca, setCerca] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [confermaElimina, setConfermaElimina] = useState(false);

  // Orari selezionabili: un quarto d'ora alla volta dentro la fascia
  // dell'agenda, più l'ora della seduta se sta fuori da quella fascia.
  const oreSelezionabili = useMemo(() => {
    const out: string[] = [];
    for (let m = config.oraInizio * 60; m < config.oraFine * 60; m += 15) out.push(orario(m));
    if (bozza.ora && !out.includes(bozza.ora)) out.push(bozza.ora);
    return out.sort((a, b) => minuti(a) - minuti(b));
  }, [config.oraInizio, config.oraFine, bozza.ora]);

  // Tutti i nomi selezionabili, clienti e registrati dal link, in una lista
  // sola: il selettore lavora su voci uniformi invece che su due elenchi.
  const voci = useMemo(() => {
    const a = clienti.map((c) => ({
      valore: c.id,
      nome: nomeCompleto(c),
      dettaglio: c.telefono || "nessun numero",
      cerca: nomeCompleto(c).toLowerCase(),
    }));
    const b = senzaScheda.map((u) => ({
      valore: `u:${u.id}`,
      nome: `${u.nome} ${u.cognome}`.trim(),
      dettaglio: u.telefono || u.email,
      cerca: `${u.nome} ${u.cognome} ${u.email}`.toLowerCase(),
    }));
    return [...a, ...b];
  }, [clienti, senzaScheda]);

  const totale = voci.length;
  const q = cerca.trim().toLowerCase();

  // Con pochi nomi si mostrano tutti; oltre, l'elenco compare solo cercando,
  // altrimenti una lista lunga diventa ingovernabile su un telefono.
  const elencoAperto = totale <= SOGLIA_ELENCO || q.length >= 2;
  const trovati = q ? voci.filter((v) => v.cerca.includes(q)) : voci;
  const risultati = trovati.slice(0, MAX_RISULTATI);
  const troppi = trovati.length > MAX_RISULTATI;

  // I selezionati restano sempre in vista, anche se la ricerca li esclude.
  const righeScelte = scelti
    .map((valore) => voci.find((v) => v.valore === valore) ?? null)
    .filter((v): v is (typeof voci)[number] => v !== null);

  return (
    <Modal
      titolo={nuova ? "Nuovo allenamento" : "Modifica allenamento"}
      onClose={onClose}
    >
      <form
        id="formSessione"
        action={async (fd) => {
          setSalvando(true);
          try {
            await salvaSessione(fd);
            onClose();
          } finally {
            setSalvando(false);
          }
        }}
        style={{ display: "flex", flexDirection: "column", gap: 13 }}
      >
        <input type="hidden" name="id" value={bozza.id ?? ""} />
        <input type="hidden" name="settimana" value={settimana} />
        {scelti.map((id) => (
          <input key={id} type="hidden" name="clienti" value={id} />
        ))}

        {daConfermare({ minimo: bozza.minimo, clienti: scelti }) ? (
          <div className="banner">
            <div style={{ flex: "1 1 200px" }}>
              <strong>Da confermare:</strong>{" "}
              {scelti.length === 1 ? "c'è 1 persona" : `ci sono ${scelti.length} persone`} su{" "}
              {bozza.minimo}. Decidi tu: falla comunque, oppure eliminala e chi si è
              prenotato torna libero.
            </div>
          </div>
        ) : null}

        <div className="row">
          <div className="field">
            <label htmlFor="sesGiorno">Giorno</label>
            <select id="sesGiorno" name="giorno" defaultValue={bozza.giorno}>
              {DAYS.map((n, i) => (
                <option key={i} value={i}>
                  {n} {ddmm(addGiorni(lunedi, i))}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="sesOra">Ora</label>
            <select id="sesOra" name="ora" defaultValue={bozza.ora}>
              {oreSelezionabili.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="sesDur">Durata</label>
            <select id="sesDur" name="durata" defaultValue={bozza.durata ?? 60}>
              {DURATE.map((d) => (
                <option key={d} value={d}>
                  {d} min
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="field">
          <div className="etichetta-conta">
            <label htmlFor="sesCerca" style={{ margin: 0 }}>
              Chi si allena
            </label>
            <span className="conta-tot">
              {scelti.length} su {totale}
            </span>
          </div>

          {righeScelte.length ? (
            <ul className="scelti">
              {righeScelte.map((r) => (
                <li key={r.valore}>
                  <span>{r.nome}</span>
                  <button
                    type="button"
                    aria-label={`Togli ${r.nome}`}
                    onClick={() => setScelti((p) => p.filter((x) => x !== r.valore))}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <input
            id="sesCerca"
            type="search"
            placeholder={elencoAperto ? "Cerca…" : `Cerca fra ${totale} nomi…`}
            value={cerca}
            onChange={(e) => setCerca(e.target.value)}
          />

          {elencoAperto ? (
            <div className="picker">
              {risultati.length === 0 ? (
                <div style={{ padding: 11, color: "var(--faint)", fontSize: 13.5 }}>
                  Nessuno trovato.
                </div>
              ) : null}

              {risultati.map((r) => (
                <label key={r.valore} htmlFor={`pk_${r.valore}`}>
                  <input
                    id={`pk_${r.valore}`}
                    type="checkbox"
                    checked={scelti.includes(r.valore)}
                    onChange={(e) =>
                      setScelti((p) =>
                        e.target.checked
                          ? [...p, r.valore]
                          : p.filter((x) => x !== r.valore)
                      )
                    }
                  />
                  <span>{r.nome}</span>
                  <span className="ph">{r.dettaglio}</span>
                </label>
              ))}

              {troppi ? (
                <div className="ancora">
                  Mostrati i primi {MAX_RISULTATI} di {trovati.length}: scrivi qualche
                  lettera in più per restringere.
                </div>
              ) : null}
            </div>
          ) : (
            <span className="hint">
              Scrivi almeno due lettere per cercare fra i {totale} nomi.
            </span>
          )}

          {scelti.some((x) => x.startsWith("u:")) ? (
            <span className="hint">
              A chi arriva dal link viene creata la scheda al salvataggio.
            </span>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="sesNote">Nota</label>
          <input
            id="sesNote"
            name="note"
            type="text"
            defaultValue={bozza.note ?? ""}
            placeholder="es. richiamo spalla, portare fascia"
          />
        </div>
      </form>

      <footer
        style={{
          display: "flex",
          gap: 9,
          alignItems: "center",
          flexWrap: "wrap",
          paddingTop: 4,
        }}
      >
        {!nuova ? (
          <button
            className="btn danger"
            type="button"
            onClick={() => setConfermaElimina(true)}
          >
            Elimina
          </button>
        ) : null}
        {!nuova && daConfermare({ minimo: bozza.minimo, clienti: scelti }) ? (
          <form
            action={async (fd) => {
              await confermaSessione(fd);
              onClose();
            }}
          >
            <input type="hidden" name="id" value={bozza.id} />
            <button className="btn" type="submit">
              Falla comunque
            </button>
          </form>
        ) : null}
        <div style={{ flex: 1 }} />
        <button className="btn" type="button" onClick={onClose}>
          Annulla
        </button>
        <button className="btn primary" type="submit" form="formSessione" disabled={salvando}>
          {salvando ? "Salvo…" : nuova ? "Aggiungi" : "Salva"}
        </button>
      </footer>

      {confermaElimina ? (
        <ConfermaEliminaSessione
          bozza={bozza}
          clienti={clienti}
          lunedi={lunedi}
          onAnnulla={() => setConfermaElimina(false)}
          onFatto={onClose}
        />
      ) : null}
    </Modal>
  );
}

/* ---------------- conferma di eliminazione ---------------- */

function ConfermaEliminaSessione({
  bozza,
  clienti,
  lunedi,
  onAnnulla,
  onFatto,
}: {
  bozza: Bozza;
  clienti: Cliente[];
  lunedi: Date;
  onAnnulla: () => void;
  onFatto: () => void;
}) {
  const iscritti = bozza.clienti ?? [];
  const nomi = iscritti
    .map((cid) => clienti.find((x) => x.id === cid))
    .map((c) => (c ? nomeCompleto(c) : "Cliente rimosso"));
  const quando = `${DAYS[bozza.giorno]} ${ddmm(addGiorni(lunedi, bozza.giorno))} alle ${bozza.ora}`;

  return (
    <Modal
      titolo="Eliminare l'allenamento?"
      onClose={onAnnulla}
      footer={
        <>
          <div className="sp" />
          <button className="btn" type="button" onClick={onAnnulla}>
            Annulla
          </button>
          <form
            action={async (fd) => {
              await eliminaSessione(fd);
              onFatto();
            }}
          >
            <input type="hidden" name="id" value={bozza.id} />
            <button className="btn danger" type="submit">
              Elimina
            </button>
          </form>
        </>
      }
    >
      <p style={{ margin: 0 }}>
        <strong>{quando}</strong>
      </p>
      {nomi.length ? (
        <p style={{ margin: 0, color: "var(--muted)" }}>
          L&apos;allenamento sparisce dall&apos;agenda per{" "}
          {nomi.length === 1 ? "" : `tutte e ${nomi.length} le persone iscritte: `}
          <strong style={{ color: "var(--ink)" }}>{nomi.join(", ")}</strong>.
        </p>
      ) : (
        <p style={{ margin: 0, color: "var(--muted)" }}>
          Non c&apos;è nessuno iscritto: elimini una fascia oraria vuota.
        </p>
      )}
      <p style={{ margin: 0, color: "var(--muted)" }}>
        Per togliere una persona sola senza cancellare l&apos;allenamento, chiudi questa
        finestra e deselezionala nell&apos;elenco &laquo;Chi si allena&raquo;.
      </p>
    </Modal>
  );
}
