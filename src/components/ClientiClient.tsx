"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Modal from "./Modal";
import {
  aggiornaCliente,
  caricaEsempio,
  creaCliente,
  eliminaCliente,
  eliminaPagamento,
  registraPagamento,
  segnaPagata,
  segnaTuttePagate,
} from "@/actions";
import type { Conto, Pagamento, Presenze, Utente, VoceStorico } from "@/lib/db";
import { type Cliente, inEuro, nomeCompleto } from "@/lib/types";

const CONTO_VUOTO: Conto = { dovuto: 0, pagato: 0, saldo: 0, impegnato: 0, credito: 0 };

export default function ClientiClient({
  clienti,
  sedute,
  settimana,
  utenti,
  presenze,
  conti,
  prezzoDefault,
  creditoObbligatorio,
}: {
  clienti: Cliente[];
  sedute: Record<string, number>;
  settimana: string;
  utenti: Utente[];
  presenze: Record<string, Presenze>;
  conti: Record<string, Conto>;
  prezzoDefault: number;
  /** Se acceso, dal link pubblico prenota solo chi ha credito. */
  creditoObbligatorio: boolean;
}) {
  const [inModifica, setInModifica] = useState<Cliente | null>(null);
  const [daEliminare, setDaEliminare] = useState<Cliente | null>(null);
  const [nuovo, setNuovo] = useState(false);
  const [inPagamento, setInPagamento] = useState<Cliente | null>(null);
  const [cerca, setCerca] = useState("");

  // L'account collegato a ciascuna scheda: dice chi entra online e riempie
  // l'email nella finestra di modifica.
  const contoDi = useMemo(() => {
    const m: Record<string, Utente> = {};
    for (const u of utenti) if (u.clienteId) m[u.clienteId] = u;
    return m;
  }, [utenti]);

  const q = cerca.trim().toLowerCase();
  const visibili = q
    ? clienti.filter((c) =>
        `${nomeCompleto(c)} ${c.telefono} ${contoDi[c.id]?.email ?? ""}`
          .toLowerCase()
          .includes(q)
      )
    : clienti;

  return (
    <>
      <div className="barra-clienti">
        <h2 style={{ fontSize: 16 }}>
          Clienti{clienti.length ? ` (${clienti.length})` : ""}
        </h2>
        <button className="btn primary" type="button" onClick={() => setNuovo(true)}>
          Nuovo cliente
        </button>
      </div>

      {clienti.length ? (
        <div className="field" style={{ marginBottom: 14 }}>
          <input
            id="cercaCliente"
            type="search"
            placeholder="Cerca per nome, telefono o email…"
            value={cerca}
            onChange={(e) => setCerca(e.target.value)}
            aria-label="Cerca cliente"
          />
          {q ? (
            <span className="hint">
              {visibili.length} {visibili.length === 1 ? "risultato" : "risultati"} su{" "}
              {clienti.length}
            </span>
          ) : null}
        </div>
      ) : null}

      {clienti.length === 0 ? (
        <div className="card empty">
          <h3>Nessun cliente</h3>
          <p>
            Il telefono serve per l&apos;invio su WhatsApp: senza numero il messaggio si può
            solo copiare.
          </p>
          <div className="row" style={{ justifyContent: "center", gap: 9 }}>
            <button
              className="btn primary"
              type="button"
              style={{ flex: "0 0 auto" }}
              onClick={() => setNuovo(true)}
            >
              Aggiungi il primo cliente
            </button>
            <form action={caricaEsempio} style={{ flex: "0 0 auto" }}>
              <input type="hidden" name="settimana" value={settimana} />
              <button className="btn" type="submit">
                Carica dati di esempio
              </button>
            </form>
          </div>
        </div>
      ) : visibili.length === 0 ? (
        <div className="card empty">
          <h3>Nessuno trovato</h3>
          <p>Nessun cliente corrisponde a «{cerca}».</p>
        </div>
      ) : (
        <div className="clientgrid">
          {visibili.map((c) => {
            const n = sedute[c.id] ?? 0;
            const conto = contoDi[c.id];
            return (
              <div key={c.id} className="card clientcard">
                <div className="cn">{nomeCompleto(c)}</div>
                <div className={`ct mono${c.telefono ? "" : " missing"}`}>
                  {c.telefono || "numero mancante"}
                </div>
                {conto ? <div className="ct mono conaccesso">{conto.email}</div> : null}
                {c.note ? <div className="cnote">{c.note}</div> : null}
                <Contatore p={presenze[c.id]} />
                <Saldo
                  conto={conti[c.id]}
                  tariffa={c.prezzo ?? prezzoDefault}
                  creditoObbligatorio={creditoObbligatorio}
                  onPaga={() => setInPagamento(c)}
                />
                <div className="cbar">
                  <span className="wk">
                    {n
                      ? `${n} ${n === 1 ? "seduta questa settimana" : "sedute questa settimana"}`
                      : "nessuna seduta"}
                  </span>
                  <button className="btn sm" type="button" onClick={() => setInModifica(c)}>
                    Modifica
                  </button>
                  <button
                    className="btn sm danger"
                    type="button"
                    onClick={() => setDaEliminare(c)}
                  >
                    Elimina
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {nuovo ? <NuovoCliente onChiudi={() => setNuovo(false)} prezzoDefault={prezzoDefault} /> : null}

      {inPagamento ? (
        <Pagamenti
          cliente={inPagamento}
          conto={conti[inPagamento.id]}
          onChiudi={() => setInPagamento(null)}
        />
      ) : null}

      {inModifica ? (
        <ModificaCliente
          cliente={inModifica}
          conto={contoDi[inModifica.id] ?? null}
          prezzoDefault={prezzoDefault}
          onChiudi={() => setInModifica(null)}
        />
      ) : null}

      {daEliminare ? (
        <Modal
          titolo={`Eliminare ${nomeCompleto(daEliminare)}?`}
          onClose={() => setDaEliminare(null)}
          footer={
            <>
              <div className="sp" />
              <button className="btn" type="button" onClick={() => setDaEliminare(null)}>
                Annulla
              </button>
              <form
                action={async (fd) => {
                  await eliminaCliente(fd);
                  setDaEliminare(null);
                }}
              >
                <input type="hidden" name="id" value={daEliminare.id} />
                <button className="btn danger" type="submit">
                  Elimina
                </button>
              </form>
            </>
          }
        >
          <p style={{ margin: 0, color: "var(--muted)" }}>
            Il cliente viene tolto anche da tutti gli allenamenti in cui è inserito.
            {contoDi[daEliminare.id] ? " Il suo accesso online smette di funzionare." : ""}{" "}
            L&apos;operazione non si annulla.
          </p>
        </Modal>
      ) : null}
    </>
  );
}

/* ---------------- presenze di un cliente ---------------- */

const MESI_CORTI = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

const MESI = [
  "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
  "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre",
];

function Contatore({ p }: { p?: Presenze }) {
  const meseOra = MESI[new Date().getMonth()];

  if (!p || p.totale === 0) {
    return <div className="presenze vuoto">nessuna presenza ancora</div>;
  }

  const [, m, g] = (p.ultima ?? "--").split("-");
  return (
    <div className="presenze">
      <strong>{p.totale}</strong> {p.totale === 1 ? "presenza" : "presenze"}
      {p.mese > 0 ? (
        <>
          {" · "}
          <strong>{p.mese}</strong> a {meseOra}
        </>
      ) : (
        <> · nessuna a {meseOra}</>
      )}
      {p.ultima ? <span className="ultima">ultima il {g}/{m}</span> : null}
    </div>
  );
}

/* ---------------- pagamenti di un cliente ---------------- */

function Pagamenti({
  cliente,
  conto,
  onChiudi,
}: {
  cliente: Cliente;
  conto?: Conto;
  onChiudi: () => void;
}) {
  const c = conto ?? CONTO_VUOTO;
  const [storico, setStorico] = useState<VoceStorico[] | null>(null);
  const [pagamenti, setPagamenti] = useState<Pagamento[]>([]);
  const [inBlocco, setInBlocco] = useState(false);
  const [soloDaPagare, setSoloDaPagare] = useState(true);
  const [daTogliere, setDaTogliere] = useState<Pagamento | null>(null);

  const [errore, azione, inCorso] = useActionState(
    async (stato: string | null, fd: FormData) => {
      const esito = await registraPagamento(stato, fd);
      if (esito === "ok") {
        onChiudi();
        return null;
      }
      return esito;
    },
    null
  );

  useEffect(() => {
    let vivo = true;
    fetch(`/api/conto?cliente=${encodeURIComponent(cliente.id)}`)
      .then((r) => (r.ok ? r.json() : { storico: [], pagamenti: [] }))
      .then((d) => {
        if (!vivo) return;
        setStorico(d.storico ?? []);
        setPagamenti(d.pagamenti ?? []);
      })
      .catch(() => vivo && setStorico([]));
    return () => {
      vivo = false;
    };
  }, [cliente.id]);

  const oggi = new Date();
  const p2 = (n: number) => (n < 10 ? `0${n}` : String(n));
  const dataOggi = `${oggi.getFullYear()}-${p2(oggi.getMonth() + 1)}-${p2(oggi.getDate())}`;
  const daPagare = (storico ?? []).filter((v) => !v.pagata).length;

  // Di regola interessano solo quelli da saldare: lo storico completo di chi
  // si allena da un anno sono centinaia di righe, e servono di rado.
  const mostrati = (storico ?? []).filter((v) => !soloDaPagare || !v.pagata);

  /**
   * L'elenco in finestra arriva da una fetch sua, quindi il ricalcolo del
   * server non lo tocca: la spunta va aggiornata anche qui, subito, o resta
   * indietro rispetto al saldo.
   */
  async function alterna(v: VoceStorico) {
    setStorico((prec) =>
      (prec ?? []).map((x) =>
        x.sessioneId === v.sessioneId ? { ...x, pagata: !x.pagata } : x
      )
    );
    const fd = new FormData();
    fd.set("sessione", v.sessioneId);
    fd.set("cliente", cliente.id);
    fd.set("pagata", v.pagata ? "no" : "si");
    await segnaPagata(fd);
  }

  /**
   * Come per le spunte, l'elenco in finestra e' roba sua: va tolto anche da
   * qui, o il versamento resta a video anche dopo essere sparito dal conto.
   */
  async function togli() {
    const p = daTogliere;
    if (!p) return;
    setDaTogliere(null);
    setPagamenti((prec) => prec.filter((x) => x.id !== p.id));
    const fd = new FormData();
    fd.set("id", p.id);
    await eliminaPagamento(fd);
  }

  async function tutte() {
    setStorico((prec) => (prec ?? []).map((x) => ({ ...x, pagata: true })));
    const fd = new FormData();
    fd.set("cliente", cliente.id);
    await segnaTuttePagate(fd);
  }

  return (
    <Modal
      titolo={`Conto di ${nomeCompleto(cliente)}`}
      onClose={onChiudi}
      footer={
        <>
          <span className="hint">Le spunte si salvano da sole.</span>
          <div className="sp" />
          <button className="btn primary" type="button" onClick={onChiudi}>
            Fine
          </button>
        </>
      }
    >
      <div className="conto-riepilogo">
        <div>
          <span className="hint">Da saldare</span>
          <strong>{inEuro(c.dovuto)}</strong>
        </div>
        <div>
          <span className="hint">Versato a parte</span>
          <strong>{inEuro(c.pagato)}</strong>
        </div>
        <div className={c.saldo > 0 ? "deve" : c.saldo < 0 ? "credito" : ""}>
          <span className="hint">{c.saldo < 0 ? "Credito" : "Saldo"}</span>
          <strong>{inEuro(Math.abs(c.saldo))}</strong>
        </div>
      </div>

      {/* ---- storico degli allenamenti, da spuntare ---- */}
      <div className="testa-storico">
        <span className="sezione" style={{ margin: 0 }}>
          Allenamenti fatti{storico ? ` (${storico.length})` : ""}
        </span>
        {daPagare ? <span className="quanti-dapagare">{daPagare} da pagare</span> : null}
        {daPagare > 1 ? (
          <button
            className="btn sm"
            type="button"
            style={{ marginLeft: "auto" }}
            onClick={tutte}
          >
            Segna tutti pagati
          </button>
        ) : null}
      </div>

      {storico === null ? (
        <span className="hint">Carico…</span>
      ) : storico.length === 0 ? (
        <span className="hint">Nessun allenamento fatto finora.</span>
      ) : (
        <>
          <div className="chips">
            <button
              type="button"
              className="chip"
              aria-pressed={soloDaPagare}
              onClick={() => setSoloDaPagare(true)}
            >
              Da pagare ({daPagare})
            </button>
            <button
              type="button"
              className="chip"
              aria-pressed={!soloDaPagare}
              onClick={() => setSoloDaPagare(false)}
            >
              Tutti ({storico.length})
            </button>
          </div>

          {mostrati.length === 0 ? (
            <span className="hint">
              Tutto pagato. Passa a «Tutti» per rivedere lo storico.
            </span>
          ) : (
            <>
              <span className="hint">
                Tocca il quadratino quando ti ha pagato quella seduta.
              </span>
              <div className="storico">
                {mostrati.map((v, i) => {
                  const [, m, g] = v.data.split("-");
                  const mese = MESI_CORTI[Number(m) - 1];
                  const anno = v.data.slice(0, 4);
                  const nuovoMese = i === 0 || v.data.slice(0, 7) !== mostrati[i - 1].data.slice(0, 7);
                  return (
                    <div key={v.sessioneId}>
                      {nuovoMese ? (
                        <div className="mese">
                          {mese} {anno}
                        </div>
                      ) : null}
                      <div className={`voce${v.pagata ? " pagata" : ""}`}>
                        <button
                          type="button"
                          className="segno"
                          aria-pressed={v.pagata}
                          aria-label={v.pagata ? "Segna come da pagare" : "Segna come pagata"}
                          title={v.pagata ? "Segna come da pagare" : "Segna come pagata"}
                          onClick={() => alterna(v)}
                        >
                          {v.pagata ? "✓" : ""}
                        </button>
                        <span className="quando mono">
                          {g}/{m} · {v.ora}
                        </span>
                        <span className="importo mono">{inEuro(v.prezzo)}</span>
                        <span className="stato">{v.pagata ? "pagata" : "da pagare"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* ---- pagamento in blocco, per chi versa in anticipo ---- */}
      <button
        className="btn sm"
        type="button"
        aria-expanded={inBlocco}
        onClick={() => setInBlocco((v) => !v)}
        style={{ alignSelf: "flex-start" }}
      >
        {inBlocco ? "Nascondi" : "Registra un versamento"}
      </button>

      {inBlocco ? (
        <>
          <p className="hint" style={{ margin: 0 }}>
            Per chi paga in anticipo o in blocco. Va a credito e viene consumato dagli
            allenamenti che restano da pagare.
          </p>
          <form
            id="formPagamento"
            action={azione}
            style={{ display: "flex", flexDirection: "column", gap: 13 }}
          >
            <input type="hidden" name="cliente" value={cliente.id} />
            <div className="row">
              <div className="field">
                <label htmlFor="pgImporto">Quanto ha versato</label>
                <input
                  id="pgImporto"
                  name="importo"
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder={c.saldo > 0 ? inEuro(c.saldo).replace(" €", "") : ""}
                />
              </div>
              <div className="field">
                <label htmlFor="pgData">Quando</label>
                <input id="pgData" name="data" type="date" defaultValue={dataOggi} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="pgNota">Nota</label>
              <input
                id="pgNota"
                name="nota"
                type="text"
                placeholder="es. pacchetto 10, bonifico"
              />
            </div>
            {errore ? <div className="err">{errore}</div> : null}
            <div>
              <button className="btn primary" type="submit" disabled={inCorso}>
                {inCorso ? "Salvo…" : "Registra versamento"}
              </button>
            </div>
          </form>
        </>
      ) : null}

      {pagamenti.length ? (
        <>
          <div className="sezione">Versamenti registrati</div>
          <div className="sendlist">
            {pagamenti.map((p) => {
              const [, m, g] = p.data.split("-");
              return (
                <div key={p.id} className="sendrow">
                  <div className="si">
                    <div className="n">
                      <span>{inEuro(p.importo)}</span>
                    </div>
                    <div className="m">
                      {g}/{m}
                      {p.nota ? ` · ${p.nota}` : ""}
                    </div>
                  </div>
                  <button
                    className="btn sm ghost"
                    type="button"
                    title="Togli questo versamento"
                    onClick={() => setDaTogliere(p)}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        </>
      ) : null}

      {daTogliere ? (
        <Modal
          titolo="Togliere questo versamento?"
          onClose={() => setDaTogliere(null)}
          footer={
            <>
              <div className="sp" />
              <button className="btn" type="button" onClick={() => setDaTogliere(null)}>
                Annulla
              </button>
              <button className="btn danger" type="button" onClick={togli}>
                Togli
              </button>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            <strong>{inEuro(daTogliere.importo)}</strong> del{" "}
            {daTogliere.data.split("-").reverse().slice(0, 2).join("/")}
            {daTogliere.nota ? ` · ${daTogliere.nota}` : ""}
          </p>
          <p style={{ margin: 0, color: "var(--muted)" }}>
            Il saldo di {nomeCompleto(cliente)} risalirà di{" "}
            {inEuro(daTogliere.importo)}. L&apos;operazione non si annulla.
          </p>
        </Modal>
      ) : null}
    </Modal>
  );
}

/* ---------------- saldo del cliente ---------------- */

function Saldo({
  conto,
  tariffa,
  creditoObbligatorio,
  onPaga,
}: {
  conto?: Conto;
  tariffa: number;
  creditoObbligatorio: boolean;
  onPaga: () => void;
}) {
  const c = conto ?? CONTO_VUOTO;
  const stato = c.saldo > 0 ? "deve" : c.saldo < 0 ? "credito" : "pari";
  // Quando si prenota solo col credito, quello che conta e' quanti
  // allenamenti copre il residuo: il saldo da solo non lo dice, perche' non
  // sa niente di quelli gia' fissati.
  const quanti = tariffa > 0 ? Math.floor(c.credito / tariffa) : 0;

  return (
    <>
      <div className={`saldo ${stato}`}>
        <span>
          {stato === "deve" ? (
            <>
              deve <strong>{inEuro(c.saldo)}</strong>
            </>
          ) : stato === "credito" ? (
            <>
              ha <strong>{inEuro(-c.saldo)}</strong> di credito
            </>
          ) : c.dovuto === 0 ? (
            "niente da incassare"
          ) : (
            "in pari"
          )}
        </span>
        <button className="btn sm" type="button" onClick={onPaga}>
          {creditoObbligatorio ? "Credito" : "Pagamenti"}
        </button>
      </div>
      {creditoObbligatorio ? (
        <div className={`prenotabili${quanti ? "" : " fermo"}`}>
          {quanti
            ? `può prenotare ${quanti} allenament${quanti === 1 ? "o" : "i"}`
            : "non può prenotare: credito esaurito"}
          {c.impegnato ? ` · ${inEuro(c.impegnato)} già impegnati` : ""}
        </div>
      ) : null}
    </>
  );
}

/* ---------------- campi dell'accesso online ---------------- */

function CampiAccesso({
  emailIniziale,
  esistente,
  obbligatori = false,
}: {
  emailIniziale: string;
  esistente: boolean;
  /** Creando un accesso nuovo servono entrambi: un account a meta' non entra. */
  obbligatori?: boolean;
}) {
  const [mostra, setMostra] = useState(false);

  return (
    <div className="row">
      <div className="field">
        <label htmlFor="accEmail">Email</label>
        <input
          id="accEmail"
          name="email"
          type="email"
          autoComplete="off"
          required={obbligatori}
          defaultValue={emailIniziale}
        />
      </div>
      <div className="field">
        <label htmlFor="accPass">{esistente ? "Password nuova" : "Password"}</label>
        <input
          id="accPass"
          name="password"
          type={mostra ? "text" : "password"}
          minLength={8}
          required={obbligatori}
          autoComplete="new-password"
          placeholder={esistente ? "lascia vuoto per non cambiarla" : "almeno 8 caratteri"}
        />
        <label className="mostra-pass">
          <input
            type="checkbox"
            checked={mostra}
            onChange={(e) => setMostra(e.target.checked)}
          />
          <span>Mostra quello che scrivo</span>
        </label>
      </div>
    </div>
  );
}

/* ---------------- modifica, con l'accesso online dentro ---------------- */

function ModificaCliente({
  cliente,
  conto,
  prezzoDefault,
  onChiudi,
}: {
  cliente: Cliente;
  conto: Utente | null;
  prezzoDefault: number;
  onChiudi: () => void;
}) {
  const [accesso, setAccesso] = useState(false);
  const [errore, azione, inCorso] = useActionState(
    async (stato: string | null, fd: FormData) => {
      const esito = await aggiornaCliente(stato, fd);
      if (esito === "ok") {
        onChiudi();
        return null;
      }
      return esito;
    },
    null
  );

  return (
    <Modal titolo={`Modifica ${nomeCompleto(cliente)}`} onClose={onChiudi}>
      <form
        id="formCliente"
        action={azione}
        style={{ display: "flex", flexDirection: "column", gap: 13 }}
      >
        <input type="hidden" name="id" value={cliente.id} />

        <div className="row">
          <div className="field">
            <label htmlFor="cNome">Nome</label>
            <input id="cNome" name="nome" type="text" defaultValue={cliente.nome} />
          </div>
          <div className="field">
            <label htmlFor="cCognome">Cognome</label>
            <input id="cCognome" name="cognome" type="text" defaultValue={cliente.cognome} />
          </div>
        </div>

        <div className="field">
          <label htmlFor="cTel">Telefono</label>
          <input id="cTel" name="telefono" type="tel" defaultValue={cliente.telefono} />
        </div>

        <div className="row">
          <div className="field">
            <label htmlFor="cNote">Nota</label>
            <input id="cNote" name="note" type="text" defaultValue={cliente.note} />
          </div>
          <div className="field">
            <label htmlFor="cPrezzo">Tariffa</label>
            <input
              id="cPrezzo"
              name="prezzo"
              type="text"
              inputMode="decimal"
              defaultValue={cliente.prezzo == null ? "" : inEuro(cliente.prezzo).replace(" €", "")}
              placeholder={inEuro(prezzoDefault).replace(" €", "")}
            />
            <span className="hint">Vuoto = tariffa predefinita.</span>
          </div>
        </div>

        <div className="sezione" style={{ marginTop: 4 }}>
          Accesso online
        </div>

        {conto ? (
          <p className="hint" style={{ margin: 0 }}>
            Entra già dal link pubblico. Scrivi una password nuova solo se vuoi
            cambiargliela: lasciando il campo vuoto resta quella che ha.
          </p>
        ) : (
          <label className="riga-scelta">
            <input
              type="checkbox"
              checked={accesso}
              onChange={(e) => setAccesso(e.target.checked)}
            />
            <span>
              <strong>Creagli l&apos;accesso al link pubblico</strong>
              <span className="hint" style={{ display: "block" }}>
                Potrà entrare e prenotarsi da solo. Email e password gliele comunichi tu.
              </span>
            </span>
          </label>
        )}

        {conto || accesso ? (
          <CampiAccesso
            emailIniziale={conto?.email ?? ""}
            esistente={conto !== null}
            obbligatori={conto === null}
          />
        ) : null}

        {errore ? <div className="err">{errore}</div> : null}
      </form>

      <footer style={{ display: "flex", gap: 9, paddingTop: 4, flexWrap: "wrap" }}>
        <div style={{ flex: 1 }} />
        <button className="btn" type="button" onClick={onChiudi}>
          Annulla
        </button>
        <button className="btn primary" type="submit" form="formCliente" disabled={inCorso}>
          {inCorso ? "Salvo…" : "Salva"}
        </button>
      </footer>
    </Modal>
  );
}

/* ---------------- nuovo cliente, con accesso facoltativo ---------------- */

function NuovoCliente({
  onChiudi,
  prezzoDefault,
}: {
  onChiudi: () => void;
  prezzoDefault: number;
}) {
  // Acceso di default: quasi sempre si vuole che la persona possa prenotarsi
  // da sola. Chi non ha un'email si toglie la spunta.
  const [conAccesso, setConAccesso] = useState(true);
  const [errore, azione, inCorso] = useActionState(
    async (stato: string | null, fd: FormData) => {
      const esito = await creaCliente(stato, fd);
      if (esito === "ok") {
        onChiudi();
        return null;
      }
      return esito;
    },
    null
  );

  return (
    <Modal titolo="Nuovo cliente" onClose={onChiudi}>
      <form
        id="formNuovoCliente"
        action={azione}
        style={{ display: "flex", flexDirection: "column", gap: 13 }}
      >
        <div className="row">
          <div className="field">
            <label htmlFor="nuovoNome">Nome</label>
            <input id="nuovoNome" name="nome" type="text" autoFocus />
          </div>
          <div className="field">
            <label htmlFor="nuovoCognome">Cognome</label>
            <input id="nuovoCognome" name="cognome" type="text" />
          </div>
        </div>

        <div className="field">
          <label htmlFor="nuovoTel">Telefono</label>
          <input id="nuovoTel" name="telefono" type="tel" placeholder="333 1234567" />
          <span className="hint">Serve per mandargli gli orari su WhatsApp.</span>
        </div>

        <div className="row">
          <div className="field">
            <label htmlFor="nuovoNote">Nota</label>
            <input
              id="nuovoNote"
              name="note"
              type="text"
              placeholder="Obiettivo, infortuni…"
            />
          </div>
          <div className="field">
            <label htmlFor="nuovoPrezzo">Tariffa</label>
            <input
              id="nuovoPrezzo"
              name="prezzo"
              type="text"
              inputMode="decimal"
              placeholder={inEuro(prezzoDefault).replace(" €", "")}
            />
            <span className="hint">Vuoto = tariffa predefinita.</span>
          </div>
        </div>

        <label className="riga-scelta">
          <input
            type="checkbox"
            checked={conAccesso}
            onChange={(e) => setConAccesso(e.target.checked)}
          />
          <span>
            <strong>Creagli anche l&apos;accesso online</strong>
            <span className="hint" style={{ display: "block" }}>
              Potrà entrare dal link pubblico e prenotarsi da solo. Togli la spunta solo
              se non ha un&apos;email.
            </span>
          </span>
        </label>

        {conAccesso ? (
          <CampiAccesso emailIniziale="" esistente={false} obbligatori />
        ) : null}

        {errore ? <div className="err">{errore}</div> : null}
      </form>

      <footer style={{ display: "flex", gap: 9, paddingTop: 4, flexWrap: "wrap" }}>
        <div style={{ flex: 1 }} />
        <button className="btn" type="button" onClick={onChiudi}>
          Annulla
        </button>
        <button
          className="btn primary"
          type="submit"
          form="formNuovoCliente"
          disabled={inCorso}
        >
          {inCorso ? "Salvo…" : "Aggiungi"}
        </button>
      </footer>
    </Modal>
  );
}
