/**
 * Legge una variabile d'ambiente togliendo spazi e virgolette che la
 * racchiudono. Incollando un file .env nel pannello di Vercel capita che le
 * virgolette finiscano dentro il valore: senza questa pulizia la password
 * d'accesso o la stringa del database risultano sbagliate senza un motivo
 * visibile.
 */
export function env(nome: string): string {
  const grezzo = (process.env[nome] ?? "").trim();
  const conApici =
    (grezzo.startsWith('"') && grezzo.endsWith('"')) ||
    (grezzo.startsWith("'") && grezzo.endsWith("'"));
  return conApici && grezzo.length >= 2 ? grezzo.slice(1, -1) : grezzo;
}
