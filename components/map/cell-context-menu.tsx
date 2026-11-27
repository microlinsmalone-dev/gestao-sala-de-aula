'use client';

import React, { useEffect } from 'react';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Edit3,
  Scissors,
  Trash2,
} from 'lucide-react';
import type { Alocacao } from '@/types/sala';
import { normalizeText } from '@/lib/domain/mapa-rules';

interface CellContextMenuProps {
  x: number;
  y: number;
  alocacao: Alocacao | null;
  hasClipboard: boolean;
  selectedCount: number;
  onClose: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onCut: () => void;
  onPaste: () => void;
  onToggleBloqueio: () => void;
  onMarkReposicaoCompareceu: () => void;
  onQuickReposicao: () => void;
  onClear: () => void;
}

export function CellContextMenu({
  x,
  y,
  alocacao,
  hasClipboard,
  selectedCount,
  onClose,
  onEdit,
  onCopy,
  onCut,
  onPaste,
  onToggleBloqueio,
  onMarkReposicaoCompareceu,
  onQuickReposicao,
  onClear,
}: CellContextMenuProps) {
  useEffect(() => {
    const close = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('click', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  const isReposicao =
    alocacao?.tipo_celula === 'aluno' && normalizeText(alocacao.modalidade) === 'reposicao';
  const isBlocked = alocacao?.tipo_celula === 'bloqueado';

  // Evita sair da borda direita/inferior
  const safeLeft = typeof window !== 'undefined' ? Math.min(x, window.innerWidth - 230) : x;
  const safeTop = typeof window !== 'undefined' ? Math.min(y, window.innerHeight - 310) : y;

  return (
    <div
      style={{ left: safeLeft, top: safeTop }}
      className="fixed z-50 w-56 rounded-lg border border-slate-200 bg-white py-1.5 text-sm shadow-xl"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={() => {
          onEdit();
          onClose();
        }}
        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100"
      >
        <Edit3 className="h-4 w-4 text-slate-500" />
        <span>{alocacao ? 'Editar célula' : 'Inserir aluno'}</span>
      </button>

      {isReposicao && alocacao?.reposicao_status !== 'compareceu' && (
        <button
          type="button"
          onClick={() => {
            onMarkReposicaoCompareceu();
            onClose();
          }}
          className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-emerald-700 hover:bg-emerald-50"
        >
          <CheckCircle2 className="h-4 w-4" />
          <span>Confirmar presença (Reposição)</span>
        </button>
      )}

      {alocacao?.tipo_celula === 'aluno' && !isReposicao && (
        <button
          type="button"
          onClick={() => {
            onQuickReposicao();
            onClose();
          }}
          className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100"
        >
          <CalendarClock className="h-4 w-4 text-red-600" />
          <span>Converter em Reposição</span>
        </button>
      )}

      <div className="my-1 border-t border-slate-100" />

      <button
        type="button"
        disabled={!alocacao && selectedCount <= 1}
        onClick={() => {
          onCopy();
          onClose();
        }}
        className="flex w-full items-center justify-between px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 disabled:opacity-40"
      >
        <span className="flex items-center gap-2.5">
          <Copy className="h-4 w-4 text-slate-500" />
          Copiar {selectedCount > 1 ? `(${selectedCount})` : ''}
        </span>
        <span className="text-[11px] text-slate-400">Ctrl+C</span>
      </button>

      <button
        type="button"
        disabled={!alocacao && selectedCount <= 1}
        onClick={() => {
          onCut();
          onClose();
        }}
        className="flex w-full items-center justify-between px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 disabled:opacity-40"
      >
        <span className="flex items-center gap-2.5">
          <Scissors className="h-4 w-4 text-slate-500" />
          Recortar {selectedCount > 1 ? `(${selectedCount})` : ''}
        </span>
        <span className="text-[11px] text-slate-400">Ctrl+X</span>
      </button>

      <button
        type="button"
        disabled={!hasClipboard}
        onClick={() => {
          onPaste();
          onClose();
        }}
        className="flex w-full items-center justify-between px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100 disabled:opacity-40"
      >
        <span className="flex items-center gap-2.5">
          <ClipboardPaste className="h-4 w-4 text-slate-500" />
          Colar aqui
        </span>
        <span className="text-[11px] text-slate-400">Ctrl+V</span>
      </button>

      <div className="my-1 border-t border-slate-100" />

      <button
        type="button"
        onClick={() => {
          onToggleBloqueio();
          onClose();
        }}
        className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100"
      >
        <Ban className="h-4 w-4 text-slate-500" />
        <span>{isBlocked ? 'Desbloquear vaga' : 'Bloquear vaga (X)'}</span>
      </button>

      <button
        type="button"
        disabled={!alocacao && selectedCount <= 1}
        onClick={() => {
          onClear();
          onClose();
        }}
        className="flex w-full items-center justify-between px-3 py-1.5 text-left text-red-700 hover:bg-red-50 disabled:opacity-40"
      >
        <span className="flex items-center gap-2.5">
          <Trash2 className="h-4 w-4" />
          Limpar {selectedCount > 1 ? `(${selectedCount})` : ''}
        </span>
        <span className="text-[11px] text-red-400">Del</span>
      </button>
    </div>
  );
}
