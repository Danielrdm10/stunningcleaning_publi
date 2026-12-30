alter table agendamentos
    add column grupo_agendamento_id varchar(36);

create index idx_agendamentos_grupo_agendamento
    on agendamentos (grupo_agendamento_id);
