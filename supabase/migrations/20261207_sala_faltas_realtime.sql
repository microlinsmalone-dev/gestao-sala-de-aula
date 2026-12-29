-- ==============================================================================
-- GESTÃO SALA DE AULA WEB - FASE 2 (FALTAS E REPOSIÇÕES)
-- Migration: 20261207_sala_faltas_realtime.sql
-- Índice para vínculo bidirecional com sala_alocacoes e Realtime em sala_faltas
-- ==============================================================================

CREATE INDEX IF NOT EXISTS idx_sala_faltas_reposicao
  ON public.sala_faltas (reposicao_alocacao_id)
  WHERE reposicao_alocacao_id IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sala_faltas'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sala_faltas;
  END IF;
END $$;
