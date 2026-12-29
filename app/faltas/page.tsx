'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useFaltas } from '@/lib/hooks/useFaltas';
import {
  calcularResumoFaltas,
  filtrarFaltas,
  formatMesAnoLabel,
  getMesAnoAtual,
  getSeveridadeFalta,
  INITIAL_FALTAS_FILTROS,
  shiftMesAno,
} from '@/lib/domain/faltas-rules';
import {
  formatarDataCurta,
  getEducadorBadgeStyle,
  normalizeText,
} from '@/lib/domain/mapa-rules';
import {
  buildWhatsAppUrl,
  detectarCidadesExternas,
} from '@/lib/domain/dashboard-pedagogico-rules';
import { exportFaltasToExcel } from '@/lib/excel/faltas-exporter';
import type { FaltaRegistro, FaltasFiltros, SaveFaltaInput } from '@/types/sala';
import { FaltaFormModal } from '@/components/faltas/falta-form-modal';
import { AgendarReposicaoModal } from '@/components/faltas/agendar-reposicao-modal';
import { SetupBanner } from '@/components/ui/setup-banner';
import { useToast } from '@/components/ui/toast';

export default function FaltasPage() {
  const mesAtual = getMesAnoAtual();
  const [mesAno, setMesAno] = useState<string>(mesAtual);
  const [filtros, setFiltros] = useState<FaltasFiltros>(INITIAL_FALTAS_FILTROS);
  const [formState, setFormState] = useState<{ open: boolean; falta: FaltaRegistro | null }>({
    open: false,
    falta: null,
  });
  const [agendarTarget, setAgendarTarget] = useState<FaltaRegistro | null>(null);
  const [desvincularTarget, setDesvincularTarget] = useState<FaltaRegistro | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FaltaRegistro | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const { showToast } = useToast();
  const {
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
    refresh,
    addFalta,
    updateFalta,
    deleteFalta,
    agendarReposicaoParaFalta,
    registrarComparecimento,
    desvincularReposicao,
  } = useFaltas(mesAno);

  const resumo = useMemo(
    () =>
      calcularResumoFaltas(
        faltas,
        config.alerta_faltas_atencao,
        config.alerta_faltas_critico
      ),
    [faltas, config.alerta_faltas_atencao, config.alerta_faltas_critico]
  );

  const faltasFiltradas = useMemo(
    () =>
      filtrarFaltas(
        faltas,
        filtros,
        resumo.contagemPorAluno,
        config.alerta_faltas_atencao
      ),
    [faltas, filtros, resumo.contagemPorAluno, config.alerta_faltas_atencao]
  );

  const salaById = useMemo(() => new Map(salas.map((s) => [s.id, s])), [salas]);
  const turnoById = useMemo(() => new Map(turnos.map((t) => [t.id, t])), [turnos]);
  const alocById = useMemo(() => new Map(alocacoes.map((a) => [a.id, a])), [alocacoes]);

  const educadoresResumo = useMemo(() => {
    const map = new Map<string, number>();
    for (const ed of educadoresList) {
      map.set(ed, resumo.porEducador[ed] || 0);
    }
    for (const [ed, count] of Object.entries(resumo.porEducador)) {
      if (!map.has(ed)) map.set(ed, count);
    }
    return Array.from(map.entries());
  }, [educadoresList, resumo.porEducador]);

  const hasAnyFilter =
    Boolean(filtros.busca.trim()) ||
    Boolean(filtros.educador) ||
    filtros.historico !== 'todos' ||
    filtros.reposicao !== 'todos' ||
    filtros.apenasReincidentes;

  const handleSaveForm = async (input: SaveFaltaInput, agendarDepois = false) => {
    try {
      if (formState.falta) {
        await updateFalta(formState.falta.id, input);
        showToast('Registro de falta atualizado.', 'success');
      } else {
        const created = await addFalta(input);
        if (created.mes_ano !== mesAno) {
          setMesAno(created.mes_ano);
        }
        showToast(`Falta registrada para ${created.nome_aluno}.`, 'success');
        if (agendarDepois) {
          setAgendarTarget(created);
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar falta.', 'error');
      throw err;
    }
  };

  const handleToggleHistorico = async (falta: FaltaRegistro) => {
    setBusyId(falta.id);
    try {
      await updateFalta(falta.id, { historico_lancado: !falta.historico_lancado });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar histórico.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompareceuChange = async (
    falta: FaltaRegistro,
    compareceu: boolean | null
  ) => {
    setBusyId(falta.id);
    try {
      await registrarComparecimento(falta, compareceu);
      showToast(
        compareceu === true
          ? 'Presença na reposição confirmada.'
          : compareceu === false
            ? 'Marcado que o aluno faltou na reposição.'
            : 'Status da reposição voltou para pendente.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar comparecimento.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmAgendamento = async (
    falta: FaltaRegistro,
    turnoId: string,
    dataReposicao: string
  ) => {
    try {
      await agendarReposicaoParaFalta(falta, { turnoId, dataReposicao });
      showToast(`Reposição de ${falta.nome_aluno} agendada no Mapa de Aula.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao agendar reposição.', 'error');
      throw err;
    }
  };

  const handleConfirmDesvincular = async (falta: FaltaRegistro, removerDoMapa: boolean) => {
    setBusyId(falta.id);
    try {
      await desvincularReposicao(falta, removerDoMapa);
      setDesvincularTarget(null);
      showToast('Vínculo de reposição removido.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao desvincular reposição.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async (falta: FaltaRegistro) => {
    setBusyId(falta.id);
    try {
      await deleteFalta(falta.id);
      setDeleteTarget(null);
      showToast('Registro de falta excluído.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao excluir falta.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-microlins-blue" />
        <span>Carregando Controle de Faltas...</span>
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

      {/* Cabeçalho Operacional: Mês de Referência + Ações */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            <button
              type="button"
              onClick={() => setMesAno((prev) => shiftMesAno(prev, -1))}
              aria-label="Mês anterior"
              className="rounded-md p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[140px] px-2.5 text-center text-xs font-bold text-slate-900 sm:text-sm">
              {formatMesAnoLabel(mesAno)}
            </span>
            <button
              type="button"
              onClick={() => setMesAno((prev) => shiftMesAno(prev, 1))}
              aria-label="Próximo mês"
              className="rounded-md p-1.5 text-slate-600 hover:bg-white hover:text-slate-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {mesAno !== mesAtual && (
            <button
              type="button"
              onClick={() => setMesAno(mesAtual)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Mês atual
            </button>
          )}

          <span
            title={
              realtimeStatus === 'connected'
                ? 'Sincronização em tempo real ativa'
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
            onClick={() => setFormState({ open: true, falta: null })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-microlins-blue px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-microlins-blue-dark sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            Registrar Falta
          </button>

          <button
            type="button"
            onClick={refresh}
            title="Recarregar dados"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </button>

          {faltas.length > 0 && (
            <button
              type="button"
              onClick={() =>
                exportFaltasToExcel(mesAno, faltas, config, salas, turnos, alocacoes)
              }
              title="Exportar faltas do mês para Excel"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              Excel
            </button>
          )}
        </div>
      </div>

      {/* Resumo por Educador + Alertas do Mês */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Total: <strong className="text-slate-900">{resumo.totalFaltas}</strong>
          </span>
          <span className="text-slate-300">·</span>
          <span className="text-xs text-slate-600">
            Histórico pendente:{' '}
            <strong
              className={
                resumo.historicoPendente > 0 ? 'text-amber-700' : 'text-emerald-700'
              }
            >
              {resumo.historicoPendente}
            </strong>
          </span>
          <span className="text-slate-300">·</span>
          <span className="text-xs text-slate-600">
            Reposições pendentes:{' '}
            <strong className="text-microlins-blue">{resumo.reposicoesPendentes}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {educadoresResumo.map(([edu, count]) => {
            const active = normalizeText(filtros.educador) === normalizeText(edu);
            const badge = getEducadorBadgeStyle(edu);
            return (
              <button
                key={edu}
                type="button"
                onClick={() =>
                  setFiltros((prev) => ({
                    ...prev,
                    educador: active ? '' : edu,
                  }))
                }
                style={{ backgroundColor: badge.bg, color: badge.text }}
                className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition-all ${
                  active ? 'ring-2 ring-slate-900/50' : 'opacity-90 hover:opacity-100'
                }`}
              >
                {edu}: {count}
              </button>
            );
          })}
        </div>
      </div>

      {resumo.alunosEmAlerta.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            Reincidentes no mês:
          </span>
          {resumo.alunosEmAlerta.map((alerta) => {
            const active = normalizeText(filtros.busca) === normalizeText(alerta.nome);
            return (
              <button
                key={alerta.nome}
                type="button"
                onClick={() =>
                  setFiltros((prev) => ({
                    ...prev,
                    busca: active ? '' : alerta.nome,
                  }))
                }
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                  alerta.severidade === 'critico'
                    ? active
                      ? 'border-red-800 bg-red-700 text-white'
                      : 'border-red-300 bg-red-100 text-red-800 hover:bg-red-200'
                    : active
                      ? 'border-amber-700 bg-amber-600 text-white'
                      : 'border-amber-300 bg-amber-100 text-amber-900 hover:bg-amber-200'
                }`}
              >
                {alerta.nome} ({alerta.quantidade}x)
              </button>
            );
          })}
        </div>
      )}

      {/* Busca e Filtros Rápidos */}
      <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={filtros.busca}
              onChange={(e) => setFiltros((p) => ({ ...p, busca: e.target.value }))}
              placeholder="Buscar aluno, motivo ou educador..."
              className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-microlins-blue focus:outline-none sm:text-sm"
            />
          </div>

          {hasAnyFilter && (
            <button
              type="button"
              onClick={() => setFiltros(INITIAL_FALTAS_FILTROS)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
            >
              <X className="h-3.5 w-3.5" />
              Limpar
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
          <button
            type="button"
            onClick={() => setFiltros(INITIAL_FALTAS_FILTROS)}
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
                historico: p.historico === 'pendentes' ? 'todos' : 'pendentes',
              }))
            }
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
              filtros.historico === 'pendentes'
                ? 'border-amber-600 bg-amber-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Histórico pendente
          </button>

          <button
            type="button"
            onClick={() =>
              setFiltros((p) => ({
                ...p,
                reposicao: p.reposicao === 'sem_reposicao' ? 'todos' : 'sem_reposicao',
              }))
            }
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
              filtros.reposicao === 'sem_reposicao'
                ? 'border-microlins-blue bg-microlins-blue text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Sem reposição
          </button>

          <button
            type="button"
            onClick={() =>
              setFiltros((p) => ({
                ...p,
                reposicao: p.reposicao === 'pendentes' ? 'todos' : 'pendentes',
              }))
            }
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
              filtros.reposicao === 'pendentes'
                ? 'border-[#990000] bg-[#990000] text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Reposição pendente
          </button>

          <button
            type="button"
            onClick={() =>
              setFiltros((p) => ({ ...p, apenasReincidentes: !p.apenasReincidentes }))
            }
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
              filtros.apenasReincidentes
                ? 'border-red-600 bg-red-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Reincidentes ({config.alerta_faltas_atencao}+)
          </button>
        </div>
      </div>

      {/* Tabela Principal de Controle de Faltas */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                <th className="px-3.5 py-2.5">Aluno</th>
                <th className="px-3 py-2.5">Data</th>
                <th className="px-3 py-2.5">Educador</th>
                <th className="px-3 py-2.5">Motivo</th>
                <th className="px-3 py-2.5">Reposição no Mapa</th>
                <th className="px-3 py-2.5 text-center">Compareceu?</th>
                <th className="px-3 py-2.5 text-center">Histórico</th>
                <th className="px-3 py-2.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {faltasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-sm text-slate-500">
                    {faltas.length === 0
                      ? `Nenhuma falta registrada em ${formatMesAnoLabel(mesAno)}.`
                      : 'Nenhum registro encontrado com os filtros aplicados.'}
                  </td>
                </tr>
              ) : (
                faltasFiltradas.map((falta) => {
                  const count =
                    resumo.contagemPorAluno[normalizeText(falta.nome_aluno)] || 1;
                  const sev = getSeveridadeFalta(
                    count,
                    config.alerta_faltas_atencao,
                    config.alerta_faltas_critico
                  );
                  const eduStyle = getEducadorBadgeStyle(falta.educador);
                  const linkedAloc = falta.reposicao_alocacao_id
                    ? alocById.get(falta.reposicao_alocacao_id)
                    : null;
                  const linkedTurno = linkedAloc ? turnoById.get(linkedAloc.turno_id) : null;
                  const linkedSala = linkedTurno ? salaById.get(linkedTurno.sala_id) : null;
                  const temReposicao = Boolean(
                    falta.reposicao_data || falta.reposicao_alocacao_id
                  );

                  const rowBg =
                    sev === 'critico'
                      ? 'bg-red-50/70 hover:bg-red-50'
                      : sev === 'atencao'
                        ? 'bg-amber-50/70 hover:bg-amber-50'
                        : 'hover:bg-slate-50';

                  return (
                    <tr key={falta.id} className={`transition-colors ${rowBg}`}>
                      <td className="px-3.5 py-2.5 font-medium text-slate-900">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{falta.nome_aluno}</span>
                          {sev !== 'normal' && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                sev === 'critico'
                                  ? 'bg-red-200 text-red-900'
                                  : 'bg-amber-200 text-amber-900'
                              }`}
                            >
                              {count}x
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-3 py-2.5 text-xs font-medium text-slate-700">
                        {formatarDataCurta(falta.data_falta)}
                      </td>

                      <td className="px-3 py-2.5">
                        {falta.educador ? (
                          <span
                            style={{ backgroundColor: eduStyle.bg, color: eduStyle.text }}
                            className="inline-block rounded-md px-2 py-0.5 text-[11px] font-bold"
                          >
                            {falta.educador}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="max-w-[220px] px-3 py-2.5 text-xs text-slate-600">
                        {falta.motivo || <span className="text-slate-400">—</span>}
                      </td>

                      <td className="px-3 py-2.5">
                        {temReposicao ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-microlins-blue">
                              <CalendarClock className="h-3 w-3" />
                              {falta.reposicao_data
                                ? formatarDataCurta(falta.reposicao_data)
                                : 'Agendada'}
                              {linkedTurno && (
                                <span className="font-normal text-slate-600">
                                  · {linkedSala ? `${linkedSala.nome} ` : ''}
                                  {linkedTurno.dia_semana} {linkedTurno.horario}
                                </span>
                              )}
                            </span>
                            <button
                              type="button"
                              disabled={busyId === falta.id}
                              onClick={() => {
                                if (falta.reposicao_alocacao_id) {
                                  setDesvincularTarget(falta);
                                } else {
                                  handleConfirmDesvincular(falta, false);
                                }
                              }}
                              title="Desvincular reposição"
                              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setAgendarTarget(falta)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-microlins-blue hover:bg-blue-50 hover:text-microlins-blue"
                          >
                            <CalendarClock className="h-3 w-3" />
                            Agendar
                          </button>
                        )}
                      </td>

                      <td className="px-3 py-2.5 text-center">
                        {temReposicao ? (
                          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                            <button
                              type="button"
                              disabled={busyId === falta.id}
                              onClick={() => handleCompareceuChange(falta, null)}
                              className={`rounded px-1.5 py-0.5 transition-colors ${
                                falta.reposicao_compareceu === null
                                  ? 'bg-white text-slate-900 shadow-sm'
                                  : 'text-slate-500 hover:text-slate-800'
                              }`}
                            >
                              Pendente
                            </button>
                            <button
                              type="button"
                              disabled={busyId === falta.id}
                              onClick={() => handleCompareceuChange(falta, true)}
                              className={`rounded px-1.5 py-0.5 transition-colors ${
                                falta.reposicao_compareceu === true
                                  ? 'bg-emerald-600 text-white shadow-sm'
                                  : 'text-slate-500 hover:text-emerald-700'
                              }`}
                            >
                              Sim
                            </button>
                            <button
                              type="button"
                              disabled={busyId === falta.id}
                              onClick={() => handleCompareceuChange(falta, false)}
                              className={`rounded px-1.5 py-0.5 transition-colors ${
                                falta.reposicao_compareceu === false
                                  ? 'bg-red-600 text-white shadow-sm'
                                  : 'text-slate-500 hover:text-red-700'
                              }`}
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          disabled={busyId === falta.id}
                          onClick={() => handleToggleHistorico(falta)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                            falta.historico_lancado
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {falta.historico_lancado && <Check className="h-3 w-3" />}
                          {falta.historico_lancado ? 'Sim' : 'Não'}
                        </button>
                      </td>

                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {(() => {
                            const url = buildWhatsAppUrl(
                              fichasTelefoneMap[normalizeText(falta.nome_aluno)] || null
                            );
                            if (!url) return null;
                            return (
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Abrir WhatsApp"
                                className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-50"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                              </a>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={() => setFormState({ open: true, falta })}
                            title="Editar falta"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === falta.id}
                            onClick={() => setDeleteTarget(falta)}
                            title="Excluir falta"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Cadastro / Edição */}
      <FaltaFormModal
        open={formState.open}
        falta={formState.falta}
        mesAnoPadrao={mesAno}
        studentSuggestions={studentSuggestions}
        educadoresList={educadoresList}
        contagemPorAluno={resumo.contagemPorAluno}
        onClose={() => setFormState({ open: false, falta: null })}
        onSave={handleSaveForm}
      />

      {/* Modal de Agendamento de Reposição no Mapa */}
      <AgendarReposicaoModal
        open={Boolean(agendarTarget)}
        falta={agendarTarget}
        salas={salas}
        turnos={turnos}
        alocacoes={alocacoes}
        preferOnline={
          agendarTarget
            ? detectarCidadesExternas(agendarTarget.nome_aluno, alocacoes).length > 0
            : false
        }
        motivoSugestaoOnline={
          agendarTarget &&
          detectarCidadesExternas(agendarTarget.nome_aluno, alocacoes).length > 0
            ? `Aluno de ${detectarCidadesExternas(agendarTarget.nome_aluno, alocacoes).join(', ')} — aba Aula Online pré-selecionada.`
            : undefined
        }
        onClose={() => setAgendarTarget(null)}
        onConfirm={handleConfirmAgendamento}
      />

      {/* Modal de Confirmação: Desvincular Reposição */}
      {desvincularTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDesvincularTarget(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 bg-slate-50/90 px-5 py-3.5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Desvincular Reposição</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Aluno: <strong>{desvincularTarget.nome_aluno}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDesvincularTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-5 py-4 text-sm text-slate-700">
              Deseja remover também a célula de <strong>Reposição</strong> do Mapa de Aula ou
              apenas desfazer o vínculo neste registro de falta?
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/90 px-5 py-3">
              <button
                type="button"
                disabled={busyId === desvincularTarget.id}
                onClick={() => setDesvincularTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyId === desvincularTarget.id}
                onClick={() => handleConfirmDesvincular(desvincularTarget, false)}
                className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-microlins-blue hover:bg-blue-100"
              >
                Apenas desvincular
              </button>
              <button
                type="button"
                disabled={busyId === desvincularTarget.id}
                onClick={() => handleConfirmDesvincular(desvincularTarget, true)}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                Remover do Mapa e da falta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmação: Excluir Falta */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setDeleteTarget(null);
          }}
        >
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 bg-slate-50/90 px-5 py-3.5">
              <h2 className="text-base font-bold text-slate-900">Excluir Registro de Falta</h2>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-5 py-4 text-sm text-slate-700">
              Excluir a falta de <strong>{deleteTarget.nome_aluno}</strong> em{' '}
              <strong>{formatarDataCurta(deleteTarget.data_falta)}</strong>?
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/90 px-5 py-3">
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyId === deleteTarget.id}
                onClick={() => handleConfirmDelete(deleteTarget)}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                Excluir falta
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
