"use client";

import { useActionState } from "react";
import { entra } from "@/actions";

export default function LoginForm({ da }: { da: string }) {
  const [errore, azione, inCorso] = useActionState(entra, null);

  return (
    <div className="loginwrap">
      <form className="card logincard" action={azione}>
        <div>
          <div className="lg">Agenda PT</div>
          <p className="ls">Inserisci la password per entrare.</p>
        </div>

        <input type="hidden" name="da" value={da} />

        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            autoFocus
            required
          />
        </div>

        {errore ? <div className="err">{errore}</div> : null}

        <button className="btn primary" type="submit" disabled={inCorso}>
          {inCorso ? "Controllo…" : "Entra"}
        </button>
      </form>
    </div>
  );
}
