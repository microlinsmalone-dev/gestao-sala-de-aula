'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, GripVertical, Lock, Plus } from 'lucide-react';
import type {
  Alocacao,
  AtributoConfig,
  CellAddress,
  ClipboardPayload,
  ConfiguracaoMapa,
  MapaFiltros,
  TipoSala,
  Turno,
} from '@/types/sala';
import {
  alocacaoCombinaFiltro,
  buildCellDisplaySummary,
  calcularResumoTurno,
  formatarDataCurta,
  formatEducadorHeader,
  getAtributoStyle,
  getContrastTextColor,
  getDiaColor,
  getDiaPastelBg,
  getEducadorBadgeStyle,
  getEffectiveAtributos,
  getHojeISO,
  getSubtituloStyle,
  hasActiveCellFilter,
  isDestaqueVermelho,
  isReposicaoVencida,
  normalizeText,
} from '@/lib/domain/mapa-rules';
import { CellContextMenu } from './cell-context-menu';

export type MapViewMode = 'classico' | 'detalhado';

interface ClassroomGridProps {
  turnos: Turno[];
  alocacoes: Alocacao[];
  atributosConfig: AtributoConfig[];
  config: ConfiguracaoMapa;
  filtros: MapaFiltros;
  viewMode?: MapViewMode;
  fitColumns?: boolean;
  salaTipo?: TipoSala;
  clipboard: ClipboardPayload | null;
  onCopy: (addresses: CellAddress[], mode: 'copy' | 'cut') => void;
  onPaste: (target: CellAddress, maxCapacidade: number) => Promise<void>;
  onOpenEditor: (turno: Turno, linha: number, alocacao: Alocacao | null) => void;
  onClearCells: (addresses: CellAddress[]) => Promise<void>;
  onToggleBloqueio: (turnoId: string, linha: number) => Promise<void>;
  onMoveCell: (from: CellAddress, to: CellAddress) => Promise<void>;
  onMarkReposicaoCompareceu: (alocacao: Alocacao) => Promise<void>;
  onQuickReposicao: (alocacao: Alocacao) => Promise<void>;
}

function cellKey(turnoId: string, linha: number) {
  return `${turnoId}::${linha}`;
}

