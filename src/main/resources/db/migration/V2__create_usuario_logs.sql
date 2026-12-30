create table usuario_logs (
    id bigserial primary key,
    usuario_id bigint not null,
    login varchar(255) not null,
    data_hora timestamp not null,
    acao varchar(255) not null
);
