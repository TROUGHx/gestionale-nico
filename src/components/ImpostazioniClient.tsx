"use client";

import Link from "next/link";
import { useState } from "react";
import { salvaConfig } from "@/actions";
import { DAYS_S, addGiorni, ddmm, p2 } from "@/lib/date";
import { componiMessaggio, destinatariSettimana } from "@/lib/messaggio";
import {
  TEMPLATE_DEFAULT,
  inEuro,
  type Cliente,
  type Config,
  type Sessione,
} from "@/lib/types";

export default function ImpostazioniClient({
  config,
  clienti,
  sessioni,
  lunediIso,
  slug,
  amministratore = false,
}: {
  config: Config;
  clienti: Cliente[];
  sessioni: Sessione[];
  lunediIso: string;
  /** Il pezzo di indirizzo del trainer: il link pubblico e' solo suo. */
  slug: string;
  /** Solo chi amministra vede la strada verso gli altri trainer. */
  amministratore?: boolean;
}) {
  const lunedi = new Date(`${lunediIso}T00:00:00`);
  const [bozza, setBozza] = useState<Config>(config);
  const [salvato, setSalvato] = useState(false);
  const [vediAnteprima, setVediAnteprima] = useState(false);
  const [copiato, setCopiato] = useState(false);
  const link =
    typeof window === "undefined" ? "" : `${window.location.origin}/prenota/${slug}`;
  const [prezzoTesto, setPrezzoTesto] = useState(
    inEuro(config.prezzoDefault).replace(" €", "")
  );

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

        <div className="field">
          <label htmlFor="cfgPrezzo">Tariffa di un allenamento</label>
          <input
            id="cfgPrezzo"
            name="prezzoDefault"
            type="text"
            inputMode="decimal"
            value={prezzoTesto}
            onChange={(e) => {
              setPrezzoTesto(e.target.value);
              setSalvato(false);
            }}
          />
          <span className="hint">
            In euro. Vale per chi non ha una tariffa sua: quella si mette sulla scheda del
            singolo cliente. Cambiandola, gli allenamenti già fatti restano al prezzo di
            allora.
          </span>
        </div>

        <h2 style={{ fontSize: 16, marginTop: 6 }}>Prenotazioni</h2>
        <p className="hint" style={{ marginTop: -4 }}>
          Le regole di chi si prenota da solo. <strong>Quando</strong> si può prenotare lo
          decidi in Agenda → Gestisci orari.
        </p>

        <div className="field">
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
          <span className="hint">
            Chi lo apre si registra, poi vede le fasce libere, quanti posti restano e chi
            si è già prenotato in ciascuna, come nome e iniziale del cognome («Marco R.»).
            Restano fuori telefoni, email, note e gli allenamenti in fasce diverse da
            quella che sta guardando.
          </span>
        </div>

        {/*
          Lo stesso interruttore che stava in Gestisci orari, ma qui dentro al
          modulo delle impostazioni: cambia solo la bozza e il valore viaggia
          in un campo nascosto, cosi' vale quando si preme Salva come tutto il
          resto della pagina.
        */}
        <div className="interruttore" style={{ marginTop: 0 }}>
          <input
            type="hidden"
            name="autoConferma"
            value={bozza.autoConferma ? "on" : "off"}
          />
          <button
            type="button"
            role="switch"
            aria-checked={bozza.autoConferma}
            aria-label="Accetta le prenotazioni in automatico"
            className="switch"
            onClick={() => campo("autoConferma", !bozza.autoConferma)}
          >
            <span className="pomello" />
          </button>
          <div className="testo">
            <strong>Accetta le prenotazioni in automatico</strong>
            <span className={`stato ${bozza.autoConferma ? "acceso" : ""}`}>
              {bozza.autoConferma
                ? "Acceso: chi prenota entra dritto in agenda, senza passare da te."
                : "Spento: ogni richiesta arriva in Richieste e la accetti tu."}
            </span>
            <span className="hint">
              {bozza.autoConferma
                ? "Più comodo, ma non puoi filtrare chi entra."
                : "Finché non rispondi, il posto resta impegnato e non lo vede nessun altro."}
            </span>
          </div>
        </div>

        <div className="interruttore" style={{ marginTop: 0 }}>
          <input
            type="hidden"
            name="creditoObbligatorio"
            value={bozza.creditoObbligatorio ? "on" : "off"}
          />
          <button
            type="button"
            role="switch"
            aria-checked={bozza.creditoObbligatorio}
            aria-label="Si prenota solo con credito"
            className="switch"
            onClick={() => campo("creditoObbligatorio", !bozza.creditoObbligatorio)}
          >
            <span className="pomello" />
          </button>
          <div className="testo">
            <strong>Si prenota solo con credito</strong>
            <span className={`stato ${bozza.creditoObbligatorio ? "acceso" : ""}`}>
              {bozza.creditoObbligatorio
                ? "Acceso: dal link pubblico prenota solo chi ha già versato abbastanza."
                : "Spento: dal link pubblico si prenota anche senza avere credito."}
            </span>
            <span className="hint">
              {bozza.creditoObbligatorio
                ? "Il credito lo carichi tu dalla scheda del cliente, col tasto «Credito». Tu resti libero di mettere chiunque in agenda a mano."
                : "Acceso, chi non ha credito vede gli orari ma non può prenderli."}
            </span>
          </div>
        </div>


        <div className="field">
          <label htmlFor="cfgMinimo">Persone minime per fare la lezione</label>
          <select
            id="cfgMinimo"
            name="minimoPartecipanti"
            value={bozza.minimoPartecipanti}
            onChange={(e) => campo("minimoPartecipanti", Number(e.target.value))}
          >
            <option value={0}>Nessun minimo: si fa anche con una persona</option>
            {[2, 3, 4, 5, 6, 8, 10].map((n) => (
              <option key={n} value={n}>
                Almeno {n} persone
              </option>
            ))}
          </select>
          <span className="hint">
            {bozza.minimoPartecipanti < 2
              ? "Ogni lezione presa dal link è confermata da subito."
              : `Sotto le ${bozza.minimoPartecipanti} persone la lezione resta da confermare: la vedi segnata in agenda e decidi tu se farla o toglierla. Chi si è prenotato lo legge nei suoi allenamenti. Nelle fasce con meno posti di così basta riempirle.`}
          </span>
        </div>

        <div className="field">
          <label htmlFor="cfgDisdetta">Disdetta dei clienti</label>
          <select
            id="cfgDisdetta"
            name="oreDisdetta"
            value={bozza.oreDisdetta}
            onChange={(e) => campo("oreDisdetta", Number(e.target.value))}
          >
            <option value={0}>Non possono disdire da soli</option>
            {[2, 4, 6, 8, 12, 24, 48, 72].map((o) => (
              <option key={o} value={o}>
                Fino a {o} ore prima
              </option>
            ))}
          </select>
          <span className="hint">
            {bozza.oreDisdetta === 0
              ? "Chi non può venire deve scriverti: la fascia non si libera da sola."
              : `Oltre questo limite devono scriverti. Le disdette le vedi in Richieste.`}
          </span>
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
            aria-expanded={vediAnteprima}
            onClick={() => setVediAnteprima((v) => !v)}
          >
            {vediAnteprima ? "Nascondi anteprima" : "Vedi anteprima"}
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

      {vediAnteprima ? (
        <div className="card" style={{ padding: 14, marginTop: 14 }}>
          <h2 style={{ fontSize: 16, marginBottom: 4 }}>Anteprima</h2>
          <p className="hint" style={{ marginTop: 0, marginBottom: 9 }}>
            {reali.length
              ? `Com'è il messaggio per ${reali[0].cliente.nome || "il primo cliente"} con gli orari di questa settimana.`
              : "Nessuno è in agenda questa settimana, quindi è costruita su un esempio."}
          </p>
          <div className="preview">{anteprima}</div>
        </div>
      ) : null}

      {amministratore ? (
        <div className="card" style={{ padding: 14, marginTop: 14 }}>
          <h2 style={{ fontSize: 16, marginBottom: 4 }}>Gli altri trainer</h2>
          <p className="hint" style={{ marginTop: 0, marginBottom: 11 }}>
            Ogni trainer ha i suoi clienti, la sua agenda, i suoi conti e il suo link
            pubblico: nessuno vede i dati di un altro. Da qui crei i loro accessi e, se
            serve, cambi una password dimenticata.
          </p>
          <Link className="btn" href="/trainer">
            Gestisci i trainer
          </Link>
        </div>
      ) : null}
    </>
  );
}
