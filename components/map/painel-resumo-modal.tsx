'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  MapPin,
  Users,
  X,
} from 'lucide-react';
import type { Alocacao, AtributoConfig, Sala, Turno } from '@/types/sala';
import {
  calcularResumoMapa,
  formatarDataCurta,
  getAtributoStyle,
  getHojeISO,
  isReposicaoVencida,
  normalizeText,
} from '@/lib/domain/mapa-rules';

interface PainelResumoModalProps {
  open: boolean;
  onClose: () => void;
  activeSala: Sala | null;
  salas: Sala[];
  turnos: Turno[];
  alocacoes: Alocacao[];
  atributosConfig: AtributoConfig[];
  alunoNovoDiasPadrao: number;
  onMarkReposicaoCompareceu: (alocacao: Alocacao) => Promise<void>;
  onLocateCell: (salaId: string, turnoId: string, linha: number) => void;
  onApplyQuickFilter: (patch: {
    modalidade?: string;
    atributo?: string;
    educador?: string;
  }) => void;
}

type ModalTab = 'reposicoes' | 'distribuicao';
type ScopeMode = 'sala' | 'unidade';

function getUrgencyWeight(aloc: Alocacao, hojeISO: string): number {
  if (aloc.reposicao_status === 'compareceu') return 5;
  if (aloc.reposicao_status === 'faltou') return 4;
  if (isReposicaoVencida(aloc, hojeISO)) return 1;
  if (aloc.data_reposicao === hojeISO) return 2;
  return 3;
}

