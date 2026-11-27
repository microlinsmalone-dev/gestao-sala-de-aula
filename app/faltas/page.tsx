import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ClipboardList } from 'lucide-react';

export default function FaltasFase2Page() {
  return (
    <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <ClipboardList className="mx-auto h-9 w-9 text-microlins-blue" />
      <h1 className="mt-3 text-lg font-bold text-slate-900">Faltas e Reposições — Fase 2</h1>
      <p className="mt-2 text-sm text-slate-600">
        A tabela <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">sala_faltas</code> já foi estruturada no Supabase. Na Fase 2 esta tela trará o registro mensal por educador, autocomplete integrado ao Mapa de Aula, flag de Histórico lançado (Sim/Não) e baixa automática de comparecimento nas reposições.
      </p>
      <div className="mt-5">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-lg bg-microlins-blue px-4 py-2 text-sm font-semibold text-white hover:bg-microlins-blue-dark"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar ao Mapa de Aula
        </Link>
      </div>
    </div>
  );
}
