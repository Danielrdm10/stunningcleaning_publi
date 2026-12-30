alter table diaristas alter column telefone drop not null;
alter table diaristas alter column documento drop not null;
alter table diaristas alter column endereco_id drop not null;

alter table enderecos alter column logradouro drop not null;
alter table enderecos alter column numero drop not null;
alter table enderecos alter column bairro drop not null;
alter table enderecos alter column cidade drop not null;
alter table enderecos alter column uf drop not null;
alter table enderecos alter column cep drop not null;

-- Blank documents would collide on the unique index; absent means null.
update diaristas set documento = null where trim(documento) = '';
