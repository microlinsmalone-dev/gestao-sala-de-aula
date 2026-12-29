'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Calendar, Check, Clock, Laptop, Trash2, X } from 'lucide-react';
import type { Alocacao, AtributoConfig, ReposicaoStatus, Turno } from '@/types/sala';
import type { SaveAlocacaoInput } from '@/lib/hooks/useClassroomMap';
import {
  addDaysISO,
  composeOnlineObservacao,
  extractOnlineSlotInfo,
  getEducadorBadgeStyle,
  getHojeISO,
  normalizeText,
} from '@/lib/domain/mapa-rules';

const EDUCADORES_PADRAO = ['Andrey', 'Cleber', 'Malone', 'Pyetra'];

const ONLINE_HORARIOS_RAPIDOS = [
  '08:00',
  '09:00',
  '10:00',
  '12:00',
  '14:00',
  '16:00',
  '18:00',
  '19:00',
  '20:00',
];

const ONLINE_DISPOSITIVOS_RAPIDOS = ['Celular', 'Notebook', 'Computador'];

interface CellEditorModalProps {
  open: boolean;
  turno: Turno | null;
  linha: number;
  alocacao: Alocacao | null;
  atributosConfig: AtributoConfig[];
  studentSuggestions: string[];
  alunoNovoDiasPadrao: number;
  isOnlineSala?: boolean;
  initialTypedText?: string | null;
  onClose: () => void;
  onSave: (input: SaveAlocacaoInput) => Promise<void>;
  onClear: () => Promise<void>;
}

