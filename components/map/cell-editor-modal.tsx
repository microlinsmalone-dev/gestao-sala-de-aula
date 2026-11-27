'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Ban, Calendar, Check, Trash2, X } from 'lucide-react';
import type { Alocacao, AtributoConfig, ReposicaoStatus, Turno } from '@/types/sala';
import type { SaveAlocacaoInput } from '@/lib/hooks/useClassroomMap';
import { addDaysISO, getHojeISO, normalizeText } from '@/lib/domain/mapa-rules';

interface CellEditorModalProps {
  open: boolean;
  turno: Turno | null;
  linha: number;
  alocacao: Alocacao | null;
  atributosConfig: AtributoConfig[];
  studentSuggestions: string[];
  alunoNovoDiasPadrao: number;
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
  onClose,
  onSave,
  onClear,
}: CellEditorModalProps) {
  const [nomeAluno, setNomeAluno] = useState('');
  const [modalidade, setModalidade] = useState('Normal');
  const [atributos, setAtributos] = useState<string[]>([]);
  const [observacao, setObservacao] = useState('');
  const [dataReposicao, setDataReposicao] = useState('');
  const [reposicaoStatus, setReposicaoStatus] = useState<ReposicaoStatus>('pendente');
  const [alunoNovoExpira, setAlunoNovoExpira] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(0);
  const [saving, setSaving] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  const modalidades = useMemo(
    () => atributosConfig.filter((a) => a.categoria === 'modalidade' && a.ativo),
    [atributosConfig]
  );
  const atributosList = useMemo(
    () => atributosConfig.filter((a) => a.categoria === 'atributo' && a.ativo),
    [atributosConfig]
  );

  useEffect(() => {
    if (!open) return;
    if (alocacao && alocacao.tipo_celula === 'aluno') {
      setNomeAluno(alocacao.nome_aluno || '');
      setModalidade(alocacao.modalidade || 'Normal');
      setAtributos(Array.isArray(alocacao.atributos) ? alocacao.atributos : []);
      setObservacao(alocacao.observacao || '');
      setDataReposicao(alocacao.data_reposicao || '');
      setReposicaoStatus(alocacao.reposicao_status || 'pendente');
      setAlunoNovoExpira(
        alocacao.aluno_novo_expira_em ||
          (alocacao.aluno_novo_inicio
            ? addDaysISO(alocacao.aluno_novo_inicio, alunoNovoDiasPadrao)
            : '')
      );
    } else {
      setNomeAluno('');
      setModalidade('Normal');
      setAtributos([]);
      setObservacao('');
      setDataReposicao(getHojeISO());
      setReposicaoStatus('pendente');
      setAlunoNovoExpira('');
    }
    setShowSuggestions(false);
    setActiveSuggestionIdx(0);
    setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 30);
  }, [open, alocacao, alunoNovoDiasPadrao]);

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
    setSaving(true);
    try {
      await onSave({
        turno_id: turno.id,
        linha,
        tipo_celula: 'aluno',
        nome_aluno: nomeAluno.trim(),
        modalidade,
        atributos,
        observacao: observacao.trim() || null,
        data_reposicao: requerData ? dataReposicao || null : null,
        reposicao_status: isReposicao ? reposicaoStatus : null,
        aluno_novo_inicio: hasAlunoNovo ? alocacao?.aluno_novo_inicio || getHojeISO() : null,
        aluno_novo_expira_em: hasAlunoNovo ? alunoNovoExpira || null : null,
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
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {turno.dia_semana} · {turno.horario} · Posição {linha}
            </h2>
            {(turno.subtitulo || turno.educador) && (
              <p className="text-xs text-slate-500">
                {[turno.subtitulo, turno.educador ? `Educador: ${turno.educador}` : null]
                  .filter(Boolean)
                  .join(' — ')}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 p-5">
          {/* Nome do Aluno com Autocomplete */}
          <div className="relative">
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                } else if (e.key === 'Escape') {
                  onClose();
                }
              }}
              placeholder="Digite o nome (autocomplete ativo)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-microlins-blue focus:outline-none focus:ring-2 focus:ring-microlins-blue/20"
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
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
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
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-red-200 bg-red-50/50 p-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-red-800">
                  <Calendar className="h-3.5 w-3.5" />
                  Data ({modalidade})
                </label>
                <input
                  type="date"
                  value={dataReposicao}
                  onChange={(e) => setDataReposicao(e.target.value)}
                  className="w-full rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
                />
              </div>
              {isReposicao && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-red-800">
                    Status da Reposição
                  </label>
                  <select
                    value={reposicaoStatus}
                    onChange={(e) => setReposicaoStatus(e.target.value as ReposicaoStatus)}
                    className="w-full rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-red-500 focus:outline-none"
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
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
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
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-all ${
                      selected
                        ? 'shadow-sm'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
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

          {/* Observação */}
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Observação (opcional)
            </label>
            <input
              type="text"
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex.: Book 2, 13:00, Celular, Notebook, prof. Pyetra"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-microlins-blue focus:outline-none"
            />
          </div>

          {/* Rodapé */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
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
