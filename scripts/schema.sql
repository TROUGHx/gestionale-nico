-- Schema del gestionale. Rieseguibile senza danni: crea solo ciò che manca.

create table if not exists clienti (
  id        text primary key,
  nome      text        not null default '',
  cognome   text        not null default '',
  telefono  text        not null default '',
  note      text        not null default '',
  creato    timestamptz not null default now()
);

create table if not exists sessioni (
  id        text primary key,
  settimana text not null,              -- chiave ISO, es. 2026-W40
  data      date not null,
  giorno    int  not null,              -- 0 = lunedì … 6 = domenica
  ora       text not null,              -- HH:MM
  durata    int  not null default 60,   -- minuti
  note      text not null default ''
);

create index if not exists sessioni_settimana_idx on sessioni (settimana);

-- Il tipo di seduta (individuale, duo, gruppo…) è stato rimosso:
-- toglie la colonna anche dai database creati prima.
alter table sessioni drop column if exists tipo;

-- Chi si allena in quale seduta. La cancellazione a cascata tiene
-- l'agenda pulita quando si elimina un cliente o una sessione.
create table if not exists sessione_clienti (
  sessione_id text not null references sessioni (id) on delete cascade,
  cliente_id  text not null references clienti  (id) on delete cascade,
  primary key (sessione_id, cliente_id)
);

create index if not exists sessione_clienti_cliente_idx on sessione_clienti (cliente_id);

-- Riga unica di configurazione (id sempre 1).
create table if not exists config (
  id         int  primary key default 1,
  nome_pt    text not null default 'Nico',
  prefisso   text not null default '+39',
  ora_inizio int  not null default 7,
  ora_fine   int  not null default 22,
  template   text not null default ''
);

-- Fasce che il trainer apre alle prenotazioni dal link pubblico. Sono
-- settimanali e si ripetono: giorno 0-6, ora di inizio, durata e posti.
create table if not exists disponibilita (
  id     text primary key,
  giorno int  not null,
  ora    text not null,
  durata int  not null default 60,
  posti  int  not null default 1
);

-- Account delle persone che si prenotano dal link pubblico. La password e'
-- conservata solo come impronta PBKDF2, mai in chiaro. cliente_id collega
-- l'account alla scheda in rubrica, quando il trainer accetta la prima
-- prenotazione.
create table if not exists utenti (
  id         text        primary key,
  nome       text        not null,
  cognome    text        not null default '',
  email      text        not null unique,
  telefono   text        not null default '',
  impronta   text        not null,
  cliente_id text        references clienti (id) on delete set null,
  creato     timestamptz not null default now()
);

-- Richieste arrivate dal link pubblico, in attesa che il trainer le accetti.
-- Restano qui anche dopo: servono da storico di chi ha chiesto cosa.
create table if not exists prenotazioni (
  id        text        primary key,
  settimana text        not null,
  data      date        not null,
  giorno    int         not null,
  ora       text        not null,
  durata    int         not null default 60,
  nome      text        not null,
  telefono  text        not null default '',
  note      text        not null default '',
  stato     text        not null default 'attesa',
  creato    timestamptz not null default now()
);

create index if not exists prenotazioni_stato_idx on prenotazioni (stato);
create index if not exists prenotazioni_settimana_idx on prenotazioni (settimana, giorno, ora);

-- Chi e' gia' stato avvisato, settimana per settimana. L'impronta registra
-- gli orari effettivamente spediti: se poi l'agenda cambia non corrisponde
-- piu' e la persona torna fra quelle da avvisare.
create table if not exists invii (
  settimana  text not null,
  cliente_id text not null references clienti (id) on delete cascade,
  impronta   text not null,
  inviato_il timestamptz not null default now(),
  primary key (settimana, cliente_id)
);

-- Le prenotazioni sanno da quale account arrivano.
alter table prenotazioni add column if not exists utente_id text references utenti (id) on delete set null;

-- Interruttore del link pubblico: se acceso, le prenotazioni entrano in agenda
-- da sole senza passare da Richieste.
alter table config add column if not exists auto_conferma boolean not null default false;

