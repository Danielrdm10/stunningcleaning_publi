-- The employee's name stops depending on having a user account.
alter table diaristas add column nome varchar(255);

update diaristas d
set nome = u.nome
from usuarios u
where u.id = d.usuario_id;

update diaristas set nome = 'Employee' where nome is null or trim(nome) = '';

alter table diaristas alter column nome set not null;

-- Some employees work without system access at all.
alter table diaristas alter column usuario_id drop not null;
