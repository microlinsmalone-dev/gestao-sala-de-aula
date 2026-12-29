'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { checkSalaSchemaReady, supabase } from '@/lib/supabase/client';
import {
  DEFAULT_ATRIBUTOS,
  DEFAULT_CONFIG,
  DEFAULT_DAY_COLORS,
  getHojeISO,
  normalizeDiaSemana,
  normalizeText,
} from '@/lib/domain/mapa-rules';
import { reposicaoStatusToCompareceu } from '@/lib/domain/faltas-rules';
import type {
  Alocacao,
  AtributoConfig,
  CellAddress,
  ClipboardPayload,
  ConfiguracaoMapa,
  ParsedImportWorkbook,
  ReposicaoStatus,
  Sala,
  TipoSala,
  Turno,
} from '@/types/sala';

export interface SaveAlocacaoInput {
  turno_id: string;
  linha: number;
  tipo_celula: 'aluno' | 'bloqueado';
  nome_aluno: string | null;
  modalidade: string;
  atributos: string[];
  observacao: string | null;
  data_reposicao: string | null;
  reposicao_status: ReposicaoStatus | null;
  aluno_novo_inicio: string | null;
  aluno_novo_expira_em: string | null;
  educador?: string | null;
}

export interface UndoSnapshot {
  turno_id: string;
  linha: number;
  previous: Alocacao | null;
}

export interface UndoEntry {
  label: string;
  snapshots: UndoSnapshot[];
}

export interface SaveTurnoInput {
  id?: string;
  sala_id: string;
  dia_semana: string;
  horario: string;
  subtitulo: string | null;
  educador: string | null;
  capacidade: number;
  bloco_ordem: number;
  ordem: number;
}

