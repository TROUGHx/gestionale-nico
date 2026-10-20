-- Passaggio a piu' trainer. Ogni trainer ha il suo mondo: clienti, agenda,
-- conti e link pubblico. Nessuna query deve poter attraversare il confine.

create table if not exists trainer (
  id             text        primary key,
  nome           text        not null,
  email          text        not null unique,
  impronta       text        not null,
  slug           text        not null unique,
  amministratore boolean     not null default false,
  attivo         boolean     not null default true,
  creato         timestamptz not null default now()
);

-- Il trainer proprietario di ogni cosa.
alter table clienti       add column if not exists trainer_id text references trainer (id) on delete cascade;
alter table sessioni      add column if not exists trainer_id text references trainer (id) on delete cascade;
alter table disponibilita add column if not exists trainer_id text references trainer (id) on delete cascade;
alter table eccezioni     add column if not exists trainer_id text references trainer (id) on delete cascade;
alter table prenotazioni  add column if not exists trainer_id text references trainer (id) on delete cascade;
alter table invii         add column if not exists trainer_id text references trainer (id) on delete cascade;
alter table pagamenti     add column if not exists trainer_id text references trainer (id) on delete cascade;
alter table utenti        add column if not exists trainer_id text references trainer (id) on delete cascade;

-- La configurazione smette di essere una riga sola: ce n'e' una per trainer.
alter table config add column if not exists trainer_id text references trainer (id) on delete cascade;

create index if not exists clienti_trainer_idx       on clienti (trainer_id);
create index if not exists sessioni_trainer_idx      on sessioni (trainer_id, settimana);
create index if not exists disponibilita_trainer_idx on disponibilita (trainer_id);
create index if not exists eccezioni_trainer_idx     on eccezioni (trainer_id, settimana);
create index if not exists prenotazioni_trainer_idx  on prenotazioni (trainer_id, stato);
create index if not exists pagamenti_trainer_idx     on pagamenti (trainer_id);
create index if not exists utenti_trainer_idx        on utenti (trainer_id);

-- La config non e' piu' la riga unica numero 1: ne serve una per trainer.
-- L'id resta la chiave primaria ma smette di valere sempre 1.
create sequence if not exists config_id_seq;
select setval('config_id_seq', greatest(coalesce((select max(id) from config), 1), 1));
alter table config alter column id set default nextval('config_id_seq');
create unique index if not exists config_trainer_uidx on config (trainer_id);

-- L'email di un cliente era unica su tutto il gestionale: con piu' trainer
-- la stessa persona puo' allenarsi con due professionisti diversi, quindi
-- l'unicita' vale dentro il singolo trainer.
alter table utenti drop constraint if exists utenti_email_key;
create unique index if not exists utenti_email_trainer_uidx on utenti (trainer_id, lower(email));

-- Un trainer disattivato non deve poter entrare, ma i suoi dati restano.
create index if not exists trainer_attivo_idx on trainer (attivo);

-- Correzioni ai dati, ora che il trainer c'e'.

-- Sedute doppie nello stesso giorno e alla stessa ora: le persone confluiscono
-- nella piu' vecchia e le altre righe spariscono. Il trainer entra nel
-- raggruppamento, altrimenti due colleghi che si allenano alla stessa ora si
-- ritroverebbero i clienti mescolati. Rieseguibile.
with principale as (
  select trainer_id, settimana, giorno, ora, min(id) as tenuta
  from sessioni group by trainer_id, settimana, giorno, ora
)
insert into sessione_clienti (sessione_id, cliente_id)
select p.tenuta, sc.cliente_id
from sessione_clienti sc
join sessioni s on s.id = sc.sessione_id
join principale p on p.trainer_id is not distinct from s.trainer_id
  and p.settimana = s.settimana and p.giorno = s.giorno and p.ora = s.ora
where s.id <> p.tenuta
on conflict do nothing;

with principale as (
  select trainer_id, settimana, giorno, ora, min(id) as tenuta
  from sessioni group by trainer_id, settimana, giorno, ora
)
delete from sessioni s
using principale p
where p.trainer_id is not distinct from s.trainer_id
  and p.settimana = s.settimana and p.giorno = s.giorno and p.ora = s.ora
  and s.id <> p.tenuta;

-- Prenotazioni accettate rimaste senza la loro seduta: capitava cancellando un
-- allenamento dall'agenda, e lasciava chi l'aveva prenotato bloccato su una
-- fascia che in agenda non esisteva piu'. Rieseguibile.
update prenotazioni p set stato = 'annullata'
where p.stato = 'accettata'
  and not exists (
    select 1 from sessioni s
    where s.trainer_id is not distinct from p.trainer_id
      and s.settimana = p.settimana and s.giorno = p.giorno and s.ora = p.ora
  );

-- Iscrizioni senza prezzo: si congela quello di adesso, con il listino del
-- trainer che segue quella persona. Rieseguibile.
update sessione_clienti sc
set prezzo = coalesce(
  (select c.prezzo from clienti c where c.id = sc.cliente_id),
  (select cf.prezzo_default from config cf
    where cf.trainer_id is not distinct from
      (select c2.trainer_id from clienti c2 where c2.id = sc.cliente_id)),
  3000
)
where sc.prezzo is null;

-- Gli abbonamenti del trainer stesso (app, servizi, programmi): servono solo a
-- tenerli sott'occhio e ricordarsi di togliere quelli che non usa piu'. Il
-- costo e' in centesimi come il resto dei soldi; periodo e' 'mese' o 'anno'.
-- controllato e' l'ultima volta che ha confermato che gli serve ancora;
-- disdetto, quando l'ha tolto: la riga resta per sapere quanto risparmia.
create table if not exists abbonamenti (
  id          text        primary key,
  trainer_id  text        not null references trainer (id) on delete cascade,
  nome        text        not null,
  costo       int         not null default 0,
  periodo     text        not null default 'mese',
  rinnovo     date,
  link        text        not null default '',
  nota        text        not null default '',
  controllato date        not null default current_date,
  disdetto    date,
  creato      timestamptz not null default now()
);

create index if not exists abbonamenti_trainer_idx on abbonamenti (trainer_id);
