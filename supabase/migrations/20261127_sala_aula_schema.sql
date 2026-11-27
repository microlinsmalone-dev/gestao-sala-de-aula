-- ==============================================================================
-- GESTÃO SALA DE AULA WEB - MICROLINS POTIRENDABA
-- Migration: 20261127_sala_aula_schema.sql
-- Tabelas isoladas com prefixo sala_* no Supabase compartilhado da unidade
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Configurações globais do módulo Sala de Aula
CREATE TABLE IF NOT EXISTS public.sala_configuracoes (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Salas cadastradas (Dinâmico, Robótica / Inglês, Aula Online, etc.)
CREATE TABLE IF NOT EXISTS public.sala_salas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  tipo TEXT NOT NULL DEFAULT 'grade' CHECK (tipo IN ('grade', 'online')),
  capacidade_padrao INTEGER NOT NULL DEFAULT 16 CHECK (capacidade_padrao >= 1 AND capacidade_padrao <= 60),
  ordem INTEGER NOT NULL DEFAULT 0,
  ativa BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Turnos / Colunas da grade de cada sala
CREATE TABLE IF NOT EXISTS public.sala_turnos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sala_id UUID NOT NULL REFERENCES public.sala_salas(id) ON DELETE CASCADE,
  dia_semana TEXT NOT NULL,
  horario TEXT NOT NULL,
  subtitulo TEXT,
  educador TEXT,
  capacidade INTEGER NOT NULL DEFAULT 16 CHECK (capacidade >= 1 AND capacidade <= 60),
  bloco_ordem INTEGER NOT NULL DEFAULT 0,
  ordem INTEGER NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sala_turnos_sala_ordem
  ON public.sala_turnos (sala_id, bloco_ordem, ordem);

-- 4. Alocações (células do Mapa de Aula)
CREATE TABLE IF NOT EXISTS public.sala_alocacoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  turno_id UUID NOT NULL REFERENCES public.sala_turnos(id) ON DELETE CASCADE,
  linha INTEGER NOT NULL CHECK (linha >= 1),
  tipo_celula TEXT NOT NULL DEFAULT 'aluno' CHECK (tipo_celula IN ('aluno', 'bloqueado')),
  nome_aluno TEXT,
  modalidade TEXT NOT NULL DEFAULT 'Normal',
  atributos JSONB NOT NULL DEFAULT '[]'::jsonb,
  observacao TEXT,
  data_reposicao DATE,
  reposicao_status TEXT CHECK (reposicao_status IS NULL OR reposicao_status IN ('pendente', 'compareceu', 'faltou')),
  aluno_novo_inicio DATE,
  aluno_novo_expira_em DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (turno_id, linha)
);

CREATE INDEX IF NOT EXISTS idx_sala_alocacoes_turno
  ON public.sala_alocacoes (turno_id, linha);

CREATE INDEX IF NOT EXISTS idx_sala_alocacoes_nome
  ON public.sala_alocacoes (nome_aluno);

-- 5. Catálogo configurável de modalidades e atributos
CREATE TABLE IF NOT EXISTS public.sala_atributos_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  categoria TEXT NOT NULL CHECK (categoria IN ('modalidade', 'atributo')),
  cor_bg TEXT NOT NULL DEFAULT '#F1F5F9',
  cor_texto TEXT NOT NULL DEFAULT '#0F172A',
  requer_data BOOLEAN NOT NULL DEFAULT FALSE,
  expira_em_dias INTEGER,
  ordem INTEGER NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT TRUE
);

-- 6. Estrutura preparada para Fase 2: Faltas mensais vinculadas ao mapa
CREATE TABLE IF NOT EXISTS public.sala_faltas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mes_ano TEXT NOT NULL,
  nome_aluno TEXT NOT NULL,
  data_falta DATE NOT NULL,
  educador TEXT,
  motivo TEXT,
  historico_lancado BOOLEAN NOT NULL DEFAULT FALSE,
  reposicao_alocacao_id UUID REFERENCES public.sala_alocacoes(id) ON DELETE SET NULL,
  reposicao_data DATE,
  reposicao_compareceu BOOLEAN,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sala_faltas_mes_aluno
  ON public.sala_faltas (mes_ano, nome_aluno);

