import React from 'react';
import Link from 'next/link';
import { ArrowLeft, BarChart3 } from 'lucide-react';

export default function DashboardFase3Page() {
  return (
    <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      <BarChart3 className="mx-auto h-9 w-9 text-microlins-blue" />
      <h1 className="mt-3 text-lg font-bold text-slate-900">Dashboard e Alertas — Fase 3</h1>
      <p className="mt-2 text-sm text-slate-600">
        Na Fase 3 esta tela consolidará os alertas automáticos de 2 faltas (Amarelo) e 3+ faltas (Vermelho), alunos que faltaram na semana anterior, taxa de ocupação por sala/horário e cruzamento com o Gestão de Pacotes (8 aulas/mês).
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
