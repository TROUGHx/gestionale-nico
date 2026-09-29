"use client";

import { useActionState, useMemo, useState } from "react";
import Modal from "./Modal";
import { creaPrenotazione, disdiciAllenamento, esciUtente } from "@/actions";
import { DAYS, addGiorni, ddmm, iso, lunediDaChiave, minuti, orario } from "@/lib/date";
import type { AllenamentoMio, Disponibilita, Eccezione, Utente } from "@/lib/db";
import { fasceDellaSettimana } from "@/lib/fasce";
import { inEuro } from "@/lib/types";

type Scelta = { settimana: string; giorno: number; ora: string; durata: number };

export default function PrenotaClient({
  nomePt,
  slug,
  lunediIso,
  settimane,
  fasce,
  eccezioni,
  gia,
  occupazione,
  inAttesa,
  utente,
  mie,
  autoConferma,
  nomi,
  oreDisdetta,
  credito,
  tariffa,
  creditoObbligatorio,
}: {
  nomePt: string;
  /** Il pezzo di indirizzo del trainer: serve a chi esce per tornare qui. */
  slug: string;
  lunediIso: string;
  settimane: string[];
  fasce: Disponibilita[];
  eccezioni: Eccezione[];
  /** Fasce dove questa persona e' gia' dentro: `settimana|giorno|ora`. */
  gia: string[];
  occupazione: Record<string, number>;
  inAttesa: Record<string, number>;
  utente: Utente;
  mie: AllenamentoMio[];
  autoConferma: boolean;
  nomi: Record<string, string[]>;
  oreDisdetta: number;
  /** Quanto resta da spendere, in centesimi. */
  credito: number;
  /** Quanto costa un allenamento a questa persona, in centesimi. */
  tariffa: number;
  /** Se acceso, senza credito a sufficienza non si prenota. */
  creditoObbligatorio: boolean;
}) {
  const [indice, setIndice] = useState(0);
  const [scelta, setScelta] = useState<Scelta | null>(null);
  const [fatto, setFatto] = useState<Scelta | null>(null);

  const settimana = settimane[indice];
  const lunedi = useMemo(
    () => lunediDaChiave(settimana) ?? new Date(`${lunediIso}T00:00:00`),
    [settimana, lunediIso]
  );
  const adesso = Date.now();
  const gigia = useMemo(() => new Set(gia), [gia]);

  // Quanti allenamenti copre il credito che resta. Il conto che arriva dal
  // server ha gia' scalato quelli fissati e le richieste in attesa.
  const quantiAllenamenti = tariffa > 0 ? Math.floor(credito / tariffa) : 0;
  const bastaIlCredito = !creditoObbligatorio || quantiAllenamenti >= 1;

  // Le fasce valide in questa settimana: la settimana tipo, meno le chiusure
  // e piu' le aperture straordinarie decise dal trainer.
  const disponibili = useMemo(
    () => fasceDellaSettimana(fasce, eccezioni, settimana),
    [fasce, eccezioni, settimana]
  );

  function postiLiberi(giorno: number, ora: string, posti: number) {
    const k = `${settimana}|${giorno}|${ora}`;
    return Math.max(0, posti - (occupazione[k] ?? 0) - (inAttesa[k] ?? 0));
  }

  /** Una fascia gia' passata non e' prenotabile. */
  function passata(giorno: number, ora: string) {
    const d = addGiorni(lunedi, giorno);
    d.setHours(Math.floor(minuti(ora) / 60), minuti(ora) % 60, 0, 0);
    return d.getTime() < adesso;
  }

  if (!fasce.length) {
    return (
      <div className="loginwrap">
        <div className="card logincard">
          <div className="lg">Nessun orario aperto</div>
          <p className="ls">
            {nomePt || "Il trainer"} non ha ancora aperto fasce prenotabili. Riprova più
            tardi o contattalo direttamente.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="shell">
      <div className="topbar">
        <div className="topbar-in">
          <div className="brand">
            <span className="brand-mark">
              {nomePt ? `Allenamenti con ${nomePt}` : "Prenota un allenamento"}
            </span>
            <span className="brand-sub">{utente.nome}</span>
          </div>
          <form action={esciUtente} style={{ marginLeft: "auto" }}>
            <input type="hidden" name="trainer" value={slug} />
            <button className="logout" type="submit">
              Esci
            </button>
          </form>
        </div>
      </div>

      <main className="main">
        <MieiAllenamenti mie={mie} nomePt={nomePt} oreDisdetta={oreDisdetta} />

        <h2 className="titolo-prenota">Prenota un allenamento</h2>

        <div className="weekbar">
          <div className="stepper">
            <button
              className="icon-btn"
              type="button"
              aria-label="Settimana precedente"
              disabled={indice === 0}
              onClick={() => setIndice((i) => Math.max(0, i - 1))}
            >
              ‹
            </button>
            <button
              className="icon-btn"
              type="button"
              aria-label="Settimana successiva"
              disabled={indice >= settimane.length - 1}
              onClick={() => setIndice((i) => Math.min(settimane.length - 1, i + 1))}
            >
              ›
            </button>
          </div>
          <div className="weeklabel">
            <span className="wk">
              {indice === 0
                ? "Questa settimana"
                : `Fra ${indice} settiman${indice === 1 ? "a" : "e"}`}
            </span>
            <span className="wr">
              {ddmm(lunedi)} – {ddmm(addGiorni(lunedi, 6))}
            </span>
          </div>
        </div>

        {creditoObbligatorio ? (
          <div className={`creditobar${bastaIlCredito ? "" : " vuoto"}`}>
            <span className="q">{inEuro(credito)}</span>
            <span className="d">
              {bastaIlCredito
                ? `di credito: ti bastano per ${quantiAllenamenti} allenament${
                    quantiAllenamenti === 1 ? "o" : "i"
                  } da ${inEuro(tariffa)}.`
                : credito > 0
                  ? `di credito: non bastano per un allenamento da ${inEuro(tariffa)}. Scrivi a ${nomePt || "il tuo trainer"} per ricaricarlo.`
                  : `di credito: per prenotare scrivi a ${nomePt || "il tuo trainer"} e fattelo caricare.`}
            </span>
          </div>
        ) : null}

        <p className="hint" style={{ marginBottom: 14 }}>
          {autoConferma
            ? "Scegli una fascia libera: il posto è tuo subito."
            : `Scegli una fascia libera e manda la richiesta. Ti confermerà ${nomePt || "il trainer"}: finché non lo fa, il posto non è tuo.`}
        </p>

        {disponibili.every((f) => passata(f.giorno, f.ora)) ? (
          <div className="card empty">
            <h3>Niente di libero in questa settimana</h3>
            <p>
              {indice < settimane.length - 1
                ? "Gli orari di questa settimana sono già passati: guarda la settimana prossima."
                : "Non ci sono altre fasce prenotabili al momento."}
            </p>
            {indice < settimane.length - 1 ? (
              <button
                className="btn primary"
                type="button"
                onClick={() => setIndice((i) => i + 1)}
              >
                Vai alla settimana dopo
              </button>
            ) : null}
          </div>
        ) : null}

        {DAYS.map((nome, g) => {
          // Le fasce gia' passate non si mostrano affatto: a chi prenota non
          // servono, e un giorno fatto solo di orari scaduti e' rumore.
          const delGiorno = disponibili
            .filter((f) => f.giorno === g && !passata(g, f.ora))
            .sort((a, b) => minuti(a.ora) - minuti(b.ora));
          if (!delGiorno.length) return null;

          const data = addGiorni(lunedi, g);
          return (
            <div key={g} className={`card daycard${iso(data) === iso(new Date()) ? " today" : ""}`}>
              <header>
                <span className="dn">{nome}</span>
                <span className="dd">{ddmm(data)}</span>
              </header>
              {delGiorno.map((f) => {
                const liberi = postiLiberi(g, f.ora, f.posti);
                const mio = gigia.has(`${settimana}|${g}|${f.ora}`);
                const pieno = liberi === 0;
                const senzaCredito = creditoObbligatorio && !bastaIlCredito && !mio;

                return (
                  <button
                    key={f.id}
                    type="button"
                    className="slot"
                    disabled={pieno || mio || senzaCredito}
                    onClick={() =>
                      setScelta({ settimana, giorno: g, ora: f.ora, durata: f.durata })
                    }
                  >
                    <span className="t">{f.ora}</span>
                    <span className="b">
                      <span className="n">
                        {f.ora}–{orario(minuti(f.ora) + f.durata)} · {f.durata} min
                      </span>
                      <span className={`m${mio ? " tuo" : ""}`}>
                        {mio
                          ? "✓ sei già prenotato qui"
                          : pieno
                            ? "al completo"
                            : senzaCredito
                              ? "serve credito"
                              : f.posti === 1
                                ? "libero"
                                : `${liberi} ${liberi === 1 ? "posto" : "posti"} su ${f.posti}`}
                      </span>
                      {(() => {
                        const ci = nomi[`${settimana}|${g}|${f.ora}`] ?? [];
                        if (!ci.length) return null;
                        return (
                          <span className="conchi">
                            {ci.length === 1 ? "C'è già " : "Ci sono già "}
                            {ci.join(", ")}
                          </span>
                        );
                      })()}
                    </span>
                    {pieno || mio || senzaCredito ? null : (
                      <span className="scegli">Prenota</span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </main>

      {scelta ? (
        <FormPrenotazione
          scelta={scelta}
          lunedi={lunedi}
          onClose={() => setScelta(null)}
          onFatto={(s) => {
            setScelta(null);
            setFatto(s);
          }}
        />
      ) : null}

      {fatto ? (
        <Modal
          titolo={autoConferma ? "Allenamento prenotato" : "Richiesta inviata"}
          onClose={() => setFatto(null)}
          footer={
            <>
              <div className="sp" />
              <button className="btn primary" type="button" onClick={() => setFatto(null)}>
                Chiudi
              </button>
            </>
          }
        >
          <p style={{ margin: 0 }}>
            <strong>
              {DAYS[fatto.giorno]} {ddmm(addGiorni(lunedi, fatto.giorno))} alle {fatto.ora}
            </strong>
          </p>
          <p style={{ margin: 0, color: "var(--muted)" }}>
            {autoConferma
              ? `Il posto è tuo: ${nomePt || "il trainer"} ti vede già in agenda.`
              : `${nomePt || "Il trainer"} riceve la richiesta e ti conferma lui. Il posto è impegnato in attesa della sua risposta.`}
          </p>
        </Modal>
      ) : null}
    </div>
  );
}

/**
 * Gli allenamenti della persona: quelli confermati arrivano dall'agenda, e
 * quindi comprendono anche quelli che il trainer inserisce lui senza che sia
 * passata una richiesta.
 */
function MieiAllenamenti({
  mie,
  nomePt,
  oreDisdetta,
}: {
  mie: AllenamentoMio[];
  nomePt: string;
  oreDisdetta: number;
}) {
  const [errore, setErrore] = useState<string | null>(null);
  if (!mie.length) return null;
  const mostrati = mie.slice(0, 8);

  /** Quante ore mancano: decide se il tasto per disdire si puo' mostrare. */
  const mancanoOre = (p: AllenamentoMio) => {
    const d = new Date(`${p.data}T00:00:00`);
    d.setHours(Math.floor(minuti(p.ora) / 60), minuti(p.ora) % 60, 0, 0);
    return (d.getTime() - Date.now()) / 3600000;
  };

  return (
    <div className="card" style={{ padding: "4px 0", marginBottom: 16 }}>
      <div className="sezione" style={{ padding: "8px 13px 4px" }}>
        I tuoi allenamenti
      </div>
      {mostrati.map((p) => {
        const [a, m, g] = p.data.split("-");
        return (
          <div key={p.id} className="sendrow" style={{ background: "none" }}>
            <div className="si">
              <div className="n">
                <span>
                  {DAYS[p.giorno]} {g}/{m}/{a} alle {p.ora}
                </span>
                <span className={`tick ${p.stato === "confermato" ? "" : "attesa"}`}>
                  {p.stato === "confermato"
                    ? "✓ confermato"
                    : p.stato === "serve gente"
                      ? "da confermare"
                      : "in attesa"}
                </span>
              </div>
              <div className="m">
                {p.durata} min
                {p.note ? ` · ${p.note}` : ""}
                {p.stato === "in attesa"
                  ? ` · ${nomePt || "Il trainer"} non ha ancora risposto`
                  : ""}
                {p.stato === "serve gente"
                  ? ` · il posto è tuo, ma manca${(p.mancano ?? 0) === 1 ? "" : "no"} ancora ${p.mancano} ${
                      (p.mancano ?? 0) === 1 ? "persona" : "persone"
                    }: se non si arriva decide ${nomePt || "il trainer"}`
                  : ""}
              </div>
            </div>

            {oreDisdetta > 0 && (p.stato === "in attesa" || mancanoOre(p) >= oreDisdetta) ? (
              <form
                action={async (fd) => {
                  const esito = await disdiciAllenamento(null, fd);
                  setErrore(esito === "ok" ? null : esito);
                }}
              >
                <input type="hidden" name="id" value={p.id} />
                <input
                  type="hidden"
                  name="genere"
                  value={p.stato === "in attesa" ? "attesa" : "seduta"}
                />
                <button className="btn sm danger" type="submit">
                  {p.stato === "in attesa" ? "Ritira" : "Disdici"}
                </button>
              </form>
            ) : oreDisdetta > 0 && mancanoOre(p) > 0 ? (
              <span className="hint" style={{ whiteSpace: "nowrap" }}>
                troppo tardi
              </span>
            ) : null}
          </div>
        );
      })}

      {errore ? (
        <div className="err" style={{ margin: "4px 13px 10px" }}>
          {errore}
        </div>
      ) : null}
      {oreDisdetta > 0 ? (
        <div className="m" style={{ padding: "2px 13px 10px", color: "var(--faint)" }}>
          Puoi disdire fino a {oreDisdetta} ore prima. Dopo, scrivi a{" "}
          {nomePt || "il tuo trainer"}.
        </div>
      ) : null}

      {mie.length > mostrati.length ? (
        <div className="m" style={{ padding: "4px 13px 10px", color: "var(--faint)" }}>
          …e altri {mie.length - mostrati.length}.
        </div>
      ) : null}
    </div>
  );
}

function FormPrenotazione({
  scelta,
  lunedi,
  onClose,
  onFatto,
}: {
  scelta: Scelta;
  lunedi: Date;
  onClose: () => void;
  onFatto: (s: Scelta) => void;
}) {
  const [errore, azione, inCorso] = useActionState(
    async (stato: string | null, form: FormData) => {
      const esito = await creaPrenotazione(stato, form);
      if (esito === "ok") {
        onFatto(scelta);
        return null;
      }
      return esito;
    },
    null
  );

  return (
    <Modal titolo="I tuoi dati" onClose={onClose}>
      <p style={{ margin: 0 }}>
        <strong>
          {DAYS[scelta.giorno]} {ddmm(addGiorni(lunedi, scelta.giorno))} alle {scelta.ora}
        </strong>{" "}
        <span style={{ color: "var(--muted)" }}>· {scelta.durata} min</span>
      </p>

      <form id="formPrenota" action={azione} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
        <input type="hidden" name="settimana" value={scelta.settimana} />
        <input type="hidden" name="giorno" value={scelta.giorno} />
        <input type="hidden" name="ora" value={scelta.ora} />

        {/* Campo esca contro i moduli compilati dai bot: nascosto alle persone. */}
        <input
          type="text"
          name="azienda"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }}
        />

        <div className="field">
          <label htmlFor="pNote">Qualcosa da segnalare (facoltativo)</label>
          <input id="pNote" name="note" type="text" placeholder="es. primo allenamento" autoFocus />
        </div>

        {errore ? <div className="err">{errore}</div> : null}
      </form>

      <footer style={{ display: "flex", gap: 9, paddingTop: 4, flexWrap: "wrap" }}>
        <div style={{ flex: 1 }} />
        <button className="btn" type="button" onClick={onClose}>
          Annulla
        </button>
        <button className="btn primary" type="submit" form="formPrenota" disabled={inCorso}>
          {inCorso ? "Invio…" : "Manda la richiesta"}
        </button>
      </footer>
    </Modal>
  );
}
