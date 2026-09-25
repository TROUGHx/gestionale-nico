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

-- Sedute doppie nello stesso giorno e alla stessa ora: le persone confluiscono
-- nella piu' vecchia e le altre righe spariscono. Rieseguibile: dopo la prima
-- volta non trova piu' nulla da unire.
with principale as (
  select settimana, giorno, ora, min(id) as tenuta
  from sessioni group by settimana, giorno, ora
)
insert into sessione_clienti (sessione_id, cliente_id)
select p.tenuta, sc.cliente_id
from sessione_clienti sc
join sessioni s on s.id = sc.sessione_id
join principale p on p.settimana = s.settimana and p.giorno = s.giorno and p.ora = s.ora
where s.id <> p.tenuta
on conflict do nothing;

with principale as (
  select settimana, giorno, ora, min(id) as tenuta
  from sessioni group by settimana, giorno, ora
)
delete from sessioni s
using principale p
where p.settimana = s.settimana and p.giorno = s.giorno and p.ora = s.ora
  and s.id <> p.tenuta;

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

-- Ripulisce le prenotazioni accettate rimaste senza la loro seduta: capitava
-- cancellando un allenamento dall'agenda, e lasciava chi l'aveva prenotato
-- bloccato su una fascia che in agenda non esisteva piu'. Rieseguibile.
update prenotazioni p set stato = 'annullata'
where p.stato = 'accettata'
  and not exists (
    select 1 from sessioni s
    where s.settimana = p.settimana and s.giorno = p.giorno and s.ora = p.ora
  );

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

-- Iscrizioni gia' esistenti senza prezzo: si congela quello di adesso, cosi'
-- da qui in avanti non si muovono piu'. Rieseguibile.
update sessione_clienti sc
set prezzo = coalesce(
  (select c.prezzo from clienti c where c.id = sc.cliente_id),
  (select cf.prezzo_default from config cf where cf.id = 1),
  3000
)
where sc.prezzo is null;

-- Ogni singolo allenamento puo' essere segnato come pagato. Chi salda di
-- volta in volta si gestisce cosi', spuntando la data; chi paga in blocco
-- usa invece la tabella pagamenti. I due modi convivono: il dovuto conta
-- solo gli allenamenti non spuntati, meno i pagamenti ricevuti.
alter table sessione_clienti add column if not exists pagata boolean not null default false;
