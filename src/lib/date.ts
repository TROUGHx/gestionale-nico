export const DAYS = [
  "Lunedì",
  "Martedì",
  "Mercoledì",
  "Giovedì",
  "Venerdì",
  "Sabato",
  "Domenica",
];
export const DAYS_S = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];

export function p2(n: number) {
  return n < 10 ? `0${n}` : String(n);
}

/** Lunedì della settimana che contiene `d`, a mezzanotte locale. */
export function lunediDi(d: Date) {
  const x = new Date(d);
  const g = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - g);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addGiorni(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function iso(d: Date) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export function ddmm(d: Date) {
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}`;
}

/** Anno e numero di settimana secondo ISO 8601. */
export function settimanaISO(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const g = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - g);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const num = Math.ceil(((t.getTime() - y0.getTime()) / 86400000 + 1) / 7);
  return { anno: t.getUTCFullYear(), num };
}

export function chiaveSettimana(d: Date) {
  const s = settimanaISO(d);
  return `${s.anno}-W${p2(s.num)}`;
}

/** Ricostruisce il lunedì a partire da una chiave "2026-W40". */
export function lunediDaChiave(chiave: string): Date | null {
  const m = /^(\d{4})-W(\d{1,2})$/.exec(chiave ?? "");
  if (!m) return null;
  const anno = Number(m[1]);
  const num = Number(m[2]);
  if (num < 1 || num > 53) return null;
  // Il 4 gennaio cade sempre nella settimana 1 ISO.
  const quattro = new Date(anno, 0, 4);
  return addGiorni(lunediDi(quattro), (num - 1) * 7);
}

export function minuti(hhmm: string) {
  const [h, m] = String(hhmm ?? "0:00").split(":");
  return Number(h) * 60 + (Number(m) || 0);
}

export function orario(m: number) {
  const v = Math.max(0, Math.min(24 * 60 - 1, Math.round(m)));
  return `${p2(Math.floor(v / 60))}:${p2(v % 60)}`;
}