export function PainelResumoModal({
  open,
  onClose,
  activeSala,
  salas,
  turnos,
  alocacoes,
  atributosConfig,
  alunoNovoDiasPadrao,
  onMarkReposicaoCompareceu,
  onLocateCell,
  onApplyQuickFilter,
}: PainelResumoModalProps) {
  const [scope, setScope] = useState<ScopeMode>('unidade');
  const [tab, setTab] = useState<ModalTab>('reposicoes');
  const [busyId, setBusyId] = useState<string | null>(null);

  const hojeISO = getHojeISO();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const salaById = useMemo(() => {
    const m = new Map<string, Sala>();
    for (const s of salas) m.set(s.id, s);
    return m;
  }, [salas]);

  const scopedTurnos = useMemo(() => {
    if (scope === 'sala' && activeSala) {
      return turnos.filter((t) => t.sala_id === activeSala.id);
    }
    return turnos;
  }, [scope, activeSala, turnos]);

  const scopedTurnoById = useMemo(() => {
    const m = new Map<string, Turno>();
    for (const t of scopedTurnos) m.set(t.id, t);
    return m;
  }, [scopedTurnos]);

  const scopedAlocacoes = useMemo(
    () => alocacoes.filter((a) => scopedTurnoById.has(a.turno_id)),
    [alocacoes, scopedTurnoById]
  );

  const resumo = useMemo(
    () => calcularResumoMapa(scopedTurnos, scopedAlocacoes, hojeISO, alunoNovoDiasPadrao),
    [scopedTurnos, scopedAlocacoes, hojeISO, alunoNovoDiasPadrao]
  );

  const reposicoesList = useMemo(() => {
    const rows = scopedAlocacoes
      .filter((a) => {
        if (a.tipo_celula !== 'aluno' || !a.nome_aluno?.trim()) return false;
        const mod = normalizeText(a.modalidade);
        return mod === 'reposicao' || mod === 'aula teste';
      })
      .map((aloc) => {
        const turno = scopedTurnoById.get(aloc.turno_id)!;
        const sala = salaById.get(turno.sala_id) || null;
        return {
          aloc,
          turno,
          sala,
          urgency: getUrgencyWeight(aloc, hojeISO),
          vencida: isReposicaoVencida(aloc, hojeISO),
        };
      });

    return rows.sort((a, b) => {
      if (a.urgency !== b.urgency) return a.urgency - b.urgency;
      const dateA = a.aloc.data_reposicao || '9999-12-31';
      const dateB = b.aloc.data_reposicao || '9999-12-31';
      if (dateA !== dateB) return dateA.localeCompare(dateB);
      return (a.aloc.nome_aluno || '').localeCompare(b.aloc.nome_aluno || '', 'pt-BR');
    });
  }, [scopedAlocacoes, scopedTurnoById, salaById, hojeISO]);

  const educadoresCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of scopedAlocacoes) {
      if (a.tipo_celula !== 'aluno' || !a.nome_aluno?.trim()) continue;
      const t = scopedTurnoById.get(a.turno_id);
      if (!t || a.linha > t.capacidade) continue;
      const ed = t.educador?.trim();
      if (!ed) continue;
      counts.set(ed, (counts.get(ed) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [scopedAlocacoes, scopedTurnoById]);

  const modalidadesEntries = useMemo(
    () => Object.entries(resumo.porModalidade).sort((a, b) => b[1] - a[1]),
    [resumo.porModalidade]
  );

  const atributosEntries = useMemo(
    () => Object.entries(resumo.porAtributo).sort((a, b) => b[1] - a[1]),
    [resumo.porAtributo]
  );

  if (!open) return null;

  const pendentesCount = reposicoesList.filter(
    (r) =>
      normalizeText(r.aloc.modalidade) === 'reposicao' &&
      r.aloc.reposicao_status !== 'compareceu'
  ).length;
  const concluidasCount = reposicoesList.filter(
    (r) => r.aloc.reposicao_status === 'compareceu'
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
        {/* Cabeçalho */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#3C78D8] px-5 py-3 text-white">
          <div className="flex items-center gap-2.5">
            <CalendarClock className="h-5 w-5 text-blue-100" />
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide sm:text-base">
                Painel de Resumo e Central de Reposições
              </h2>
              <p className="text-[11px] text-blue-100">
                Conferência rápida de reposições, aulas teste, atribuições e vagas
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg bg-[#2D5FA8] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setScope('unidade')}
                className={`rounded-md px-2.5 py-1 transition-colors ${
                  scope === 'unidade'
                    ? 'bg-white text-[#2D5FA8] shadow-sm'
                    : 'text-blue-100 hover:text-white'
                }`}
              >
                Toda a Unidade
              </button>
              {activeSala && (
                <button
                  type="button"
                  onClick={() => setScope('sala')}
                  className={`rounded-md px-2.5 py-1 transition-colors ${
                    scope === 'sala'
                      ? 'bg-white text-[#2D5FA8] shadow-sm'
                      : 'text-blue-100 hover:text-white'
                  }`}
                >
                  {activeSala.nome}
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar painel de resumo"
              className="rounded-lg p-1 text-blue-100 hover:bg-white/15 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* KPIs Compactos */}
        <div className="grid grid-cols-2 gap-2 border-b border-slate-200 bg-slate-50 px-5 py-3 sm:grid-cols-5">
          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Ocupação</div>
            <div className="text-base font-bold text-slate-900">
              {resumo.totalAlocacoes}
              <span className="ml-1 text-xs font-normal text-slate-400">
                / {resumo.capacidadeUtilTotal}
              </span>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Vagas Livres</div>
            <div className="text-base font-bold text-emerald-700">{resumo.vagasLivresTotal}</div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">
              Reposições Pendentes
            </div>
            <div className="text-base font-bold text-microlins-blue">{pendentesCount}</div>
          </div>

          <div
            className={`rounded-lg border px-3 py-2 ${
              resumo.reposicoesVencidas > 0
                ? 'border-red-200 bg-red-50'
                : 'border-slate-200 bg-white'
            }`}
          >
            <div className="text-[10px] font-semibold uppercase text-red-700">Vencidas</div>
            <div className="text-base font-bold text-red-700">{resumo.reposicoesVencidas}</div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">Concluídas / Únicos</div>
            <div className="text-base font-bold text-slate-900">
              <span className="text-emerald-700">{concluidasCount}</span>
              <span className="mx-1 text-xs font-normal text-slate-300">•</span>
              <span className="text-xs font-semibold text-slate-600">
                {resumo.alunosUnicos} un.
              </span>
            </div>
          </div>
        </div>

        {/* Abas do Modal */}
        <div className="flex items-center gap-2 border-b border-slate-200 bg-white px-5 pt-2.5">
          <button
            type="button"
            onClick={() => setTab('reposicoes')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2 text-xs font-bold uppercase tracking-wide transition-colors sm:text-sm ${
              tab === 'reposicoes'
                ? 'border-microlins-blue text-microlins-blue'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <CalendarClock className="h-4 w-4" />
            <span>Central de Reposições e Aulas Teste</span>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
              {reposicoesList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('distribuicao')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-2 text-xs font-bold uppercase tracking-wide transition-colors sm:text-sm ${
              tab === 'distribuicao'
                ? 'border-microlins-blue text-microlins-blue'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Distribuição no Mapa</span>
          </button>
        </div>

        {/* Conteúdo rolável */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'reposicoes' ? (
            reposicoesList.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                Nenhuma reposição ou aula teste agendada neste escopo.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5">Aluno / Modalidade</th>
                      <th className="px-3 py-2.5">Sala e Turno</th>
                      <th className="px-3 py-2.5">Data</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reposicoesList.map(({ aloc, turno, sala, vencida }) => {
                      const isRep = normalizeText(aloc.modalidade) === 'reposicao';
                      const isDone = aloc.reposicao_status === 'compareceu';
                      const isHoje = !isDone && aloc.data_reposicao === hojeISO;
                      const isFaltou = aloc.reposicao_status === 'faltou';

                      return (
                        <tr
                          key={aloc.id || `${aloc.turno_id}-${aloc.linha}`}
                          className={
                            vencida
                              ? 'bg-red-50/70'
                              : isDone
                                ? 'bg-emerald-50/40'
                                : 'bg-white hover:bg-slate-50'
                          }
                        >
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-slate-900">{aloc.nome_aluno}</div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-slate-500">
                              <span className="font-semibold text-[#990000]">
                                {aloc.modalidade}
                              </span>
                              {aloc.observacao && <span>• {aloc.observacao}</span>}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-800">
                              {sala?.nome || 'Sala'} — {turno.dia_semana} ({turno.horario})
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Posição {aloc.linha}
                              {turno.subtitulo ? ` • ${turno.subtitulo}` : ''}
                              {turno.educador ? ` • Ed. ${turno.educador}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-800 whitespace-nowrap">
                            {aloc.data_reposicao ? formatarDataCurta(aloc.data_reposicao) : 'Sem data'}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap">
                            {isDone ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                Compareceu
                              </span>
                            ) : vencida ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                                <AlertTriangle className="h-3 w-3" />
                                Vencida
                              </span>
                            ) : isHoje ? (
                              <span className="inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                Hoje
                              </span>
                            ) : isFaltou ? (
                              <span className="inline-flex rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                                Faltou
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                                Agendada
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {isRep && !isDone && (
                                <button
                                  type="button"
                                  disabled={busyId === `${aloc.turno_id}-${aloc.linha}`}
                                  onClick={async () => {
                                    const key = `${aloc.turno_id}-${aloc.linha}`;
                                    setBusyId(key);
                                    try {
                                      await onMarkReposicaoCompareceu(aloc);
                                    } finally {
                                      setBusyId(null);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Confirmar
                                </button>
                              )}
                              {sala && (
                                <button
                                  type="button"
                                  onClick={() => onLocateCell(sala.id, turno.id, aloc.linha)}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-microlins-blue hover:bg-blue-50 hover:text-microlins-blue"
                                >
                                  <MapPin className="h-3 w-3" />
                                  Localizar
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Modalidades */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                  Por Modalidade (clique para filtrar)
                </h3>
                <div className="space-y-1.5">
                  {modalidadesEntries.map(([mod, count]) => {
                    const st = getAtributoStyle(mod, atributosConfig);
                    return (
                      <button
                        key={mod}
                        type="button"
                        onClick={() => onApplyQuickFilter({ modalidade: mod })}
                        className="flex w-full items-center justify-between rounded-lg border border-slate-100 px-2.5 py-1.5 text-xs hover:border-microlins-blue hover:bg-blue-50/40"
                      >
                        <span
                          style={{ backgroundColor: st.bg, color: st.text }}
                          className="rounded px-2 py-0.5 font-semibold"
                        >
                          {mod}
                        </span>
                        <span className="font-bold text-slate-800">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Atributos */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                  Por Atributo (clique para filtrar)
                </h3>
                {atributosEntries.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhum atributo ativo encontrado.</p>
                ) : (
                  <div className="space-y-1.5">
                    {atributosEntries.map(([attr, count]) => {
                      const st = getAtributoStyle(attr, atributosConfig);
                      return (
                        <button
                          key={attr}
                          type="button"
                          onClick={() => onApplyQuickFilter({ atributo: attr })}
                          className="flex w-full items-center justify-between rounded-lg border border-slate-100 px-2.5 py-1.5 text-xs hover:border-microlins-blue hover:bg-blue-50/40"
                        >
                          <span
                            style={{ backgroundColor: st.bg, color: st.text }}
                            className="rounded px-2 py-0.5 font-semibold"
                          >
                            {attr}
                          </span>
                          <span className="font-bold text-slate-800">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Educadores */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600">
                  <Users className="h-3.5 w-3.5" />
                  Por Educador (clique para filtrar)
                </h3>
                {educadoresCounts.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Nenhum turno com educador vinculado neste escopo.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {educadoresCounts.map(([ed, count]) => (
                      <button
                        key={ed}
                        type="button"
                        onClick={() => onApplyQuickFilter({ educador: ed })}
                        className="flex w-full items-center justify-between rounded-lg border border-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-microlins-blue hover:bg-blue-50/40"
                      >
                        <span className="font-semibold text-slate-800">{ed}</span>
                        <span className="font-bold text-slate-900">{count} alunos</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
