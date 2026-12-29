'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  MessageSquare,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useDashboardPedagogico } from '@/lib/hooks/useDashboardPedagogico';
import {
  formatMesAnoLabel,
  getMesAnoAtual,
  shiftMesAno,
} from '@/lib/domain/faltas-rules';
import { buildWhatsAppUrl } from '@/lib/domain/dashboard-pedagogico-rules';
import { formatarDataCurta, getEducadorBadgeStyle, normalizeText } from '@/lib/domain/mapa-rules';
import type {
  EncaminhamentoSetor,
  FaltaRegistro,
  ItemFilaPedagogica,
  PrioridadeAcaoPedagogica,
} from '@/types/sala';
import { AgendarReposicaoModal } from '@/components/faltas/agendar-reposicao-modal';
import { SetupBanner } from '@/components/ui/setup-banner';
import { useToast } from '@/components/ui/toast';

type AbaDashboard = 'fila' | 'educadores' | 'cohort';
type FiltroPrioridade = 'todos' | PrioridadeAcaoPedagogica;

const PRIORIDADE_BADGE: Record<
  PrioridadeAcaoPedagogica,
  { label: string; cls: string }
> = {
  no_show: { label: 'No-Show / Vencida', cls: 'bg-red-100 text-red-800 border-red-200' },
  financeiro: { label: 'Financeiro (Prevenção)', cls: 'bg-amber-100 text-amber-900 border-amber-200' },
  coordenacao: { label: 'Coordenação (2+ / 14d)', cls: 'bg-orange-100 text-orange-800 border-orange-200' },
  educador: { label: '1ª Falta (Educador)', cls: 'bg-blue-100 text-blue-800 border-blue-200' },
};

