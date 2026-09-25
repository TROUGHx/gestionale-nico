"use client";

import { useRef, useState } from "react";
import Modal from "./Modal";
import { aggiornaCliente, caricaEsempio, creaCliente, eliminaCliente } from "@/actions";
import { type Cliente, nomeCompleto } from "@/lib/types";

export default function ClientiClient({
  clienti,
  sedute,
  settimana,
}: {
  clienti: Cliente[];
  sedute: Record<string, number>;
  settimana: string;
}) {
  const [inModifica, setInModifica] = useState<Cliente | null>(null);
  const [daEliminare, setDaEliminare] = useState<Cliente | null>(null);
  const form = useRef<HTMLFormElement>(null);

  return (
    <>
      <form
        ref={form}
        className="card addform"
        action={async (fd) => {
          await creaCliente(fd);
          form.current?.reset();
          (form.current?.elements.namedItem("nome") as HTMLInputElement | null)?.focus();
        }}
      >
        <h2 style={{ fontSize: 16 }}>Nuovo cliente</h2>
        <div className="row">
          <div className="field">
            <label htmlFor="nuovoNome">Nome</label>
            <input id="nuovoNome" name="nome" type="text" placeholder="Nome" />
          </div>
          <div className="field">
            <label htmlFor="nuovoCognome">Cognome</label>
            <input id="nuovoCognome" name="cognome" type="text" placeholder="Cognome" />
          </div>
          <div className="field">
            <label htmlFor="nuovoTel">Telefono</label>
            <input id="nuovoTel" name="telefono" type="tel" placeholder="333 1234567" />
          </div>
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
        <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
          <button className="btn primary" type="submit">
            Aggiungi cliente
          </button>
        </div>
      </form>

      {clienti.length === 0 ? (
        <div className="card empty">
          <h3>Nessun cliente</h3>
          <p>
            Il telefono serve per l&apos;invio su WhatsApp: senza numero il messaggio si può
            solo copiare.
          </p>
          <form action={caricaEsempio}>
            <input type="hidden" name="settimana" value={settimana} />
            <button className="btn" type="submit">
              Carica dati di esempio
            </button>
          </form>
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
