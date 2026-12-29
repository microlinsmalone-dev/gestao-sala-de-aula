'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Copy,
  GripVertical,
  Lock,
  Plus,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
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
  extractOnlineSlotInfo,
  formatarDataCurta,
  formatEducadorHeader,
  formatOnlineDayHeader,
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
  modalOpen?: boolean;
  locateTarget?: (CellAddress & { nonce: number }) | null;
  clipboard: ClipboardPayload | null;
  onCopy: (addresses: CellAddress[], mode: 'copy' | 'cut') => void;
  onPaste: (target: CellAddress, maxCapacidade: number) => Promise<void>;
  onOpenEditor: (
    turno: Turno,
    linha: number,
    alocacao: Alocacao | null,
    initialTypedText?: string | null
  ) => void;
  onClearCells: (addresses: CellAddress[]) => Promise<void>;
  onToggleBloqueio: (turnoId: string, linha: number) => Promise<void>;
  onMoveCell: (from: CellAddress, to: CellAddress) => Promise<void>;
  onMarkReposicaoCompareceu: (alocacao: Alocacao) => Promise<void>;
  onQuickReposicao: (alocacao: Alocacao) => Promise<void>;
  onUndo?: () => Promise<void> | void;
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
  modalOpen = false,
  locateTarget = null,
  clipboard,
  onCopy,
  onPaste,
  onOpenEditor,
  onClearCells,
  onToggleBloqueio,
  onMoveCell,
  onMarkReposicaoCompareceu,
  onQuickReposicao,
  onUndo,
}: ClassroomGridProps) {
  const hojeISO = getHojeISO();
  const [selected, setSelected] = useState<CellAddress[]>([]);
  const [anchor, setAnchor] = useState<CellAddress | null>(null);
  const [focusCell, setFocusCell] = useState<CellAddress | null>(null);
  const [mouseSelecting, setMouseSelecting] = useState<{
    turnoId: string;
    startLinha: number;
  } | null>(null);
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

  const focusAndScrollCell = useCallback((addr: CellAddress) => {
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-cell-key="${cellKey(addr.turnoId, addr.linha)}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    });
  }, []);

  useEffect(() => {
    if (!mouseSelecting) return;
    const stopSelect = () => setMouseSelecting(null);
    window.addEventListener('mouseup', stopSelect);
    return () => window.removeEventListener('mouseup', stopSelect);
  }, [mouseSelecting]);

  useEffect(() => {
    if (!locateTarget) return;
    if (!turnoById.has(locateTarget.turnoId)) return;
    const addr: CellAddress = {
      turnoId: locateTarget.turnoId,
      linha: locateTarget.linha,
    };
    setSelected([addr]);
    setAnchor(addr);
    setFocusCell(addr);
    requestAnimationFrame(() => {
      const el = document.querySelector(`[data-cell-key="${cellKey(addr.turnoId, addr.linha)}"]`);
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      }
    });
  }, [locateTarget, turnoById]);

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
        setFocusCell(addr);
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
        setFocusCell(addr);
        return;
      }

      setSelected([addr]);
      setAnchor(addr);
      setFocusCell(addr);
    },
    [anchor]
  );

  // Navegação completa estilo planilha (Setas, Tab, Escape, Ctrl+C/X/V/Z/B, Delete, digitação direta)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const modKey = e.ctrlKey || e.metaKey;
      const keyLower = e.key.toLowerCase();

      if (modKey && !e.shiftKey && keyLower === 'z') {
        if (onUndo) {
          e.preventDefault();
          onUndo();
        }
        return;
      }

      if (e.key === 'Escape') {
        if (contextMenu) setContextMenu(null);
        setSelected([]);
        setAnchor(null);
        setFocusCell(null);
        return;
      }

      if (selected.length === 0) return;

      const cur = focusCell || selected[selected.length - 1];
      const curTurno = turnoById.get(cur.turnoId);
      if (!curTurno) return;

      let bIdx = -1;
      let cIdx = -1;
      for (let bi = 0; bi < blocos.length; bi++) {
        const ci = blocos[bi].turnos.findIndex((t) => t.id === cur.turnoId);
        if (ci !== -1) {
          bIdx = bi;
          cIdx = ci;
          break;
        }
      }

      const moveTo = (next: CellAddress) => {
        setSelected([next]);
        setAnchor(next);
        setFocusCell(next);
        focusAndScrollCell(next);
      };

      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const delta = e.key === 'ArrowUp' ? -1 : 1;

        if (e.shiftKey && anchor && anchor.turnoId === cur.turnoId) {
          const nextLinha = Math.max(1, Math.min(curTurno.capacidade, cur.linha + delta));
          const start = Math.min(anchor.linha, nextLinha);
          const end = Math.max(anchor.linha, nextLinha);
          const range: CellAddress[] = [];
          for (let l = start; l <= end; l++) {
            range.push({ turnoId: cur.turnoId, linha: l });
          }
          const head = { turnoId: cur.turnoId, linha: nextLinha };
          setSelected(range);
          setFocusCell(head);
          focusAndScrollCell(head);
          return;
        }

        const candidate = cur.linha + delta;
        if (candidate >= 1 && candidate <= curTurno.capacidade) {
          moveTo({ turnoId: curTurno.id, linha: candidate });
        } else if (delta < 0 && bIdx > 0) {
          const prevTurnos = blocos[bIdx - 1].turnos;
          const targetTurno = prevTurnos[Math.min(cIdx, prevTurnos.length - 1)];
          if (targetTurno) moveTo({ turnoId: targetTurno.id, linha: targetTurno.capacidade });
        } else if (delta > 0 && bIdx >= 0 && bIdx < blocos.length - 1) {
          const nextTurnos = blocos[bIdx + 1].turnos;
          const targetTurno = nextTurnos[Math.min(cIdx, nextTurnos.length - 1)];
          if (targetTurno) moveTo({ turnoId: targetTurno.id, linha: 1 });
        }
        return;
      }

      if (e.key === 'ArrowLeft' || (e.key === 'Tab' && e.shiftKey)) {
        e.preventDefault();
        if (bIdx === -1) return;
        const curBlockTurnos = blocos[bIdx].turnos;
        if (cIdx > 0) {
          const targetTurno = curBlockTurnos[cIdx - 1];
          moveTo({
            turnoId: targetTurno.id,
            linha: Math.min(cur.linha, targetTurno.capacidade),
          });
        } else if (e.key === 'Tab' && bIdx > 0) {
          const prevTurnos = blocos[bIdx - 1].turnos;
          const targetTurno = prevTurnos[prevTurnos.length - 1];
          if (targetTurno) {
            moveTo({
              turnoId: targetTurno.id,
              linha: Math.min(cur.linha, targetTurno.capacidade),
            });
          }
        }
        return;
      }

      if (e.key === 'ArrowRight' || (e.key === 'Tab' && !e.shiftKey)) {
        e.preventDefault();
        if (bIdx === -1) return;
        const curBlockTurnos = blocos[bIdx].turnos;
        if (cIdx < curBlockTurnos.length - 1) {
          const targetTurno = curBlockTurnos[cIdx + 1];
          moveTo({
            turnoId: targetTurno.id,
            linha: Math.min(cur.linha, targetTurno.capacidade),
          });
        } else if (e.key === 'Tab' && bIdx < blocos.length - 1) {
          const nextTurnos = blocos[bIdx + 1].turnos;
          const targetTurno = nextTurnos[0];
          if (targetTurno) {
            moveTo({
              turnoId: targetTurno.id,
              linha: Math.min(cur.linha, targetTurno.capacidade),
            });
          }
        }
        return;
      }

      if (modKey && keyLower === 'c') {
        e.preventDefault();
        onCopy(selected, 'copy');
      } else if (modKey && keyLower === 'x') {
        e.preventDefault();
        onCopy(selected, 'cut');
      } else if (modKey && keyLower === 'v') {
        if (!clipboard) return;
        e.preventDefault();
        const target = selected[0];
        const t = turnoById.get(target.turnoId);
        if (t) {
          onPaste(target, t.capacidade);
        }
      } else if (modKey && keyLower === 'b') {
        e.preventDefault();
        void (async () => {
          for (const addr of selected) {
            await onToggleBloqueio(addr.turnoId, addr.linha);
          }
        })();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        onClearCells(selected);
      } else if ((e.key === 'Enter' || e.key === 'F2') && selected.length === 1) {
        e.preventDefault();
        const s = selected[0];
        const t = turnoById.get(s.turnoId);
        if (t) {
          onOpenEditor(t, s.linha, alocMap.get(cellKey(s.turnoId, s.linha)) || null);
        }
      } else if (
        selected.length === 1 &&
        !modKey &&
        !e.altKey &&
        e.key.length === 1 &&
        !/^\s$/.test(e.key)
      ) {
        e.preventDefault();
        const s = selected[0];
        const t = turnoById.get(s.turnoId);
        if (t) {
          onOpenEditor(t, s.linha, alocMap.get(cellKey(s.turnoId, s.linha)) || null, e.key);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    modalOpen,
    selected,
    anchor,
    focusCell,
    blocos,
    clipboard,
    contextMenu,
    turnoById,
    alocMap,
    onCopy,
    onPaste,
    onClearCells,
    onToggleBloqueio,
    onOpenEditor,
    onUndo,
    focusAndScrollCell,
  ]);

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
        const isNarrowBlock = !isOnlineSala && blocoTurnos.length <= 4;
        const colMinWidth = isNarrowBlock
          ? 'w-[225px] min-w-[180px] max-w-[260px]'
          : useFixedCols
            ? 'min-w-[130px] lg:min-w-0'
            : 'min-w-[175px]';
        const onlineDayMinWidth = useFixedCols ? 'min-w-[145px] lg:min-w-0' : 'min-w-[190px]';

        return (
          <div
            key={blocoOrdem}
            id={`mapa-bloco-${blocoOrdem}`}
            className={`map-grid-surface scroll-mt-36 md:scroll-mt-24 overflow-x-auto rounded-xl border border-slate-700 bg-white shadow-sm ${
              isNarrowBlock ? 'w-fit max-w-full' : ''
            }`}
          >
            <table
              className={`border-collapse text-left ${
                isNarrowBlock ? 'w-auto table-fixed' : useFixedCols ? 'w-full lg:table-fixed' : 'w-full'
              }`}
            >
              <thead>
                {hasAnySubtitulo && (
                  <tr className="border-b border-slate-700">
                    <th className="sticky left-0 z-10 w-9 border-r border-slate-700 bg-[#F1F5F9] px-1 py-1 text-center text-[10px] font-bold text-slate-400" />
                    {blocoTurnos.map((t) => {
                      const subStyle = getSubtituloStyle(t.subtitulo, t.educador);
                      return (
                        <th
                          key={`sub-${t.id}`}
                          style={{
                            backgroundColor: t.subtitulo ? subStyle.bg : '#F1F5F9',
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
                    <th className="sticky left-0 z-10 w-9 border-r border-slate-700 bg-[#F1F5F9] px-1 py-1 text-center text-[10px] font-bold text-slate-400" />
                    {blocoTurnos.map((t) => (
                      <th
                        key={`ed-${t.id}`}
                        style={{
                          backgroundColor: t.educador ? '#E2E8F0' : '#F1F5F9',
                          color: t.educador ? '#1E293B' : '#94A3B8',
                        }}
                        className={`${colMinWidth} border-r border-slate-700 px-2 py-1 text-center text-[10px] font-bold uppercase tracking-wide last:border-r-0`}
                      >
                        {t.educador ? formatEducadorHeader(t.educador) : '—'}
                      </th>
                    ))}
                  </tr>
                )}

                <tr>
                  {!isOnlineSala && (
                    <th className="sticky left-0 z-10 w-9 border-b border-r border-slate-800 bg-black px-1.5 py-2 text-center text-xs font-bold text-white">
                      Nº
                    </th>
                  )}
                  {blocoTurnos.map((t) => {
                    const resumo = calcularResumoTurno(t, alocByTurno.get(t.id) || [], hojeISO);
                    const bgColor = getDiaColor(t.dia_semana, config.cores_dias);
                    const fgColor = getContrastTextColor(bgColor);
                    const lotado = resumo.vagasLivres === 0;
                    const showHorario =
                      !isOnlineSala || normalizeText(t.horario) !== 'online';

                    const dayHeaderTh = (
                      <th
                        key={t.id}
                        style={{
                          backgroundColor: bgColor,
                          color: fgColor,
                          textShadow:
                            fgColor === '#FFFFFF' ? '0 1px 1px rgba(0,0,0,0.35)' : undefined,
                        }}
                        className={`${isOnlineSala ? onlineDayMinWidth : colMinWidth} border-b border-r border-slate-700 px-2 py-1.5 text-center last:border-r-0`}
                      >
                        <div className="text-xs font-extrabold tracking-wide leading-tight">
                          {isOnlineSala ? formatOnlineDayHeader(t.dia_semana) : t.dia_semana}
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

                    if (isOnlineSala) {
                      return (
                        <React.Fragment key={t.id}>
                          <th className="w-14 border-b border-r border-slate-700 bg-[#434343] px-1 py-2 text-center text-[11px] font-bold text-white">
                            Horário
                          </th>
                          {dayHeaderTh}
                        </React.Fragment>
                      );
                    }

                    return dayHeaderTh;
                  })}
                </tr>
              </thead>

              <tbody>
                {Array.from({ length: maxRows }, (_, idx) => idx + 1).map((linha) => (
                  <tr key={linha} className="border-b border-slate-400/90 last:border-b-0">
                    {!isOnlineSala && (
                      <td className="sticky left-0 z-10 border-r border-slate-800 bg-black px-1.5 py-0.5 text-center text-[11px] font-bold text-white">
                        {linha}
                      </td>
                    )}

                    {blocoTurnos.map((turno) => {
                      if (linha > turno.capacidade) {
                        if (isOnlineSala) {
                          return (
                            <React.Fragment key={`${turno.id}-${linha}`}>
                              <td className="w-14 border-r border-slate-700 bg-[#434343]/75" />
                              <td className="border-r border-slate-300 bg-slate-100 last:border-r-0" />
                            </React.Fragment>
                          );
                        }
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

                      const onlineSlot =
                        isOnlineSala && isAluno && aloc
                          ? extractOnlineSlotInfo(aloc.observacao)
                          : { horario: '', complemento: '' };

                      const pastelBg = isOnlineSala
                        ? '#FFFFFF'
                        : getDiaPastelBg(turno.dia_semana);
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
                          ? buildCellDisplaySummary(
                              aloc,
                              hojeISO,
                              config.aluno_novo_dias,
                              isOnlineSala
                                ? {
                                    hideOnlineModality: true,
                                    observacaoOverride: onlineSlot.complemento || null,
                                  }
                                : undefined
                            )
                          : '';

                      const studentCellTd = (
                        <td
                          key={k}
                          data-cell-key={k}
                          style={tdStyle}
                          draggable={Boolean(aloc) && selected.length <= 1}
                          onMouseDown={(e) => {
                            if (
                              e.button === 0 &&
                              !e.shiftKey &&
                              !e.ctrlKey &&
                              !e.metaKey
                            ) {
                              if (!aloc || selected.length > 1) {
                                setMouseSelecting({ turnoId: turno.id, startLinha: linha });
                              }
                            }
                          }}
                          onMouseEnter={() => {
                            if (mouseSelecting && mouseSelecting.turnoId === turno.id) {
                              const start = Math.min(mouseSelecting.startLinha, linha);
                              const end = Math.max(mouseSelecting.startLinha, linha);
                              const range: CellAddress[] = [];
                              for (let l = start; l <= end; l++) {
                                range.push({ turnoId: turno.id, linha: l });
                              }
                              setSelected(range);
                              setAnchor({ turnoId: turno.id, linha: mouseSelecting.startLinha });
                              setFocusCell({ turnoId: turno.id, linha });
                            }
                          }}
                          onDragStart={(e) => {
                            if (e.shiftKey || selected.length > 1) {
                              e.preventDefault();
                              return;
                            }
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
                              setFocusCell({ turnoId: turno.id, linha });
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
                              : classicSummary || 'Duplo clique ou comece a digitar para adicionar aluno'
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
                                    (isOnlineSala ? onlineSlot.complemento : aloc.observacao)) && (
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                      {aloc.modalidade &&
                                        normalizeText(aloc.modalidade) !== 'normal' &&
                                        !(isOnlineSala && normalizeText(aloc.modalidade) === 'online') && (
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

                                      {(isOnlineSala ? onlineSlot.complemento : aloc.observacao) && (
                                        <span
                                          className="truncate max-w-[140px] rounded bg-slate-100 px-1.5 py-0.2 text-[10px] font-medium text-slate-700 leading-4"
                                          title={
                                            (isOnlineSala
                                              ? onlineSlot.complemento
                                              : aloc.observacao) || ''
                                          }
                                        >
                                          {isOnlineSala
                                            ? onlineSlot.complemento
                                            : aloc.observacao}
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

                      if (isOnlineSala) {
                        return (
                          <React.Fragment key={k}>
                            <td
                              onClick={(e) => handleCellClick(e, turno, linha)}
                              onDoubleClick={() => onOpenEditor(turno, linha, aloc)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                if (!selectedSet.has(k)) {
                                  setSelected([{ turnoId: turno.id, linha }]);
                                  setAnchor({ turnoId: turno.id, linha });
                                  setFocusCell({ turnoId: turno.id, linha });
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
                                onlineSlot.horario
                                  ? `Horário ${onlineSlot.horario} (duplo clique para editar)`
                                  : 'Definir horário online (duplo clique)'
                              }
                              className={`w-14 cursor-pointer border-r border-slate-700 px-1 py-1 text-center text-[11px] font-bold transition-colors ${
                                isDragOver || isSel
                                  ? 'bg-[#2B4B7E] text-white ring-2 ring-inset ring-blue-300'
                                  : vencida
                                    ? 'bg-[#7F1D1D] text-white'
                                    : onlineSlot.horario
                                      ? 'bg-[#434343] text-white'
                                      : 'bg-[#434343] text-slate-400 font-normal'
                              } ${dimmed ? 'opacity-40' : ''}`}
                            >
                              {onlineSlot.horario || '—'}
                            </td>
                            {studentCellTd}
                          </React.Fragment>
                        );
                      }

                      return studentCellTd;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}

      {selected.length >= 2 && (
        <div className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-4 py-2 text-xs text-white shadow-xl">
          <span className="font-bold text-blue-200">
            {selected.length} células selecionadas
          </span>
          <span className="text-slate-600">|</span>
          <button
            type="button"
            onClick={() => onCopy(selected, 'copy')}
            className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 font-medium hover:bg-slate-700"
          >
            <Copy className="h-3.5 w-3.5" />
            Copiar
          </button>
          <button
            type="button"
            onClick={() => onCopy(selected, 'cut')}
            className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 font-medium hover:bg-slate-700"
          >
            <Scissors className="h-3.5 w-3.5" />
            Recortar
          </button>
          <button
            type="button"
            onClick={() => {
              void (async () => {
                for (const addr of selected) {
                  await onToggleBloqueio(addr.turnoId, addr.linha);
                }
              })();
            }}
            className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-1 font-medium hover:bg-slate-700"
          >
            <Ban className="h-3.5 w-3.5" />
            Bloquear X
          </button>
          <button
            type="button"
            onClick={() => onClearCells(selected)}
            className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2.5 py-1 font-semibold hover:bg-red-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Limpar
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected([]);
              setAnchor(null);
              setFocusCell(null);
            }}
            title="Cancelar seleção (Esc)"
            className="inline-flex items-center rounded-full p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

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
