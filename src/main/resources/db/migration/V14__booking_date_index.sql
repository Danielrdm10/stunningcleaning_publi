-- The schedule screen asks for one period at a time (the visible month plus the current week), so
-- the range on data_hora is what every list request filters on. Only adds an index: no row changes.
create index if not exists idx_agendamentos_data_hora on agendamentos (data_hora);
