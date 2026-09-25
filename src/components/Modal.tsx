"use client";

import { useEffect } from "react";

/**
 * Quante finestre sono aperte in questo momento. Ne può essercene più d'una
 * (la conferma di eliminazione sta sopra la scheda dell'allenamento): la
 * pagina va sbloccata solo quando si chiude l'ultima.
 */
let aperte = 0;
let scrollBloccato = 0;

/**
 * Blocca lo scorrimento della pagina sotto. Su iOS `overflow: hidden` sul
 * body non basta — il tocco continua a trascinare la pagina — quindi si fissa
 * il body alla posizione corrente e la si ripristina alla chiusura.
 */
function bloccaPagina() {
  aperte += 1;
  if (aperte > 1) return;

  scrollBloccato = window.scrollY;
  const b = document.body.style;
  b.position = "fixed";
  b.top = `-${scrollBloccato}px`;
  b.left = "0";
  b.right = "0";
  b.width = "100%";
}

function sbloccaPagina() {
  aperte = Math.max(0, aperte - 1);
  if (aperte > 0) return;

  const b = document.body.style;
  b.position = "";
  b.top = "";
  b.left = "";
  b.right = "";
  b.width = "";
  window.scrollTo(0, scrollBloccato);
}

export default function Modal({
  titolo,
  onClose,
  children,
  footer,
  largo = false,
}: {
  titolo: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  /** Per contenuti che hanno bisogno di respiro, come la settimana intera. */
  largo?: boolean;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);

  useEffect(() => {
    bloccaPagina();
    return sbloccaPagina;
  }, []);

  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal${largo ? " largo" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={titolo}
      >
        <header>
          <h2>{titolo}</h2>
          <button className="icon-btn" type="button" aria-label="Chiudi" onClick={onClose}>
            ✕
          </button>
        </header>
        <div className="body">{children}</div>
        {footer ? <footer>{footer}</footer> : null}
      </div>
    </div>
  );
}
