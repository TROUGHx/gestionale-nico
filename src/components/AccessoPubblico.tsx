"use client";

import { useActionState, useState } from "react";
import { accedi, registrati } from "@/actions";

export default function AccessoPubblico({
  nomePt,
  slug,
}: {
  nomePt: string;
  slug: string;
}) {
  const [modo, setModo] = useState<"accedi" | "registrati">("accedi");

  return (
    <div className="loginwrap">
      <div className="card logincard" style={{ maxWidth: 420 }}>
        <div>
          <div className="lg">
            {nomePt ? `Allenamenti con ${nomePt}` : "Prenota un allenamento"}
          </div>
          <p className="ls">
            {modo === "accedi"
              ? "Accedi con la tua email per vedere gli orari liberi e prenotare."
              : "Crea un account: ti serve una volta sola, poi prenoti in due tocchi."}
          </p>
        </div>

        <div className="chips" role="tablist">
          <button
            className="chip"
            type="button"
            role="tab"
            aria-pressed={modo === "accedi"}
            onClick={() => setModo("accedi")}
          >
            Ho già un account
          </button>
          <button
            className="chip"
            type="button"
            role="tab"
            aria-pressed={modo === "registrati"}
            onClick={() => setModo("registrati")}
          >
            Sono nuovo
          </button>
        </div>

        {modo === "accedi" ? (
          <FormAccedi nomePt={nomePt} slug={slug} />
        ) : (
          <FormRegistrati slug={slug} />
        )}
      </div>
    </div>
  );
}

function FormAccedi({ nomePt, slug }: { nomePt: string; slug: string }) {
  const [errore, azione, inCorso] = useActionState(
    async (stato: string | null, form: FormData) => {
      const esito = await accedi(stato, form);
      return esito === "ok" ? null : esito;
    },
    null
  );

  return (
    <form action={azione} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
      {/* Con quale trainer si sta entrando: lo dice l'indirizzo della pagina. */}
      <input type="hidden" name="trainer" value={slug} />
      <div className="field">
        <label htmlFor="aEmail">Email</label>
        <input id="aEmail" name="email" type="email" required autoComplete="email" autoFocus />
      </div>
      <div className="field">
        <label htmlFor="aPass">Password</label>
        <input
          id="aPass"
          name="password"
          type="password"
          required
          autoComplete="current-password"
        />
      </div>

      {errore ? <div className="err">{errore}</div> : null}

      <button className="btn primary" type="submit" disabled={inCorso}>
        {inCorso ? "Controllo…" : "Entra"}
      </button>

      <p className="hint" style={{ margin: 0 }}>
        Password dimenticata? Scrivi a {nomePt || "il tuo trainer"}: te ne assegna una
        nuova in un attimo.
      </p>
    </form>
  );
}

function FormRegistrati({ slug }: { slug: string }) {
  const [errore, azione, inCorso] = useActionState(
    async (stato: string | null, form: FormData) => {
      const esito = await registrati(stato, form);
      return esito === "ok" ? null : esito;
    },
    null
  );

  return (
    <form action={azione} style={{ display: "flex", flexDirection: "column", gap: 13 }}>
      <input type="hidden" name="trainer" value={slug} />

      {/* Campo esca contro i moduli compilati dai bot. */}
      <input
        type="text"
        name="azienda"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        style={{ position: "absolute", left: "-9999px", width: 1, height: 1 }}
      />

      <div className="row">
        <div className="field">
          <label htmlFor="rNome">Nome</label>
          <input id="rNome" name="nome" type="text" required autoComplete="given-name" />
        </div>
        <div className="field">
          <label htmlFor="rCognome">Cognome</label>
          <input id="rCognome" name="cognome" type="text" autoComplete="family-name" />
        </div>
      </div>

      <div className="field">
        <label htmlFor="rEmail">Email</label>
        <input id="rEmail" name="email" type="email" required autoComplete="email" />
      </div>

      <div className="field">
        <label htmlFor="rTel">Telefono</label>
        <input id="rTel" name="telefono" type="tel" required autoComplete="tel" />
        <span className="hint">Serve al trainer per mandarti gli orari su WhatsApp.</span>
      </div>

      <div className="field">
        <label htmlFor="rPass">Password</label>
        <input
          id="rPass"
          name="password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
        />
        <span className="hint">Almeno 8 caratteri.</span>
      </div>

      {errore ? <div className="err">{errore}</div> : null}

      <button className="btn primary" type="submit" disabled={inCorso}>
        {inCorso ? "Creo l'account…" : "Crea account"}
      </button>
    </form>
  );
}
