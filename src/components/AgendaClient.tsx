"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Modal from "./Modal";
import InvioModal from "./InvioModal";
import DisponibilitaSettimana from "./DisponibilitaSettimana";
import { improntaOrari } from "@/lib/messaggio";
import { caricaEsempio, eliminaSessione, salvaSessione } from "@/actions";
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
  nomeCompleto,
} from "@/lib/types";

const PXMIN = 1.25; // pixel per minuto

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
      return c ? c.nome || nomeCompleto(c) : "—";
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
                            className={`sess${sess.clienti.length ? "" : " libero"}`}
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
                            {sess.note && sess.durata >= 45 ? (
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
                      className="slot"
                      onClick={() => setBozza(sess)}
                    >
                      <span className="t">{sess.ora}</span>
                      <span className="b">
                        <span className="n">{etichetta(sess)}</span>
                        <span className="m">
                          {sess.durata} min{sess.note ? ` · ${sess.note}` : ""}
                        </span>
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
            autoConferma={config.autoConferma}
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
  lunedi,
  settimana,
  onClose,
}: {
  bozza: Bozza;
  clienti: Cliente[];
  senzaScheda: Utente[];
  lunedi: Date;
  settimana: string;
  onClose: () => void;
}) {
  const nuova = !bozza.id;
  const [scelti, setScelti] = useState<string[]>(bozza.clienti ?? []);
  const [cerca, setCerca] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [confermaElimina, setConfermaElimina] = useState(false);

  const q = cerca.trim().toLowerCase();
  const filtrati = clienti.filter((c) => nomeCompleto(c).toLowerCase().includes(q));
  const registrati = senzaScheda.filter((u) =>
    `${u.nome} ${u.cognome} ${u.email}`.toLowerCase().includes(q)
  );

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
            <input id="sesOra" name="ora" type="time" step={900} defaultValue={bozza.ora} />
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
          <label htmlFor="sesCerca">Chi si allena</label>

          <input
            id="sesCerca"
            type="search"
            placeholder="Cerca cliente…"
            value={cerca}
            onChange={(e) => setCerca(e.target.value)}
          />
          <div className="picker">
            {filtrati.length === 0 && registrati.length === 0 ? (
              <div style={{ padding: 11, color: "var(--faint)", fontSize: 13.5 }}>
                Nessuno trovato.
              </div>
            ) : null}

            {filtrati.map((c) => (
              <label key={c.id} htmlFor={`pk_${c.id}`}>
                <input
                  id={`pk_${c.id}`}
                  type="checkbox"
                  checked={scelti.includes(c.id)}
                  onChange={(e) =>
                    setScelti((prev) =>
                      e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)
                    )
                  }
                />
                <span>{nomeCompleto(c)}</span>
                <span className="ph">{c.telefono || "nessun numero"}</span>
              </label>
            ))}

            {registrati.length ? (
              <div className="gruppo">
                Registrati dal link, non ancora in rubrica
              </div>
            ) : null}

            {registrati.map((u) => {
              const valore = `u:${u.id}`;
              return (
                <label key={u.id} htmlFor={`pk_${u.id}`}>
                  <input
                    id={`pk_${u.id}`}
                    type="checkbox"
                    checked={scelti.includes(valore)}
                    onChange={(e) =>
                      setScelti((prev) =>
                        e.target.checked ? [...prev, valore] : prev.filter((x) => x !== valore)
                      )
                    }
                  />
                  <span>{`${u.nome} ${u.cognome}`.trim()}</span>
                  <span className="ph">{u.telefono || u.email}</span>
                </label>
              );
            })}
          </div>
          <span className="hint">
            {scelti.length} selezionat{scelti.length === 1 ? "o" : "i"}
            {scelti.some((x) => x.startsWith("u:"))
              ? " — a chi arriva dal link viene creata la scheda al salvataggio."
              : ""}
          </span>
        </div>

        <div className="field">
          <label htmlFor="sesNote">Nota</label>
          <input
            id="sesNote"
            name="note"
            type="text"
            defaultValue={bozza.note ?? ""}
            placeholder="es. richiamo spalla, portare fascia"
            style={{ fontFamily: "var(--font-b)", fontSize: 15 }}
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
