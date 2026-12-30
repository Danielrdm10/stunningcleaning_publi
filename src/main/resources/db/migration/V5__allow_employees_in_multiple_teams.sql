alter table equipe_diaristas
    drop constraint if exists equipe_diaristas_diarista_id_key;

update equipes
set nome = 'Unassigned team'
where nome = 'Equipe sem atribuicao';

update equipes
set nome = regexp_replace(nome, '^Equipe ([0-9]+) - ', 'Team \1 - ')
where nome ~ '^Equipe [0-9]+ - ';
