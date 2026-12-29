-- Adiciona educador responsável individual por aluno no Mapa de Aula
-- (mantém sala_turnos.educador intacto para turmas fixas como Inglês / Robótica / Kids)
alter table public.sala_alocacoes
  add column if not exists educador text;

create index if not exists idx_sala_alocacoes_educador
  on public.sala_alocacoes (educador)
  where educador is not null;
