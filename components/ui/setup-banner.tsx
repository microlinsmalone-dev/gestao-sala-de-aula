'use client';

import React, { useState } from 'react';
import { Check, Copy, Database, ExternalLink, RefreshCw } from 'lucide-react';

interface SetupBannerProps {
  message: string | null;
  onRetry: () => void;
}

const MIGRATION_FILE_HINT = 'supabase/migrations/20261127_sala_aula_schema.sql';
const SUPABASE_SQL_URL = 'https://supabase.com/dashboard/project/apfcbkucxjcleqxarlmv/sql/new';

export function SetupBanner({ message, onRetry }: SetupBannerProps) {
  const [copiedPath, setCopiedPath] = useState(false);

  const copyPath = async () => {
    try {
      await navigator.clipboard.writeText(MIGRATION_FILE_HINT);
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="mx-auto max-w-3xl rounded-xl border border-amber-300 bg-amber-50 p-6 text-slate-800 shadow-sm">
      <div className="flex items-start gap-3">
        <Database className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" />
        <div className="flex-1 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Banco de dados ainda não inicializado no Supabase
            </h2>
            <p className="mt-1 text-sm text-slate-700">
              As tabelas isoladas <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">sala_*</code> ainda não existem na instância compartilhada da Microlins. Execute o script SQL uma única vez para ativar o Mapa de Aula e a sincronização em tempo real.
            </p>
            {message && (
              <p className="mt-1 text-xs font-mono text-amber-900/80">Detalhe: {message}</p>
            )}
          </div>

          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
            <li>
              Abra o arquivo{' '}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-xs border border-amber-200">
                {MIGRATION_FILE_HINT}
              </code>{' '}
              na pasta do projeto.
            </li>
            <li>Cole o conteúdo no SQL Editor do painel Supabase e clique em Run.</li>
            <li>Volte aqui e clique em Verificar conexão.</li>
          </ol>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <a
              href={SUPABASE_SQL_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-microlins-blue px-3.5 py-2 text-sm font-medium text-white hover:bg-microlins-blue-dark"
            >
              Abrir SQL Editor no Supabase
              <ExternalLink className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={copyPath}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-amber-100/60"
            >
              {copiedPath ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              {copiedPath ? 'Caminho copiado' : 'Copiar caminho da migration'}
            </button>
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className="h-4 w-4" />
              Verificar conexão
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
