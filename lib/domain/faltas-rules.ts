import type {
  Alocacao,
  FaltaRegistro,
  FaltasFiltros,
  FaltasResumoMes,
  ReposicaoStatus,
  SeveridadeFalta,
  Turno,
} from '@/types/sala';
import { normalizeText } from '@/lib/domain/mapa-rules';

const MESES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export const INITIAL_FALTAS_FILTROS: FaltasFiltros = {
  busca: '',
  educador: '',
  historico: 'todos',
  reposicao: 'todos',
  apenasReincidentes: false,
};

/** Retorna o mês/ano atual no formato YYYY-MM. */
export function getMesAnoAtual(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** Extrai YYYY-MM de uma data ISO YYYY-MM-DD. */
export function getMesAnoFromDateISO(dateISO: string): string {
  const m = dateISO.match(/^(\d{4}-\d{2})/);
  return m ? m[1] : getMesAnoAtual();
}

/** Desloca um identificador YYYY-MM por N meses (positivo ou negativo). */
export function shiftMesAno(mesAno: string, deltaMeses: number): string {
  const match = mesAno.match(/^(\d{4})-(\d{2})$/);
  if (!match) return getMesAnoAtual();
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const date = new Date(year, monthIdx + deltaMeses, 1);
  return getMesAnoAtual(date);
}

/** Formata YYYY-MM como "Mês / AAAA" em português. */
export function formatMesAnoLabel(mesAno: string): string {
  const match = mesAno.match(/^(\d{4})-(\d{2})$/);
  if (!match) return mesAno;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const nome = MESES_PT[monthIdx];
  return nome ? `${nome} / ${year}` : mesAno;
}

/** Classifica severidade de reincidência conforme limites configurados. */
export function getSeveridadeFalta(
  quantidade: number,
  alertaAtencao: number = 2,
  alertaCritico: number = 3
): SeveridadeFalta {
  if (quantidade >= alertaCritico) return 'critico';
  if (quantidade >= alertaAtencao) return 'atencao';
  return 'normal';
}

/** Calcula KPIs mensais, contagem por educador e alunos reincidentes. */
export function calcularResumoFaltas(
  faltas: FaltaRegistro[],
  alertaAtencao: number = 2,
  alertaCritico: number = 3
): FaltasResumoMes {
  const porEducador: Record<string, number> = {};
  const contagemNorm = new Map<string, { nome: string; count: number }>();

  let historicoPendente = 0;
  let reposicoesAgendadas = 0;
  let reposicoesPendentes = 0;
  let reposicoesCompareceram = 0;
  let reposicoesFaltaram = 0;

  for (const f of faltas) {
    const nome = f.nome_aluno.trim();
    const key = normalizeText(nome);
    if (key) {
      const curr = contagemNorm.get(key);
      if (curr) {
        curr.count += 1;
      } else {
        contagemNorm.set(key, { nome, count: 1 });
      }
    }

    const edu = f.educador?.trim();
    if (edu) {
      porEducador[edu] = (porEducador[edu] || 0) + 1;
    }

    if (!f.historico_lancado) {
      historicoPendente += 1;
    }

    if (f.reposicao_data || f.reposicao_alocacao_id) {
      reposicoesAgendadas += 1;
      if (f.reposicao_compareceu === true) reposicoesCompareceram += 1;
      else if (f.reposicao_compareceu === false) reposicoesFaltaram += 1;
      else reposicoesPendentes += 1;
    }
  }

  const contagemPorAluno: Record<string, number> = {};
  const alunosEmAlerta: FaltasResumoMes['alunosEmAlerta'] = [];

  for (const [key, item] of contagemNorm.entries()) {
    contagemPorAluno[key] = item.count;
    const severidade = getSeveridadeFalta(item.count, alertaAtencao, alertaCritico);
    if (severidade !== 'normal') {
      alunosEmAlerta.push({
        nome: item.nome,
        quantidade: item.count,
        severidade,
      });
    }
  }

  alunosEmAlerta.sort(
    (a, b) => b.quantidade - a.quantidade || a.nome.localeCompare(b.nome, 'pt-BR')
  );

  return {
    totalFaltas: faltas.length,
    alunosUnicos: contagemNorm.size,
    historicoPendente,
    reposicoesAgendadas,
    reposicoesPendentes,
    reposicoesCompareceram,
    reposicoesFaltaram,
    porEducador,
    contagemPorAluno,
    alunosEmAlerta,
  };
}

/** Aplica filtros da tela de faltas sobre a lista do mês. */
export function filtrarFaltas(
  faltas: FaltaRegistro[],
  filtros: FaltasFiltros,
  contagemPorAluno: Record<string, number>,
  alertaAtencao: number = 2
): FaltaRegistro[] {
  const buscaNorm = normalizeText(filtros.busca);
  const eduNorm = normalizeText(filtros.educador);

  return faltas.filter((f) => {
    if (buscaNorm) {
      const alvo = normalizeText(`${f.nome_aluno} ${f.motivo || ''} ${f.educador || ''}`);
      if (!alvo.includes(buscaNorm)) return false;
    }

    if (eduNorm && normalizeText(f.educador || '') !== eduNorm) {
      return false;
    }

    if (filtros.historico === 'pendentes' && f.historico_lancado) return false;
    if (filtros.historico === 'lancados' && !f.historico_lancado) return false;

    const temReposicao = Boolean(f.reposicao_data || f.reposicao_alocacao_id);
    if (filtros.reposicao === 'sem_reposicao' && temReposicao) return false;
    if (filtros.reposicao === 'pendentes' && (!temReposicao || f.reposicao_compareceu !== null)) {
      return false;
    }
    if (filtros.reposicao === 'compareceu' && f.reposicao_compareceu !== true) return false;
    if (filtros.reposicao === 'faltou' && f.reposicao_compareceu !== false) return false;

    if (filtros.apenasReincidentes) {
      const count = contagemPorAluno[normalizeText(f.nome_aluno)] || 0;
      if (count < alertaAtencao) return false;
    }

    return true;
  });
}

/** Encontra a primeira linha livre (1..capacidade) em um turno do Mapa de Aula. */
export function encontrarPrimeiraLinhaLivre(turno: Turno, alocacoes: Alocacao[]): number | null {
  const ocupadas = new Set(
    alocacoes.filter((a) => a.turno_id === turno.id).map((a) => a.linha)
  );
  for (let linha = 1; linha <= turno.capacidade; linha++) {
    if (!ocupadas.has(linha)) return linha;
  }
  return null;
}

/** Converte status da alocação no Mapa para o booleano de comparecimento em sala_faltas. */
export function reposicaoStatusToCompareceu(
  status: ReposicaoStatus | null | undefined
): boolean | null {
  if (status === 'compareceu') return true;
  if (status === 'faltou') return false;
  return null;
}

/** Converte o booleano de comparecimento em sala_faltas para status do Mapa de Aula. */
export function compareceuToReposicaoStatus(
  compareceu: boolean | null | undefined
): ReposicaoStatus {
  if (compareceu === true) return 'compareceu';
  if (compareceu === false) return 'faltou';
  return 'pendente';
}
