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
