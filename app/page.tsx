'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarClock,
  Download,
  Filter,
  Loader2,
  Radio,
  RefreshCw,
  Search,
  Settings,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useClassroomMap, type SaveAlocacaoInput } from '@/lib/hooks/useClassroomMap';
import {
  calcularResumoMapa,
  DIAS_SEMANA_ORDEM,
  getHojeISO,
  INITIAL_FILTROS,
  normalizeText,
} from '@/lib/domain/mapa-rules';
import { exportSalaToExcel } from '@/lib/excel/mapa-exporter';
import type { Alocacao, CellAddress, ClipboardPayload, MapaFiltros, Turno } from '@/types/sala';
import { ClassroomGrid, type MapViewMode } from '@/components/map/classroom-grid';
import { CellEditorModal } from '@/components/map/cell-editor-modal';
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
    refresh,
    upsertAlocacao,
    clearCells,
    toggleBloqueio,
    pasteClipboard,
    moveCell,
  } = useClassroomMap();

  const { showToast } = useToast();
  const [selectedSalaId, setSelectedSalaId] = useState<string>('');
  const [filtros, setFiltros] = useState<MapaFiltros>(INITIAL_FILTROS);
  const [viewMode, setViewMode] = useState<MapViewMode>('classico');
  const [clipboard, setClipboard] = useState<ClipboardPayload | null>(null);
  const [editorState, setEditorState] = useState<{
    open: boolean;
    turno: Turno | null;
    linha: number;
    alocacao: Alocacao | null;
  }>({ open: false, turno: null, linha: 1, alocacao: null });

  useEffect(() => {
    if (salas.length > 0 && !salas.some((s) => s.id === selectedSalaId)) {
      setSelectedSalaId(salas[0].id);
    }
  }, [salas, selectedSalaId]);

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
    <div className="space-y-4">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Cabeçalho Operacional: Seletor de Salas + Ações */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {salas.map((sala) => {
            const active = activeSala?.id === sala.id;
            return (
              <button
                key={sala.id}
                type="button"
                onClick={() => setSelectedSalaId(sala.id)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-microlins-blue text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {sala.nome}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-semibold"
            role="group"
            aria-label="Modo de visualização"
          >
            <button
              type="button"
              onClick={() => setViewMode('classico')}
              className={`rounded-md px-2.5 py-1 transition-colors ${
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
              className={`rounded-md px-2.5 py-1 transition-colors ${
                viewMode === 'detalhado'
                  ? 'bg-white text-microlins-blue shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Detalhado
            </button>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              realtimeStatus === 'connected'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-slate-200 bg-slate-50 text-slate-500'
            }`}
          >
            <Radio className="h-3 w-3" />
            {realtimeStatus === 'connected' ? 'Tempo real ativo' : 'Sincronização manual'}
          </span>

          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </button>

          {activeSala && salaTurnos.length > 0 && (
            <button
              type="button"
              onClick={() => exportSalaToExcel(activeSala, salaTurnos, salaAlocacoes, config)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Exportar Excel
            </button>
          )}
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
          {/* Faixa Azul Fiel ao Mapa Original + KPIs Compactos */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <button
              type="button"
              onClick={() =>
                setFiltros((prev) => ({
                  ...prev,
                  modalidade: normalizeText(prev.modalidade) === 'reposicao' ? '' : 'Reposição',
                }))
              }
              title="Clique para filtrar somente reposições agendadas"
              className={`rounded-xl px-3.5 py-2 text-center shadow-sm transition-all ${
                normalizeText(filtros.modalidade) === 'reposicao'
                  ? 'bg-[#2554A3] text-white ring-2 ring-blue-300'
                  : 'bg-[#3B6DC4] text-white hover:bg-[#315EAD]'
              }`}
            >
              <div className="flex items-center justify-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-100">
                <CalendarClock className="h-3.5 w-3.5" />
                <span>REPOSIÇÕES AGENDADAS</span>
              </div>
              <div className="mt-0.5 text-lg font-extrabold leading-tight">
                {resumoSala.reposicoesAgendadas}
                <span className="ml-1.5 text-[11px] font-medium text-blue-100/90">
                  ({resumoGlobal.reposicoesAgendadas} unidade)
                </span>
              </div>
            </button>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm">
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
                <span>Ocupação ({activeSala?.nome})</span>
                <Users className="h-3.5 w-3.5 text-microlins-blue" />
              </div>
              <div className="mt-0.5 text-lg font-bold text-slate-900">
                {resumoSala.totalAlocacoes}
                <span className="ml-1 text-xs font-normal text-slate-400">
                  / {resumoSala.capacidadeUtilTotal}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm">
              <div className="text-[11px] font-medium text-slate-500">Vagas Livres (Sala)</div>
              <div className="mt-0.5 text-lg font-bold text-emerald-700">
                {resumoSala.vagasLivresTotal}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setFiltros((prev) => ({
                  ...prev,
                  apenasReposicoesVencidas: !prev.apenasReposicoesVencidas,
                }))
              }
              className={`rounded-xl border px-3.5 py-2 text-left shadow-sm transition-colors ${
                filtros.apenasReposicoesVencidas
                  ? 'border-red-500 bg-red-50 ring-2 ring-red-200'
                  : resumoSala.reposicoesVencidas > 0
                    ? 'border-red-200 bg-red-50/40 hover:bg-red-50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-medium text-red-700">
                <span>Reposições Vencidas</span>
                <AlertTriangle className="h-3.5 w-3.5" />
              </div>
              <div className="mt-0.5 text-lg font-bold text-red-700">
                {resumoSala.reposicoesVencidas}
              </div>
            </button>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm">
              <div className="text-[11px] font-medium text-slate-500">Alunos Novos Ativos</div>
              <div className="mt-0.5 text-lg font-bold text-slate-900">
                {resumoSala.alunosNovosAtivos}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm">
              <div className="text-[11px] font-medium text-slate-500">Alunos Únicos (Unidade)</div>
              <div className="mt-0.5 text-lg font-bold text-microlins-blue">
                {resumoGlobal.alunosUnicos}
              </div>
            </div>
          </div>

          {/* Barra de Busca e Filtros */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={filtros.busca}
                onChange={(e) => setFiltros((p) => ({ ...p, busca: e.target.value }))}
                placeholder="Buscar aluno, observação ou tag..."
                className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-sm text-slate-900 focus:border-microlins-blue focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Filter className="h-4 w-4 text-slate-400 hidden sm:block" />

              <select
                value={filtros.diaSemana}
                onChange={(e) => setFiltros((p) => ({ ...p, diaSemana: e.target.value }))}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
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
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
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
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
              >
                <option value="">Todos atributos</option>
                {atributosOptions.map((a) => (
                  <option key={a.nome} value={a.nome}>
                    {a.nome}
                  </option>
                ))}
              </select>

              {educadoresList.length > 0 && (
                <select
                  value={filtros.educador}
                  onChange={(e) => setFiltros((p) => ({ ...p, educador: e.target.value }))}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                >
                  <option value="">Todos educadores</option>
                  {educadoresList.map((ed) => (
                    <option key={ed} value={ed}>
                      {ed}
                    </option>
                  ))}
                </select>
              )}

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={filtros.apenasVagasLivres}
                  onChange={(e) =>
                    setFiltros((p) => ({ ...p, apenasVagasLivres: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-microlins-blue"
                />
                Só com vagas
              </label>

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
          </div>

          {/* Grade Principal */}
          <ClassroomGrid
            turnos={salaTurnos}
            alocacoes={salaAlocacoes}
            atributosConfig={atributosConfig}
            config={config}
            filtros={filtros}
            viewMode={viewMode}
            salaTipo={activeSala?.tipo}
            clipboard={clipboard}
            onCopy={handleCopy}
            onPaste={handlePaste}
            onOpenEditor={(turno, linha, alocacao) =>
              setEditorState({ open: true, turno, linha, alocacao })
            }
            onClearCells={handleClearCells}
            onToggleBloqueio={handleToggleBloqueio}
            onMoveCell={handleMoveCell}
            onMarkReposicaoCompareceu={handleMarkReposicaoCompareceu}
            onQuickReposicao={handleQuickReposicao}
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
        onClose={() => setEditorState((prev) => ({ ...prev, open: false }))}
        onSave={handleSaveAlocacao}
        onClear={async () => {
          if (editorState.turno) {
            await handleClearCells([
              { turnoId: editorState.turno.id, linha: editorState.linha },
            ]);
          }
        }}
      />
    </div>
  );
}
