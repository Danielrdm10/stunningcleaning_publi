-- Each booking now records the recurrence of the series it belongs to. "Weekday of the month"
-- is no longer offered; "every 10 days", "every 3 weeks" and "every 4 weeks" are new.
alter table agendamentos
    add column recorrencia varchar(30);

-- A booking alone in its group, or in no group at all, was a single booking.
update agendamentos a
set recorrencia = 'UNICO'
where a.grupo_agendamento_id is null
   or not exists (
        select 1
        from agendamentos b
        where b.grupo_agendamento_id = a.grupo_agendamento_id
          and b.id <> a.id
    );

-- Older series never stored how they repeated, so they are read off the gap between
-- their first two occurrences. Only the options that existed then can match; a "weekday of
-- the month" series matches none of them and stays unknown.
with ordenados as (
    select grupo_agendamento_id,
           data_hora,
           row_number() over (partition by grupo_agendamento_id order by data_hora) as posicao
    from agendamentos
    where grupo_agendamento_id is not null
      and recorrencia is null
),
intervalos as (
    select primeiro.grupo_agendamento_id,
           segundo.data_hora::date - primeiro.data_hora::date as dias,
           extract(day from segundo.data_hora) = extract(day from primeiro.data_hora) as mesmo_dia
    from ordenados primeiro
    join ordenados segundo
      on segundo.grupo_agendamento_id = primeiro.grupo_agendamento_id
     and segundo.posicao = 2
    where primeiro.posicao = 1
)
update agendamentos a
set recorrencia = case
        when i.dias = 7 then 'SEMANAL'
        when i.dias = 14 then 'QUINZENAL'
        when i.dias between 28 and 31 and i.mesmo_dia then 'MENSAL_DIA'
    end
from intervalos i
where a.grupo_agendamento_id = i.grupo_agendamento_id
  and a.recorrencia is null;

create index idx_agendamentos_cliente_data_hora
    on agendamentos (cliente_id, data_hora);
