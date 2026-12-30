create table usuarios (
    id bigserial primary key,
    nome varchar(255) not null,
    email varchar(255) not null unique,
    senha varchar(255) not null,
    perfil varchar(30) not null,
    ativo boolean not null default true
);

create table enderecos (
    id bigserial primary key,
    logradouro varchar(255) not null,
    numero varchar(50) not null,
    complemento varchar(255),
    bairro varchar(255) not null,
    cidade varchar(255) not null,
    uf varchar(2) not null,
    cep varchar(20) not null
);

create table clientes (
    id bigserial primary key,
    usuario_id bigint not null unique references usuarios(id),
    telefone varchar(30) not null,
    endereco_id bigint not null references enderecos(id)
);

create table diaristas (
    id bigserial primary key,
    usuario_id bigint not null unique references usuarios(id),
    telefone varchar(30) not null,
    documento varchar(40) not null unique,
    endereco_id bigint not null references enderecos(id)
);

create table servicos (
    id bigserial primary key,
    nome varchar(255) not null,
    descricao varchar(500) not null,
    preco_base numeric(10, 2) not null,
    duracao_minutos integer not null
);

create table agendamentos (
    id bigserial primary key,
    cliente_id bigint not null references clientes(id),
    diarista_id bigint references diaristas(id),
    servico_id bigint not null references servicos(id),
    endereco_id bigint not null references enderecos(id),
    data_hora timestamp not null,
    status varchar(30) not null,
    observacoes varchar(1000)
);

insert into servicos (nome, descricao, preco_base, duracao_minutos)
values
    ('Standard cleaning', 'General recurring home cleaning.', 150.00, 240),
    ('Deep cleaning', 'Detailed cleaning for spaces that need extra attention.', 280.00, 420),
    ('Laundry folding', 'Laundry folding and light garment care by booked period.', 120.00, 180);
