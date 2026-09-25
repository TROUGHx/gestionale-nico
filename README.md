# Agenda PT — gestionale

Agenda settimanale, anagrafica clienti e invio degli orari su WhatsApp.
Next.js 15 + Postgres (Neon). Pensato per essere messo online su Vercel.

---

## Cosa serve (tutto gratuito, nessuna carta di credito)

- **Neon** — il database. Piano gratuito: 0,5 GB, più che sufficiente.
- **Vercel** — l'hosting. Piano Hobby gratuito.
- **GitHub** — per collegare il codice a Vercel.

> Nota sui termini: il piano Hobby di Vercel è per progetti **non commerciali**.
> Per un'agenda che il trainer usa per sé è una zona grigia. Se vuoi stare
> tranquillo, **Cloudflare Pages** ha un piano gratuito che consente l'uso
> commerciale e regge lo stesso codice.

---

## 1. Creare il database su Neon

1. Vai su **https://neon.tech** e registrati (va bene l'accesso con GitHub).
2. Crea un progetto — chiamalo per esempio `gestionale`. Come regione scegli
   **Europe (Frankfurt)**: è la più vicina.
3. A progetto creato compare la **Connection string**. Scegli la versione
   **Pooled connection** e copiala: è una riga che comincia con `postgresql://`.

## 2. Configurare il progetto in locale

Nella cartella del progetto crea il file `.env.local` (copia `.env.example`) e
riempilo con tre valori:

```
DATABASE_URL="…la connection string copiata da Neon…"
APP_PASSWORD="…la password per entrare nel gestionale…"
AUTH_SECRET="…una stringa lunga e casuale…"
```

Per generare `AUTH_SECRET`:

```bash
openssl rand -base64 32
```

> Se nella cartella c'è già un `.env.local` con dentro `prova`, è il file di
> test che ho usato io: sovrascrivi tutti e tre i valori.

## 3. Creare le tabelle

Una volta sola:

```bash
npm run db:init
```

Deve stampare `Database pronto`. Se dice che manca `DATABASE_URL`, il punto 2
non è andato a buon fine.

## 4. Provarlo sul computer

```bash
npm run dev
```

Apri **http://localhost:3000**, entra con la password scelta al punto 2.
Nella pagina Clienti c'è "Carica dati di esempio" per vedere subito com'è fatto
(i clienti finti si chiamano "(esempio)": cancellali quando inserisci i veri).

## 5. Metterlo online

**Codice su GitHub** — crea un repository vuoto su github.com, poi:

```bash
git add -A && git commit -m "Gestionale PT" && git branch -M main
```

```bash
git remote add origin https://github.com/TUO-UTENTE/gestionale-nico.git && git push -u origin main
```

**Deploy su Vercel**

1. Vai su **https://vercel.com**, accedi con GitHub, premi **Add New → Project**
   e scegli il repository appena creato.
2. Prima di premere Deploy apri **Environment Variables** e incolla le stesse
   tre righe del punto 2 (`DATABASE_URL`, `APP_PASSWORD`, `AUTH_SECRET`).
   Vanno messe su tutti e tre gli ambienti (Production, Preview, Development).
3. Premi **Deploy**. Dopo un paio di minuti hai un indirizzo tipo
   `gestionale-nico.vercel.app`.

Quell'indirizzo si apre da qualsiasi telefono. Su iPhone, da Safari:
**Condividi → Aggiungi a schermata Home**, e diventa un'icona come un'app.

> Se in futuro cambi una variabile d'ambiente su Vercel, serve un nuovo deploy
> perché abbia effetto (Deployments → … → Redeploy).

---

## Come funziona l'invio su WhatsApp

Il tasto verde raccoglie tutti i clienti che compaiono nella settimana aperta,
compone per ciascuno il messaggio con i suoi orari e apre WhatsApp con il testo
**già scritto**: resta da premere invio.

L'invio non può essere completamente automatico: WhatsApp non permette a un sito
di spedire messaggi dal numero personale. Per farlo davvero da solo servirebbe
**WhatsApp Business API** (account business verificato da Meta, template
approvati, costo a messaggio).

Chi non ha il numero in anagrafica ha il tasto "Copia" al posto di "WhatsApp".

---

## Il link pubblico per le prenotazioni

`/prenota` — per esempio `gestionale-nico.vercel.app/prenota` — è l'unica pagina
fuori dal login. Si dà ai clienti, anche su WhatsApp o Instagram.

**Serve un account.** Chi apre il link si registra con nome, cognome, email,
telefono e password, oppure accede se l'ha già fatto. Il telefono è
obbligatorio: senza, il trainer non può mandargli gli orari su WhatsApp.