export default function DashboardPedagogicoPage() {
  const mesAtual = getMesAnoAtual();
  const [mesAno, setMesAno] = useState<string>(mesAtual);
  const [aba, setAba] = useState<AbaDashboard>('fila');
  const [filtroPrioridade, setFiltroPrioridade] = useState<FiltroPrioridade>('todos');
  const [filtroEducador, setFiltroEducador] = useState<string>('');
  const [apenasOnline, setApenasOnline] = useState<boolean>(false);
  const [busca, setBusca] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [agendarItem, setAgendarItem] = useState<ItemFilaPedagogica | null>(null);

  const { showToast } = useToast();
  const {
    loading,
    schemaReady,
    schemaMessage,
    tratativaReady,
    realtimeStatus,
    error,
    salas,
    turnos,
    alocacoes,
    resumo,
    educadoresList,
    refresh,
    registrarContato,
    atualizarEncaminhamento,
    agendarReposicaoParaFalta,
    registrarComparecimento,
  } = useDashboardPedagogico(mesAno);

  const filaFiltrada = useMemo(() => {
    const q = normalizeText(busca);
    const eduNorm = normalizeText(filtroEducador);
    return resumo.fila.filter((item) => {
      if (filtroPrioridade !== 'todos' && item.prioridade !== filtroPrioridade) return false;
      if (eduNorm && normalizeText(item.falta.educador || '') !== eduNorm) return false;
      if (apenasOnline && !item.sugerirOnline) return false;
      if (q) {
        const alvo = normalizeText(
          `${item.falta.nome_aluno} ${item.falta.motivo || ''} ${item.falta.educador || ''}`
        );
        if (!alvo.includes(q)) return false;
      }
      return true;
    });
  }, [resumo.fila, filtroPrioridade, filtroEducador, apenasOnline, busca]);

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

  const handleEncaminhar = async (falta: FaltaRegistro, setor: EncaminhamentoSetor) => {
    setBusyId(falta.id);
    try {
      await atualizarEncaminhamento(falta, setor);
      showToast(
        setor === 'resolvido'
          ? 'Caso marcado como resolvido.'
          : `Encaminhado para ${setor}.`,
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao encaminhar caso.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCompareceu = async (falta: FaltaRegistro, compareceu: boolean) => {
    setBusyId(falta.id);
    try {
      await registrarComparecimento(falta, compareceu);
      showToast(
        compareceu
          ? 'Presença na reposição confirmada.'
          : 'Marcado como no-show na reposição.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar reposição.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleRegistrarContato = async (falta: FaltaRegistro) => {
    try {
      await registrarContato(falta);
      showToast(`Contato registrado para ${falta.nome_aluno}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao registrar contato.', 'error');
    }
  };

  const handleCopyRepasse = async (nome: string, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiedId(nome);
      setTimeout(() => setCopiedId(null), 2000);
      showToast(`Repasse comercial de ${nome} copiado.`, 'success');
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-microlins-blue" />
        <span>Carregando Central Pedagógica...</span>
      </div>
    );
  }

  if (!schemaReady) {
    return <SetupBanner message={schemaMessage} onRetry={refresh} />;
  }

  const vagasOnline = resumo.vagasPorSala
    .filter((v) => v.tipo === 'online')
    .reduce((acc, v) => acc + v.vagasLivres, 0);

  return (
    <div className="space-y-2.5">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Barra superior compacta */}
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
          <Link
            href="/faltas/"
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Lista Completa (/faltas)
          </Link>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Atualizar
          </button>
        </div>
      </div>

      {/* Sprint da Última Semana (aparece apenas nos últimos 7 dias do mês atual) */}
      {resumo.sprintUltimaSemana.ativo && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>Sprint de Fechamento (PEF Presença ≥ 90%):</strong> faltam{' '}
              <strong>{resumo.sprintUltimaSemana.diasRestantes}</strong> dia(s) para virar o mês.{' '}
              {resumo.fila.length} caso(s) na fila com {vagasOnline} vaga(s) livres em Aula Online.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setAba('fila');
              setApenasOnline((prev) => !prev);
            }}
            className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
              apenasOnline
                ? 'border-amber-700 bg-amber-700 text-white'
                : 'border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
            }`}
          >
            {apenasOnline ? 'Mostrando sugeridos Online' : 'Filtrar sugeridos Online'}
          </button>
        </div>
      )}

      {/* 4 cards clicáveis em linha única */}
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={() => {
            setAba('fila');
            setFiltroPrioridade((prev) => (prev === 'no_show' ? 'todos' : 'no_show'));
          }}
          className={`rounded-xl border p-3 text-left transition-colors ${
            filtroPrioridade === 'no_show'
              ? 'border-red-400 bg-red-50 ring-2 ring-red-200'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            No-Show / Vencidas
          </div>
          <div className="mt-0.5 text-xl font-bold text-red-700">
            {resumo.contagemPorPrioridade.no_show}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setAba('fila');
            setFiltroPrioridade((prev) => (prev === 'coordenacao' ? 'todos' : 'coordenacao'));
          }}
          className={`rounded-xl border p-3 text-left transition-colors ${
            filtroPrioridade === 'coordenacao'
              ? 'border-orange-400 bg-orange-50 ring-2 ring-orange-200'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Coordenação (2+ / 14d)
          </div>
          <div className="mt-0.5 text-xl font-bold text-orange-700">
            {resumo.contagemPorPrioridade.coordenacao}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setAba('fila');
            setFiltroPrioridade((prev) => (prev === 'educador' ? 'todos' : 'educador'));
          }}
          className={`rounded-xl border p-3 text-left transition-colors ${
            filtroPrioridade === 'educador'
              ? 'border-blue-400 bg-blue-50 ring-2 ring-blue-200'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          }`}
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            1ª Falta (Educador)
          </div>
          <div className="mt-0.5 text-xl font-bold text-microlins-blue">
            {resumo.contagemPorPrioridade.educador}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setAba('educadores')}
          className="rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:bg-slate-50"
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Recuperação de Reposições
          </div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-xl font-bold text-emerald-700">
              {resumo.taxaRecuperacaoGeralPct !== null ? `${resumo.taxaRecuperacaoGeralPct}%` : '—'}
            </span>
            <span className="text-[11px] text-slate-500">
              {resumo.reposicoesConcluidas} ok · {resumo.reposicoesNoShowTotal} faltas
            </span>
          </div>
        </button>
      </div>

      {/* Navegação em 3 abas */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAba('fila')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
              aba === 'fila'
                ? 'bg-microlins-blue text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Fila de Ação ({resumo.fila.length})
          </button>
          <button
            type="button"
            onClick={() => setAba('educadores')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
              aba === 'educadores'
                ? 'bg-microlins-blue text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Educadores & Salas
          </button>
          <button
            type="button"
            onClick={() => setAba('cohort')}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
              aba === 'cohort'
                ? 'bg-microlins-blue text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Cohort 90d & Renovação ({resumo.cohort90d.length + resumo.renovacoesProximas.length})
          </button>
        </div>

        {!tratativaReady && (
          <span className="text-[11px] text-amber-700">
            Migration de tratativa opcional pendente no Supabase (leitura e WhatsApp ativos).
          </span>
        )}
      </div>

      {/* ABA 1: FILA DE AÇÃO */}
      {aba === 'fila' && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar aluno, educador ou motivo..."
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-microlins-blue focus:bg-white focus:outline-none sm:text-sm"
              />
            </div>

            <select
              value={filtroPrioridade}
              onChange={(e) => setFiltroPrioridade(e.target.value as FiltroPrioridade)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 sm:text-sm"
            >
              <option value="todos">Todas as prioridades</option>
              <option value="no_show">No-Show / Vencidas</option>
              <option value="financeiro">Financeiro (Prevenção)</option>
              <option value="coordenacao">Coordenação (2+ / 14d)</option>
              <option value="educador">1ª Falta (Educador)</option>
            </select>

            <select
              value={filtroEducador}
              onChange={(e) => setFiltroEducador(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 sm:text-sm"
            >
              <option value="">Todos os educadores</option>
              {educadoresList.map((ed) => (
                <option key={ed} value={ed}>
                  {ed}
                </option>
              ))}
            </select>

            {(filtroPrioridade !== 'todos' || filtroEducador || apenasOnline || busca) && (
              <button
                type="button"
                onClick={() => {
                  setFiltroPrioridade('todos');
                  setFiltroEducador('');
                  setApenasOnline(false);
                  setBusca('');
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                Limpar
              </button>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            {filaFiltrada.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Nenhum caso pendente na fila para os filtros atuais.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filaFiltrada.map((item) => {
                  const badgePrio = PRIORIDADE_BADGE[item.prioridade];
                  const eduStyle = item.falta.educador
                    ? getEducadorBadgeStyle(item.falta.educador)
                    : null;
                  const disabled = busyId === item.falta.id;

                  return (
                    <div
                      key={item.falta.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/70"
                    >
                      <div className="min-w-[240px] flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-slate-900">
                            {item.falta.nome_aluno}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${badgePrio.cls}`}
                          >
                            {badgePrio.label}
                          </span>
                          {item.sugerirOnline && (
                            <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                              {item.cidadesExternas.join(', ')} · Sugerir Online
                            </span>
                          )}
                          {item.emCohort90d && (
                            <span className="rounded border border-purple-200 bg-purple-50 px-2 py-0.5 text-[11px] font-semibold text-purple-800">
                              Cohort 90d
                            </span>
                          )}
                          {eduStyle && item.falta.educador && (
                            <span
                              style={{ backgroundColor: eduStyle.bg, color: eduStyle.text }}
                              className="rounded px-2 py-0.5 text-[11px] font-semibold"
                            >
                              {item.falta.educador}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-600">
                          <span>Falta: {formatarDataCurta(item.falta.data_falta)}</span>
                          <span>· {item.motivoPrioridade}</span>
                          {item.falta.motivo && <span>· Motivo: {item.falta.motivo}</span>}
                          {item.falta.tentativas_contato ? (
                            <span className="text-emerald-700">
                              · {item.falta.tentativas_contato} contato(s)
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(() => {
                          const whatsUrl = buildWhatsAppUrl(item.telefone);
                          if (!whatsUrl) {
                            return (
                              <span
                                title="Telefone não cadastrado nas Fichas"
                                className="inline-flex cursor-not-allowed items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-400"
                              >
                                <MessageSquare className="h-3.5 w-3.5" />
                                Sem fone
                              </span>
                            );
                          }
                          return (
                            <a
                              href={whatsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                if (tratativaReady) handleRegistrarContato(item.falta);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                              WhatsApp
                            </a>
                          );
                        })()}

                        <button
                          type="button"
                          onClick={() => setAgendarItem(item)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-microlins-blue hover:bg-blue-100"
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                          {item.falta.reposicao_data ? 'Remarcar' : 'Agendar'}
                        </button>

                        {item.falta.reposicao_data && (
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => handleCompareceu(item.falta, true)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Veio
                          </button>
                        )}

                        {tratativaReady && (
                          <select
                            aria-label={`Encaminhar ${item.falta.nome_aluno}`}
                            disabled={disabled}
                            value={item.falta.encaminhamento || ''}
                            onChange={(e) => {
                              const val = e.target.value as EncaminhamentoSetor;
                              if (val) handleEncaminhar(item.falta, val);
                            }}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-700"
                          >
                            <option value="">Encaminhar...</option>
                            <option value="coordenacao">Coordenação</option>
                            <option value="financeiro">Financeiro</option>
                            <option value="comercial">Comercial</option>
                            <option value="resolvido">Resolver</option>
                          </select>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 2: EDUCADORES & SALAS */}
      {aba === 'educadores' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              Desempenho de Faltas e Reposições por Educador
            </div>
            {resumo.porEducador.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Sem faltas registradas neste mês.
              </div>
            ) : (
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Educador</th>
                    <th className="px-3 py-2.5 text-right">Faltas</th>
                    <th className="px-3 py-2.5 text-right">Agendadas</th>
                    <th className="px-3 py-2.5 text-right">Recuperadas</th>
                    <th className="px-3 py-2.5 text-right">No-Show</th>
                    <th className="px-4 py-2.5 text-right">Taxa Recup.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {resumo.porEducador.map((ed) => (
                    <tr key={ed.educador} className="hover:bg-slate-50/60">
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{ed.educador}</td>
                      <td className="px-3 py-2.5 text-right text-slate-700">{ed.totalFaltas}</td>
                      <td className="px-3 py-2.5 text-right text-slate-700">
                        {ed.reposicoesAgendadas}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-emerald-700">
                        {ed.reposicoesRecuperadas}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-red-700">
                        {ed.reposicoesNoShow}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                        {ed.taxaRecuperacaoPct !== null ? `${ed.taxaRecuperacaoPct}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              Vagas Livres por Sala (Mapa)
            </div>
            <div className="divide-y divide-slate-100">
              {resumo.vagasPorSala.map((s) => (
                <div key={s.salaId} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">{s.salaNome}</div>
                    <div className="text-xs text-slate-500">
                      {s.tipo === 'online' ? 'Reposição remota / outra cidade' : 'Presencial'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-base font-bold text-microlins-blue">{s.vagasLivres}</div>
                    <div className="text-[11px] text-slate-500">de {s.capacidadeTotal}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ABA 3: COHORT 90D & RENOVAÇÃO */}
      {aba === 'cohort' && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                <Users className="h-3.5 w-3.5 text-purple-700" />
                Cohort 90 Dias com Falta ({resumo.cohort90d.length})
              </span>
              <span className="text-[11px] text-slate-500">Meta PEF 4.1.4 ≥ 80%</span>
            </div>
            {resumo.cohort90d.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Nenhum aluno nos primeiros 90 dias com falta registrada neste mês.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {resumo.cohort90d.map((c) => (
                  <div key={c.nome_aluno} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{c.nome_aluno}</div>
                      <div className="text-xs text-slate-500">
                        {c.diasDesdeInicio !== null
                          ? `${c.diasDesdeInicio} dias de curso`
                          : 'Marcado como Aluno Novo'}
                        {c.educador ? ` · ${c.educador}` : ''}
                      </div>
                    </div>
                    <span className="rounded bg-purple-50 px-2 py-0.5 text-xs font-bold text-purple-800">
                      {c.faltasNoMes} falta(s)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Concluintes Próximos — Renovação ({resumo.renovacoesProximas.length})
              </span>
              <span className="text-[11px] text-slate-500">Janela ≤ 45 dias · PEF 4.2.1</span>
            </div>
            {resumo.renovacoesProximas.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500">
                Nenhum concluinte previsto para os próximos 45 dias nas Fichas.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {resumo.renovacoesProximas.map((r) => (
                  <div key={r.nome_aluno} className="flex items-center justify-between gap-2 px-4 py-2.5">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{r.nome_aluno}</div>
                      <div className="text-xs text-slate-500">
                        Término: {formatarDataCurta(r.data_termino_curso)} (
                        {r.diasParaTermino >= 0
                          ? `em ${r.diasParaTermino} dia(s)`
                          : `há ${Math.abs(r.diasParaTermino)} dia(s)`}
                        )
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyRepasse(r.nome_aluno, r.textoRepasseComercial)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedId === r.nome_aluno ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === r.nome_aluno ? 'Copiado' : 'Repasse Comercial'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <AgendarReposicaoModal
        open={Boolean(agendarItem)}
        falta={agendarItem?.falta || null}
        salas={salas}
        turnos={turnos}
        alocacoes={alocacoes}
        preferOnline={Boolean(agendarItem?.sugerirOnline || resumo.sprintUltimaSemana.ativo)}
        motivoSugestaoOnline={
          agendarItem?.sugerirOnline
            ? `Aluno vinculado a ${agendarItem.cidadesExternas.join(', ')} — aba Aula Online pré-selecionada.`
            : resumo.sprintUltimaSemana.ativo
              ? 'Última semana do mês — aba Aula Online pré-selecionada para recuperar presença rápido.'
              : undefined
        }
        onClose={() => setAgendarItem(null)}
        onConfirm={handleConfirmAgendamento}
      />
    </div>
  );
}
