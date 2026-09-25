"use client";

import { useActionState, useState } from "react";
import Modal from "./Modal";
import {
  aggiornaCliente,
  caricaEsempio,
  creaCliente,
  eliminaCliente,
  nuovaPasswordUtente,
} from "@/actions";
import type { Utente } from "@/lib/db";
import { type Cliente, nomeCompleto } from "@/lib/types";

export default function ClientiClient({
  clienti,
  sedute,
  settimana,
  utenti,
}: {
  clienti: Cliente[];
  sedute: Record<string, number>;
  settimana: string;
  utenti: Utente[];
}) {
  const [inModifica, setInModifica] = useState<Cliente | null>(null);
  const [daEliminare, setDaEliminare] = useState<Cliente | null>(null);
  const [nuovo, setNuovo] = useState(false);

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
      ) : (
        <div className="clientgrid">
          {clienti.map((c) => {
            const n = sedute[c.id] ?? 0;
            return (
              <div key={c.id} className="card clientcard">
                <div className="cn">{nomeCompleto(c)}</div>
                <div className={`ct mono${c.telefono ? "" : " missing"}`}>
                  {c.telefono || "numero mancante"}
                </div>
                {c.note ? <div className="cnote">{c.note}</div> : null}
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

      <AccountOnline utenti={utenti} />

      {inModifica ? (
        <Modal titolo="Modifica cliente" onClose={() => setInModifica(null)}>
          <form
            id="formCliente"
            action={async (fd) => {
              await aggiornaCliente(fd);
              setInModifica(null);
            }}
            style={{ display: "flex", flexDirection: "column", gap: 13 }}
          >
            <input type="hidden" name="id" value={inModifica.id} />
            <div className="row">
              <div className="field">
                <label htmlFor="cNome">Nome</label>
                <input id="cNome" name="nome" type="text" defaultValue={inModifica.nome} />
              </div>
              <div className="field">
                <label htmlFor="cCognome">Cognome</label>
                <input
                  id="cCognome"
                  name="cognome"
                  type="text"
                  defaultValue={inModifica.cognome}
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="cTel">Telefono</label>
              <input id="cTel" name="telefono" type="tel" defaultValue={inModifica.telefono} />
              <span className="hint">
                Anche senza prefisso: viene aggiunto in automatico quello impostato.
              </span>
            </div>
            <div className="field">
              <label htmlFor="cNote">Nota</label>
              <input id="cNote" name="note" type="text" defaultValue={inModifica.note} />
            </div>
          </form>
          <footer style={{ display: "flex", gap: 9, paddingTop: 4 }}>
            <div style={{ flex: 1 }} />
            <button className="btn" type="button" onClick={() => setInModifica(null)}>
              Annulla
            </button>
            <button className="btn primary" type="submit" form="formCliente">
              Salva
            </button>
          </footer>
        </Modal>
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
            L&apos;operazione non si annulla.
          </p>
        </Modal>
      ) : null}
    </>
  );
}

/* ---------------- nuovo cliente, con accesso facoltativo ---------------- */

function NuovoCliente({ onChiudi }: { onChiudi: () => void }) {
  const [conAccesso, setConAccesso] = useState(false);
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

        <div className="field">
          <label htmlFor="nuovoNote">Nota</label>
          <input
            id="nuovoNote"
            name="note"
            type="text"
            placeholder="Obiettivo, infortuni, abbonamento…"
          />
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
              Potrà entrare dal link pubblico e prenotarsi da solo. Comunicagli tu email e
              password.
            </span>
          </span>
        </label>

        {conAccesso ? (
          <div className="row">
            <div className="field">
              <label htmlFor="nuovoEmail">Email</label>
              <input id="nuovoEmail" name="email" type="email" autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="nuovoPass">Password</label>
              <input
                id="nuovoPass"
                name="password"
                type="text"
                minLength={8}
                autoComplete="off"
              />
              <span className="hint">Almeno 8 caratteri.</span>
            </div>
          </div>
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

/* ---------------- account creati dal link pubblico ---------------- */

function AccountOnline({ utenti }: { utenti: Utente[] }) {
  const [nuove, setNuove] = useState<Record<string, string>>({});

  if (!utenti.length) {
    return (
      <div className="card" style={{ padding: 14, marginTop: 16 }}>
        <h2 style={{ fontSize: 16, marginBottom: 6 }}>Account online</h2>
        <p className="hint" style={{ margin: 0 }}>
          Nessuno si è ancora registrato dal link pubblico. Quando lo faranno, li trovi
          qui e da qui puoi assegnare loro una password nuova.
        </p>
      </div>
    );
  }

  return (
    <div className="card" style={{ padding: 14, marginTop: 16 }}>
      <h2 style={{ fontSize: 16, marginBottom: 6 }}>Account online ({utenti.length})</h2>
      <p className="hint" style={{ marginTop: 0, marginBottom: 11 }}>
        Chi si è registrato dal link pubblico. Non esiste il recupero password via email:
        se qualcuno la dimentica, gliene assegni una nuova da qui e gliela mandi tu.
      </p>

      <div className="sendlist">
        {utenti.map((u) => {
          const nuova = nuove[u.id];
          return (
            <div key={u.id} className="sendrow">
              <div className="si">
                <div className="n">
                  <span>{`${u.nome} ${u.cognome}`.trim()}</span>
                  {u.clienteId ? <span className="tick neutro">in rubrica</span> : null}
                </div>
                <div className="m">
                  {u.email} · {u.telefono || "numero mancante"}
                </div>
                {nuova ? (
                  <div className="m" style={{ color: "var(--wa)" }}>
                    Password nuova: <strong>{nuova}</strong> — mandagliela, non la rivedrai
                    più.
                  </div>
                ) : null}
              </div>

              <form
                action={async (fd) => {
                  const generata = await nuovaPasswordUtente(fd);
                  if (generata) setNuove((p) => ({ ...p, [u.id]: generata }));
                }}
              >
                <input type="hidden" name="id" value={u.id} />
                <button className="btn sm" type="submit">
                  Nuova password
                </button>
              </form>
            </div>
          );
        })}
      </div>
    </div>
  );
}