-- Trigger automático de updated_at em sala_alocacoes
CREATE OR REPLACE FUNCTION public.sala_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sala_alocacoes_updated_at ON public.sala_alocacoes;
CREATE TRIGGER trg_sala_alocacoes_updated_at
  BEFORE UPDATE ON public.sala_alocacoes
  FOR EACH ROW
  EXECUTE FUNCTION public.sala_set_updated_at();

-- Políticas RLS (acesso interno direto, alinhado ao Sistema de Fichas Web e Gestão Financeira)
ALTER TABLE public.sala_configuracoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sala_salas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sala_turnos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sala_alocacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sala_atributos_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sala_faltas ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'sala_configuracoes',
    'sala_salas',
    'sala_turnos',
    'sala_alocacoes',
    'sala_atributos_config',
    'sala_faltas'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "allow_all_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "allow_all_%s" ON public.%I FOR ALL USING (true) WITH CHECK (true);', tbl, tbl);
  END LOOP;
END $$;

-- Seeds padrão de configurações
INSERT INTO public.sala_configuracoes (chave, valor) VALUES
  ('aluno_novo_dias', '30'),
  ('alerta_faltas_atencao', '2'),
  ('alerta_faltas_critico', '3'),
  ('cor_dia_SEGUNDA', '#D99B00'),
  ('cor_dia_TERÇA', '#4E8C34'),
  ('cor_dia_QUARTA', '#2B7A9E'),
  ('cor_dia_QUINTA', '#6B2FA0'),
  ('cor_dia_SEXTA', '#B91C1C'),
  ('cor_dia_SÁBADO', '#D96B27'),
  ('cor_dia_DOMINGO', '#64748B')
ON CONFLICT (chave) DO NOTHING;

-- Seeds padrão de modalidades e atributos
INSERT INTO public.sala_atributos_config (nome, categoria, cor_bg, cor_texto, requer_data, expira_em_dias, ordem) VALUES
  ('Normal',         'modalidade', '#F1F5F9', '#0F172A', FALSE, NULL, 1),
  ('Reposição',      'modalidade', '#FEF2F2', '#B91C1C', TRUE,  NULL, 2),
  ('Robótica',       'modalidade', '#EEF2FF', '#3730A3', FALSE, NULL, 3),
  ('Digitação',      'modalidade', '#FFF7ED', '#C2410C', FALSE, NULL, 4),
  ('Inglês',         'modalidade', '#ECFDF5', '#065F46', FALSE, NULL, 5),
  ('Kids',           'modalidade', '#FDF2F8', '#9D174D', FALSE, NULL, 6),
  ('Online',         'modalidade', '#F0F9FF', '#0369A1', FALSE, NULL, 7),
  ('Cuidador',       'modalidade', '#F5F3FF', '#5B21B6', FALSE, NULL, 8),
  ('Aula Inaugural', 'modalidade', '#FEFCE8', '#854D0E', FALSE, NULL, 9),
  ('Aula Teste',     'modalidade', '#FEFCE8', '#854D0E', TRUE,  NULL, 10),
  ('Aluno Novo',     'atributo',   '#FEE2E2', '#991B1B', FALSE, 30,   1),
  ('Prefeitura',     'atributo',   '#DBEAFE', '#1E40AF', FALSE, NULL, 2),
  ('Nova Aliança',   'atributo',   '#E0E7FF', '#3730A3', FALSE, NULL, 3),
  ('Cedral',         'atributo',   '#CCFBF1', '#115E59', FALSE, NULL, 4),
  ('Bady',           'atributo',   '#FCE7F3', '#9D174D', FALSE, NULL, 5),
  ('1 Aula',         'atributo',   '#F3F4F6', '#374151', FALSE, NULL, 6),
  ('Revezamento',    'atributo',   '#FEF3C7', '#92400E', FALSE, NULL, 7)
ON CONFLICT (nome) DO NOTHING;

-- Habilita Realtime para sincronização instantânea entre computadores da unidade
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sala_alocacoes'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sala_alocacoes;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sala_turnos'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sala_turnos;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sala_salas'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sala_salas;
  END IF;
END $$;
