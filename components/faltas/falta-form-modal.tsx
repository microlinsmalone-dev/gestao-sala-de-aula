'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Check, UserCheck, X } from 'lucide-react';
import type { FaltaRegistro, SaveFaltaInput } from '@/types/sala';
import { getEducadorBadgeStyle, getHojeISO, normalizeText } from '@/lib/domain/mapa-rules';
import { getMesAnoFromDateISO } from '@/lib/domain/faltas-rules';

interface FaltaFormModalProps {
  open: boolean;
  falta: FaltaRegistro | null;
  mesAnoPadrao: string;
  studentSuggestions: string[];
  educadoresList: string[];
  alunoEducadorMap?: Record<string, string>;
  contagemPorAluno: Record<string, number>;
  onClose: () => void;
  onSave: (input: SaveFaltaInput, agendarDepois?: boolean) => Promise<void>;
}

export function FaltaFormModal({
  open,
  falta,
  mesAnoPadrao,
  studentSuggestions,
  educadoresList,
  alunoEducadorMap = {},
  contagemPorAluno,
  onClose,
  onSave,
}: FaltaFormModalProps) {
  const [nomeAluno, setNomeAluno] = useState('');
  const [dataFalta, setDataFalta] = useState(getHojeISO());
  const [educador, setEducador] = useState('');
  const [motivo, setMotivo] = useState('');
  const [historicoLancado, setHistoricoLancado] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    if (falta) {
      setNomeAluno(falta.nome_aluno);
      setDataFalta(falta.data_falta);
      setEducador(falta.educador || '');
      setMotivo(falta.motivo || '');
      setHistoricoLancado(falta.historico_lancado);
      setShowSuggestions(false);
    } else {
      const hoje = getHojeISO();
      const defaultDate = hoje.startsWith(mesAnoPadrao) ? hoje : `${mesAnoPadrao}-01`;
      setNomeAluno('');
      setDataFalta(defaultDate);
      setEducador('');
      setMotivo('');
      setHistoricoLancado(false);
      setShowSuggestions(false);
    }
    setActiveSuggestionIdx(0);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
  }, [open, falta, mesAnoPadrao, educadoresList]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filteredSuggestions = useMemo(() => {
    const q = normalizeText(nomeAluno);
    if (!q || q.length < 2) return [];
    const exactMatch = studentSuggestions.some((s) => normalizeText(s) === q);
    if (exactMatch) return [];
    return studentSuggestions.filter((s) => normalizeText(s).includes(q)).slice(0, 7);
  }, [nomeAluno, studentSuggestions]);

  if (!open) return null;

  const qtdMesAtual = nomeAluno.trim()
    ? contagemPorAluno[normalizeText(nomeAluno)] || 0
    : 0;

  const submit = async (agendarDepois: boolean) => {
    if (!nomeAluno.trim() || !dataFalta) return;
    setSaving(true);
    try {
      await onSave(
        {
          mes_ano: getMesAnoFromDateISO(dataFalta),
          nome_aluno: nomeAluno.trim(),
          data_falta: dataFalta,
          educador: educador.trim() || null,
          motivo: motivo.trim() || null,
          historico_lancado: historicoLancado,
        },
        agendarDepois
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/90 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {falta ? 'Editar Registro de Falta' : 'Registrar Falta'}
            </h2>
            <p className="text-xs text-slate-500">
              Autocomplete integrado ao Mapa de Aula e às Fichas
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit(false);
          }}
          className="space-y-4 px-5 pt-4 pb-5"
        >
          <div className="relative">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Nome do Aluno
              </label>
              {qtdMesAtual > 0 && (
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    qtdMesAtual >= 2
                      ? 'bg-red-100 text-red-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  Já possui {qtdMesAtual} falta{qtdMesAtual > 1 ? 's' : ''} neste mês
                </span>
              )}
            </div>
            <input
              ref={inputRef}
              type="text"
              value={nomeAluno}
              onChange={(e) => {
                const val = e.target.value;
                setNomeAluno(val);
                if (!falta) {
                  const mapped = alunoEducadorMap[normalizeText(val)];
                  if (mapped) setEducador(mapped);
                }
                setShowSuggestions(true);
                setActiveSuggestionIdx(0);
              }}
              onFocus={() => setShowSuggestions(true)}
              onKeyDown={(e) => {
                if (showSuggestions && filteredSuggestions.length > 0) {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveSuggestionIdx((i) => (i + 1) % filteredSuggestions.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveSuggestionIdx((i) =>
                      i === 0 ? filteredSuggestions.length - 1 : i - 1
                    );
                  } else if (e.key === 'Tab' || e.key === 'Enter') {
                    e.preventDefault();
                    const chosen = filteredSuggestions[activeSuggestionIdx];
                    setNomeAluno(chosen);
                    if (!falta) {
                      const mapped = alunoEducadorMap[normalizeText(chosen)];
                      if (mapped) setEducador(mapped);
                    }
                    setShowSuggestions(false);
                  }
                }
              }}
              placeholder="Digite o nome do aluno..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50/40 px-3 py-2 text-sm text-slate-900 focus:border-microlins-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-microlins-blue/20"
            />

            {showSuggestions && filteredSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                {filteredSuggestions.map((sug, idx) => (
                  <button
                    key={sug}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setNomeAluno(sug);
                      if (!falta) {
                        const mapped = alunoEducadorMap[normalizeText(sug)];
                        if (mapped) setEducador(mapped);
                      }
                      setShowSuggestions(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-sm ${
                      idx === activeSuggestionIdx
                        ? 'bg-microlins-blue/10 font-medium text-microlins-blue'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{sug}</span>
                    {idx === activeSuggestionIdx && (
                      <span className="text-[10px] font-medium uppercase text-slate-400">
                        Tab / Enter
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <Calendar className="h-3.5 w-3.5" />
                Data da Falta
              </label>
              <input
                type="date"
                value={dataFalta}
                onChange={(e) => setDataFalta(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 bg-slate-50/40 px-3 py-2 text-sm text-slate-900 focus:border-microlins-blue focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Educador / Instrutor
              </label>
              <select
                value={educador}
                onChange={(e) => setEducador(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50/40 px-3 py-2 text-sm text-slate-900 focus:border-microlins-blue focus:bg-white focus:outline-none"
              >
                <option value="">Sem educador</option>
                {educadoresList.map((ed) => (
                  <option key={ed} value={ed}>
                    {ed}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {educadoresList.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {educadoresList.map((ed) => {
                const active = normalizeText(educador) === normalizeText(ed);
                const badge = getEducadorBadgeStyle(ed);
                return (
                  <button
                    key={ed}
                    type="button"
                    onClick={() => setEducador(active ? '' : ed)}
                    style={active ? { backgroundColor: badge.bg, color: badge.text } : undefined}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-slate-900/20 shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" />}
                    {ed}
                  </button>
                );
              })}
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Motivo da Falta (opcional)
            </label>
            <input
              type="text"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex.: Viagem, atestado, não justificou..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50/40 px-3 py-2 text-sm text-slate-900 focus:border-microlins-blue focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
            <div>
              <div className="text-xs font-semibold text-slate-800">Histórico lançado</div>
              <div className="text-[11px] text-slate-500">
                Indica se a falta já foi registrada no sistema/histórico da escola
              </div>
            </div>
            <button
              type="button"
              onClick={() => setHistoricoLancado((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-bold transition-colors ${
                historicoLancado
                  ? 'border-emerald-300 bg-emerald-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5" />
              {historicoLancado ? 'Sim' : 'Não'}
            </button>
          </div>

          <div className="-mx-5 -mb-5 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/90 px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            {!falta && (
              <button
                type="button"
                disabled={saving || !nomeAluno.trim() || !dataFalta}
                onClick={() => submit(true)}
                className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-1.5 text-sm font-semibold text-microlins-blue hover:bg-blue-100 disabled:opacity-50"
              >
                Salvar e Agendar
              </button>
            )}
            <button
              type="submit"
              disabled={saving || !nomeAluno.trim() || !dataFalta}
              className="rounded-lg bg-microlins-blue px-4 py-1.5 text-sm font-semibold text-white hover:bg-microlins-blue-dark disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
