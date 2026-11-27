'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { useClassroomMap } from '@/lib/hooks/useClassroomMap';
import { DIAS_SEMANA_ORDEM } from '@/lib/domain/mapa-rules';
import type { ConfiguracaoMapa, TipoSala } from '@/types/sala';
import { SetupBanner } from '@/components/ui/setup-banner';
import { useToast } from '@/components/ui/toast';

export default function ConfiguracoesPage() {
  const {
    loading,
    schemaReady,
    schemaMessage,
    salas,
    turnos,
    config,
    refresh,
    saveSala,
    deleteSala,
    saveTurno,
    deleteTurno,
    saveConfig,
  } = useClassroomMap();

  const { showToast } = useToast();

  const [cfgDraft, setCfgDraft] = useState<ConfiguracaoMapa>(config);
  const [savingCfg, setSavingCfg] = useState(false);

  // Nova sala
  const [novaSalaNome, setNovaSalaNome] = useState('');
  const [novaSalaTipo, setNovaSalaTipo] = useState<TipoSala>('grade');
  const [novaSalaCap, setNovaSalaCap] = useState(16);

  // Novo turno
  const [turnoSalaId, setTurnoSalaId] = useState('');
  const [turnoDia, setTurnoDia] = useState('SEGUNDA');
  const [turnoHorario, setTurnoHorario] = useState('14H - 16H');
  const [turnoSubtitulo, setTurnoSubtitulo] = useState('');
  const [turnoEducador, setTurnoEducador] = useState('');
  const [turnoCap, setTurnoCap] = useState(16);
  const [turnoBloco, setTurnoBloco] = useState(0);

  useEffect(() => {
    setCfgDraft(config);
  }, [config]);

  useEffect(() => {
    if (salas.length > 0 && !turnoSalaId) {
      setTurnoSalaId(salas[0].id);
    }
  }, [salas, turnoSalaId]);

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

  const handleAddTurno = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!turnoSalaId || !turnoHorario.trim()) return;
    try {
      const turnosNaSala = turnos.filter(
        (t) => t.sala_id === turnoSalaId && t.bloco_ordem === turnoBloco
      );
      await saveTurno({
        sala_id: turnoSalaId,
        dia_semana: turnoDia,
        horario: turnoHorario.trim(),
        subtitulo: turnoSubtitulo.trim() || null,
        educador: turnoEducador.trim() || null,
        capacidade: turnoCap,
        bloco_ordem: turnoBloco,
        ordem: turnosNaSala.length,
      });
      setTurnoSubtitulo('');
      showToast('Turno adicionado.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao adicionar turno.', 'error');
    }
  };

  const turnosDaSalaSelecionada = turnos.filter((t) => t.sala_id === turnoSalaId);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      {/* Regras e Cores */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h1 className="text-base font-bold text-slate-900">Regras Gerais e Cores dos Dias</h1>
          <button
            type="button"
            disabled={savingCfg}
            onClick={handleSaveCfg}
            className="inline-flex items-center gap-1.5 rounded-lg bg-microlins-blue px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-microlins-blue-dark disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {savingCfg ? 'Salvando...' : 'Salvar Regras'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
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
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Alerta Amarelo de Faltas / mês (Fase 2)
            </label>
            <input
              type="number"
              min={1}
              max={10}
              value={cfgDraft.alerta_faltas_atencao}
              onChange={(e) =>
                setCfgDraft((p) => ({ ...p, alerta_faltas_atencao: Number(e.target.value) || 2 }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Alerta Vermelho de Faltas / mês (Fase 2)
            </label>
            <input
              type="number"
              min={2}
              max={15}
              value={cfgDraft.alerta_faltas_critico}
              onChange={(e) =>
                setCfgDraft((p) => ({ ...p, alerta_faltas_critico: Number(e.target.value) || 3 }))
              }
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {DIAS_SEMANA_ORDEM.map((dia) => (
            <label
              key={dia}
              className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-xs font-semibold text-slate-700"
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
      </section>

      {/* Salas */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <h2 className="text-base font-bold text-slate-900">Salas Cadastradas</h2>

        <form onSubmit={handleAddSala} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="text"
            value={novaSalaNome}
            onChange={(e) => setNovaSalaNome(e.target.value)}
            placeholder="Nome da sala (ex.: Sala Dinâmico)"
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
            salas.map((s) => (
              <div key={s.id} className="flex items-center justify-between px-3.5 py-2.5 text-sm">
                <div>
                  <span className="font-semibold text-slate-900">{s.nome}</span>
                  <span className="ml-2 text-xs text-slate-500">
                    ({s.tipo === 'online' ? 'Online' : 'Grade'} · cap. padrão {s.capacidade_padrao})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`Remover a sala "${s.nome}" e todos os seus turnos?`)) return;
                    await deleteSala(s.id);
                    showToast('Sala removida.', 'info');
                  }}
                  className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                  title="Remover sala"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Turnos por Sala */}
      {salas.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">Turnos / Horários</h2>
            <select
              value={turnoSalaId}
              onChange={(e) => setTurnoSalaId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800"
            >
              {salas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </div>

          <form onSubmit={handleAddTurno} className="grid grid-cols-2 gap-2 sm:grid-cols-7">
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
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={turnoSubtitulo}
              onChange={(e) => setTurnoSubtitulo(e.target.value)}
              placeholder="Subtítulo (ex.: ROBÓTICA)"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={turnoEducador}
              onChange={(e) => setTurnoEducador(e.target.value)}
              placeholder="Educador"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              min={1}
              max={60}
              value={turnoCap}
              onChange={(e) => setTurnoCap(Number(e.target.value) || 16)}
              title="Capacidade de computadores/vagas"
              placeholder="Vagas"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              min={0}
              max={20}
              value={turnoBloco}
              onChange={(e) => setTurnoBloco(Number(e.target.value) || 0)}
              title="Linha do bloco (0, 1, 2...)"
              placeholder="Bloco"
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-lg bg-microlins-blue px-3 py-1.5 text-xs font-semibold text-white hover:bg-microlins-blue-dark"
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar
            </button>
          </form>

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
                  <th className="px-3 py-2 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {turnosDaSalaSelecionada.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2 text-slate-500">{t.bloco_ordem}</td>
                    <td className="px-3 py-2 font-semibold text-slate-800">{t.dia_semana}</td>
                    <td className="px-3 py-2 text-slate-700">{t.horario}</td>
                    <td className="px-3 py-2 text-slate-600">{t.subtitulo || '—'}</td>
                    <td className="px-3 py-2 text-slate-600">{t.educador || '—'}</td>
                    <td className="px-3 py-2 font-semibold text-slate-700">{t.capacidade}</td>
                    <td className="px-3 py-2 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Remover turno ${t.dia_semana} ${t.horario}?`)) return;
                          await deleteTurno(t.id);
                          showToast('Turno removido.', 'info');
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
