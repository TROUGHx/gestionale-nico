"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { esci } from "@/actions";

const VOCI = [
  { href: "/", label: "Agenda" },
  { href: "/clienti", label: "Clienti" },
  { href: "/richieste", label: "Richieste" },
  { href: "/abbonamenti", label: "Abbonamenti" },
  { href: "/impostazioni", label: "Impostazioni" },
];

export default function Shell({
  nomePt,
  richieste = 0,
  children,
}: {
  nomePt: string;
  /** Quante prenotazioni aspettano una risposta: il pallino nel menu. */
  richieste?: number;
  children: React.ReactNode;
}) {
  const path = usePathname();

  return (
    <div className="shell">
      <div className="topbar">
        <div className="topbar-in">
          <div className="brand">
            <span className="brand-mark">{nomePt ? `Agenda ${nomePt}` : "Agenda PT"}</span>
            <span className="brand-sub">gestionale</span>
          </div>
          <nav className="nav" aria-label="Sezioni">
            {VOCI.map((v) => (
              <Link
                key={v.href}
                href={v.href}
                aria-current={path === v.href ? "page" : undefined}
              >
                {v.label}
                {v.href === "/richieste" && richieste > 0 ? (
                  <span className="pallino" aria-label={`${richieste} in attesa`}>
                    {richieste}
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>
          <form action={esci}>
            <button className="logout" type="submit">
              Esci
            </button>
          </form>
        </div>
      </div>
      <main className="main">{children}</main>
    </div>
  );
}
