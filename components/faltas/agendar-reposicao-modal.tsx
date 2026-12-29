'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, MapPin, X } from 'lucide-react';
import type { Alocacao, FaltaRegistro, Sala, Turno } from '@/types/sala';
import { calcularResumoTurno, formatarDataCurta, getHojeISO } from '@/lib/domain/mapa-rules';
import { encontrarPrimeiraLinhaLivre } from '@/lib/domain/faltas-rules';

interface AgendarReposicaoModalProps {
  open: boolean;
  falta: FaltaRegistro | null;
  salas: Sala[];
  turnos: Turno[];
  alocacoes: Alocacao[];
  preferOnline?: boolean;
  motivoSugestaoOnline?: string;
  onClose: () => void;
  onConfirm: (falta: FaltaRegistro, turnoId: string, dataReposicao: string) => Promise<void>;
}

export function AgendarReposicaoModal({
  open,
  falta,
  salas,
  turnos,
  alocacoes,
  preferOnline = false,
  motivoSugestaoOnline,
  onClose,
  onConfirm,
}: AgendarReposicaoModalProps) {
  const [selectedSalaId, setSelectedSalaId] = useState<string>('');
  const [selectedTurnoId, setSelectedTurnoId] = useState<string>('');
  const [dataReposicao, setDataReposicao] = useState<string>(getHojeISO());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !falta) return;
    const salaOnline = preferOnline ? salas.find((s) => s.tipo === 'online') : undefined;
    setSelectedSalaId(salaOnline?.id || salas[0]?.id || '');
    setSelectedTurnoId('');
    setDataReposicao(falta.reposicao_data || getHojeISO());
  }, [open, falta, salas, preferOnline]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const alocByTurno = useMemo(() => {
    const map = new Map<string, Alocacao[]>();
    for (const a of alocacoes) {
      const list = map.get(a.turno_id) || [];
      list.push(a);
      map.set(a.turno_id, list);
    }
    return map;
  }, [alocacoes]);

  const turnosDaSala = useMemo(() => {
    return turnos
      .filter((t) => !selectedSalaId || t.sala_id === selectedSalaId)
      .map((t) => {
        const list = alocByTurno.get(t.id) || [];
        const resumo = calcularResumoTurno(t, list, getHojeISO());
        const primeiraLivre = encontrarPrimeiraLinhaLivre(t, list);
        return {
          turno: t,
          vagasLivres: resumo.vagasLivres,
          primeiraLivre,
        };
      });
  }, [turnos, selectedSalaId, alocByTurno]);

  if (!open || !falta) return null;

  const handleConfirm = async () => {
    if (!selectedTurnoId || !dataReposicao) return;
    setSaving(true);
    try {
      await onConfirm(falta, selectedTurnoId, dataReposicao);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 bg-slate-50/90 px-5 py-3.5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <CalendarClock className="h-4 w-4 text-microlins-blue" />
              Agendar Reposição no Mapa de Aula
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Aluno: <strong>{falta.nome_aluno}</strong> · Falta em{' '}
              <strong>{formatarDataCurta(falta.data_falta)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {preferOnline && motivoSugestaoOnline && (
            <div className="rounded-xl border border-blue-200 bg-blue-50/80 px-3.5 py-2 text-xs text-blue-900">
              <strong>Sugestão automática:</strong> {motivoSugestaoOnline}
            </div>
          )}

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {salas.map((sala) => {
                const active = selectedSalaId === sala.id;
                return (
                  <button
                    key={sala.id}
                    type="button"
                    onClick={() => {
                      setSelectedSalaId(sala.id);
                      setSelectedTurnoId('');
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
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

            <div>
              <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Data da Reposição
              </label>
              <input
                type="date"
                value={dataReposicao}
                onChange={(e) => setDataReposicao(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-microlins-blue focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Escolha um horário com vaga livre
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {turnosDaSala.map(({ turno, vagasLivres, primeiraLivre }) => {
                const disabled = primeiraLivre === null;
                const selected = selectedTurnoId === turno.id;
                return (
                  <button
                    key={turno.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setSelectedTurnoId(turno.id)}
                    className={`flex items-center justify-between rounded-xl border p-3 text-left transition-all ${
                      disabled
                        ? 'cursor-not-allowed border-slate-200 bg-slate-50 opacity-50'
                        : selected
                          ? 'border-microlins-blue bg-blue-50 ring-2 ring-microlins-blue/25'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {turno.dia_semana} · {turno.horario}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {[turno.subtitulo, turno.educador].filter(Boolean).join(' · ') ||
                          'Horário regular'}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold ${
                        disabled
                          ? 'bg-slate-200 text-slate-600'
                          : selected
                            ? 'bg-microlins-blue text-white'
                            : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {selected ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <MapPin className="h-3 w-3" />
                      )}
                      {disabled ? 'Lotado' : `${vagasLivres} vaga${vagasLivres > 1 ? 's' : ''}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/90 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving || !selectedTurnoId || !dataReposicao}
            onClick={handleConfirm}
            className="rounded-lg bg-microlins-blue px-4 py-1.5 text-sm font-semibold text-white hover:bg-microlins-blue-dark disabled:opacity-50"
          >
            {saving ? 'Agendando...' : 'Confirmar no Mapa'}
          </button>
        </div>
      </div>
    </div>
  );
}
