'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Clock,
  Edit3,
  Loader2,
  Palette,
  Plus,
  RotateCcw,
  Save,
  Settings2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useConfiguracoes } from '@/lib/hooks/useConfiguracoes';
import { DEFAULT_DAY_COLORS, DIAS_SEMANA_ORDEM } from '@/lib/domain/mapa-rules';
import type { ConfiguracaoMapa, Sala, TipoSala, Turno } from '@/types/sala';
import { SetupBanner } from '@/components/ui/setup-banner';
import { useToast } from '@/components/ui/toast';

type ConfigTab = 'regras' | 'salas' | 'turnos';

export default function ConfiguracoesPage() {
  const {
    loading,
    schemaReady,
    schemaMessage,
    error,
    salas,
    turnos,
    config,
    refresh,
    saveSala,
    deleteSala,
    saveTurno,
    deleteTurno,
    saveConfig,
  } = useConfiguracoes();

  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState<ConfigTab>('regras');
  const [cfgDraft, setCfgDraft] = useState<ConfiguracaoMapa>(config);
  const [savingCfg, setSavingCfg] = useState(false);

  // Nova sala & Edição de sala
  const [novaSalaNome, setNovaSalaNome] = useState('');
  const [novaSalaTipo, setNovaSalaTipo] = useState<TipoSala>('grade');
  const [novaSalaCap, setNovaSalaCap] = useState(16);
  const [editingSalaId, setEditingSalaId] = useState<string | null>(null);
  const [editSalaDraft, setEditSalaDraft] = useState<{
    nome: string;
    tipo: TipoSala;
    capacidade_padrao: number;
  }>({ nome: '', tipo: 'grade', capacidade_padrao: 16 });

  // Turnos
  const [turnoSalaId, setTurnoSalaId] = useState('');
  const [showNovoTurno, setShowNovoTurno] = useState(false);
  const [turnoDia, setTurnoDia] = useState('SEGUNDA');
  const [turnoHorario, setTurnoHorario] = useState('14H - 16H');
  const [turnoSubtitulo, setTurnoSubtitulo] = useState('');
  const [turnoEducador, setTurnoEducador] = useState('');
  const [turnoCap, setTurnoCap] = useState(16);
  const [turnoBloco, setTurnoBloco] = useState(0);

  const [editingTurnoId, setEditingTurnoId] = useState<string | null>(null);
  const [editTurnoDraft, setEditTurnoDraft] = useState<{
    dia_semana: string;
    horario: string;
    subtitulo: string;
    educador: string;
    capacidade: number;
    bloco_ordem: number;
    ordem: number;
  }>({
    dia_semana: 'SEGUNDA',
    horario: '',
    subtitulo: '',
    educador: '',
    capacidade: 16,
    bloco_ordem: 0,
    ordem: 0,
  });

  // Confirmação modal (substitui window.confirm)
  const [confirmDelete, setConfirmDelete] = useState<
    | { kind: 'sala'; sala: Sala }
    | { kind: 'turno'; turno: Turno }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setCfgDraft(config);
  }, [config]);

  useEffect(() => {
    if (salas.length > 0 && !salas.some((s) => s.id === turnoSalaId)) {
      setTurnoSalaId(salas[0].id);
    }
  }, [salas, turnoSalaId]);

  const turnosDaSalaSelecionada = useMemo(
    () =>
      turnos
        .filter((t) => t.sala_id === turnoSalaId)
        .sort((a, b) => a.bloco_ordem - b.bloco_ordem || a.ordem - b.ordem),
    [turnos, turnoSalaId]
  );

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-microlins-blue" />
        <span>Carregando configurações...</span>
      </div>
    );
  }

  if (!schemaReady) {
    return <SetupBanner message={schemaMessage} onRetry={refresh} />;
  }

  const handleSaveCfg = async () => {
    setSavingCfg(true);
    try {
      await saveConfig(cfgDraft);
      showToast('Configurações salvas.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar configurações.', 'error');
    } finally {
      setSavingCfg(false);
    }
  };

  const handleAddSala = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novaSalaNome.trim()) return;
    try {
      await saveSala({
        nome: novaSalaNome.trim(),
        tipo: novaSalaTipo,
        capacidade_padrao: novaSalaCap,
      });
      setNovaSalaNome('');
      showToast('Sala criada.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar sala.', 'error');
    }
  };

  const handleSaveEditSala = async (sala: Sala) => {
    if (!editSalaDraft.nome.trim()) return;
    try {
      await saveSala({
        id: sala.id,
        nome: editSalaDraft.nome.trim(),
        tipo: editSalaDraft.tipo,
        capacidade_padrao: editSalaDraft.capacidade_padrao,
      });
      setEditingSalaId(null);
      showToast('Sala atualizada.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar sala.', 'error');
    }
  };

  const handleAddTurno = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turnoSalaId || !turnoHorario.trim()) return;
    try {
      const turnosNoBloco = turnosDaSalaSelecionada.filter(
        (t) => t.bloco_ordem === turnoBloco
      );
      await saveTurno({
        sala_id: turnoSalaId,
        dia_semana: turnoDia,
        horario: turnoHorario.trim(),
        subtitulo: turnoSubtitulo.trim() || null,
        educador: turnoEducador.trim() || null,
        capacidade: turnoCap,
        bloco_ordem: turnoBloco,
        ordem: turnosNoBloco.length,
      });
      setTurnoSubtitulo('');
      setShowNovoTurno(false);
      showToast('Turno adicionado.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao adicionar turno.', 'error');
    }
  };

  const handleSaveEditTurno = async (turno: Turno) => {
    if (!editTurnoDraft.horario.trim()) return;
    try {
      await saveTurno({
        id: turno.id,
        sala_id: turno.sala_id,
        dia_semana: editTurnoDraft.dia_semana,
        horario: editTurnoDraft.horario.trim(),
        subtitulo: editTurnoDraft.subtitulo.trim() || null,
        educador: editTurnoDraft.educador.trim() || null,
        capacidade: editTurnoDraft.capacidade,
        bloco_ordem: editTurnoDraft.bloco_ordem,
        ordem: editTurnoDraft.ordem,
      });
      setEditingTurnoId(null);
      showToast('Turno atualizado.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao atualizar turno.', 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      if (confirmDelete.kind === 'sala') {
        await deleteSala(confirmDelete.sala.id);
        showToast('Sala removida.', 'info');
      } else {
        await deleteTurno(confirmDelete.turno.id);
        showToast('Turno removido.', 'info');
      }
      setConfirmDelete(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao remover registro.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-3">
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {error}
        </div>
      )}

      {/* Navegação por Abas */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('regras')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === 'regras'
                ? 'bg-microlins-blue text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            Regras e Cores
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('salas')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === 'salas'
                ? 'bg-microlins-blue text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Settings2 className="h-3.5 w-3.5" />
            Salas ({salas.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('turnos')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === 'turnos'
                ? 'bg-microlins-blue text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            Turnos / Horários ({turnos.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/importar/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Importar .xlsx
          </Link>

          {activeTab === 'regras' && (
            <button
              type="button"
              disabled={savingCfg}
              onClick={handleSaveCfg}
              className="inline-flex items-center gap-1.5 rounded-lg bg-microlins-blue px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-microlins-blue-dark disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              {savingCfg ? 'Salvando...' : 'Salvar Regras'}
            </button>
          )}
        </div>
      </div>

      {/* Aba 1: Regras Gerais e Cores */}
      {activeTab === 'regras' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h1 className="text-sm font-bold uppercase tracking-wider text-slate-700">
              Prazos e Limites de Alerta
            </h1>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Expiração automática Aluno Novo (dias)
                </label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={cfgDraft.aluno_novo_dias}
                  onChange={(e) =>
                    setCfgDraft((p) => ({ ...p, aluno_novo_dias: Number(e.target.value) || 30 }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-microlins-blue focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Alerta Amarelo de Faltas / mês
                </label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={cfgDraft.alerta_faltas_atencao}
                  onChange={(e) =>
                    setCfgDraft((p) => ({
                      ...p,
                      alerta_faltas_atencao: Number(e.target.value) || 2,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-microlins-blue focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Alerta Vermelho de Faltas / mês
                </label>
                <input
                  type="number"
                  min={2}
                  max={15}
                  value={cfgDraft.alerta_faltas_critico}
                  onChange={(e) =>
                    setCfgDraft((p) => ({
                      ...p,
                      alerta_faltas_critico: Number(e.target.value) || 3,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-microlins-blue focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-700">
                Cores dos Cabeçalhos por Dia
              </h2>
              <button
                type="button"
                onClick={() =>
                  setCfgDraft((p) => ({ ...p, cores_dias: { ...DEFAULT_DAY_COLORS } }))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                <RotateCcw className="h-3 w-3" />
                Restaurar padrão
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {DIAS_SEMANA_ORDEM.map((dia) => (
                <label
                  key={dia}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/50 px-2.5 py-2 text-xs font-semibold text-slate-700"
                >
                  <span>{dia}</span>
                  <input
                    type="color"
                    value={cfgDraft.cores_dias[dia] || '#334155'}
                    onChange={(e) =>
                      setCfgDraft((p) => ({
                        ...p,
                        cores_dias: { ...p.cores_dias, [dia]: e.target.value },
                      }))
                    }
                    className="h-6 w-8 cursor-pointer rounded border-0 bg-transparent"
                  />
                </label>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Aba 2: Salas */}
      {activeTab === 'salas' && (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <form onSubmit={handleAddSala} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
            <input
              type="text"
              value={novaSalaNome}
              onChange={(e) => setNovaSalaNome(e.target.value)}
              placeholder="Nome da nova sala..."
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm sm:col-span-2"
            />
            <select
              value={novaSalaTipo}
              onChange={(e) => setNovaSalaTipo(e.target.value as TipoSala)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
            >
              <option value="grade">Grade de Computadores</option>
              <option value="online">Aula Online</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={60}
                value={novaSalaCap}
                onChange={(e) => setNovaSalaCap(Number(e.target.value) || 16)}
                title="Capacidade padrão"
                className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
              <button
                type="submit"
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-microlins-blue px-3 py-1.5 text-xs font-semibold text-white hover:bg-microlins-blue-dark"
              >
                <Plus className="h-4 w-4" />
                Criar Sala
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {salas.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">Nenhuma sala cadastrada.</div>
            ) : (
              salas.map((s) => {
                const isEditing = editingSalaId === s.id;
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                  >
                    {isEditing ? (
                      <div className="flex flex-1 flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={editSalaDraft.nome}
                          onChange={(e) =>
                            setEditSalaDraft((p) => ({ ...p, nome: e.target.value }))
                          }
                          className="min-w-[180px] flex-1 rounded-lg border border-slate-300 px-2.5 py-1 text-sm"
                        />
                        <select
                          value={editSalaDraft.tipo}
                          onChange={(e) =>
                            setEditSalaDraft((p) => ({
                              ...p,
                              tipo: e.target.value as TipoSala,
                            }))
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        >
                          <option value="grade">Grade</option>
                          <option value="online">Online</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={editSalaDraft.capacidade_padrao}
                          onChange={(e) =>
                            setEditSalaDraft((p) => ({
                              ...p,
                              capacidade_padrao: Number(e.target.value) || 16,
                            }))
                          }
                          className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEditSala(s)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Salvar
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingSalaId(null)}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-50"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <>
                        <div>
                          <span className="font-semibold text-slate-900">{s.nome}</span>
                          <span className="ml-2 text-xs text-slate-500">
                            ({s.tipo === 'online' ? 'Online' : 'Grade'} · cap. padrão{' '}
                            {s.capacidade_padrao})
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSalaId(s.id);
                              setEditSalaDraft({
                                nome: s.nome,
                                tipo: s.tipo,
                                capacidade_padrao: s.capacidade_padrao,
                              });
                            }}
                            title="Editar sala"
                            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: 'sala', sala: s })}
                            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Remover sala"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Aba 3: Turnos / Horários */}
      {activeTab === 'turnos' && (
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {salas.map((s) => {
                const active = turnoSalaId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setTurnoSalaId(s.id);
                      setEditingTurnoId(null);
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-microlins-blue text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {s.nome}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShowNovoTurno((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-microlins-blue hover:bg-blue-100"
            >
              <Plus className="h-3.5 w-3.5" />
              {showNovoTurno ? 'Fechar' : 'Novo Turno'}
            </button>
          </div>

          {showNovoTurno && (
            <form
              onSubmit={handleAddTurno}
              className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-7"
            >
              <select
                value={turnoDia}
                onChange={(e) => setTurnoDia(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                {DIAS_SEMANA_ORDEM.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={turnoHorario}
                onChange={(e) => setTurnoHorario(e.target.value)}
                placeholder="14H - 16H"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={turnoSubtitulo}
                onChange={(e) => setTurnoSubtitulo(e.target.value)}
                placeholder="Subtítulo"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="text"
                value={turnoEducador}
                onChange={(e) => setTurnoEducador(e.target.value)}
                placeholder="Educador"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min={1}
                max={60}
                value={turnoCap}
                onChange={(e) => setTurnoCap(Number(e.target.value) || 16)}
                title="Capacidade"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <input
                type="number"
                min={0}
                max={20}
                value={turnoBloco}
                onChange={(e) => setTurnoBloco(Number(e.target.value) || 0)}
                title="Bloco"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-lg bg-microlins-blue px-3 py-1.5 text-xs font-semibold text-white hover:bg-microlins-blue-dark"
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar
              </button>
            </form>
          )}

          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">Bloco</th>
                  <th className="px-3 py-2">Dia</th>
                  <th className="px-3 py-2">Horário</th>
                  <th className="px-3 py-2">Subtítulo</th>
                  <th className="px-3 py-2">Educador</th>
                  <th className="px-3 py-2">Cap.</th>
                  <th className="px-3 py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {turnosDaSalaSelecionada.map((t) => {
                  const isEditing = editingTurnoId === t.id;
                  const diaCor = cfgDraft.cores_dias[t.dia_semana] || '#64748B';
                  if (isEditing) {
                    return (
                      <tr key={t.id} className="bg-blue-50/40">
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min={0}
                            max={20}
                            value={editTurnoDraft.bloco_ordem}
                            onChange={(e) =>
                              setEditTurnoDraft((p) => ({
                                ...p,
                                bloco_ordem: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-14 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <select
                            value={editTurnoDraft.dia_semana}
                            onChange={(e) =>
                              setEditTurnoDraft((p) => ({ ...p, dia_semana: e.target.value }))
                            }
                            className="rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                          >
                            {DIAS_SEMANA_ORDEM.map((d) => (
                              <option key={d} value={d}>
                                {d}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={editTurnoDraft.horario}
                            onChange={(e) =>
                              setEditTurnoDraft((p) => ({ ...p, horario: e.target.value }))
                            }
                            className="w-24 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={editTurnoDraft.subtitulo}
                            onChange={(e) =>
                              setEditTurnoDraft((p) => ({ ...p, subtitulo: e.target.value }))
                            }
                            className="w-28 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="text"
                            value={editTurnoDraft.educador}
                            onChange={(e) =>
                              setEditTurnoDraft((p) => ({ ...p, educador: e.target.value }))
                            }
                            className="w-28 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1.5">
                          <input
                            type="number"
                            min={1}
                            max={60}
                            value={editTurnoDraft.capacidade}
                            onChange={(e) =>
                              setEditTurnoDraft((p) => ({
                                ...p,
                                capacidade: Number(e.target.value) || 16,
                              }))
                            }
                            className="w-16 rounded border border-slate-300 bg-white px-1.5 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleSaveEditTurno(t)}
                              className="rounded bg-emerald-600 p-1 text-white hover:bg-emerald-700"
                              title="Salvar turno"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingTurnoId(null)}
                              className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50"
                              title="Cancelar"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2 text-slate-500">{t.bloco_ordem}</td>
                      <td className="px-3 py-2 font-semibold text-slate-800">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: diaCor }}
                          />
                          {t.dia_semana}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-700">{t.horario}</td>
                      <td className="px-3 py-2 text-slate-600">{t.subtitulo || '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{t.educador || '—'}</td>
                      <td className="px-3 py-2 font-semibold text-slate-700">{t.capacidade}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTurnoId(t.id);
                              setEditTurnoDraft({
                                dia_semana: t.dia_semana,
                                horario: t.horario,
                                subtitulo: t.subtitulo || '',
                                educador: t.educador || '',
                                capacidade: t.capacidade,
                                bloco_ordem: t.bloco_ordem,
                                ordem: t.ordem,
                              });
                            }}
                            title="Editar turno"
                            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete({ kind: 'turno', turno: t })}
                            title="Remover turno"
                            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Modal de Confirmação para Exclusão */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmDelete(null);
          }}
        >
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/90 px-5 py-3.5">
              <h2 className="text-base font-bold text-slate-900">
                {confirmDelete.kind === 'sala' ? 'Remover Sala' : 'Remover Turno'}
              </h2>
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-5 py-4 text-sm text-slate-700">
              {confirmDelete.kind === 'sala' ? (
                <>
                  Remover a sala <strong>{confirmDelete.sala.nome}</strong> e todos os seus
                  turnos/alocações?
                </>
              ) : (
                <>
                  Remover o turno{' '}
                  <strong>
                    {confirmDelete.turno.dia_semana} {confirmDelete.turno.horario}
                  </strong>{' '}
                  e suas alocações?
                </>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50/90 px-5 py-3">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(null)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Removendo...' : 'Remover'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
