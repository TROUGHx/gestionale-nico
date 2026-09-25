/**
 * Schermata mostrata quando il database non risponde: quasi sempre
 * DATABASE_URL mancante o tabelle non ancora create.
 */
export default function ErroreDb({ errore }: { errore: unknown }) {
  const messaggio = errore instanceof Error ? errore.message : String(errore);
  const tabelleMancanti = /relation .* does not exist/i.test(messaggio);

  return (
    <div className="shell">
      <main className="main">
        <div className="card" style={{ padding: 22, maxWidth: 620, margin: "40px auto" }}>
          <h1 style={{ fontSize: 20, marginBottom: 10 }}>
            {tabelleMancanti ? "Le tabelle non ci sono ancora" : "Database non raggiungibile"}
          </h1>
          <p style={{ color: "var(--muted)", marginTop: 0 }}>
            {tabelleMancanti
              ? "Il database risponde ma è vuoto. Lancia una volta sola, dalla cartella del progetto:"
              : "Controlla che DATABASE_URL sia impostata: in locale nel file .env.local, su Vercel nelle Environment Variables del progetto (poi serve un nuovo deploy)."}
          </p>
          {tabelleMancanti ? (
            <pre className="preview" style={{ maxHeight: "none" }}>
              npm run db:init
            </pre>
          ) : null}
          <details style={{ marginTop: 14 }}>
            <summary className="hint" style={{ cursor: "pointer" }}>
              Dettaglio tecnico
            </summary>
            <pre className="preview" style={{ marginTop: 8 }}>
              {messaggio}
            </pre>
          </details>
        </div>
      </main>
    </div>
  );
}
