create table equipes (
    id bigserial primary key,
    nome varchar(255) not null unique
);

create table equipe_diaristas (
    equipe_id bigint not null references equipes(id) on delete cascade,
    diarista_id bigint not null unique references diaristas(id) on delete cascade,
    primary key (equipe_id, diarista_id)
);

insert into equipes (nome)
select 'Equipe ' || d.id || ' - ' || u.nome
from diaristas d
join usuarios u on u.id = d.usuario_id
where exists (
    select 1
    from agendamentos a
    where a.diarista_id = d.id
);

insert into equipe_diaristas (equipe_id, diarista_id)
select e.id, d.id
from diaristas d
join usuarios u on u.id = d.usuario_id
join equipes e on e.nome = 'Equipe ' || d.id || ' - ' || u.nome
where exists (
    select 1
    from agendamentos a
    where a.diarista_id = d.id
);

insert into equipes (nome)
select 'Equipe sem atribuicao'
where exists (
    select 1
    from agendamentos
    where diarista_id is null
);

alter table agendamentos add column equipe_id bigint;

update agendamentos a
set equipe_id = e.id
from diaristas d
join usuarios u on u.id = d.usuario_id
join equipes e on e.nome = 'Equipe ' || d.id || ' - ' || u.nome
where a.diarista_id = d.id;

update agendamentos
set equipe_id = (select id from equipes where nome = 'Equipe sem atribuicao')
where equipe_id is null;

alter table agendamentos alter column equipe_id set not null;
alter table agendamentos
    add constraint fk_agendamentos_equipe foreign key (equipe_id) references equipes(id);
alter table agendamentos drop column diarista_id;
