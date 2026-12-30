alter table agendamentos add column diarista_id bigint references diaristas(id);

update agendamentos a
set diarista_id = (
    select ed.diarista_id
    from equipe_diaristas ed
    where ed.equipe_id = a.equipe_id
    order by ed.diarista_id
    limit 1
);

alter table agendamentos drop constraint if exists fk_agendamentos_equipe;
alter table agendamentos drop column equipe_id;

drop table if exists equipe_diaristas;
drop table if exists equipes;

update agendamentos set status = 'CONFIRMADO' where status = 'CONCLUIDO';

create index idx_agendamentos_diarista on agendamentos (diarista_id);
create index idx_agendamentos_data_hora on agendamentos (data_hora);
