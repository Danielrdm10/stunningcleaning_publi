-- The service catalogue comes back, this time as a template rather than a foreign key:
-- a booking still stores its own service name and price, so both stay editable per booking.
create table servicos (
    id bigserial primary key,
    nome varchar(255) not null unique,
    descricao varchar(500),
    valor numeric(10, 2) not null default 0,
    ativo boolean not null default true
);

-- Whatever is already being sold becomes the starting catalogue, priced at the average charged.
insert into servicos (nome, valor)
select trim(a.servico), round(avg(a.valor), 2)
from agendamentos a
where a.servico is not null and trim(a.servico) <> ''
group by trim(a.servico);

insert into servicos (nome, descricao, valor)
select v.nome, v.descricao, v.valor
from (values
    ('Standard cleaning', 'General recurring home cleaning.', 150.00),
    ('Deep cleaning', 'Detailed cleaning for spaces that need extra attention.', 280.00),
    ('Laundry folding', 'Laundry folding and light garment care by booked period.', 120.00)
) as v(nome, descricao, valor)
where not exists (select 1 from servicos s where s.nome = v.nome);
