'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  Upload,
} from 'lucide-react';
import { useClassroomMap } from '@/lib/hooks/useClassroomMap';
import { parseClassroomWorkbook } from '@/lib/domain/sheets-parser';
import { formatarDataCurta } from '@/lib/domain/mapa-rules';
import type { ParsedImportWorkbook } from '@/types/sala';
import { SetupBanner } from '@/components/ui/setup-banner';
import { useToast } from '@/components/ui/toast';

export default function ImportarPage() {
  const { schemaReady, schemaMessage, refresh, importParsedWorkbook } = useClassroomMap();
  const { showToast } = useToast();

  const [fileName, setFileName] = useState<string>('');
  const [parsed, setParsed] = useState<ParsedImportWorkbook | null>(null);
  const [replaceExisting, setReplaceExisting] = useState<boolean>(true);
  const [importing, setImporting] = useState<boolean>(false);
  const [done, setDone] = useState<boolean>(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setParseError(null);
    setDone(false);
    setFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const result = parseClassroomWorkbook(buffer, new Date().getFullYear());
      setParsed(result);
    } catch (err) {
      setParseError(
        err instanceof Error ? err.message : 'Não foi possível ler a planilha selecionada.'
      );
      setParsed(null);
    }
  };

  const handleConfirmImport = async () => {
    if (!parsed || parsed.salas.length === 0) return;
    setImporting(true);
    try {
      await importParsedWorkbook(parsed, replaceExisting);
      setDone(true);
      showToast(
        `Importação concluída: ${parsed.resumo.totalSalas} sala(s), ${parsed.resumo.totalTurnos} turnos e ${parsed.resumo.totalAlunos} alocações.`,
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Erro ao gravar importação no Supabase.',
        'error'
      );
    } finally {
      setImporting(false);
    }
  };

  if (!schemaReady) {
    return <SetupBanner message={schemaMessage} onRetry={refresh} />;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Importar Planilha do Google Sheets</h1>
          <p className="text-xs text-slate-500">
            Exporte sua planilha <strong>Gestão Sala Dinâmico - Potirendaba</strong> como{' '}
            <code>.xlsx</code> (Arquivo → Fazer download → Microsoft Excel) e carregue abaixo.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar ao Mapa
        </Link>
      </div>

      {/* Área de Upload */}
      <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white px-6 py-8 text-center transition-colors hover:border-microlins-blue hover:bg-slate-50/70">
        <FileSpreadsheet className="h-9 w-9 text-microlins-blue" />
        <span className="mt-2 text-sm font-semibold text-slate-800">
          {fileName || 'Clique para selecionar a planilha (.xlsx)'}
        </span>
        <span className="mt-1 text-xs text-slate-500">
          Reconhece automaticamente: Gestão Sala Dinamico, Gestão Sala Robótica - Ingles e Gestão Aula Online
        </span>
        <input
          type="file"
          accept=".xlsx,.xls"
          className="hidden"
          onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
        />
      </label>

      {parseError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{parseError}</span>
        </div>
      )}

      {parsed && (
        <div className="space-y-4">
          {parsed.avisos.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 space-y-1">
              {parsed.avisos.map((av, i) => (
                <div key={i}>{av}</div>
              ))}
            </div>
          )}

          {/* Resumo auditável */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-[11px] font-medium text-slate-500">Salas</div>
              <div className="mt-0.5 text-xl font-bold text-slate-900">
                {parsed.resumo.totalSalas}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-[11px] font-medium text-slate-500">Turnos</div>
              <div className="mt-0.5 text-xl font-bold text-slate-900">
                {parsed.resumo.totalTurnos}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-[11px] font-medium text-slate-500">Alocações</div>
              <div className="mt-0.5 text-xl font-bold text-microlins-blue">
                {parsed.resumo.totalAlunos}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-[11px] font-medium text-slate-500">Bloqueios (X)</div>
              <div className="mt-0.5 text-xl font-bold text-slate-700">
                {parsed.resumo.totalBloqueados}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-[11px] font-medium text-slate-500">Reposições</div>
              <div className="mt-0.5 text-xl font-bold text-red-700">
                {parsed.resumo.totalReposicoes}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="text-[11px] font-medium text-slate-500">Alunos Novos</div>
              <div className="mt-0.5 text-xl font-bold text-slate-900">
                {parsed.resumo.totalAlunosNovos}
              </div>
            </div>
          </div>

          {/* Pré-visualização por sala */}
          {parsed.salas.map((sala) => (
            <div
              key={sala.nome}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3"
            >
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">{sala.nome}</h2>
                  <p className="text-xs text-slate-500">
                    Aba de origem: {sala.sheetName} · {sala.turnos.length} turno(s)
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5 pr-3">Dia / Horário</th>
                      <th className="py-1.5 pr-3">Subtítulo / Educador</th>
                      <th className="py-1.5 pr-3">Cap.</th>
                      <th className="py-1.5 pr-3">Alunos</th>
                      <th className="py-1.5">Amostra decodificada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sala.turnos.map((t, idx) => {
                      const alunos = t.alocacoes.filter((a) => a.tipo_celula === 'aluno');
                      const sample = alunos.slice(0, 3);
                      return (
                        <tr key={idx}>
                          <td className="py-2 pr-3 font-semibold text-slate-800 whitespace-nowrap">
                            {t.dia_semana} · {t.horario}
                          </td>
                          <td className="py-2 pr-3 text-slate-600">
                            {[t.subtitulo, t.educador].filter(Boolean).join(' — ') || '—'}
                          </td>
                          <td className="py-2 pr-3 text-slate-600">{t.capacidade}</td>
                          <td className="py-2 pr-3 font-semibold text-microlins-blue">
                            {alunos.length}
                          </td>
                          <td className="py-2 text-slate-600">
                            {sample.length === 0
                              ? '—'
                              : sample
                                  .map((a) => {
                                    const tags = [
                                      a.modalidade !== 'Normal'
                                        ? `${a.modalidade}${a.data_reposicao ? ` ${formatarDataCurta(a.data_reposicao)}` : ''}`
                                        : null,
                                      ...a.atributos,
                                      a.observacao,
                                    ].filter(Boolean);
                                    return tags.length > 0
                                      ? `${a.nome_aluno} [${tags.join(', ')}]`
                                      : a.nome_aluno;
                                  })
                                  .join(' · ')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}

          {/* Confirmação */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={replaceExisting}
                onChange={(e) => setReplaceExisting(e.target.checked)}
                className="rounded border-slate-300 text-microlins-blue"
              />
              Substituir turnos existentes nas salas com o mesmo nome (evita duplicar ao reimportar)
            </label>

            <div className="flex items-center gap-3">
              {done && (
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Abrir Mapa Populado
                </Link>
              )}

              <button
                type="button"
                disabled={importing || parsed.salas.length === 0}
                onClick={handleConfirmImport}
                className="inline-flex items-center gap-2 rounded-lg bg-microlins-blue px-4 py-2 text-sm font-semibold text-white hover:bg-microlins-blue-dark disabled:opacity-50"
              >
                {importing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Gravando no Supabase...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Confirmar Importação no Supabase
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
