-- ==============================================================================
-- GESTÃO SALA DE AULA WEB - MICROLINS POTIRENDABA
-- Migration: 20261215_sala_faltas_tratativa.sql
-- Fase 3: Colunas opcionais de tratativa, encaminhamento e contato em sala_faltas
-- ==============================================================================

ALTER TABLE public.sala_faltas
  ADD COLUMN IF NOT EXISTS encaminhamento TEXT
    CHECK (
      encaminhamento IS NULL
      OR encaminhamento IN ('educador', 'coordenacao', 'financeiro', 'comercial', 'resolvido')
    ),
  ADD COLUMN IF NOT EXISTS ultimo_contato_em TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS tentativas_contato INTEGER NOT NULL DEFAULT 0;
