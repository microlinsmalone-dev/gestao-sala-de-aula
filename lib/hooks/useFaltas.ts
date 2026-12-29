'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { checkSalaSchemaReady, supabase } from '@/lib/supabase/client';
import {
  DEFAULT_CONFIG,
  DEFAULT_DAY_COLORS,
  normalizeDiaSemana,
  normalizeText,
} from '@/lib/domain/mapa-rules';
import {
  compareceuToReposicaoStatus,
  encontrarPrimeiraLinhaLivre,
  getMesAnoFromDateISO,
} from '@/lib/domain/faltas-rules';
import type {
  Alocacao,
  ConfiguracaoMapa,
  FaltaRegistro,
  Sala,
  SaveFaltaInput,
  Turno,
} from '@/types/sala';

export function useFaltas(mesAno: string) {
  const [loading, setLoading] = useState(true);
  const [schemaReady, setSchemaReady] = useState(true);
  const [schemaMessage, setSchemaMessage] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'connected' | 'offline'>(
    'connecting'
  );
  const [error, setError] = useState<string | null>(null);

  const [faltas, setFaltas] = useState<FaltaRegistro[]>([]);
  const [salas, setSalas] = useState<Sala[]>([]);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [alocacoes, setAlocacoes] = useState<Alocacao[]>([]);
  const [config, setConfig] = useState<ConfiguracaoMapa>(DEFAULT_CONFIG);
  const [fichasNomes, setFichasNomes] = useState<string[]>([]);
  const [fichasTelefoneMap, setFichasTelefoneMap] = useState<Record<string, string>>({});

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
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

        const [faltasRes, salasRes, turnosRes, alocRes, cfgRes, fichasRes] = await Promise.all([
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
          supabase.from('fichas').select('nome, telefone').limit(1000),
        ]);

        if (faltasRes.error) throw faltasRes.error;
        if (salasRes.error) throw salasRes.error;
        if (turnosRes.error) throw turnosRes.error;
        if (alocRes.error) throw alocRes.error;

        setFaltas((faltasRes.data || []) as FaltaRegistro[]);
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
          const rows = fichasRes.data as Array<{ nome?: string | null; telefone?: string | null }>;
          const nomes = rows.map((f) => f.nome?.trim() || '').filter(Boolean);
          const telMap: Record<string, string> = {};
          for (const row of rows) {
            const n = row.nome?.trim();
            const t = row.telefone?.trim();
            if (n && t) telMap[normalizeText(n)] = t;
          }
          setFichasNomes(nomes);
          setFichasTelefoneMap(telMap);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao carregar controle de faltas.';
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
      .channel(`microlins-sala-faltas-${mesAno}`)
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

  const studentSuggestions = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of alocacoes) {
      if (a.tipo_celula === 'aluno' && a.nome_aluno?.trim()) {
        const key = normalizeText(a.nome_aluno);
        if (!map.has(key)) map.set(key, a.nome_aluno.trim());
      }
    }
    for (const nome of fichasNomes) {
      const key = normalizeText(nome);
      if (!map.has(key)) map.set(key, nome);
    }
    for (const f of faltas) {
      if (f.nome_aluno?.trim()) {
        const key = normalizeText(f.nome_aluno);
        if (!map.has(key)) map.set(key, f.nome_aluno.trim());
      }
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [alocacoes, fichasNomes, faltas]);

  const educadoresList = useMemo(() => {
    const map = new Map<string, string>();
    for (const def of ['Andrey', 'Cleber', 'Malone', 'Pyetra']) {
      map.set(normalizeText(def), def);
    }
    for (const t of turnos) {
      if (t.educador?.trim()) {
        const clean = t.educador.trim();
        map.set(normalizeText(clean), clean);
      }
    }
    for (const a of alocacoes) {
      if (a.educador?.trim()) {
        const clean = a.educador.trim();
        const k = normalizeText(clean);
        if (!map.has(k)) map.set(k, clean);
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
  }, [turnos, alocacoes, faltas]);

  const alunoEducadorMap = useMemo(() => {
    const turnoMap = new Map<string, Turno>();
    for (const t of turnos) turnoMap.set(t.id, t);
    const map: Record<string, string> = {};
    for (const a of alocacoes) {
      if (a.tipo_celula !== 'aluno' || !a.nome_aluno?.trim()) continue;
      const key = normalizeText(a.nome_aluno);
      const ed = a.educador?.trim();
      if (ed) {
        map[key] = ed;
      } else if (!map[key]) {
        const turnoEd = turnoMap.get(a.turno_id)?.educador?.trim();
        if (turnoEd) map[key] = turnoEd;
      }
    }
    return map;
  }, [turnos, alocacoes]);

  const addFalta = useCallback(
    async (input: SaveFaltaInput): Promise<FaltaRegistro> => {
      const mesFinal = input.mes_ano || getMesAnoFromDateISO(input.data_falta);
      const payload = {
        mes_ano: mesFinal,
        nome_aluno: input.nome_aluno.trim(),
        data_falta: input.data_falta,
        educador: input.educador?.trim() || null,
        motivo: input.motivo?.trim() || null,
        historico_lancado: Boolean(input.historico_lancado),
        reposicao_alocacao_id: input.reposicao_alocacao_id ?? null,
        reposicao_data: input.reposicao_data ?? null,
        reposicao_compareceu: input.reposicao_compareceu ?? null,
      };

      const { data, error: err } = await supabase
        .from('sala_faltas')
        .insert(payload)
        .select()
        .single();
      if (err) throw err;

      const created = data as FaltaRegistro;
      if (created.mes_ano === mesAno) {
        setFaltas((prev) => [created, ...prev]);
      }
      return created;
    },
    [mesAno]
  );

  const updateFalta = useCallback(
    async (id: string, patch: Partial<SaveFaltaInput>): Promise<FaltaRegistro> => {
      const cleanPatch: Record<string, unknown> = { ...patch };
      if (typeof patch.nome_aluno === 'string') {
        cleanPatch.nome_aluno = patch.nome_aluno.trim();
      }
      if (patch.educador !== undefined) {
        cleanPatch.educador = patch.educador?.trim() || null;
      }
      if (patch.motivo !== undefined) {
        cleanPatch.motivo = patch.motivo?.trim() || null;
      }
      if (patch.data_falta && !patch.mes_ano) {
        cleanPatch.mes_ano = getMesAnoFromDateISO(patch.data_falta);
      }

      const { data, error: err } = await supabase
        .from('sala_faltas')
        .update(cleanPatch)
        .eq('id', id)
        .select()
        .single();
      if (err) throw err;

      const updated = data as FaltaRegistro;
      setFaltas((prev) => {
        if (updated.mes_ano !== mesAno) {
          return prev.filter((item) => item.id !== id);
        }
        return prev.map((item) => (item.id === id ? updated : item));
      });
      return updated;
    },
    [mesAno]
  );

  const deleteFalta = useCallback(async (id: string) => {
    const { error: err } = await supabase.from('sala_faltas').delete().eq('id', id);
    if (err) throw err;
    setFaltas((prev) => prev.filter((item) => item.id !== id));
  }, []);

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

      return updateFalta(falta.id, {
        reposicao_alocacao_id: novaAloc.id,
        reposicao_data: options.dataReposicao,
        reposicao_compareceu: null,
      });
    },
    [alocacoes, turnos, updateFalta]
  );

  const registrarComparecimento = useCallback(
    async (falta: FaltaRegistro, compareceu: boolean | null) => {
      await updateFalta(falta.id, { reposicao_compareceu: compareceu });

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
    [updateFalta]
  );

  const desvincularReposicao = useCallback(
    async (falta: FaltaRegistro, removerDoMapa: boolean) => {
      const alocId = falta.reposicao_alocacao_id;
      await updateFalta(falta.id, {
        reposicao_alocacao_id: null,
        reposicao_data: null,
        reposicao_compareceu: null,
      });

      if (removerDoMapa && alocId) {
        const { error: delErr } = await supabase
          .from('sala_alocacoes')
          .delete()
          .eq('id', alocId);
        if (delErr) throw delErr;
        setAlocacoes((prev) => prev.filter((a) => a.id !== alocId));
      }
    },
    [updateFalta]
  );

  return {
    loading,
    schemaReady,
    schemaMessage,
    realtimeStatus,
    error,
    faltas,
    salas,
    turnos,
    alocacoes,
    config,
    studentSuggestions,
    fichasTelefoneMap,
    educadoresList,
    alunoEducadorMap,
    refresh: () => fetchAll(false),
    addFalta,
    updateFalta,
    deleteFalta,
    agendarReposicaoParaFalta,
    registrarComparecimento,
    desvincularReposicao,
  };
}
