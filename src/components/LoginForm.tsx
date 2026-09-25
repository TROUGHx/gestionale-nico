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
          <p className="ls">Entra con la tua email e la tua password.</p>
        </div>

        <input type="hidden" name="da" value={da} />

        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            autoFocus
            required
          />
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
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
