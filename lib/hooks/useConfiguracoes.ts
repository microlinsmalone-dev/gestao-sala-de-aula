'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import {
  DEFAULT_CONFIG,
  DEFAULT_DAY_COLORS,
  normalizeDiaSemana,
} from '@/lib/domain/mapa-rules';
import type { ConfiguracaoMapa, Sala, TipoSala, Turno } from '@/types/sala';
import type { SaveTurnoInput } from '@/lib/hooks/useClassroomMap';

export function useConfiguracoes() {
  const [loading, setLoading] = useState(true);
  const [schemaReady, setSchemaReady] = useState(true);
  const [schemaMessage, setSchemaMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [salas, setSalas] = useState<Sala[]>([]);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [config, setConfig] = useState<ConfiguracaoMapa>(DEFAULT_CONFIG);

  const fetchConfigData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);

    try {
      const [cfgRes, salasRes, turnosRes] = await Promise.all([
        supabase.from('sala_configuracoes').select('chave, valor'),
        supabase
          .from('sala_salas')
          .select('*')
          .eq('ativa', true)
          .order('ordem', { ascending: true }),
        supabase
          .from('sala_turnos')
          .select('*')
          .eq('ativo', true)
          .order('bloco_ordem', { ascending: true })
          .order('ordem', { ascending: true }),
      ]);

      if (cfgRes.error) {
        if (cfgRes.error.code === '42P01' || cfgRes.error.message.includes('does not exist')) {
          setSchemaReady(false);
          setSchemaMessage(cfgRes.error.message);
          return;
        }
        throw cfgRes.error;
      }
      if (salasRes.error) throw salasRes.error;
      if (turnosRes.error) throw turnosRes.error;

      setSchemaReady(true);
      setSchemaMessage(null);
      setSalas((salasRes.data || []) as Sala[]);
      setTurnos((turnosRes.data || []) as Turno[]);

      if (cfgRes.data) {
        const cores: Record<string, string> = { ...DEFAULT_DAY_COLORS };
        let alunoNovoDias = DEFAULT_CONFIG.aluno_novo_dias;
        let alertaAtencao = DEFAULT_CONFIG.alerta_faltas_atencao;
        let alertaCritico = DEFAULT_CONFIG.alerta_faltas_critico;

        for (const row of cfgRes.data as Array<{ chave: string; valor: string }>) {
          if (row.chave === 'aluno_novo_dias') alunoNovoDias = Number(row.valor) || 30;
          else if (row.chave === 'alerta_faltas_atencao') alertaAtencao = Number(row.valor) || 2;
          else if (row.chave === 'alerta_faltas_critico') alertaCritico = Number(row.valor) || 3;
          else if (row.chave.startsWith('cor_dia_')) {
            const dia = normalizeDiaSemana(row.chave.replace('cor_dia_', ''));
            cores[dia] = row.valor;
          }
        }
        setConfig({
          aluno_novo_dias: alunoNovoDias,
          alerta_faltas_atencao: alertaAtencao,
          alerta_faltas_critico: alertaCritico,
          cores_dias: cores,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar configurações.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConfigData();
  }, [fetchConfigData]);

  const saveConfig = useCallback(async (nextConfig: ConfiguracaoMapa) => {
    const rows = [
      { chave: 'aluno_novo_dias', valor: String(nextConfig.aluno_novo_dias) },
      { chave: 'alerta_faltas_atencao', valor: String(nextConfig.alerta_faltas_atencao) },
      { chave: 'alerta_faltas_critico', valor: String(nextConfig.alerta_faltas_critico) },
      ...Object.entries(nextConfig.cores_dias).map(([dia, cor]) => ({
        chave: `cor_dia_${normalizeDiaSemana(dia)}`,
        valor: cor,
      })),
    ];
    const { error: err } = await supabase
      .from('sala_configuracoes')
      .upsert(rows, { onConflict: 'chave' });
    if (err) throw err;
    setConfig(nextConfig);
  }, []);

  const saveSala = useCallback(
    async (input: {
      id?: string;
      nome: string;
      tipo: TipoSala;
      capacidade_padrao: number;
      ordem?: number;
    }) => {
      if (input.id) {
        const { data, error: err } = await supabase
          .from('sala_salas')
          .update({
            nome: input.nome.trim(),
            tipo: input.tipo,
            capacidade_padrao: input.capacidade_padrao,
          })
          .eq('id', input.id)
          .select()
          .single();
        if (err) throw err;
        setSalas((prev) => prev.map((s) => (s.id === input.id ? (data as Sala) : s)));
      } else {
        const { data, error: err } = await supabase
          .from('sala_salas')
          .insert({
            nome: input.nome.trim(),
            tipo: input.tipo,
            capacidade_padrao: input.capacidade_padrao,
            ordem: input.ordem ?? salas.length,
          })
          .select()
          .single();
        if (err) throw err;
        setSalas((prev) => [...prev, data as Sala]);
      }
    },
    [salas.length]
  );

  const deleteSala = useCallback(async (salaId: string) => {
    const { error: err } = await supabase.from('sala_salas').delete().eq('id', salaId);
    if (err) throw err;
    setSalas((prev) => prev.filter((s) => s.id !== salaId));
    setTurnos((prev) => prev.filter((t) => t.sala_id !== salaId));
  }, []);

  const saveTurno = useCallback(async (input: SaveTurnoInput) => {
    const payload = {
      sala_id: input.sala_id,
      dia_semana: normalizeDiaSemana(input.dia_semana),
      horario: input.horario.trim(),
      subtitulo: input.subtitulo?.trim() || null,
      educador: input.educador?.trim() || null,
      capacidade: Math.max(1, Math.min(60, input.capacidade)),
      bloco_ordem: input.bloco_ordem,
      ordem: input.ordem,
    };

    if (input.id) {
      const { data, error: err } = await supabase
        .from('sala_turnos')
        .update(payload)
        .eq('id', input.id)
        .select()
        .single();
      if (err) throw err;
      setTurnos((prev) => prev.map((t) => (t.id === input.id ? (data as Turno) : t)));
    } else {
      const { data, error: err } = await supabase
        .from('sala_turnos')
        .insert(payload)
        .select()
        .single();
      if (err) throw err;
      setTurnos((prev) => [...prev, data as Turno]);
    }
  }, []);

  const deleteTurno = useCallback(async (turnoId: string) => {
    const { error: err } = await supabase.from('sala_turnos').delete().eq('id', turnoId);
    if (err) throw err;
    setTurnos((prev) => prev.filter((t) => t.id !== turnoId));
  }, []);

  return {
    loading,
    schemaReady,
    schemaMessage,
    error,
    salas,
    turnos,
    config,
    refresh: () => fetchConfigData(false),
    saveConfig,
    saveSala,
    deleteSala,
    saveTurno,
    deleteTurno,
  };
}
