"use client";

import { useEffect } from "react";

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

  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={`modal${largo ? " largo" : ""}`} role="dialog" aria-modal="true" aria-label={titolo}>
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
