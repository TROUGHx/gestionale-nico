/**
 * Impalcatura mostrata mentre la pagina arriva dal server. Non accorcia
 * l'attesa, ma la rende visibile: premendo una voce del menu si vede subito
 * qualcosa cambiare, invece di restare sulla pagina vecchia come se il tocco
 * non fosse stato registrato.
 */
export default function Scheletro({ righe = 4 }: { righe?: number }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr">Caricamento…</span>
      <div className="scheletro-barra">
        <span className="blocco" style={{ width: 150, height: 34 }} />
        <span className="blocco" style={{ width: 90, height: 34, marginLeft: "auto" }} />
      </div>
      {Array.from({ length: righe }).map((_, i) => (
        <div key={i} className="card scheletro-riga">
          <span className="blocco" style={{ width: `${55 - i * 6}%`, height: 15 }} />
          <span className="blocco" style={{ width: `${35 - i * 4}%`, height: 12 }} />
        </div>
      ))}
    </div>
  );
}
