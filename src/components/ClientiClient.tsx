"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import Modal from "./Modal";
import {
  aggiornaCliente,
  caricaEsempio,
  caricaLezioni,
  creaCliente,
  eliminaCliente,
  eliminaRicarica,
} from "@/actions";
import type { Lezioni, Presenze, Ricarica, Utente } from "@/lib/db";
import { type Cliente, nomeCompleto } from "@/lib/types";

const SENZA_LEZIONI: Lezioni = { caricate: 0, usate: 0, restano: 0 };

export default function ClientiClient({
  clienti,
  sedute,
  settimana,
  utenti,
  presenze,
  lezioni,
  creditoObbligatorio,
}: {
  clienti: Cliente[];
  sedute: Record<string, number>;
  settimana: string;
  utenti: Utente[];
  presenze: Record<string, Presenze>;
  lezioni: Record<string, Lezioni>;
  /** Se acceso, dal link pubblico prenota solo chi ha ancora lezioni. */
  creditoObbligatorio: boolean;
}) {
  const [inModifica, setInModifica] = useState<Cliente | null>(null);
  const [daEliminare, setDaEliminare] = useState<Cliente | null>(null);
  const [nuovo, setNuovo] = useState(false);
  const [inRicarica, setInRicarica] = useState<Cliente | null>(null);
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
                  l={lezioni[c.id]}
                  servonoLezioni={creditoObbligatorio}
                  onCarica={() => setInRicarica(c)}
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

      {nuovo ? <NuovoCliente onChiudi={() => setNuovo(false)} /> : null}

      {inRicarica ? (
        <FinestraLezioni
          cliente={inRicarica}
          l={lezioni[inRicarica.id]}
          onChiudi={() => setInRicarica(null)}
        />
      ) : null}

      {inModifica ? (
        <ModificaCliente
          cliente={inModifica}
          conto={contoDi[inModifica.id] ?? null}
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

/* ---------------- lezioni del cliente ---------------- */

function FinestraLezioni({
  cliente,
  l,
  onChiudi,
}: {
  cliente: Cliente;
  l?: Lezioni;
  onChiudi: () => void;
}) {
  const saldo = l ?? SENZA_LEZIONI;
  const [ricariche, setRicariche] = useState<Ricarica[] | null>(null);
  const [daTogliere, setDaTogliere] = useState<Ricarica | null>(null);

  // L'elenco si carica all'apertura: serve di rado e sarebbe peso morto
  // su ogni visita alla pagina.
  useEffect(() => {
    let vivo = true;
    fetch(`/api/lezioni?cliente=${encodeURIComponent(cliente.id)}`)
      .then((r) => r.json())
      .then((d) => {
        if (vivo) setRicariche(d.ricariche ?? []);
      })
      .catch(() => {
        if (vivo) setRicariche([]);
      });
    return () => {
      vivo = false;
    };
  }, [cliente.id]);

  const [errore, carica, inCorso] = useActionState(
    async (stato: string | null, form: FormData) => {
      const esito = await caricaLezioni(stato, form);
      if (esito !== "ok") return esito;
      // La lista arriva dal client, quindi non si aggiorna da sola quando
      // l'azione finisce: la si ricarica a mano.
      const r = await fetch(`/api/lezioni?cliente=${encodeURIComponent(cliente.id)}`);
      const d = await r.json();
      setRicariche(d.ricariche ?? []);
      return null;
    },
    null
  );

  const oggi = new Date();
  const p2 = (n: number) => (n < 10 ? `0${n}` : String(n));
  const oggiIso = `${oggi.getFullYear()}-${p2(oggi.getMonth() + 1)}-${p2(oggi.getDate())}`;

  const stato =
    saldo.restano > 0 ? "credito" : saldo.restano < 0 ? "deve" : "pari";

  return (
    <>
      <Modal titolo={`Lezioni di ${nomeCompleto(cliente)}`} onClose={onChiudi}>
        <div className={`conto-riepilogo ${stato}`}>
          <div>
            <span className="hint">Caricate</span>
            <strong>{saldo.caricate}</strong>
          </div>
          <div>
            <span className="hint">Usate</span>
            <strong>{saldo.usate}</strong>
          </div>
          <div className={stato}>
            <span className="hint">{saldo.restano < 0 ? "In debito" : "Restano"}</span>
            <strong>{Math.abs(saldo.restano)}</strong>
          </div>
        </div>

        <p className="hint" style={{ margin: 0 }}>
          Una lezione si consuma appena la persona finisce in agenda, anche se
          l&apos;allenamento deve ancora arrivare. Se disdice, la lezione le torna.
        </p>

        <form action={carica} className="row" style={{ alignItems: "flex-end" }}>
          <input type="hidden" name="cliente" value={cliente.id} />
          <div className="field">
            <label htmlFor="ricQ">Quante lezioni</label>
            <input
              id="ricQ"
              name="quantita"
              type="number"
              inputMode="numeric"
              step={1}
              defaultValue={10}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="ricData">Quando</label>
            <input id="ricData" name="data" type="date" defaultValue={oggiIso} />
          </div>
          <div className="field">
            <label htmlFor="ricNota">Nota</label>
            <input id="ricNota" name="nota" type="text" placeholder="es. pacchetto 10" />
          </div>
          <button className="btn primary" type="submit" disabled={inCorso}>
            {inCorso ? "Carico…" : "Carica"}
          </button>
        </form>
        <span className="hint" style={{ marginTop: -6 }}>
          Per correggere un errore carica un numero negativo: resta scritto cos&apos;è
          successo invece di sparire.
        </span>

        {errore ? <div className="err">{errore}</div> : null}

        <div className="sezione">Ricariche</div>
        {ricariche === null ? (
          <p className="hint" style={{ margin: 0 }}>Carico…</p>
        ) : ricariche.length === 0 ? (
          <p className="hint" style={{ margin: 0 }}>
            Nessuna ricarica. {nomeCompleto(cliente)} non ha ancora lezioni a
            disposizione.
          </p>
        ) : (
          <div className="storico">
            {ricariche.map((r) => {
              const [a, m, g] = r.data.split("-");
              return (
                <div key={r.id} className="voce">
                  <span className="quando mono">
                    {g}/{m}/{a}
                  </span>
                  <span className="importo mono">
                    {r.quantita > 0 ? `+${r.quantita}` : r.quantita}
                  </span>
                  <span className="cnote" style={{ flex: 1, minWidth: 0 }}>
                    {r.nota}
                  </span>
                  <button
                    className="btn sm ghost"
                    type="button"
                    aria-label="Togli questa ricarica"
                    onClick={() => setDaTogliere(r)}
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </Modal>

      {daTogliere ? (
        <Modal
          titolo="Togliere la ricarica?"
          onClose={() => setDaTogliere(null)}
          footer={
            <>
              <div className="sp" />
              <button className="btn" type="button" onClick={() => setDaTogliere(null)}>
                Annulla
              </button>
              <form
                action={async (fd) => {
                  await eliminaRicarica(fd);
                  setRicariche((p) => (p ?? []).filter((x) => x.id !== daTogliere.id));
                  setDaTogliere(null);
                }}
              >
                <input type="hidden" name="id" value={daTogliere.id} />
                <button className="btn danger" type="submit">
                  Togli
                </button>
              </form>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            Stai togliendo <strong>{daTogliere.quantita} lezioni</strong> caricate il{" "}
            {daTogliere.data.split("-").reverse().join("/")}.
          </p>
          <p style={{ margin: 0, color: "var(--muted)" }}>
            Il saldo di {nomeCompleto(cliente)} cambia di {-daTogliere.quantita}.
            L&apos;operazione non si annulla.
          </p>
        </Modal>
      ) : null}
    </>
  );
}

/* ---------------- saldo lezioni sulla scheda ---------------- */

function Saldo({
  l,
  servonoLezioni,
  onCarica,
}: {
  l?: Lezioni;
  servonoLezioni: boolean;
  onCarica: () => void;
}) {
  const s = l ?? SENZA_LEZIONI;
  const stato = s.restano > 0 ? "credito" : s.restano < 0 ? "deve" : "pari";

  return (
    <>
      <div className={`saldo ${stato}`}>
        <span>
          {s.restano > 0 ? (
            <>
              <strong>{s.restano}</strong> lezion{s.restano === 1 ? "e" : "i"} da fare
            </>
          ) : s.restano < 0 ? (
            <>
              <strong>{-s.restano}</strong> lezion{s.restano === -1 ? "e" : "i"} in più del
              caricato
            </>
          ) : s.caricate === 0 ? (
            "nessuna lezione caricata"
          ) : (
            "lezioni finite"
          )}
        </span>
        <button className="btn sm" type="button" onClick={onCarica}>
          Lezioni
        </button>
      </div>
      {servonoLezioni && s.restano < 1 ? (
        <div className="prenotabili fermo">non può prenotare: caricagli le lezioni</div>
      ) : null}
    </>
  );
}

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
  onChiudi,
}: {
  cliente: Cliente;
  conto: Utente | null;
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

function NuovoCliente({ onChiudi }: { onChiudi: () => void }) {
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