export function useClassroomMap() {
  const [loading, setLoading] = useState(true);
  const [schemaReady, setSchemaReady] = useState(true);
  const [schemaMessage, setSchemaMessage] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'connected' | 'offline'>(
    'connecting'
  );

  const [salas, setSalas] = useState<Sala[]>([]);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [alocacoes, setAlocacoes] = useState<Alocacao[]>([]);
  const [atributosConfig, setAtributosConfig] = useState<AtributoConfig[]>(DEFAULT_ATRIBUTOS);
  const [config, setConfig] = useState<ConfiguracaoMapa>(DEFAULT_CONFIG);
  const [fichasNomes, setFichasNomes] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);

  const alocacoesRef = useRef<Alocacao[]>(alocacoes);
  alocacoesRef.current = alocacoes;

  const undoStackRef = useRef<UndoEntry[]>(undoStack);
  undoStackRef.current = undoStack;

  const fetchAll = useCallback(async (silent = false) => {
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

      const [salasRes, turnosRes, alocRes, attrRes, cfgRes, fichasRes] =
        await Promise.all([
          supabase.from('sala_salas').select('*').eq('ativa', true).order('ordem', { ascending: true }),
          supabase
            .from('sala_turnos')
            .select('*')
            .eq('ativo', true)
            .order('bloco_ordem', { ascending: true })
            .order('ordem', { ascending: true }),
          supabase.from('sala_alocacoes').select('*').order('linha', { ascending: true }),
          supabase
            .from('sala_atributos_config')
            .select('*')
            .eq('ativo', true)
            .order('ordem', { ascending: true }),
          supabase.from('sala_configuracoes').select('*'),
          supabase.from('fichas').select('nome').limit(1000),
        ]);

      if (salasRes.error) throw salasRes.error;
      if (turnosRes.error) throw turnosRes.error;
      if (alocRes.error) throw alocRes.error;

      setSalas((salasRes.data || []) as Sala[]);
      setTurnos((turnosRes.data || []) as Turno[]);
      setAlocacoes(
        ((alocRes.data || []) as Alocacao[]).map((a) => ({
          ...a,
          atributos: Array.isArray(a.atributos) ? a.atributos : [],
        }))
      );

      if (!attrRes.error && attrRes.data && attrRes.data.length > 0) {
        setAtributosConfig(attrRes.data as AtributoConfig[]);
      }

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
        const nomes = (fichasRes.data as Array<{ nome?: string | null }>)
          .map((f) => f.nome?.trim() || '')
          .filter(Boolean);
        setFichasNomes(nomes);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar dados do Mapa de Aula.';
      setError(msg);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Supabase Realtime para sincronização instantânea entre computadores da unidade
  useEffect(() => {
    if (!schemaReady) return;

    const channel = supabase
      .channel('microlins-sala-aula-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sala_alocacoes' },
        () => {
          fetchAll(true);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sala_turnos' },
        () => {
          fetchAll(true);
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sala_salas' },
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
  }, [schemaReady, fetchAll]);

  // Lista única de nomes para Autocomplete (alunos já no mapa + fichas do Supabase compartilhado)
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
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [alocacoes, fichasNomes]);

  const educadoresList = useMemo(() => {
    const set = new Map<string, string>();
    for (const def of ['Andrey', 'Cleber', 'Malone', 'Pyetra']) {
      set.set(normalizeText(def), def);
    }
    for (const t of turnos) {
      if (t.educador?.trim()) {
        const clean = t.educador.trim();
        set.set(normalizeText(clean), clean);
      }
    }
    for (const a of alocacoes) {
      if (a.educador?.trim()) {
        const clean = a.educador.trim();
        set.set(normalizeText(clean), clean);
      }
    }
    return Array.from(set.values()).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [turnos, alocacoes]);

  const pushUndo = useCallback((label: string, addresses: CellAddress[]) => {
    const seen = new Set<string>();
    const currentMap = new Map<string, Alocacao>();
    for (const a of alocacoesRef.current) {
      currentMap.set(`${a.turno_id}::${a.linha}`, a);
    }

    const snapshots: UndoSnapshot[] = [];
    for (const addr of addresses) {
      const key = `${addr.turnoId}::${addr.linha}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const existing = currentMap.get(key);
      snapshots.push({
        turno_id: addr.turnoId,
        linha: addr.linha,
        previous: existing
          ? {
              ...existing,
              atributos: Array.isArray(existing.atributos) ? [...existing.atributos] : [],
            }
          : null,
      });
    }

    if (snapshots.length === 0) return;
    setUndoStack((prev) => [...prev.slice(-19), { label, snapshots }]);
  }, []);

  const upsertRaw = useCallback(async (input: SaveAlocacaoInput) => {
    const hasAlunoNovo = input.atributos.some((a) => normalizeText(a) === 'aluno novo');
    const payload = {
      ...input,
      nome_aluno: input.tipo_celula === 'bloqueado' ? null : input.nome_aluno?.trim() || null,
      aluno_novo_inicio:
        hasAlunoNovo && !input.aluno_novo_inicio && !input.aluno_novo_expira_em
          ? getHojeISO()
          : hasAlunoNovo
            ? input.aluno_novo_inicio
            : null,
      aluno_novo_expira_em: hasAlunoNovo ? input.aluno_novo_expira_em : null,
      reposicao_status:
        normalizeText(input.modalidade) === 'reposicao'
          ? input.reposicao_status || 'pendente'
          : null,
      educador: input.tipo_celula === 'bloqueado' ? null : input.educador?.trim() || null,
    };

    let { data, error: err } = await supabase
      .from('sala_alocacoes')
      .upsert(payload, { onConflict: 'turno_id,linha' })
      .select()
      .single();

    if (err && String(err.message || '').toLowerCase().includes('educador')) {
      const { educador: _ignored, ...fallbackPayload } = payload;
      const retry = await supabase
        .from('sala_alocacoes')
        .upsert(fallbackPayload, { onConflict: 'turno_id,linha' })
        .select()
        .single();
      data = retry.data;
      err = retry.error;
    }

    if (err) throw err;
    const saved = {
      ...(data as Alocacao),
      atributos: Array.isArray((data as Alocacao).atributos) ? (data as Alocacao).atributos : [],
    };
    if (normalizeText(saved.modalidade) === 'reposicao') {
      await supabase
        .from('sala_faltas')
        .update({
          reposicao_compareceu: reposicaoStatusToCompareceu(saved.reposicao_status),
          reposicao_data: saved.data_reposicao,
        })
        .eq('reposicao_alocacao_id', saved.id);
    }
    setAlocacoes((prev) => {
      const filtered = prev.filter(
        (item) => !(item.turno_id === saved.turno_id && item.linha === saved.linha)
      );
      return [...filtered, saved];
    });
    return saved;
  }, []);

  const deleteRaw = useCallback(async (addresses: CellAddress[]) => {
    if (addresses.length === 0) return;
    await Promise.all(
      addresses.map((addr) =>
        supabase
          .from('sala_alocacoes')
          .delete()
          .eq('turno_id', addr.turnoId)
          .eq('linha', addr.linha)
      )
    );
    setAlocacoes((prev) =>
      prev.filter(
        (item) =>
          !addresses.some((addr) => addr.turnoId === item.turno_id && addr.linha === item.linha)
      )
    );
  }, []);

  const upsertAlocacao = useCallback(
    async (
      input: SaveAlocacaoInput,
      options?: { skipUndo?: boolean; undoLabel?: string }
    ) => {
      if (!options?.skipUndo) {
        pushUndo(options?.undoLabel || 'Edição de célula', [
          { turnoId: input.turno_id, linha: input.linha },
        ]);
      }
      return upsertRaw(input);
    },
    [pushUndo, upsertRaw]
  );

  const clearCells = useCallback(
    async (addresses: CellAddress[], options?: { skipUndo?: boolean }) => {
      if (addresses.length === 0) return;
      if (!options?.skipUndo) {
        const hasAnyExisting = addresses.some((addr) =>
          alocacoesRef.current.some((a) => a.turno_id === addr.turnoId && a.linha === addr.linha)
        );
        if (hasAnyExisting) {
          pushUndo(
            addresses.length > 1 ? `Limpar ${addresses.length} células` : 'Limpar célula',
            addresses
          );
        }
      }
      await deleteRaw(addresses);
    },
    [deleteRaw, pushUndo]
  );

  const toggleBloqueio = useCallback(
    async (turnoId: string, linha: number) => {
      const existing = alocacoesRef.current.find(
        (a) => a.turno_id === turnoId && a.linha === linha
      );
      pushUndo(existing?.tipo_celula === 'bloqueado' ? 'Desbloquear vaga' : 'Bloquear vaga (X)', [
        { turnoId, linha },
      ]);
      if (existing?.tipo_celula === 'bloqueado') {
        await deleteRaw([{ turnoId, linha }]);
        return;
      }
      await upsertRaw({
        turno_id: turnoId,
        linha,
        tipo_celula: 'bloqueado',
        nome_aluno: null,
        modalidade: 'Normal',
        atributos: [],
        observacao: null,
        data_reposicao: null,
        reposicao_status: null,
        aluno_novo_inicio: null,
        aluno_novo_expira_em: null,
      });
    },
    [deleteRaw, pushUndo, upsertRaw]
  );

  const pasteClipboard = useCallback(
    async (clipboard: ClipboardPayload, target: CellAddress, maxCapacidade: number) => {
      const payloads: SaveAlocacaoInput[] = [];
      for (const item of clipboard.items) {
        const destLinha = target.linha + item.offsetLinha;
        if (destLinha < 1 || destLinha > maxCapacidade) continue;
        payloads.push({
          turno_id: target.turnoId,
          linha: destLinha,
          tipo_celula: item.tipo_celula,
          nome_aluno: item.nome_aluno,
          modalidade: item.modalidade,
          atributos: [...item.atributos],
          observacao: item.observacao,
          data_reposicao: item.data_reposicao,
          reposicao_status: item.reposicao_status,
          aluno_novo_inicio: item.aluno_novo_inicio,
          aluno_novo_expira_em: item.aluno_novo_expira_em,
        });
      }

      if (payloads.length === 0) return;

      const destAddresses = payloads.map((p) => ({ turnoId: p.turno_id, linha: p.linha }));
      const toDelete =
        clipboard.mode === 'cut'
          ? clipboard.sourceAddresses.filter(
              (src) => !payloads.some((p) => p.turno_id === src.turnoId && p.linha === src.linha)
            )
          : [];

      pushUndo(clipboard.mode === 'cut' ? 'Recortar e colar' : 'Colar células', [
        ...destAddresses,
        ...toDelete,
      ]);

      for (const p of payloads) {
        await upsertRaw(p);
      }

      if (toDelete.length > 0) {
        await deleteRaw(toDelete);
      }
    },
    [deleteRaw, pushUndo, upsertRaw]
  );

  const moveCell = useCallback(
    async (from: CellAddress, to: CellAddress) => {
      if (from.turnoId === to.turnoId && from.linha === to.linha) return;
      const source = alocacoesRef.current.find(
        (a) => a.turno_id === from.turnoId && a.linha === from.linha
      );
      if (!source) return;

      const destination = alocacoesRef.current.find(
        (a) => a.turno_id === to.turnoId && a.linha === to.linha
      );

      pushUndo('Mover aluno', [from, to]);

      await upsertRaw({
        turno_id: to.turnoId,
        linha: to.linha,
        tipo_celula: source.tipo_celula,
        nome_aluno: source.nome_aluno,
        modalidade: source.modalidade,
        atributos: source.atributos || [],
        observacao: source.observacao,
        data_reposicao: source.data_reposicao,
        reposicao_status: source.reposicao_status,
        aluno_novo_inicio: source.aluno_novo_inicio,
        aluno_novo_expira_em: source.aluno_novo_expira_em,
      });

      if (destination) {
        await upsertRaw({
          turno_id: from.turnoId,
          linha: from.linha,
          tipo_celula: destination.tipo_celula,
          nome_aluno: destination.nome_aluno,
          modalidade: destination.modalidade,
          atributos: destination.atributos || [],
          observacao: destination.observacao,
          data_reposicao: destination.data_reposicao,
          reposicao_status: destination.reposicao_status,
          aluno_novo_inicio: destination.aluno_novo_inicio,
          aluno_novo_expira_em: destination.aluno_novo_expira_em,
        });
      } else {
        await deleteRaw([from]);
      }
    },
    [deleteRaw, pushUndo, upsertRaw]
  );

  const undoLastAction = useCallback(async (): Promise<string | null> => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return null;
    const entry = stack[stack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));

    const toDelete: CellAddress[] = [];
    const toRestore: SaveAlocacaoInput[] = [];

    for (const snap of entry.snapshots) {
      if (!snap.previous) {
        toDelete.push({ turnoId: snap.turno_id, linha: snap.linha });
      } else {
        toRestore.push({
          turno_id: snap.turno_id,
          linha: snap.linha,
          tipo_celula: snap.previous.tipo_celula,
          nome_aluno: snap.previous.nome_aluno,
          modalidade: snap.previous.modalidade,
          atributos: snap.previous.atributos || [],
          observacao: snap.previous.observacao,
          data_reposicao: snap.previous.data_reposicao,
          reposicao_status: snap.previous.reposicao_status,
          aluno_novo_inicio: snap.previous.aluno_novo_inicio,
          aluno_novo_expira_em: snap.previous.aluno_novo_expira_em,
        });
      }
    }

    if (toDelete.length > 0) {
      await deleteRaw(toDelete);
    }
    for (const r of toRestore) {
      await upsertRaw(r);
    }

    return entry.label;
  }, [deleteRaw, upsertRaw]);

  const saveSala = useCallback(
    async (input: { id?: string; nome: string; tipo: TipoSala; capacidade_padrao: number; ordem?: number }) => {
      if (input.id) {
        const { error: err } = await supabase
          .from('sala_salas')
          .update({
            nome: input.nome.trim(),
            tipo: input.tipo,
            capacidade_padrao: input.capacidade_padrao,
          })
          .eq('id', input.id);
        if (err) throw err;
      } else {
        const { error: err } = await supabase.from('sala_salas').insert({
          nome: input.nome.trim(),
          tipo: input.tipo,
          capacidade_padrao: input.capacidade_padrao,
          ordem: input.ordem ?? salas.length,
        });
        if (err) throw err;
      }
      await fetchAll(true);
    },
    [fetchAll, salas.length]
  );

  const deleteSala = useCallback(
    async (salaId: string) => {
      const { error: err } = await supabase.from('sala_salas').delete().eq('id', salaId);
      if (err) throw err;
      await fetchAll(true);
    },
    [fetchAll]
  );

  const saveTurno = useCallback(
    async (input: SaveTurnoInput) => {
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
        const { error: err } = await supabase
          .from('sala_turnos')
          .update(payload)
          .eq('id', input.id);
        if (err) throw err;
      } else {
        const { error: err } = await supabase.from('sala_turnos').insert(payload);
        if (err) throw err;
      }
      await fetchAll(true);
    },
    [fetchAll]
  );

  const deleteTurno = useCallback(
    async (turnoId: string) => {
      const { error: err } = await supabase.from('sala_turnos').delete().eq('id', turnoId);
      if (err) throw err;
      await fetchAll(true);
    },
    [fetchAll]
  );

  const saveConfig = useCallback(
    async (nextConfig: ConfiguracaoMapa) => {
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
    },
    []
  );

  const importParsedWorkbook = useCallback(
    async (parsed: ParsedImportWorkbook, replaceExistingSalas: boolean) => {
      for (const salaImport of parsed.salas) {
        let salaId: string;

        const existing = salas.find(
          (s) => normalizeText(s.nome) === normalizeText(salaImport.nome)
        );

        if (existing) {
          salaId = existing.id;
          if (replaceExistingSalas) {
            const { error: delErr } = await supabase
              .from('sala_turnos')
              .delete()
              .eq('sala_id', salaId);
            if (delErr) throw delErr;
          }
          await supabase
            .from('sala_salas')
            .update({
              tipo: salaImport.tipo,
              capacidade_padrao: salaImport.capacidade_padrao,
              ordem: salaImport.ordem,
            })
            .eq('id', salaId);
        } else {
          const { data: createdSala, error: createErr } = await supabase
            .from('sala_salas')
            .insert({
              nome: salaImport.nome,
              tipo: salaImport.tipo,
              capacidade_padrao: salaImport.capacidade_padrao,
              ordem: salaImport.ordem,
            })
            .select()
            .single();
          if (createErr) throw createErr;
          salaId = (createdSala as Sala).id;
        }

        for (const turnoImport of salaImport.turnos) {
          const { data: createdTurno, error: turnoErr } = await supabase
            .from('sala_turnos')
            .insert({
              sala_id: salaId,
              dia_semana: turnoImport.dia_semana,
              horario: turnoImport.horario,
              subtitulo: turnoImport.subtitulo,
              educador: turnoImport.educador,
              capacidade: turnoImport.capacidade,
              bloco_ordem: turnoImport.bloco_ordem,
              ordem: turnoImport.ordem,
            })
            .select()
            .single();
          if (turnoErr) throw turnoErr;

          const turnoId = (createdTurno as Turno).id;

          if (turnoImport.alocacoes.length > 0) {
            const rows = turnoImport.alocacoes.map((a) => ({
              turno_id: turnoId,
              linha: a.linha,
              tipo_celula: a.tipo_celula,
              nome_aluno: a.nome_aluno,
              modalidade: a.modalidade,
              atributos: a.atributos,
              observacao: a.observacao,
              data_reposicao: a.data_reposicao,
              reposicao_status: a.reposicao_status,
              aluno_novo_inicio: a.aluno_novo_inicio,
              aluno_novo_expira_em: a.aluno_novo_expira_em,
            }));

            const { error: alocErr } = await supabase
              .from('sala_alocacoes')
              .upsert(rows, { onConflict: 'turno_id,linha' });
            if (alocErr) throw alocErr;
          }
        }
      }

      await fetchAll(true);
    },
    [fetchAll, salas]
  );

  return {
    loading,
    schemaReady,
    schemaMessage,
    realtimeStatus,
    error,
    salas,
    turnos,
    alocacoes,
    atributosConfig,
    config,
    studentSuggestions,
    educadoresList,
    canUndo: undoStack.length > 0,
    undoLabel: undoStack.length > 0 ? undoStack[undoStack.length - 1].label : null,
    refresh: () => fetchAll(false),
    upsertAlocacao,
    clearCells,
    toggleBloqueio,
    pasteClipboard,
    moveCell,
    undoLastAction,
    saveSala,
    deleteSala,
    saveTurno,
    deleteTurno,
    saveConfig,
    importParsedWorkbook,
  };
}