-- Scostamenti dalla settimana tipo, validi per una settimana sola:
-- 'chiusa' toglie una fascia ricorrente, 'aperta' ne aggiunge una in piu'.
create table if not exists eccezioni (
  id        text primary key,
  settimana text not null,
  giorno    int  not null,
  ora       text not null,
  tipo      text not null,
  durata    int  not null default 60,
  posti     int  not null default 5
);

create index if not exists eccezioni_settimana_idx on eccezioni (settimana);

-- Quante ore prima un cliente puo' disdire da solo. 0 = non puo', deve
-- scrivere al trainer.
alter table config add column if not exists ore_disdetta int not null default 12;

-- Soldi. Gli importi sono in centesimi: con i decimali in virgola mobile i
-- totali finirebbero per sballare di qualche centesimo.

-- Tariffa predefinita, usata per chi non ne ha una sua.
alter table config add column if not exists prezzo_default int not null default 3000;

-- Tariffa del singolo cliente. Se e' null si usa quella predefinita.
alter table clienti add column if not exists prezzo int;

-- Quanto costa quell'allenamento a quella persona. Si scrive quando la si
-- iscrive e non cambia piu': se domani il trainer alza il listino, gli
-- allenamenti gia' fatti restano al prezzo di allora.
alter table sessione_clienti add column if not exists prezzo int;

create table if not exists pagamenti (
  id         text        primary key,
  cliente_id text        not null references clienti (id) on delete cascade,
  importo    int         not null,
  data       date        not null,
  nota       text        not null default '',
  creato     timestamptz not null default now()
);

create index if not exists pagamenti_cliente_idx on pagamenti (cliente_id);

-- Ogni singolo allenamento puo' essere segnato come pagato. Chi salda di
-- volta in volta si gestisce cosi', spuntando la data; chi paga in blocco
-- usa invece la tabella pagamenti. I due modi convivono: il dovuto conta
-- solo gli allenamenti non spuntati, meno i pagamenti ricevuti.
alter table sessione_clienti add column if not exists pagata boolean not null default false;

-- Le correzioni ai dati che devono conoscere il trainer stanno in
-- multi-trainer.sql, eseguito subito dopo questo file: qui il proprietario
-- non esiste ancora.

-- Si prenota solo con credito: acceso, dal link pubblico passa solo chi ha
-- gia' versato abbastanza da coprire l'allenamento che sta prendendo. Il
-- credito e' quello che il conto conosce gia' (versamenti meno allenamenti),
-- quindi non serve un secondo portafoglio che potrebbe dire il contrario.
alter table config add column if not exists credito_obbligatorio boolean not null default false;

-- Numero minimo di iscritti perche' una lezione sia effettiva. 0 = nessun
-- minimo, come prima.
alter table config add column if not exists minimo_partecipanti int not null default 0;

-- Quante persone servono a QUESTA lezione. Si scrive quando la lezione nasce
-- da una prenotazione e non cambia piu', come il prezzo: se domani il trainer
-- alza il minimo, le lezioni gia' prese restano alle condizioni di allora.
-- 0 = effettiva comunque, ed e' il valore di chi la mette in agenda a mano,
-- perche' mettendocela sta gia' decidendo lui.
alter table sessioni add column if not exists minimo int not null default 0;

-- Lezioni invece di soldi. Il trainer carica un pacchetto di lezioni a una
-- persona, e ogni allenamento in agenda ne consuma una. La quantita' puo'
-- essere negativa: serve a correggere una ricarica sbagliata senza
-- cancellarla, cosi' resta traccia di cosa e' successo.
create table if not exists ricariche (
  id         text        primary key,
  trainer_id text        references trainer (id) on delete cascade,
  cliente_id text        not null references clienti (id) on delete cascade,
  quantita   int         not null,
  data       date        not null,
  nota       text        not null default '',
  creato     timestamptz not null default now()
);

create index if not exists ricariche_cliente_idx on ricariche (cliente_id);
create index if not exists ricariche_trainer_idx on ricariche (trainer_id);
