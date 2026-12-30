-- Addresses take the US shape: street 1, street 2, city, state, ZIP code, country.
alter table enderecos rename column logradouro to street1;
alter table enderecos rename column complemento to street2;
alter table enderecos rename column cidade to city;
alter table enderecos rename column uf to state;
alter table enderecos rename column cep to zip_code;
alter table enderecos add column country varchar(80);

-- The house number used to be its own field; it belongs on the first street line now.
update enderecos
set street1 = trim(coalesce(street1, '') || ' ' || coalesce(numero, ''))
where numero is not null and trim(numero) <> '';

-- The neighbourhood has no US counterpart; fold it into the second line instead of losing it.
update enderecos
set street2 = trim(coalesce(street2, '') || ' ' || coalesce(bairro, ''))
where bairro is not null and trim(bairro) <> '';

alter table enderecos drop column numero;
alter table enderecos drop column bairro;
alter table enderecos alter column state type varchar(40);
alter table enderecos alter column zip_code type varchar(20);

update enderecos
set country = 'USA'
where country is null and (street1 is not null or city is not null);

update enderecos set street1 = null where trim(street1) = '';
update enderecos set street2 = null where trim(street2) = '';
update enderecos set zip_code = null where trim(zip_code) = '';

-- Phones become plain digits so they can be rendered in the US format.
update clientes set telefone = regexp_replace(telefone, '[^0-9]', '', 'g');
update diaristas set telefone = regexp_replace(telefone, '[^0-9]', '', 'g');
update clientes set telefone = substring(telefone from 2) where length(telefone) = 11 and telefone like '1%';
update diaristas set telefone = substring(telefone from 2) where length(telefone) = 11 and telefone like '1%';
update diaristas set telefone = null where telefone = '';

-- The service catalogue is gone: type and price are set per booking, per customer.
alter table agendamentos add column servico varchar(255);
alter table agendamentos add column valor numeric(10, 2);

update agendamentos a
set servico = s.nome, valor = s.preco_base
from servicos s
where a.servico_id = s.id;

update agendamentos set servico = 'Cleaning' where servico is null or trim(servico) = '';
update agendamentos set valor = 0 where valor is null;

alter table agendamentos alter column servico set not null;
alter table agendamentos alter column valor set not null;
alter table agendamentos drop column servico_id;

drop table if exists servicos;
