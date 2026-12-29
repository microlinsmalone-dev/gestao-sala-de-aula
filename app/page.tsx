'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  ChevronDown,
  Columns2,
  Download,
  Filter,
  HelpCircle,
  Loader2,
  Maximize2,
  Radio,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import { useClassroomMap, type SaveAlocacaoInput } from '@/lib/hooks/useClassroomMap';
import {
  alocacaoCombinaFiltro,
  calcularResumoMapa,
  calcularResumoTurno,
  DIAS_SEMANA_ORDEM,
  getHojeISO,
  hasActiveCellFilter,
  INITIAL_FILTROS,
  normalizeDiaSemana,
  normalizeText,
} from '@/lib/domain/mapa-rules';
import { exportSalaToExcel } from '@/lib/excel/mapa-exporter';
import type { Alocacao, CellAddress, ClipboardPayload, MapaFiltros, Turno } from '@/types/sala';
import { ClassroomGrid, type MapViewMode } from '@/components/map/classroom-grid';
import { CellEditorModal } from '@/components/map/cell-editor-modal';
import { PainelResumoModal } from '@/components/map/painel-resumo-modal';
import { SetupBanner } from '@/components/ui/setup-banner';
import { useToast } from '@/components/ui/toast';

export default function MapaDeAulaPage() {
  const {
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
    canUndo,
    undoLabel,
    refresh,
    upsertAlocacao,
    clearCells,
    toggleBloqueio,
    pasteClipboard,
    moveCell,
    undoLastAction,
  } = useClassroomMap();

  const { showToast } = useToast();
  const [selectedSalaId, setSelectedSalaId] = useState<string>('');
  const [filtros, setFiltros] = useState<MapaFiltros>(INITIAL_FILTROS);
  const [viewMode, setViewMode] = useState<MapViewMode>('classico');
  const [fitColumns, setFitColumns] = useState<boolean>(true);
  const [clipboard, setClipboard] = useState<ClipboardPayload | null>(null);
  const [showResumo, setShowResumo] = useState(false);
  const [showAtalhos, setShowAtalhos] = useState(false);
  const [showOptionsMenu, setShowOptionsMenu] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const optionsMenuRef = useRef<HTMLDivElement | null>(null);
  const [locateTarget, setLocateTarget] = useState<(CellAddress & { nonce: number }) | null>(null);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    turno: Turno | null;
    linha: number;
    alocacao: Alocacao | null;
    initialTypedText?: string | null;
  }>({ open: false, turno: null, linha: 1, alocacao: null, initialTypedText: null });

  useEffect(() => {
    if (salas.length > 0 && !salas.some((s) => s.id === selectedSalaId)) {
      setSelectedSalaId(salas[0].id);
    }
  }, [salas, selectedSalaId]);

  useEffect(() => {
    if (!showAtalhos) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowAtalhos(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showAtalhos]);

  useEffect(() => {
    if (!showOptionsMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowOptionsMenu(false);
    };
    const onClickOutside = (e: MouseEvent) => {
      if (optionsMenuRef.current && !optionsMenuRef.current.contains(e.target as Node)) {
        setShowOptionsMenu(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClickOutside);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClickOutside);
    };
  }, [showOptionsMenu]);

  const activeSala = useMemo(
    () => salas.find((s) => s.id === selectedSalaId) || salas[0] || null,
    [salas, selectedSalaId]
  );

  const salaTurnos = useMemo(
    () => (activeSala ? turnos.filter((t) => t.sala_id === activeSala.id) : []),
    [activeSala, turnos]
  );

  const salaTurnoIds = useMemo(() => new Set(salaTurnos.map((t) => t.id)), [salaTurnos]);

  const salaAlocacoes = useMemo(
    () => alocacoes.filter((a) => salaTurnoIds.has(a.turno_id)),
    [alocacoes, salaTurnoIds]
  );

  const hojeISO = getHojeISO();

  const resumoSala = useMemo(
    () => calcularResumoMapa(salaTurnos, salaAlocacoes, hojeISO, config.aluno_novo_dias),
    [salaTurnos, salaAlocacoes, hojeISO, config.aluno_novo_dias]
  );

  const resumoGlobal = useMemo(
    () => calcularResumoMapa(turnos, alocacoes, hojeISO, config.aluno_novo_dias),
    [turnos, alocacoes, hojeISO, config.aluno_novo_dias]
  );

  const modalidadesOptions = useMemo(
    () => atributosConfig.filter((a) => a.categoria === 'modalidade' && a.ativo),
    [atributosConfig]
  );

  const atributosOptions = useMemo(
    () => atributosConfig.filter((a) => a.categoria === 'atributo' && a.ativo),
    [atributosConfig]
  );

  const blocosNavegacao = useMemo(() => {
    const alocByTurno = new Map<string, Alocacao[]>();
    for (const a of salaAlocacoes) {
      const list = alocByTurno.get(a.turno_id) || [];
      list.push(a);
      alocByTurno.set(a.turno_id, list);
    }

    const visibleTurnos = salaTurnos.filter((t) => {
      if (filtros.diaSemana && normalizeText(t.dia_semana) !== normalizeText(filtros.diaSemana)) {
        return false;
      }
      if (filtros.educador && normalizeText(t.educador || '') !== normalizeText(filtros.educador)) {
        return false;
      }
      if (filtros.apenasVagasLivres) {
        const res = calcularResumoTurno(t, alocByTurno.get(t.id) || [], hojeISO);
        if (res.vagasLivres <= 0) return false;
      }
      return true;
    });

    const dayShortMap: Record<string, string> = {
      SEGUNDA: 'Seg',
      TERÇA: 'Ter',
      QUARTA: 'Qua',
      QUINTA: 'Qui',
      SEXTA: 'Sex',
      SÁBADO: 'Sáb',
      DOMINGO: 'Dom',
    };

    const grouped = new Map<number, Turno[]>();
    for (const t of visibleTurnos) {
      const list = grouped.get(t.bloco_ordem) || [];
      list.push(t);
      grouped.set(t.bloco_ordem, list);
    }

    const cellFilterOn = hasActiveCellFilter(filtros);

    return Array.from(grouped.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([blocoOrdem, list]) => {
        const ordered = [...list].sort((a, b) => a.ordem - b.ordem);
        const days: string[] = [];
        let matchCount = 0;

        for (const t of ordered) {
          const norm = normalizeDiaSemana(t.dia_semana);
          const label = dayShortMap[norm] || norm;
          if (!days.includes(label)) days.push(label);

          if (cellFilterOn) {
            for (const a of alocByTurno.get(t.id) || []) {
              if (
                a.linha <= t.capacidade &&
                alocacaoCombinaFiltro(a, filtros, hojeISO, config.aluno_novo_dias)
              ) {
                matchCount += 1;
              }
            }
          }
        }
        return {
          blocoOrdem,
          label: days.join(' / '),
          matchCount: cellFilterOn ? matchCount : null,
        };
      });
  }, [salaTurnos, salaAlocacoes, filtros, hojeISO, config.aluno_novo_dias]);

  const handleCopy = useCallback(
    (addresses: CellAddress[], mode: 'copy' | 'cut') => {
      if (addresses.length === 0) return;
      const sorted = [...addresses].sort((a, b) => a.linha - b.linha);
      const minLinha = sorted[0].linha;
      const items = sorted
        .map((addr) => {
          const found = alocacoes.find(
            (a) => a.turno_id === addr.turnoId && a.linha === addr.linha
          );
          if (!found) return null;
          return {
            offsetLinha: addr.linha - minLinha,
            tipo_celula: found.tipo_celula,
            nome_aluno: found.nome_aluno,
            modalidade: found.modalidade,
            atributos: found.atributos || [],
            observacao: found.observacao,
            data_reposicao: found.data_reposicao,
            reposicao_status: found.reposicao_status,
            aluno_novo_inicio: found.aluno_novo_inicio,
            aluno_novo_expira_em: found.aluno_novo_expira_em,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (items.length === 0) {
        showToast('Nenhuma célula preenchida selecionada para copiar.', 'info');
        return;
      }

      setClipboard({ mode, sourceAddresses: sorted, items });
      showToast(
        `${items.length} célula(s) ${mode === 'cut' ? 'recortada(s)' : 'copiada(s)'}. Selecione o destino e pressione Ctrl+V.`,
        'info'
      );
    },
    [alocacoes, showToast]
  );

  const handlePaste = useCallback(
    async (target: CellAddress, maxCapacidade: number) => {
      if (!clipboard) return;
      try {
        await pasteClipboard(clipboard, target, maxCapacidade);
        if (clipboard.mode === 'cut') setClipboard(null);
        showToast('Célula(s) colada(s) preservando modalidades e atributos.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao colar células.', 'error');
      }
    },
    [clipboard, pasteClipboard, showToast]
  );

  const handleSaveAlocacao = useCallback(
    async (input: SaveAlocacaoInput) => {
      try {
        await upsertAlocacao(input);
        showToast('Alteração salva no mapa.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao salvar célula.', 'error');
        throw err;
      }
    },
    [upsertAlocacao, showToast]
  );

  const handleClearCells = useCallback(
    async (addresses: CellAddress[]) => {
      try {
        await clearCells(addresses);
        showToast('Célula(s) limpa(s).', 'info');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao limpar célula.', 'error');
      }
    },
    [clearCells, showToast]
  );

  const handleToggleBloqueio = useCallback(
    async (turnoId: string, linha: number) => {
      try {
        await toggleBloqueio(turnoId, linha);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao alternar bloqueio.', 'error');
      }
    },
    [toggleBloqueio, showToast]
  );

  const handleMoveCell = useCallback(
    async (from: CellAddress, to: CellAddress) => {
      try {
        await moveCell(from, to);
        showToast('Posição atualizada.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao mover aluno.', 'error');
      }
    },
    [moveCell, showToast]
  );

  const handleUndo = useCallback(async () => {
    try {
      const label = await undoLastAction();
      if (label) {
        showToast(`Ação desfeita: ${label}.`, 'info');
      } else {
        showToast('Nenhuma alteração recente para desfazer.', 'info');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao desfazer alteração.', 'error');
    }
  }, [undoLastAction, showToast]);

  const handleMarkReposicaoCompareceu = useCallback(
    async (alocacao: Alocacao) => {
      try {
        await upsertAlocacao({
          turno_id: alocacao.turno_id,
          linha: alocacao.linha,
          tipo_celula: alocacao.tipo_celula,
          nome_aluno: alocacao.nome_aluno,
          modalidade: alocacao.modalidade,
          atributos: alocacao.atributos || [],
          observacao: alocacao.observacao,
          data_reposicao: alocacao.data_reposicao,
          reposicao_status: 'compareceu',
          aluno_novo_inicio: alocacao.aluno_novo_inicio,
          aluno_novo_expira_em: alocacao.aluno_novo_expira_em,
        });
        showToast('Presença na reposição confirmada.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao atualizar status.', 'error');
      }
    },
    [upsertAlocacao, showToast]
  );

  const handleQuickReposicao = useCallback(
    async (alocacao: Alocacao) => {
      try {
        await upsertAlocacao({
          turno_id: alocacao.turno_id,
          linha: alocacao.linha,
          tipo_celula: alocacao.tipo_celula,
          nome_aluno: alocacao.nome_aluno,
          modalidade: 'Reposição',
          atributos: alocacao.atributos || [],
          observacao: alocacao.observacao,
          data_reposicao: alocacao.data_reposicao || getHojeISO(),
          reposicao_status: 'pendente',
          aluno_novo_inicio: alocacao.aluno_novo_inicio,
          aluno_novo_expira_em: alocacao.aluno_novo_expira_em,
        });
        showToast('Convertido para Reposição.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao converter célula.', 'error');
      }
    },
    [upsertAlocacao, showToast]
  );

  const hasAnyFilter =
    Boolean(filtros.busca.trim()) ||
    Boolean(filtros.diaSemana) ||
    Boolean(filtros.modalidade) ||
    Boolean(filtros.atributo) ||
    Boolean(filtros.educador) ||
    filtros.apenasVagasLivres ||
    filtros.apenasReposicoesVencidas;

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-microlins-blue" />
        <span>Carregando Mapa de Aula...</span>
      </div>
    );
  }

  if (!schemaReady) {
    return <SetupBanner message={schemaMessage} onRetry={refresh} />;
  }

  return (
    <div className="space-y-2.5">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Cabeçalho Operacional: Seletor de Salas + Ações Essenciais */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {salas.map((sala) => {
            const active = activeSala?.id === sala.id;
            return (
              <button
                key={sala.id}
                type="button"
                onClick={() => setSelectedSalaId(sala.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                  active
                    ? 'bg-microlins-blue text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {sala.nome}
              </button>
            );
          })}
          <span
            title={
              realtimeStatus === 'connected'
                ? 'Sincronização em tempo real ativa entre computadores'
                : 'Sincronização manual'
            }
            className="ml-1 inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                realtimeStatus === 'connected' ? 'bg-emerald-500' : 'bg-slate-300'
              }`}
            />
            <span className="hidden xl:inline">
              {realtimeStatus === 'connected' ? 'Tempo real' : 'Manual'}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowResumo(true)}
            title="Abrir Painel de Resumo e Central de Reposições"
            className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-microlins-blue hover:bg-blue-100"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Resumo
          </button>

          <button
            type="button"
            disabled={!canUndo}
            onClick={handleUndo}
            title={undoLabel ? `Desfazer ${undoLabel} (Ctrl+Z)` : 'Desfazer última alteração (Ctrl+Z)'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Desfazer
          </button>

          {activeSala && salaTurnos.length > 0 && (
            <button
              type="button"
              onClick={() => exportSalaToExcel(activeSala, salaTurnos, salaAlocacoes, config)}
              title="Exportar sala atual para planilha Excel"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </button>
          )}

          <div ref={optionsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setShowOptionsMenu((prev) => !prev)}
              aria-expanded={showOptionsMenu}
              title="Visualização, atualização e atalhos"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                showOptionsMenu
                  ? 'border-microlins-blue bg-blue-50 text-microlins-blue'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Opções</span>
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>

            {showOptionsMenu && (
              <div className="absolute right-0 z-30 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Visualização
                </div>
                <div className="mb-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setViewMode('classico')}
                    className={`rounded-md px-2 py-1 transition-colors ${
                      viewMode === 'classico'
                        ? 'bg-white text-microlins-blue shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Clássico
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('detalhado')}
                    className={`rounded-md px-2 py-1 transition-colors ${
                      viewMode === 'detalhado'
                        ? 'bg-white text-microlins-blue shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Detalhado
                  </button>
                </div>

                {viewMode === 'classico' && (
                  <button
                    type="button"
                    onClick={() => setFitColumns((prev) => !prev)}
                    className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <span className="inline-flex items-center gap-2">
                      {fitColumns ? (
                        <Columns2 className="h-3.5 w-3.5 text-microlins-blue" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5 text-slate-500" />
                      )}
                      {fitColumns ? 'Ajustar colunas na tela' : 'Largura livre das colunas'}
                    </span>
                  </button>
                )}

                <div className="my-1.5 border-t border-slate-100" />

                <button
                  type="button"
                  onClick={() => {
                    refresh();
                    setShowOptionsMenu(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <RefreshCw className="h-3.5 w-3.5 text-slate-500" />
                  Atualizar dados agora
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowAtalhos(true);
                    setShowOptionsMenu(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-slate-500" />
                  Atalhos de teclado
                </button>

                <div className="mt-1.5 flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 text-[11px] text-slate-500">
                  <Radio
                    className={`h-3.5 w-3.5 ${
                      realtimeStatus === 'connected' ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span>
                    {realtimeStatus === 'connected'
                      ? 'Sincronização em tempo real ativa'
                      : 'Sincronização manual'}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Estado inicial vazio (nenhuma sala cadastrada ainda) */}
      {salas.length === 0 ? (
        <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <h2 className="text-lg font-semibold text-slate-900">Mapa de Aula pronto para receber dados</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Importe diretamente o arquivo <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">.xlsx</code> da planilha <strong>Gestão Sala Dinâmico - Potirendaba</strong> ou cadastre suas salas e turnos manualmente.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/importar/"
              className="inline-flex items-center gap-2 rounded-lg bg-microlins-blue px-4 py-2 text-sm font-semibold text-white hover:bg-microlins-blue-dark"
            >
              <Upload className="h-4 w-4" />
              Importar Planilha Atual (.xlsx)
            </Link>
            <Link
              href="/configuracoes/"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Settings className="h-4 w-4" />
              Configurar Salas Manualmente
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* Faixa Azul Compacta em Linha Única (#3C78D8) */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#3C78D8] px-3.5 py-1.5 text-white shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setFiltros((prev) => ({
                    ...prev,
                    modalidade:
                      normalizeText(prev.modalidade) === 'reposicao' ? '' : 'Reposição',
                  }))
                }
                title="Clique para filtrar somente reposições agendadas"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-0.5 text-xs font-bold transition-colors ${
                  normalizeText(filtros.modalidade) === 'reposicao'
                    ? 'bg-[#1D4ED8] ring-1 ring-white/80'
                    : 'hover:bg-[#3163B8]'
                }`}
              >
                <CalendarClock className="h-3.5 w-3.5 shrink-0 text-blue-100" />
                <span>
                  Reposições: {resumoSala.reposicoesAgendadas}
                  <span className="ml-1 font-medium text-blue-100">
                    ({resumoGlobal.reposicoesAgendadas} na unidade)
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowResumo(true)}
                className="rounded-md border border-white/30 bg-white/15 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-white/25"
              >
                Ver lista
              </button>

              <button
                type="button"
                onClick={() =>
                  setFiltros((prev) => ({
                    ...prev,
                    apenasReposicoesVencidas: !prev.apenasReposicoesVencidas,
                  }))
                }
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  filtros.apenasReposicoesVencidas
                    ? 'bg-red-700 text-white ring-1 ring-white'
                    : resumoSala.reposicoesVencidas > 0
                      ? 'bg-red-600 text-white hover:bg-red-700'
                      : 'bg-white/15 text-blue-100 hover:bg-white/25'
                }`}
              >
                <AlertTriangle className="h-3 w-3" />
                Vencidas: {resumoSala.reposicoesVencidas}
              </button>
            </div>
          </div>

          {/* Barra de Busca, Filtros Rápidos e Salto por Bloco */}
          <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={filtros.busca}
                  onChange={(e) => setFiltros((p) => ({ ...p, busca: e.target.value }))}
                  placeholder={
                    activeSala?.tipo === 'online'
                      ? 'Buscar aluno, horário (ex.: 19:00) ou dispositivo (Celular/Notebook)...'
                      : 'Buscar aluno, observação ou tag...'
                  }
                  className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-microlins-blue focus:outline-none sm:text-sm"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowAdvancedFilters((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  showAdvancedFilters ||
                  filtros.diaSemana ||
                  filtros.modalidade ||
                  filtros.atributo ||
                  filtros.educador
                    ? 'border-microlins-blue bg-blue-50 text-microlins-blue'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Filter className="h-3.5 w-3.5" />
                <span>Filtros</span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${showAdvancedFilters ? 'rotate-180' : ''}`}
                />
              </button>

              {hasAnyFilter && (
                <button
                  type="button"
                  onClick={() => setFiltros(INITIAL_FILTROS)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                  Limpar
                </button>
              )}
            </div>

            {showAdvancedFilters && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
                <select
                  value={filtros.diaSemana}
                  onChange={(e) => setFiltros((p) => ({ ...p, diaSemana: e.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700"
                >
                  <option value="">Todos os dias</option>
                  {DIAS_SEMANA_ORDEM.filter((d) => d !== 'DOMINGO').map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <select
                  value={filtros.modalidade}
                  onChange={(e) => setFiltros((p) => ({ ...p, modalidade: e.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700"
                >
                  <option value="">Todas modalidades</option>
                  {modalidadesOptions.map((m) => (
                    <option key={m.nome} value={m.nome}>
                      {m.nome}
                    </option>
                  ))}
                </select>

                <select
                  value={filtros.atributo}
                  onChange={(e) => setFiltros((p) => ({ ...p, atributo: e.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700"
                >
                  <option value="">Todos atributos</option>
                  {atributosOptions.map((a) => (
                    <option key={a.nome} value={a.nome}>
                      {a.nome}
                    </option>
                  ))}
                </select>

                {educadoresList.length > 0 && activeSala?.tipo !== 'online' && (
                  <select
                    value={filtros.educador}
                    onChange={(e) => setFiltros((p) => ({ ...p, educador: e.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700"
                  >
                    <option value="">Todos educadores</option>
                    {educadoresList.map((ed) => (
                      <option key={ed} value={ed}>
                        {ed}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFiltros(INITIAL_FILTROS)}
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    !hasAnyFilter
                      ? 'border-microlins-blue bg-microlins-blue text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFiltros((p) => ({
                      ...p,
                      modalidade:
                        normalizeText(p.modalidade) === 'reposicao' ? '' : 'Reposição',
                    }))
                  }
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    normalizeText(filtros.modalidade) === 'reposicao'
                      ? 'border-[#990000] bg-[#990000] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Reposições
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFiltros((p) => ({
                      ...p,
                      apenasReposicoesVencidas: !p.apenasReposicoesVencidas,
                    }))
                  }
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    filtros.apenasReposicoesVencidas
                      ? 'border-red-700 bg-red-600 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Vencidas
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFiltros((p) => ({
                      ...p,
                      atributo:
                        normalizeText(p.atributo) === 'aluno novo' ? '' : 'Aluno Novo',
                    }))
                  }
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    normalizeText(filtros.atributo) === 'aluno novo'
                      ? 'border-microlins-blue bg-microlins-blue text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  Alunos Novos
                </button>
                {activeSala?.tipo !== 'online' && (
                  <button
                    type="button"
                    onClick={() =>
                      setFiltros((p) => ({
                        ...p,
                        atributo:
                          normalizeText(p.atributo) === 'prefeitura' ? '' : 'Prefeitura',
                      }))
                    }
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                      normalizeText(filtros.atributo) === 'prefeitura'
                        ? 'border-microlins-blue bg-microlins-blue text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Prefeitura
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Grade Principal */}
          <ClassroomGrid
            key={activeSala?.id || 'empty'}
            turnos={salaTurnos}
            alocacoes={salaAlocacoes}
            atributosConfig={atributosConfig}
            config={config}
            filtros={filtros}
            viewMode={viewMode}
            fitColumns={fitColumns}
            salaTipo={activeSala?.tipo}
            modalOpen={editorState.open || showResumo || showAtalhos}
            locateTarget={locateTarget}
            clipboard={clipboard}
            onCopy={handleCopy}
            onPaste={handlePaste}
            onOpenEditor={(turno, linha, alocacao, initialTypedText = null) =>
              setEditorState({ open: true, turno, linha, alocacao, initialTypedText })
            }
            onClearCells={handleClearCells}
            onToggleBloqueio={handleToggleBloqueio}
            onMoveCell={handleMoveCell}
            onMarkReposicaoCompareceu={handleMarkReposicaoCompareceu}
            onQuickReposicao={handleQuickReposicao}
            onUndo={handleUndo}
          />
        </>
      )}

      {/* Modal de Edição Rápida */}
      <CellEditorModal
        open={editorState.open}
        turno={editorState.turno}
        linha={editorState.linha}
        alocacao={editorState.alocacao}
        atributosConfig={atributosConfig}
        studentSuggestions={studentSuggestions}
        alunoNovoDiasPadrao={config.aluno_novo_dias}
        isOnlineSala={activeSala?.tipo === 'online'}
        initialTypedText={editorState.initialTypedText}
        onClose={() => setEditorState((prev) => ({ ...prev, open: false, initialTypedText: null }))}
        onSave={handleSaveAlocacao}
        onClear={async () => {
          if (editorState.turno) {
            await handleClearCells([
              { turnoId: editorState.turno.id, linha: editorState.linha },
            ]);
          }
        }}
      />

      {/* Painel de Resumo e Central de Reposições */}
      <PainelResumoModal
        open={showResumo}
        onClose={() => setShowResumo(false)}
        activeSala={activeSala}
        salas={salas}
        turnos={turnos}
        alocacoes={alocacoes}
        atributosConfig={atributosConfig}
        alunoNovoDiasPadrao={config.aluno_novo_dias}
        onMarkReposicaoCompareceu={handleMarkReposicaoCompareceu}
        onLocateCell={(salaId, turnoId, linha) => {
          setShowResumo(false);
          setSelectedSalaId(salaId);
          setFiltros(INITIAL_FILTROS);
          setLocateTarget({ turnoId, linha, nonce: Date.now() });
        }}
        onApplyQuickFilter={(patch) => {
          setShowResumo(false);
          setFiltros({
            ...INITIAL_FILTROS,
            modalidade: patch.modalidade || '',
            atributo: patch.atributo || '',
            educador: patch.educador || '',
          });
        }}
      />

      {/* Card Centralizado de Atalhos de Teclado */}
      {showAtalhos && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowAtalhos(false);
          }}
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-4 text-xs shadow-2xl">
            <div className="mb-2.5 flex items-center justify-between border-b border-slate-100 pb-2">
              <span className="text-sm font-bold text-slate-900">
                Atalhos e Conforto de Edição
              </span>
              <button
                type="button"
                aria-label="Fechar atalhos"
                onClick={() => setShowAtalhos(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="space-y-2 text-slate-600">
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-slate-800">Setas / Tab</dt>
                <dd className="text-right">Navegar entre vagas e turnos</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-slate-800">Shift + Setas / Arraste</dt>
                <dd className="text-right">Selecionar várias células</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-slate-800">Digitar direto / Enter</dt>
                <dd className="text-right">Lançar ou editar aluno</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-slate-800">Ctrl+C / Ctrl+X / Ctrl+V</dt>
                <dd className="text-right">Copiar, recortar e colar</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-slate-800">Ctrl+B</dt>
                <dd className="text-right">Bloquear / desbloquear X</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-slate-800">Ctrl+Z</dt>
                <dd className="text-right">Desfazer última ação</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="font-semibold text-slate-800">Del / Esc</dt>
                <dd className="text-right">Limpar / cancelar seleção</dd>
              </div>
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
