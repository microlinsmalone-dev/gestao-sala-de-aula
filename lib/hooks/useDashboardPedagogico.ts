'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkSalaSchemaReady, supabase } from '@/lib/supabase/client';
import {
  DEFAULT_CONFIG,
  DEFAULT_DAY_COLORS,
  getHojeISO,
  normalizeDiaSemana,
  normalizeText,
} from '@/lib/domain/mapa-rules';
import {
  compareceuToReposicaoStatus,
  encontrarPrimeiraLinhaLivre,
} from '@/lib/domain/faltas-rules';
import { calcularResumoDashboardPedagogico } from '@/lib/domain/dashboard-pedagogico-rules';
import type {
  Alocacao,
  ConfiguracaoMapa,
  EncaminhamentoSetor,
  FaltaRegistro,
  FichaContatoResumo,
  Sala,
  Turno,
} from '@/types/sala';

export function useDashboardPedagogico(mesAno: string) {
  const [loading, setLoading] = useState(true);
  const [schemaReady, setSchemaReady] = useState(true);
  const [schemaMessage, setSchemaMessage] = useState<string | null>(null);
  const [tratativaReady, setTratativaReady] = useState(true);
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'connected' | 'offline'>(
    'connecting'
  );
  const [error, setError] = useState<string | null>(null);

  const [faltas, setFaltas] = useState<FaltaRegistro[]>([]);
  const [salas, setSalas] = useState<Sala[]>([]);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [alocacoes, setAlocacoes] = useState<Alocacao[]>([]);
  const [fichas, setFichas] = useState<FichaContatoResumo[]>([]);
  const [config, setConfig] = useState<ConfiguracaoMapa>(DEFAULT_CONFIG);
  const tratativaProbeRef = useRef<boolean | null>(null);

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        tratativaProbeRef.current = null;
      }
      setError(null);

      try {
        const health = await checkSalaSchemaReady();
        if (!health.ready) {
          setSchemaReady(false);
          setSchemaMessage(
            health.message ||
              'As tabelas sala_* ainda não foram criadas no Supabase. Execute a migration SQL primeiro.'
          );
          setRealtimeStatus('offline');
          setLoading(false);
          return;
        }

        setSchemaReady(true);
        setSchemaMessage(null);

        const [faltasRes, salasRes, turnosRes, alocRes, cfgRes, fichasRes] =
          await Promise.all([
            supabase
              .from('sala_faltas')
              .select('*')
              .eq('mes_ano', mesAno)
              .order('data_falta', { ascending: false })
              .order('created_at', { ascending: false }),
            supabase.from('sala_salas').select('*').eq('ativa', true).order('ordem', { ascending: true }),
            supabase
              .from('sala_turnos')
              .select('*')
              .eq('ativo', true)
              .order('bloco_ordem', { ascending: true })
              .order('ordem', { ascending: true }),
            supabase.from('sala_alocacoes').select('*').order('linha', { ascending: true }),
            supabase.from('sala_configuracoes').select('*'),
            supabase
              .from('fichas')
              .select('nome, telefone, data_inicio_curso, data_termino_curso')
              .limit(1000),
          ]);

        if (faltasRes.error) throw faltasRes.error;
        if (salasRes.error) throw salasRes.error;
        if (turnosRes.error) throw turnosRes.error;
        if (alocRes.error) throw alocRes.error;

        const faltasRows = (faltasRes.data || []) as FaltaRegistro[];
        if (
          faltasRows.length > 0 &&
          Object.prototype.hasOwnProperty.call(faltasRows[0], 'encaminhamento')
        ) {
          tratativaProbeRef.current = true;
          setTratativaReady(true);
        } else if (tratativaProbeRef.current === null) {
          const tratativaCheck = await supabase
            .from('sala_faltas')
            .select('encaminhamento')
            .limit(1);
          const ok = !tratativaCheck.error;
          tratativaProbeRef.current = ok;
          setTratativaReady(ok);
        } else {
          setTratativaReady(tratativaProbeRef.current);
        }

        setFaltas(faltasRows);
        setSalas((salasRes.data || []) as Sala[]);
        setTurnos((turnosRes.data || []) as Turno[]);
        setAlocacoes(
          ((alocRes.data || []) as Alocacao[]).map((a) => ({
            ...a,
            atributos: Array.isArray(a.atributos) ? a.atributos : [],
          }))
        );

        if (!cfgRes.error && cfgRes.data) {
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

        if (!fichasRes.error && fichasRes.data) {
          setFichas(
            (fichasRes.data as Array<Partial<FichaContatoResumo>>)
              .filter((f) => Boolean(f.nome?.trim()))
              .map((f) => ({
                nome: f.nome!.trim(),
                telefone: f.telefone?.trim() || null,
                data_inicio_curso: f.data_inicio_curso || null,
                data_termino_curso: f.data_termino_curso || null,
              }))
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao carregar central pedagógica.';
        setError(msg);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [mesAno]
  );

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (!schemaReady) return;

    const channel = supabase
      .channel(`microlins-sala-dashboard-${mesAno}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sala_faltas' },
        () => {
          fetchAll(true);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sala_alocacoes' },
        () => {
          fetchAll(true);
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') setRealtimeStatus('connected');
        else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setRealtimeStatus('offline');
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [schemaReady, mesAno, fetchAll]);

  const hojeISO = getHojeISO();

  const resumo = useMemo(
    () =>
      calcularResumoDashboardPedagogico({
        mesAno,
        hojeISO,
        faltas,
        salas,
        turnos,
        alocacoes,
        fichas,
        alertaAtencao: config.alerta_faltas_atencao,
      }),
    [mesAno, hojeISO, faltas, salas, turnos, alocacoes, fichas, config.alerta_faltas_atencao]
  );

  const educadoresList = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of turnos) {
      if (t.educador?.trim()) {
        const clean = t.educador.trim();
        map.set(normalizeText(clean), clean);
      }
    }
    for (const f of faltas) {
      if (f.educador?.trim()) {
        const clean = f.educador.trim();
        const k = normalizeText(clean);
        if (!map.has(k)) map.set(k, clean);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [turnos, faltas]);

  const registrarContato = useCallback(
    async (falta: FaltaRegistro) => {
      if (!tratativaReady) {
        throw new Error(
          'Execute a migration 20261215_sala_faltas_tratativa.sql no Supabase para salvar contatos.'
        );
      }
      const agora = new Date().toISOString();
      const tentativas = (falta.tentativas_contato || 0) + 1;
      const { data, error: err } = await supabase
        .from('sala_faltas')
        .update({ ultimo_contato_em: agora, tentativas_contato: tentativas })
        .eq('id', falta.id)
        .select()
        .single();
      if (err) throw err;
      const updated = data as FaltaRegistro;
      setFaltas((prev) => prev.map((f) => (f.id === falta.id ? updated : f)));
      return updated;
    },
    [tratativaReady]
  );

  const atualizarEncaminhamento = useCallback(
    async (falta: FaltaRegistro, setor: EncaminhamentoSetor | null) => {
      if (!tratativaReady) {
        throw new Error(
          'Execute a migration 20261215_sala_faltas_tratativa.sql no Supabase para salvar encaminhamentos.'
        );
      }
      const { data, error: err } = await supabase
        .from('sala_faltas')
        .update({ encaminhamento: setor })
        .eq('id', falta.id)
        .select()
        .single();
      if (err) throw err;
      const updated = data as FaltaRegistro;
      setFaltas((prev) => prev.map((f) => (f.id === falta.id ? updated : f)));
      return updated;
    },
    [tratativaReady]
  );

  const agendarReposicaoParaFalta = useCallback(
    async (
      falta: FaltaRegistro,
      options: { turnoId: string; dataReposicao: string }
    ): Promise<FaltaRegistro> => {
      const turno = turnos.find((t) => t.id === options.turnoId);
      if (!turno) throw new Error('Turno selecionado não encontrado.');

      const linhaLivre = encontrarPrimeiraLinhaLivre(turno, alocacoes);
      if (linhaLivre === null) {
        throw new Error('Não há vagas livres neste horário. Escolha outro turno.');
      }

      const dataParts = falta.data_falta.split('-');
      const obsFalta =
        dataParts.length === 3 ? `Falta ${dataParts[2]}/${dataParts[1]}` : null;

      const { data: alocData, error: alocErr } = await supabase
        .from('sala_alocacoes')
        .upsert(
          {
            turno_id: turno.id,
            linha: linhaLivre,
            tipo_celula: 'aluno',
            nome_aluno: falta.nome_aluno.trim(),
            modalidade: 'Reposição',
            atributos: [],
            observacao: obsFalta,
            data_reposicao: options.dataReposicao,
            reposicao_status: 'pendente',
            aluno_novo_inicio: null,
            aluno_novo_expira_em: null,
          },
          { onConflict: 'turno_id,linha' }
        )
        .select()
        .single();

      if (alocErr) throw alocErr;

      const novaAloc = {
        ...(alocData as Alocacao),
        atributos: Array.isArray((alocData as Alocacao).atributos)
          ? (alocData as Alocacao).atributos
          : [],
      };
      setAlocacoes((prev) => [
        ...prev.filter((a) => !(a.turno_id === novaAloc.turno_id && a.linha === novaAloc.linha)),
        novaAloc,
      ]);

      const { data: faltaUpdated, error: faltaErr } = await supabase
        .from('sala_faltas')
        .update({
          reposicao_alocacao_id: novaAloc.id,
          reposicao_data: options.dataReposicao,
          reposicao_compareceu: null,
        })
        .eq('id', falta.id)
        .select()
        .single();
      if (faltaErr) throw faltaErr;

      const updated = faltaUpdated as FaltaRegistro;
      setFaltas((prev) => prev.map((f) => (f.id === falta.id ? updated : f)));
      return updated;
    },
    [alocacoes, turnos]
  );

  const registrarComparecimento = useCallback(
    async (falta: FaltaRegistro, compareceu: boolean | null) => {
      const { data: faltaUpdated, error: faltaErr } = await supabase
        .from('sala_faltas')
        .update({ reposicao_compareceu: compareceu })
        .eq('id', falta.id)
        .select()
        .single();
      if (faltaErr) throw faltaErr;

      const updated = faltaUpdated as FaltaRegistro;
      setFaltas((prev) => prev.map((f) => (f.id === falta.id ? updated : f)));

      if (falta.reposicao_alocacao_id) {
        const novoStatus = compareceuToReposicaoStatus(compareceu);
        const { error: alocErr } = await supabase
          .from('sala_alocacoes')
          .update({ reposicao_status: novoStatus })
          .eq('id', falta.reposicao_alocacao_id);
        if (alocErr) throw alocErr;

        setAlocacoes((prev) =>
          prev.map((a) =>
            a.id === falta.reposicao_alocacao_id ? { ...a, reposicao_status: novoStatus } : a
          )
        );
      }
    },
    []
  );

  return {
    loading,
    schemaReady,
    schemaMessage,
    tratativaReady,
    realtimeStatus,
    error,
    faltas,
    salas,
    turnos,
    alocacoes,
    config,
    resumo,
    educadoresList,
    refresh: () => fetchAll(false),
    registrarContato,
    atualizarEncaminhamento,
    agendarReposicaoParaFalta,
    registrarComparecimento,
  };
}