**Cosa vede una volta dentro:** i propri allenamenti (in attesa o confermati) e
solo le fasce che il trainer ha aperto, con quanti posti restano ("2 posti su
3") e **chi c'è già** in ciascuna. I nomi sono accorciati a nome più iniziale
del cognome ("Marco R."): basta a riconoscere un compagno di allenamento senza
esporre il nome intero. Numeri di telefono, email, note e allenamenti in altre
fasce non escono mai. Le fasce già passate e quelle al completo non sono
selezionabili.

**Le password** non sono mai salvate in chiaro: si conserva solo un'impronta
PBKDF2-SHA256 con 210.000 giri e sale diverso per ciascuno, calcolata con la
Web Crypto (nessuna libreria esterna). Il cookie di sessione dura 60 giorni ed
è `httpOnly`, quindi JavaScript non può leggerlo né cancellarlo.

**Password dimenticata:** non c'è il recupero via email, che richiederebbe un
servizio esterno a pagamento. Il trainer va in *Clienti → Account online*,
preme **Nuova password**, e la password generata compare una volta sola: la
manda lui su WhatsApp. Quella vecchia smette di funzionare all'istante.

**Come si aprono le fasce:** in Agenda, tasto **Gestisci orari** accanto a
"Invia orari su WhatsApp".
Si scelgono i giorni, un intervallo (dalle / alle), ogni quanto e quanti posti
(5 di default), e l'intervallo viene riempito di fasce in un colpo solo:
"lunedì, mercoledì e venerdì dalle 9 alle 12, ogni 60 minuti" apre nove fasce.
Le ore già aperte vengono saltate, così il tasto si può premere due volte senza
creare doppioni. Sotto c'è la settimana intera, giorno per giorno: si chiude
una singola fascia con la ✕ o un giorno intero con *chiudi*. Da lì si copia
anche il link.

**Settimana tipo ed eccezioni.** In cima alla finestra si sceglie cosa si sta
modificando: la **settimana tipo**, che vale ogni settimana da qui in avanti,
oppure una **settimana precisa** (con le date reali di ogni giorno). Lavorando
su una settimana precisa, la ✕ chiude la fascia **solo lì** — compare barrata
con una freccia per rimetterla — e "Apri solo in questa settimana" aggiunge
fasce straordinarie, segnate col bordo tratteggiato. Serve per ferie, festivi o
un allenamento in più, senza toccare la settimana tipo.

**Chiudere una fascia dove c'è gente:** compare una finestra con i nomi di chi
è già prenotato e la data di ciascuno. Chiudere la fascia **non disdice** quegli
allenamenti — restano in agenda e vanno spostati o eliminati da lì — impedisce
solo nuove prenotazioni a quell'ora. Le fasce con qualcuno dentro sono segnate
nella settimana con il numero di iscritti e il bordo colorato.

**L'interruttore:** sempre in quella finestra si sceglie se le prenotazioni
devono aspettare la conferma del trainer (predefinito) oppure entrare da sole
in agenda. Le due strade passano dalla stessa funzione interna, quindi si
comportano allo stesso identico modo su clienti, sedute e collegamento
dell'account.

**Cosa succede a una prenotazione:** finisce in *Richieste*, con un pallino nel
menu. Finché il trainer non decide, il posto resta impegnato e non lo vede
nessun altro. Accettando, la persona entra in agenda a quell'ora e finisce fra
i clienti; se ha lo stesso numero di una scheda già presente viene riusata
quella, senza doppioni.

**Contro gli abusi:** il modulo ha un campo esca contro i moduli compilati
automaticamente, i posti vengono ricontrollati sul server e non solo a video, e
lo stesso numero non può avere due richieste in attesa per la stessa fascia.
Resta comunque un link pubblico: se gira troppo, basta chiudere le fasce da
Impostazioni per fermare le prenotazioni.

---

## Struttura

```
scripts/schema.sql     tabelle del database
scripts/init-db.mjs    le crea (npm run db:init)
src/middleware.ts      blocca le pagine a chi non ha fatto il login
src/lib/auth.ts        password unica + cookie firmato (30 giorni)
src/lib/db.ts          letture dal database
src/lib/date.ts        settimane ISO, giorni, orari
src/lib/messaggio.ts   testo dei messaggi e numeri in formato wa.me
src/actions/index.ts   tutte le scritture (server action)
src/app/               pagine: agenda, clienti, richieste, impostazioni,
                       login e /prenota (l'unica pubblica)
src/components/        interfaccia
legacy/artifact.html   la prima versione, pagina singola — solo storico
```

Il database ha sette tabelle: `clienti`, `sessioni`, `sessione_clienti` (chi si
allena in quale seduta), `config` (riga unica con nome del trainer, prefisso
telefonico, fascia oraria dell'agenda e testo del messaggio), `invii` (chi è
già stato avvisato, con l'impronta degli orari spediti), `disponibilita` (le
fasce aperte alle prenotazioni) e `prenotazioni` (le richieste dal link
pubblico).

Eliminando un cliente, la cancellazione a cascata lo toglie da sé da tutti gli
allenamenti in cui era inserito.

---

## Cambiare la password

È la variabile `APP_PASSWORD`. In locale nel `.env.local`, online nelle
Environment Variables di Vercel — poi Redeploy. Cambiando `AUTH_SECRET` si
sloggano subito tutti i dispositivi già dentro.