export function ClassroomGrid({
  turnos,
  alocacoes,
  atributosConfig,
  config,
  filtros,
  viewMode = 'classico',
  fitColumns = true,
  salaTipo = 'grade',
  clipboard,
  onCopy,
  onPaste,
  onOpenEditor,
  onClearCells,
  onToggleBloqueio,
  onMoveCell,
  onMarkReposicaoCompareceu,
  onQuickReposicao,
}: ClassroomGridProps) {
  const hojeISO = getHojeISO();
  const [selected, setSelected] = useState<CellAddress[]>([]);
  const [anchor, setAnchor] = useState<CellAddress | null>(null);
  const [dragSource, setDragSource] = useState<CellAddress | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    turno: Turno;
    linha: number;
    alocacao: Alocacao | null;
  } | null>(null);

  const selectedSet = useMemo(
    () => new Set(selected.map((s) => cellKey(s.turnoId, s.linha))),
    [selected]
  );

  const alocMap = useMemo(() => {
    const m = new Map<string, Alocacao>();
    for (const a of alocacoes) {
      m.set(cellKey(a.turno_id, a.linha), a);
    }
    return m;
  }, [alocacoes]);

  const alocByTurno = useMemo(() => {
    const m = new Map<string, Alocacao[]>();
    for (const a of alocacoes) {
      const list = m.get(a.turno_id) || [];
      list.push(a);
      m.set(a.turno_id, list);
    }
    return m;
  }, [alocacoes]);

  const turnoById = useMemo(() => {
    const m = new Map<string, Turno>();
    for (const t of turnos) m.set(t.id, t);
    return m;
  }, [turnos]);

  // Filtra turnos pelos filtros de nível de turno (dia, educador, apenasVagasLivres)
  const visibleTurnos = useMemo(() => {
    return turnos.filter((t) => {
      if (filtros.diaSemana && normalizeText(t.dia_semana) !== normalizeText(filtros.diaSemana)) {
        return false;
      }
      if (
        filtros.educador &&
        normalizeText(t.educador || '') !== normalizeText(filtros.educador)
      ) {
        return false;
      }
      if (filtros.apenasVagasLivres) {
        const res = calcularResumoTurno(t, alocByTurno.get(t.id) || [], hojeISO);
        if (res.vagasLivres <= 0) return false;
      }
      return true;
    });
  }, [turnos, filtros.diaSemana, filtros.educador, filtros.apenasVagasLivres, alocByTurno, hojeISO]);

  // Agrupa turnos visíveis por bloco_ordem
  const blocos = useMemo(() => {
    const map = new Map<number, Turno[]>();
    for (const t of visibleTurnos) {
      const list = map.get(t.bloco_ordem) || [];
      list.push(t);
      map.set(t.bloco_ordem, list);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([blocoOrdem, list]) => ({
        blocoOrdem,
        turnos: list.sort((a, b) => a.ordem - b.ordem),
      }));
  }, [visibleTurnos]);

  const filterActive = hasActiveCellFilter(filtros);

  const handleCellClick = useCallback(
    (e: React.MouseEvent, turno: Turno, linha: number) => {
      const addr: CellAddress = { turnoId: turno.id, linha };

      if (e.shiftKey && anchor && anchor.turnoId === turno.id) {
        const start = Math.min(anchor.linha, linha);
        const end = Math.max(anchor.linha, linha);
        const range: CellAddress[] = [];
        for (let l = start; l <= end; l++) {
          range.push({ turnoId: turno.id, linha: l });
        }
        setSelected(range);
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        setSelected((prev) => {
          const exists = prev.some((p) => p.turnoId === turno.id && p.linha === linha);
          if (exists) {
            return prev.filter((p) => !(p.turnoId === turno.id && p.linha === linha));
          }
          return [...prev, addr];
        });
        setAnchor(addr);
        return;
      }

      setSelected([addr]);
      setAnchor(addr);
    },
    [anchor]
  );

  // Atalhos globais Ctrl+C, Ctrl+X, Ctrl+V, Delete, Enter
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (selected.length === 0) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        onCopy(selected, 'copy');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
        e.preventDefault();
        onCopy(selected, 'cut');
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (!clipboard) return;
        e.preventDefault();
        const target = selected[0];
        const t = turnoById.get(target.turnoId);
        if (t) {
          onPaste(target, t.capacidade);
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        onClearCells(selected);
      } else if (e.key === 'Enter' && selected.length === 1) {
        e.preventDefault();
        const s = selected[0];
        const t = turnoById.get(s.turnoId);
        if (t) {
          onOpenEditor(t, s.linha, alocMap.get(cellKey(s.turnoId, s.linha)) || null);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selected, clipboard, turnoById, alocMap, onCopy, onPaste, onClearCells, onOpenEditor]);

  if (blocos.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
        Nenhum turno encontrado para os filtros aplicados.
      </div>
    );
  }

  return (
    <div className="space-y-6 select-none">
      {blocos.map(({ blocoOrdem, turnos: blocoTurnos }) => {
        const isOnlineSala = salaTipo === 'online';
        const maxRows = blocoTurnos.reduce(
          (max, t) => Math.max(max, t.capacidade),
          isOnlineSala ? 4 : 8
        );
        const hasAnySubtitulo =
          !isOnlineSala && blocoTurnos.some((t) => Boolean(t.subtitulo?.trim()));
        const hasAnyEducador =
          !isOnlineSala && blocoTurnos.some((t) => Boolean(t.educador?.trim()));
        const isClassic = viewMode === 'classico';
        const useFixedCols = isClassic && fitColumns;
        const colMinWidth = useFixedCols ? 'min-w-[130px] lg:min-w-0' : 'min-w-[175px]';

        return (
          <div
            key={blocoOrdem}
            id={`mapa-bloco-${blocoOrdem}`}
            className="scroll-mt-16 overflow-x-auto rounded-xl border border-slate-700 bg-white shadow-sm"
          >
            <table
              className={`w-full border-collapse text-left ${useFixedCols ? 'lg:table-fixed' : ''}`}
            >
              <thead>
                {hasAnySubtitulo && (
                  <tr className="border-b border-slate-700">
                    <th className="sticky left-0 z-10 w-9 border-r border-slate-700 bg-white px-1 py-1 text-center text-[10px] font-bold text-slate-400" />
                    {blocoTurnos.map((t) => {
                      const subStyle = getSubtituloStyle(t.subtitulo, t.educador);
                      return (
                        <th
                          key={`sub-${t.id}`}
                          style={{
                            backgroundColor: t.subtitulo ? subStyle.bg : '#F8FAFC',
                            color: t.subtitulo ? subStyle.text : '#94A3B8',
                          }}
                          className={`${colMinWidth} border-r border-slate-700 px-2 py-1 text-center text-[11px] font-bold uppercase tracking-wide last:border-r-0`}
                        >
                          {t.subtitulo || '—'}
                        </th>
                      );
                    })}
                  </tr>
                )}

                {hasAnyEducador && (
                  <tr className="border-b border-slate-700">
                    <th className="sticky left-0 z-10 w-9 border-r border-slate-700 bg-white px-1 py-1 text-center text-[10px] font-bold text-slate-400" />
                    {blocoTurnos.map((t) => {
                      const edStyle = getEducadorBadgeStyle(t.educador);
                      return (
                        <th
                          key={`ed-${t.id}`}
                          style={{
                            backgroundColor: t.educador ? edStyle.bg : '#F8FAFC',
                            color: t.educador ? edStyle.text : '#94A3B8',
                          }}
                          className={`${colMinWidth} border-r border-slate-700 px-2 py-1 text-center text-[10px] font-bold uppercase tracking-wide last:border-r-0`}
                        >
                          {t.educador ? formatEducadorHeader(t.educador) : '—'}
                        </th>
                      );
                    })}
                  </tr>
                )}

                <tr>
                  <th className="sticky left-0 z-10 w-9 border-b border-r border-slate-800 bg-black px-1.5 py-2 text-center text-xs font-bold text-white">
                    Nº
                  </th>
                  {blocoTurnos.map((t) => {
                    const resumo = calcularResumoTurno(t, alocByTurno.get(t.id) || [], hojeISO);
                    const bgColor = getDiaColor(t.dia_semana, config.cores_dias);
                    const fgColor = getContrastTextColor(bgColor);
                    const lotado = resumo.vagasLivres === 0;
                    const showHorario =
                      !isOnlineSala || normalizeText(t.horario) !== 'online';

                    return (
                      <th
                        key={t.id}
                        style={{
                          backgroundColor: bgColor,
                          color: fgColor,
                          textShadow:
                            fgColor === '#FFFFFF' ? '0 1px 1px rgba(0,0,0,0.35)' : undefined,
                        }}
                        className={`${colMinWidth} border-b border-r border-slate-700 px-2 py-1.5 text-center last:border-r-0`}
                      >
                        <div className="text-xs font-extrabold tracking-wide leading-tight">
                          {t.dia_semana}
                        </div>
                        {showHorario && (
                          <div className="text-[11px] font-bold leading-tight opacity-95">
                            {t.horario}
                          </div>
                        )}
                        <div className="mt-0.5 flex items-center justify-center gap-1">
                          <span
                            className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                              lotado
                                ? 'bg-black/75 text-red-200'
                                : fgColor === '#0F172A'
                                  ? 'bg-black/10 text-slate-900'
                                  : 'bg-black/15 text-white'
                            }`}
                          >
                            {lotado ? 'VAGAS LIVRES: 0' : `VAGAS LIVRES: ${resumo.vagasLivres}`}
                          </span>
                          {resumo.reposicoesVencidas > 0 && (
                            <span
                              title={`${resumo.reposicoesVencidas} reposição(ões) com data vencida`}
                              className="inline-flex items-center gap-0.5 rounded-full bg-red-950/90 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
                            >
                              <AlertTriangle className="h-2.5 w-2.5" />
                              {resumo.reposicoesVencidas}
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>

              <tbody>
                {Array.from({ length: maxRows }, (_, idx) => idx + 1).map((linha) => (
                  <tr key={linha} className="border-b border-slate-400/90 last:border-b-0">
                    <td className="sticky left-0 z-10 border-r border-slate-800 bg-black px-1.5 py-0.5 text-center text-[11px] font-bold text-white">
                      {linha}
                    </td>

                    {blocoTurnos.map((turno) => {
                      if (linha > turno.capacidade) {
                        return (
                          <td
                            key={`${turno.id}-${linha}`}
                            className="border-r border-slate-300 bg-slate-100 last:border-r-0"
                          />
                        );
                      }

                      const k = cellKey(turno.id, linha);
                      const aloc = alocMap.get(k) || null;
                      const isSel = selectedSet.has(k);
                      const isDragOver = dragOverKey === k;
                      const isBlocked = aloc?.tipo_celula === 'bloqueado';
                      const isAluno = aloc?.tipo_celula === 'aluno' && Boolean(aloc.nome_aluno?.trim());
                      const matchesFilter =
                        isAluno && aloc
                          ? alocacaoCombinaFiltro(aloc, filtros, hojeISO, config.aluno_novo_dias)
                          : false;
                      const dimmed = filterActive && !matchesFilter;
                      const vencida = aloc ? isReposicaoVencida(aloc, hojeISO) : false;
                      const isRep =
                        aloc?.tipo_celula === 'aluno' &&
                        normalizeText(aloc.modalidade) === 'reposicao';
                      const destaqueVermelho = aloc
                        ? isDestaqueVermelho(aloc, hojeISO, config.aluno_novo_dias)
                        : false;
                      const effectiveAttrs = aloc
                        ? getEffectiveAtributos(aloc, hojeISO, config.aluno_novo_dias)
                        : [];

                      const pastelBg = getDiaPastelBg(turno.dia_semana);
                      let tdStyle: React.CSSProperties = {
                        backgroundColor: isBlocked ? '#E2E8F0' : pastelBg,
                      };
                      if (isDragOver || isSel) {
                        tdStyle = { backgroundColor: '#DBEAFE' };
                      } else if (vencida) {
                        tdStyle = { backgroundColor: '#FEE2E2' };
                      } else if (matchesFilter && filterActive) {
                        tdStyle = { backgroundColor: '#FEF3C7' };
                      }

                      const classicSummary =
                        isAluno && aloc
                          ? buildCellDisplaySummary(aloc, hojeISO, config.aluno_novo_dias, {
                              hideOnlineModality: isOnlineSala,
                            })
                          : '';

                      return (
                        <td
                          key={k}
                          style={tdStyle}
                          draggable={Boolean(aloc)}
                          onDragStart={() => {
                            if (aloc) setDragSource({ turnoId: turno.id, linha });
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            if (dragOverKey !== k) setDragOverKey(k);
                          }}
                          onDragLeave={() => {
                            if (dragOverKey === k) setDragOverKey(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragOverKey(null);
                            if (dragSource) {
                              onMoveCell(dragSource, { turnoId: turno.id, linha });
                              setDragSource(null);
                            }
                          }}
                          onClick={(e) => handleCellClick(e, turno, linha)}
                          onDoubleClick={() => onOpenEditor(turno, linha, aloc)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            if (!selectedSet.has(k)) {
                              setSelected([{ turnoId: turno.id, linha }]);
                              setAnchor({ turnoId: turno.id, linha });
                            }
                            setContextMenu({
                              x: e.clientX,
                              y: e.clientY,
                              turno,
                              linha,
                              alocacao: aloc,
                            });
                          }}
                          title={
                            isBlocked
                              ? 'Vaga bloqueada (clique direito para desbloquear)'
                              : classicSummary || 'Duplo clique para adicionar aluno'
                          }
                          className={`group relative border-r border-slate-400/90 align-middle transition-colors last:border-r-0 ${
                            isClassic ? 'min-h-[34px] px-1.5 py-1' : 'min-h-[42px] px-2 py-1.5'
                          } ${
                            isDragOver || isSel
                              ? 'ring-2 ring-inset ring-microlins-blue'
                              : matchesFilter && filterActive
                                ? 'ring-1 ring-inset ring-amber-500'
                                : ''
                          } ${dimmed ? 'opacity-25' : ''}`}
                        >
                          {isBlocked ? (
                            isClassic ? (
                              <div className="flex items-center justify-center text-xs font-bold text-slate-600">
                                X
                              </div>
                            ) : (
                              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold text-slate-500">
                                <Lock className="h-3 w-3" />
                                <span>Bloqueada (X)</span>
                              </div>
                            )
                          ) : isAluno && aloc ? (
                            isClassic ? (
                              <div className="flex items-center justify-center gap-1 text-center">
                                {vencida && (
                                  <AlertTriangle
                                    className="h-3 w-3 shrink-0 text-red-700"
                                    aria-label="Reposição vencida"
                                  />
                                )}
                                {(() => {
                                  if (isOnlineSala && aloc.observacao) {
                                    const timeMatch = aloc.observacao.match(
                                      /^(\d{1,2}:\d{2})\s*(?:\|\s*(.*))?$/
                                    );
                                    if (timeMatch) {
                                      const hora = timeMatch[1];
                                      const dispositivo = timeMatch[2]?.trim();
                                      return (
                                        <span
                                          className={`text-[11px] leading-tight line-clamp-2 ${
                                            vencida
                                              ? 'font-bold text-red-800'
                                              : destaqueVermelho
                                                ? 'font-semibold text-[#990000]'
                                                : 'font-medium text-slate-900'
                                          }`}
                                        >
                                          <strong className="text-microlins-blue">{hora}</strong>
                                          {' · '}
                                          {aloc.nome_aluno}
                                          {dispositivo ? ` (${dispositivo})` : ''}
                                        </span>
                                      );
                                    }
                                  }
                                  return (
                                    <span
                                      className={`text-[11px] leading-tight line-clamp-2 ${
                                        vencida
                                          ? 'font-bold text-red-800'
                                          : destaqueVermelho
                                            ? 'font-semibold text-[#990000]'
                                            : 'font-medium text-slate-900'
                                      }`}
                                    >
                                      {classicSummary}
                                    </span>
                                  );
                                })()}
                                {isRep && aloc.reposicao_status === 'compareceu' && (
                                  <CheckCircle2
                                    className="h-3 w-3 shrink-0 text-emerald-700"
                                    aria-label="Compareceu na reposição"
                                  />
                                )}
                              </div>
                            ) : (
                              <div className="flex items-start justify-between gap-1">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1">
                                    <span
                                      className={`truncate text-xs font-semibold leading-tight ${
                                        vencida
                                          ? 'text-red-800'
                                          : destaqueVermelho
                                            ? 'text-[#990000]'
                                            : 'text-slate-900'
                                      }`}
                                      title={aloc.nome_aluno || ''}
                                    >
                                      {aloc.nome_aluno}
                                    </span>
                                    {isRep && aloc.reposicao_status === 'compareceu' && (
                                      <CheckCircle2
                                        className="h-3 w-3 shrink-0 text-emerald-600"
                                        aria-label="Compareceu na reposição"
                                      />
                                    )}
                                  </div>

                                  {(normalizeText(aloc.modalidade) !== 'normal' ||
                                    effectiveAttrs.length > 0 ||
                                    aloc.observacao) && (
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                      {aloc.modalidade &&
                                        normalizeText(aloc.modalidade) !== 'normal' && (
                                          <span
                                            style={(() => {
                                              const st = getAtributoStyle(
                                                aloc.modalidade,
                                                atributosConfig
                                              );
                                              return { backgroundColor: st.bg, color: st.text };
                                            })()}
                                            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.2 text-[10px] font-semibold leading-4"
                                          >
                                            {vencida && <AlertTriangle className="h-2.5 w-2.5" />}
                                            {aloc.modalidade}
                                            {aloc.data_reposicao
                                              ? ` ${formatarDataCurta(aloc.data_reposicao)}`
                                              : ''}
                                          </span>
                                        )}

                                      {effectiveAttrs.map((attr) => {
                                        const st = getAtributoStyle(attr, atributosConfig);
                                        return (
                                          <span
                                            key={attr}
                                            style={{ backgroundColor: st.bg, color: st.text }}
                                            className="inline-flex rounded px-1.5 py-0.2 text-[10px] font-semibold leading-4"
                                          >
                                            {attr}
                                          </span>
                                        );
                                      })}

                                      {aloc.observacao && (
                                        <span
                                          className="truncate max-w-[140px] rounded bg-white/80 px-1.5 py-0.2 text-[10px] font-medium text-slate-700 leading-4"
                                          title={aloc.observacao}
                                        >
                                          {aloc.observacao}
                                        </span>
                                      )}
                                    </div>
                                  )}
                                </div>

                                <GripVertical className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 cursor-grab" />
                              </div>
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenEditor(turno, linha, null);
                              }}
                              className="pointer-events-none flex h-full w-full items-center justify-center opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 text-[11px] font-medium text-slate-600 hover:text-microlins-blue"
                            >
                              <Plus className="mr-0.5 h-3 w-3" />
                              Adicionar
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      {contextMenu && (
        <CellContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          alocacao={contextMenu.alocacao}
          hasClipboard={Boolean(clipboard && clipboard.items.length > 0)}
          selectedCount={selected.length}
          onClose={() => setContextMenu(null)}
          onEdit={() => onOpenEditor(contextMenu.turno, contextMenu.linha, contextMenu.alocacao)}
          onCopy={() => onCopy(selected, 'copy')}
          onCut={() => onCopy(selected, 'cut')}
          onPaste={() =>
            onPaste(
              { turnoId: contextMenu.turno.id, linha: contextMenu.linha },
              contextMenu.turno.capacidade
            )
          }
          onToggleBloqueio={() => onToggleBloqueio(contextMenu.turno.id, contextMenu.linha)}
          onMarkReposicaoCompareceu={() => {
            if (contextMenu.alocacao) onMarkReposicaoCompareceu(contextMenu.alocacao);
          }}
          onQuickReposicao={() => {
            if (contextMenu.alocacao) onQuickReposicao(contextMenu.alocacao);
          }}
          onClear={() => onClearCells(selected)}
        />
      )}
    </div>
  );
}