export function CellEditorModal({
  open,
  turno,
  linha,
  alocacao,
  atributosConfig,
  studentSuggestions,
  alunoNovoDiasPadrao,
  isOnlineSala = false,
  initialTypedText = null,
  onClose,
  onSave,
  onClear,
}: CellEditorModalProps) {
  const [nomeAluno, setNomeAluno] = useState('');
  const [modalidade, setModalidade] = useState('Normal');
  const [atributos, setAtributos] = useState<string[]>([]);
  const [observacao, setObservacao] = useState('');
  const [horarioOnline, setHorarioOnline] = useState('');
  const [dispositivoOnline, setDispositivoOnline] = useState('');
  const [dataReposicao, setDataReposicao] = useState('');
  const [reposicaoStatus, setReposicaoStatus] = useState<ReposicaoStatus>('pendente');
  const [alunoNovoExpira, setAlunoNovoExpira] = useState('');
  const [educador, setEducador] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  const modalidades = useMemo(
    () => atributosConfig.filter((a) => a.categoria === 'modalidade' && a.ativo),
    [atributosConfig]
  );
  const atributosList = useMemo(
    () =>
      atributosConfig.filter(
        (a) =>
          a.categoria === 'atributo' &&
          a.ativo &&
          normalizeText(a.nome) !== 'revezamento'
      ),
    [atributosConfig]
  );

  useEffect(() => {
    if (!open) return;
    if (initialTypedText) {
      setNomeAluno(initialTypedText);
      setModalidade(isOnlineSala ? 'Online' : 'Normal');
      setAtributos([]);
      setObservacao('');
      setHorarioOnline('');
      setDispositivoOnline('');
      setDataReposicao(getHojeISO());
      setReposicaoStatus('pendente');
      setAlunoNovoExpira('');
      setEducador('');
      setShowSuggestions(true);
    } else if (alocacao && alocacao.tipo_celula === 'aluno') {
      setNomeAluno(alocacao.nome_aluno || '');
      setModalidade(alocacao.modalidade || (isOnlineSala ? 'Online' : 'Normal'));
      setAtributos(Array.isArray(alocacao.atributos) ? alocacao.atributos : []);
      setEducador(alocacao.educador || '');
      const obsRaw = alocacao.observacao || '';
      setObservacao(obsRaw);
      if (isOnlineSala) {
        const parsed = extractOnlineSlotInfo(obsRaw);
        setHorarioOnline(parsed.horario);
        setDispositivoOnline(parsed.complemento);
      } else {
        setHorarioOnline('');
        setDispositivoOnline('');
      }
      setDataReposicao(alocacao.data_reposicao || '');
      setReposicaoStatus(alocacao.reposicao_status || 'pendente');
      setAlunoNovoExpira(
        alocacao.aluno_novo_expira_em ||
          (alocacao.aluno_novo_inicio
            ? addDaysISO(alocacao.aluno_novo_inicio, alunoNovoDiasPadrao)
            : '')
      );
      setShowSuggestions(false);
    } else {
      setNomeAluno('');
      setModalidade(isOnlineSala ? 'Online' : 'Normal');
      setAtributos([]);
      setObservacao('');
      setHorarioOnline('');
      setDispositivoOnline('');
      setDataReposicao(getHojeISO());
      setReposicaoStatus('pendente');
      setAlunoNovoExpira('');
      setEducador('');
      setShowSuggestions(false);
    }
    setActiveSuggestionIdx(0);
    setTimeout(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      if (initialTypedText) {
        const len = initialTypedText.length;
        el.setSelectionRange(len, len);
      } else {
        el.select();
      }
    }, 30);
  }, [open, alocacao, alunoNovoDiasPadrao, isOnlineSala, initialTypedText]);

  const filteredSuggestions = useMemo(() => {
    const q = normalizeText(nomeAluno);
    if (!q || q.length < 2) return [];
    const exactMatch = studentSuggestions.some((s) => normalizeText(s) === q);
    if (exactMatch) return [];
    return studentSuggestions
      .filter((s) => normalizeText(s).includes(q))
      .slice(0, 7);
  }, [nomeAluno, studentSuggestions]);

  if (!open || !turno) return null;

  const isReposicao = normalizeText(modalidade) === 'reposicao';
  const requerData =
    isReposicao ||
    modalidades.some(
      (m) => normalizeText(m.nome) === normalizeText(modalidade) && m.requer_data
    );
  const hasAlunoNovo = atributos.some((a) => normalizeText(a) === 'aluno novo');

  const toggleAtributo = (nome: string) => {
    setAtributos((prev) => {
      const exists = prev.some((x) => normalizeText(x) === normalizeText(nome));
      if (exists) {
        return prev.filter((x) => normalizeText(x) !== normalizeText(nome));
      }
      if (normalizeText(nome) === 'aluno novo' && !alunoNovoExpira) {
        setAlunoNovoExpira(addDaysISO(getHojeISO(), alunoNovoDiasPadrao));
      }
      return [...prev, nome];
    });
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!nomeAluno.trim()) return;
    const obsFinal = isOnlineSala
      ? composeOnlineObservacao(horarioOnline, dispositivoOnline)
      : observacao.trim() || null;

    setSaving(true);
    try {
      await onSave({
        turno_id: turno.id,
        linha,
        tipo_celula: 'aluno',
        nome_aluno: nomeAluno.trim(),
        modalidade,
        atributos,
        observacao: obsFinal,
        data_reposicao: requerData ? dataReposicao || null : null,
        reposicao_status: isReposicao ? reposicaoStatus : null,
        aluno_novo_inicio: hasAlunoNovo ? alocacao?.aluno_novo_inicio || getHojeISO() : null,
        aluno_novo_expira_em: hasAlunoNovo ? alunoNovoExpira || null : null,
        educador: educador.trim() || null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleBlock = async () => {
    setSaving(true);
    try {
      await onSave({
        turno_id: turno.id,
        linha,
        tipo_celula: 'bloqueado',
        nome_aluno: null,
        modalidade: 'Normal',
        atributos: [],
        observacao: null,
        data_reposicao: null,
        reposicao_status: null,
        aluno_novo_inicio: null,
        aluno_novo_expira_em: null,
        educador: null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    try {
      await onClear();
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
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between border-b border-slate-200 bg-slate-50/90 px-5 py-3.5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                {turno.dia_semana} · {turno.horario}
              </h2>
            </div>
            {(turno.subtitulo || turno.educador) && (
              <p className="mt-0.5 text-xs text-slate-500">
                {[turno.subtitulo, turno.educador ? `Educador: ${turno.educador}` : null]
                  .filter(Boolean)
                  .join(' — ')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          onSubmit={handleSave}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
              e.preventDefault();
              handleSave();
            }
          }}
          className="space-y-4 px-5 pt-4 pb-5"
        >
          {/* Nome do Aluno com Autocomplete */}
          <div className="relative">
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Nome do Aluno
            </label>
            <input
              ref={inputRef}
              type="text"
              value={nomeAluno}
              onChange={(e) => {
                setNomeAluno(e.target.value);
                setShowSuggestions(true);
                setActiveSuggestionIdx(0);
              }}
              onFocus={() => setShowSuggestions(true)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  return;
                }
                if (e.key === 'Escape') {
                  if (showSuggestions && filteredSuggestions.length > 0) {
                    e.stopPropagation();
                    setShowSuggestions(false);
                  } else {
                    onClose();
                  }
                  return;
                }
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
                    setNomeAluno(filteredSuggestions[activeSuggestionIdx]);
                    setShowSuggestions(false);
                  }
                }
              }}
              placeholder="Digite o nome (autocomplete ativo)..."
              className="w-full rounded-lg border border-slate-300 bg-slate-50/40 px-3 py-2 text-sm text-slate-900 transition-colors focus:border-microlins-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-microlins-blue/20"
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

          {/* Modalidade */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Modalidade
            </label>
            <div className="flex flex-wrap gap-1.5">
              {modalidades.map((m) => {
                const selected = normalizeText(modalidade) === normalizeText(m.nome);
                return (
                  <button
                    key={m.nome}
                    type="button"
                    onClick={() => setModalidade(m.nome)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all ${
                      selected
                        ? 'border-microlins-blue bg-microlins-blue text-white shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {selected && <Check className="h-3 w-3" />}
                    {m.nome}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Data de Reposição / Aula Teste */}
          {requerData && (
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
                  <Calendar className="h-3.5 w-3.5 text-slate-500" />
                  Data ({modalidade})
                </label>
                <input
                  type="date"
                  value={dataReposicao}
                  onChange={(e) => setDataReposicao(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-microlins-blue focus:outline-none"
                />
              </div>
              {isReposicao && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Status da Reposição
                  </label>
                  <select
                    value={reposicaoStatus}
                    onChange={(e) => setReposicaoStatus(e.target.value as ReposicaoStatus)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-microlins-blue focus:outline-none"
                  >
                    <option value="pendente">Pendente</option>
                    <option value="compareceu">Compareceu</option>
                    <option value="faltou">Faltou na reposição</option>
                  </select>
                </div>
              )}
            </div>
          )}

          {/* Atributos */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Atributos
            </label>
            <div className="flex flex-wrap gap-1.5">
              {atributosList.map((attr) => {
                const selected = atributos.some(
                  (x) => normalizeText(x) === normalizeText(attr.nome)
                );
                return (
                  <button
                    key={attr.nome}
                    type="button"
                    onClick={() => toggleAtributo(attr.nome)}
                    style={
                      selected
                        ? { backgroundColor: attr.cor_bg, color: attr.cor_texto, borderColor: attr.cor_texto }
                        : undefined
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all ${
                      selected
                        ? 'shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {selected && <Check className="h-3 w-3" />}
                    {attr.nome}
                  </button>
                );
              })}
            </div>
          </div>

          {hasAlunoNovo && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="text-xs font-medium text-slate-700">
                Selo Aluno Novo ativo até:
              </span>
              <input
                type="date"
                value={alunoNovoExpira}
                onChange={(e) => setAlunoNovoExpira(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800"
              />
            </div>
          )}

          {/* Educador responsável pelo aluno */}
          <div>
            <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Educador responsável
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EDUCADORES_PADRAO.map((ed) => {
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
              {educador.trim() &&
                !EDUCADORES_PADRAO.some((d) => normalizeText(d) === normalizeText(educador)) && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                    {educador}
                    <button
                      type="button"
                      onClick={() => setEducador('')}
                      className="text-slate-400 hover:text-slate-700"
                      aria-label="Limpar educador"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
            </div>
          </div>

          {/* Horário e Dispositivo (Aula Online) ou Observação padrão */}
          {isOnlineSala ? (
            <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <Clock className="h-3.5 w-3.5" />
                    Horário Online
                  </label>
                  <input
                    type="time"
                    value={horarioOnline}
                    onChange={(e) => setHorarioOnline(e.target.value)}
                    className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {ONLINE_HORARIOS_RAPIDOS.map((h) => {
                    const active = horarioOnline === h;
                    return (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setHorarioOnline(active ? '' : h)}
                        className={`rounded-md border px-2 py-0.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-slate-900 bg-[#434343] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {h}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <Laptop className="h-3.5 w-3.5" />
                  Dispositivo / Observação
                </label>
                <div className="mb-1.5 flex flex-wrap gap-1.5">
                  {ONLINE_DISPOSITIVOS_RAPIDOS.map((disp) => {
                    const active = normalizeText(dispositivoOnline) === normalizeText(disp);
                    return (
                      <button
                        key={disp}
                        type="button"
                        onClick={() => setDispositivoOnline(active ? '' : disp)}
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-microlins-blue bg-microlins-blue text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {disp}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  value={dispositivoOnline}
                  onChange={(e) => setDispositivoOnline(e.target.value)}
                  placeholder="Ex.: Celular, Notebook ou complemento..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-microlins-blue focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Observação (opcional)
              </label>
              <input
                type="text"
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-slate-50/40 px-3 py-2 text-sm text-slate-900 transition-colors focus:border-microlins-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-microlins-blue/20"
              />
            </div>
          )}

          {/* Rodapé */}
          <div className="-mx-5 -mb-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/90 px-5 py-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleBlock}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Ban className="h-3.5 w-3.5" />
                Bloquear vaga (X)
              </button>
              {alocacao && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleClear}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remover
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || !nomeAluno.trim()}
                className="rounded-lg bg-microlins-blue px-4 py-1.5 text-sm font-medium text-white hover:bg-microlins-blue-dark disabled:opacity-50"
              >
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
