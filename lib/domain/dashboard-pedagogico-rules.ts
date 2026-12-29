import type {
  Alocacao,
  CenarioWhatsApp,
  EncaminhamentoSetor,
  FaltaRegistro,
  FichaContatoResumo,
  ItemCohort90d,
  ItemFilaPedagogica,
  ItemRenovacaoProxima,
  PrioridadeAcaoPedagogica,
  ResumoDashboardPedagogico,
  ResumoEducadorPedagogico,
  Sala,
  Turno,
} from '@/types/sala';
import { calcularResumoTurno, normalizeText } from '@/lib/domain/mapa-rules';
import { getMesAnoAtual } from '@/lib/domain/faltas-rules';

const CIDADES_EXTERNAS = ['Nova Aliança', 'Cedral', 'Bady'] as const;

const PRIORIDADE_ORDEM: Record<PrioridadeAcaoPedagogica, number> = {
  no_show: 0,
  financeiro: 1,
  coordenacao: 2,
  educador: 3,
};

function parseDateUTC(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  return new Date(Date.UTC(y, m, d));
}

export function diffDaysISO(fromISO: string, toISO: string): number {
  const from = parseDateUTC(fromISO);
  const to = parseDateUTC(toISO);
  if (!from || !to) return 0;
  return Math.round((to.getTime() - from.getTime()) / 86_400_000);
}

/** Detecta se estamos nos últimos 7 dias do mês selecionado (Sprint PEF 4.2.2 >= 90%). */
export function isUltimaSemanaDoMes(
  hojeISO: string,
  mesAno: string
): { ativo: boolean; diasRestantes: number } {
  const hojeMes = getMesAnoAtual(parseDateUTC(hojeISO) || new Date());
  if (mesAno !== hojeMes) {
    return { ativo: false, diasRestantes: 0 };
  }
  const match = hojeISO.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return { ativo: false, diasRestantes: 0 };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const diasRestantes = Math.max(0, lastDay - day);
  return {
    ativo: diasRestantes <= 6,
    diasRestantes,
  };
}

/** Identifica atributos de transporte/outra cidade no Mapa de Aula para o aluno. */
export function detectarCidadesExternas(
  nomeAluno: string,
  alocacoes: Alocacao[]
): string[] {
  const target = normalizeText(nomeAluno);
  if (!target) return [];
  const encontradas = new Set<string>();
  for (const a of alocacoes) {
    if (a.tipo_celula !== 'aluno' || !a.nome_aluno) continue;
    if (normalizeText(a.nome_aluno) !== target) continue;
    for (const attr of a.atributos || []) {
      for (const cidade of CIDADES_EXTERNAS) {
        if (normalizeText(attr) === normalizeText(cidade)) {
          encontradas.add(cidade);
        }
      }
    }
  }
  return Array.from(encontradas);
}

function temAtributoAlunoNovo(nomeAluno: string, alocacoes: Alocacao[]): boolean {
  const target = normalizeText(nomeAluno);
  if (!target) return false;
  return alocacoes.some(
    (a) =>
      a.tipo_celula === 'aluno' &&
      a.nome_aluno &&
      normalizeText(a.nome_aluno) === target &&
      (a.atributos || []).some((attr) => normalizeText(attr) === 'aluno novo')
  );
}

/** Sanitiza telefone brasileiro para link wa.me/55..., retornando null se inválido. */
export function buildWhatsAppUrl(
  telefone: string | null | undefined,
  mensagem?: string
): string | null {
  if (!telefone) return null;
  const digits = telefone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const withCountry = digits.startsWith('55') && digits.length >= 12 ? digits : `55${digits}`;
  if (mensagem && mensagem.trim()) {
    return `https://wa.me/${withCountry}?text=${encodeURIComponent(mensagem)}`;
  }
  return `https://wa.me/${withCountry}`;
}

/** Gera roteiro curto de WhatsApp ou repasse interno conforme o cenário pedagógico. */
export function gerarMensagemWhatsApp(
  cenario: CenarioWhatsApp,
  params: {
    nomeAluno: string;
    cidade?: string | null;
    motivo?: string | null;
    diasSemPresenca?: number;
    dataTermino?: string | null;
  }
): string {
  const primeiroNome = params.nomeAluno.trim().split(/\s+/)[0] || params.nomeAluno.trim();
  const nomeCompleto = params.nomeAluno.trim();

  switch (cenario) {
    case 'primeira_falta':
      return `Oi, ${primeiroNome}! Sentimos sua falta na aula de hoje. Tá tudo bem por aí? Já quero deixar sua reposição reservada pra você não atrasar o conteúdo — prefere [Dia/Horário A] ou [Dia/Horário B]?`;
    case 'no_show':
      return `Oi, ${primeiroNome}! Vi que não conseguiu vir na reposição agendada, tudo bem? Pra você não acumular conteúdo, prefere remarcar presencial em [Dia/Horário] ou fazer pela nossa Aula Online de casa em [Horário]?`;
    case 'outra_cidade_online':
      return `Oi, ${primeiroNome}! Sei que por conta do transporte${params.cidade ? ` de ${params.cidade}` : ''} fica difícil vir em outro dia. Pra você não perder essa aula nem a frequência do mês, podemos fazer sua reposição pela Aula Online no dia [Dia] às [Horário]. Fica bom pra você?`;
    case 'coordenacao_reincidente':
      return `Oi, ${primeiroNome}! Aqui é da Coordenação da Microlins. Notei que você precisou se ausentar nas últimas aulas e queria entender como podemos te ajudar a retomar sem perder o ritmo do curso. Consegue me contar o que aconteceu?`;
    case 'repasse_financeiro':
      return `${nomeCompleto} | Motivo identificado na ausência: ${params.motivo?.trim() || 'questão financeira'} | Dias desde a falta: ${params.diasSemPresenca ?? 0} (prioridade janela 21d SAM).`;
    case 'repasse_comercial':
      return `${nomeCompleto} | Término previsto: ${params.dataTermino || 'próximos 45 dias'} | Interesse em renovação: [Curso/Área] | Observação: [texto].`;
  }
}

export function classificarFilaPedagogica(params: {
  faltas: FaltaRegistro[];
  alocacoes: Alocacao[];
  fichasPorNome: Map<string, FichaContatoResumo>;
  hojeISO: string;
  alertaAtencao?: number;
}): ItemFilaPedagogica[] {
  const { faltas, alocacoes, fichasPorNome, hojeISO, alertaAtencao = 2 } = params;

  const contagemPorAluno = new Map<string, number>();
  for (const f of faltas) {
    const key = normalizeText(f.nome_aluno);
    if (!key) continue;
    contagemPorAluno.set(key, (contagemPorAluno.get(key) || 0) + 1);
  }

  const itens: ItemFilaPedagogica[] = [];

  for (const falta of faltas) {
    // Casos já resolvidos ou com reposição comparecida saem da fila de ação
    if (falta.reposicao_compareceu === true || falta.encaminhamento === 'resolvido') {
      continue;
    }

    const key = normalizeText(falta.nome_aluno);
    const faltasNoMes = contagemPorAluno.get(key) || 1;
    const diasDesdeFalta = Math.max(0, diffDaysISO(falta.data_falta, hojeISO));
    const temReposicaoAgendada = Boolean(falta.reposicao_data || falta.reposicao_alocacao_id);
    const reposicaoVencida = Boolean(
      falta.reposicao_data &&
        falta.reposicao_data < hojeISO &&
        falta.reposicao_compareceu === null
    );
    const isNoShow = falta.reposicao_compareceu === false || reposicaoVencida;

    const cidadesExternas = detectarCidadesExternas(falta.nome_aluno, alocacoes);
    const sugerirOnline = cidadesExternas.length > 0;
    const ficha = fichasPorNome.get(key);
    const diasInicio = ficha?.data_inicio_curso
      ? diffDaysISO(ficha.data_inicio_curso, hojeISO)
      : null;
    const emCohort90d =
      (diasInicio !== null && diasInicio >= 0 && diasInicio <= 90) ||
      temAtributoAlunoNovo(falta.nome_aluno, alocacoes);

    // Se tem reposição futura ainda dentro do prazo e não foi marcado como no-show nem financeiro/coordenação explícito,
    // aguarda a data da reposição sem poluir a fila imediata.
    if (
      temReposicaoAgendada &&
      !isNoShow &&
      falta.encaminhamento !== 'financeiro' &&
      falta.encaminhamento !== 'coordenacao'
    ) {
      continue;
    }

    let prioridade: PrioridadeAcaoPedagogica;
    let setorResponsavel: EncaminhamentoSetor;
    let motivoPrioridade: string;
    let cenarioSugerido: CenarioWhatsApp;

    if (isNoShow) {
      prioridade = 'no_show';
      setorResponsavel =
        falta.encaminhamento || (faltasNoMes >= alertaAtencao ? 'coordenacao' : 'educador');
      motivoPrioridade =
        falta.reposicao_compareceu === false
          ? 'Faltou na reposição agendada (no-show)'
          : `Reposição vencida (${falta.reposicao_data})`;
      cenarioSugerido = sugerirOnline ? 'outra_cidade_online' : 'no_show';
    } else if (falta.encaminhamento === 'financeiro') {
      prioridade = 'financeiro';
      setorResponsavel = 'financeiro';
      motivoPrioridade = 'Encaminhado ao Financeiro (Prevenção SAM)';
      cenarioSugerido = 'repasse_financeiro';
    } else if (
      falta.encaminhamento === 'coordenacao' ||
      faltasNoMes >= alertaAtencao ||
      diasDesdeFalta >= 14
    ) {
      prioridade = 'coordenacao';
      setorResponsavel = 'coordenacao';
      motivoPrioridade =
        faltasNoMes >= alertaAtencao
          ? `${faltasNoMes} faltas no mês (Coordenação)`
          : diasDesdeFalta >= 14
            ? `${diasDesdeFalta} dias sem reposição (Atenção SAM)`
            : 'Encaminhado à Coordenação';
      cenarioSugerido = sugerirOnline ? 'outra_cidade_online' : 'coordenacao_reincidente';
    } else {
      prioridade = 'educador';
      setorResponsavel = falta.encaminhamento || 'educador';
      motivoPrioridade = '1ª falta sem reposição agendada';
      cenarioSugerido = sugerirOnline ? 'outra_cidade_online' : 'primeira_falta';
    }

    itens.push({
      falta,
      prioridade,
      setorResponsavel,
      motivoPrioridade,
      faltasNoMes,
      diasSemPresencaEstimado: diasDesdeFalta,
      cidadesExternas,
      sugerirOnline,
      emCohort90d,
      telefone: ficha?.telefone || null,
      cenarioSugerido,
    });
  }

  itens.sort((a, b) => {
    const pDiff = PRIORIDADE_ORDEM[a.prioridade] - PRIORIDADE_ORDEM[b.prioridade];
    if (pDiff !== 0) return pDiff;
    if (b.faltasNoMes !== a.faltasNoMes) return b.faltasNoMes - a.faltasNoMes;
    return a.falta.data_falta.localeCompare(b.falta.data_falta);
  });

  return itens;
}

export function calcularResumoDashboardPedagogico(params: {
  mesAno: string;
  hojeISO: string;
  faltas: FaltaRegistro[];
  salas: Sala[];
  turnos: Turno[];
  alocacoes: Alocacao[];
  fichas: FichaContatoResumo[];
  alertaAtencao?: number;
}): ResumoDashboardPedagogico {
  const {
    mesAno,
    hojeISO,
    faltas,
    salas,
    turnos,
    alocacoes,
    fichas,
    alertaAtencao = 2,
  } = params;

  const fichasPorNome = new Map<string, FichaContatoResumo>();
  for (const f of fichas) {
    const key = normalizeText(f.nome);
    if (key && !fichasPorNome.has(key)) {
      fichasPorNome.set(key, f);
    }
  }

  const fila = classificarFilaPedagogica({
    faltas,
    alocacoes,
    fichasPorNome,
    hojeISO,
    alertaAtencao,
  });

  const contagemPorPrioridade: Record<PrioridadeAcaoPedagogica, number> = {
    no_show: 0,
    financeiro: 0,
    coordenacao: 0,
    educador: 0,
  };
  for (const item of fila) {
    contagemPorPrioridade[item.prioridade] += 1;
  }

  let reposicoesConcluidas = 0;
  let reposicoesNoShowTotal = 0;
  let reposicoesPendentesTotal = 0;

  const eduMap = new Map<string, ResumoEducadorPedagogico>();
  const ensureEdu = (nome: string): ResumoEducadorPedagogico => {
    const key = normalizeText(nome) || 'sem_educador';
    const existing = eduMap.get(key);
    if (existing) return existing;
    const created: ResumoEducadorPedagogico = {
      educador: nome || 'Sem educador',
      totalFaltas: 0,
      reposicoesAgendadas: 0,
      reposicoesRecuperadas: 0,
      reposicoesNoShow: 0,
      reposicoesPendentes: 0,
      taxaRecuperacaoPct: null,
    };
    eduMap.set(key, created);
    return created;
  };

  for (const f of faltas) {
    const edu = ensureEdu(f.educador?.trim() || 'Sem educador');
    edu.totalFaltas += 1;
    const temRep = Boolean(f.reposicao_data || f.reposicao_alocacao_id);
    if (temRep) {
      edu.reposicoesAgendadas += 1;
      if (f.reposicao_compareceu === true) {
        reposicoesConcluidas += 1;
        edu.reposicoesRecuperadas += 1;
      } else if (f.reposicao_compareceu === false) {
        reposicoesNoShowTotal += 1;
        edu.reposicoesNoShow += 1;
      } else {
        reposicoesPendentesTotal += 1;
        edu.reposicoesPendentes += 1;
      }
    }
  }

  const porEducador = Array.from(eduMap.values())
    .map((e) => {
      const decididas = e.reposicoesRecuperadas + e.reposicoesNoShow;
      return {
        ...e,
        taxaRecuperacaoPct:
          decididas > 0 ? Math.round((e.reposicoesRecuperadas / decididas) * 100) : null,
      };
    })
    .sort((a, b) => b.totalFaltas - a.totalFaltas || a.educador.localeCompare(b.educador, 'pt-BR'));

  const decididasGeral = reposicoesConcluidas + reposicoesNoShowTotal;
  const taxaRecuperacaoGeralPct =
    decididasGeral > 0 ? Math.round((reposicoesConcluidas / decididasGeral) * 100) : null;

  const alocByTurno = new Map<string, Alocacao[]>();
  for (const a of alocacoes) {
    const list = alocByTurno.get(a.turno_id) || [];
    list.push(a);
    alocByTurno.set(a.turno_id, list);
  }

  const vagasPorSala = salas.map((s) => {
    const salaTurnos = turnos.filter((t) => t.sala_id === s.id);
    let vagasLivres = 0;
    let capacidadeTotal = 0;
    for (const t of salaTurnos) {
      const resumoT = calcularResumoTurno(t, alocByTurno.get(t.id) || [], hojeISO);
      vagasLivres += resumoT.vagasLivres;
      capacidadeTotal += resumoT.capacidade;
    }
    return {
      salaId: s.id,
      salaNome: s.nome,
      tipo: s.tipo,
      vagasLivres,
      capacidadeTotal,
    };
  });

  // Cohort 90d com faltas no mês
  const cohortMap = new Map<string, ItemCohort90d>();
  for (const f of faltas) {
    const key = normalizeText(f.nome_aluno);
    if (!key) continue;
    const ficha = fichasPorNome.get(key);
    const diasInicio = ficha?.data_inicio_curso
      ? diffDaysISO(ficha.data_inicio_curso, hojeISO)
      : null;
    const isCohort =
      (diasInicio !== null && diasInicio >= 0 && diasInicio <= 90) ||
      temAtributoAlunoNovo(f.nome_aluno, alocacoes);
    if (!isCohort) continue;
    const curr = cohortMap.get(key);
    if (curr) {
      curr.faltasNoMes += 1;
    } else {
      cohortMap.set(key, {
        nome_aluno: f.nome_aluno,
        data_inicio_curso: ficha?.data_inicio_curso || null,
        diasDesdeInicio: diasInicio,
        faltasNoMes: 1,
        telefone: ficha?.telefone || null,
        educador: f.educador || null,
      });
    }
  }
  const cohort90d = Array.from(cohortMap.values()).sort(
    (a, b) => b.faltasNoMes - a.faltasNoMes || a.nome_aluno.localeCompare(b.nome_aluno, 'pt-BR')
  );

  // Concluintes próximos (0 a 45 dias para término) para repasse de Renovação ao Comercial
  const renovacoesProximas: ItemRenovacaoProxima[] = [];
  for (const f of fichas) {
    if (!f.data_termino_curso) continue;
    const dias = diffDaysISO(hojeISO, f.data_termino_curso);
    if (dias >= -7 && dias <= 45) {
      renovacoesProximas.push({
        nome_aluno: f.nome,
        data_termino_curso: f.data_termino_curso,
        diasParaTermino: dias,
        telefone: f.telefone,
        textoRepasseComercial: gerarMensagemWhatsApp('repasse_comercial', {
          nomeAluno: f.nome,
          dataTermino: f.data_termino_curso,
        }),
      });
    }
  }
  renovacoesProximas.sort((a, b) => a.diasParaTermino - b.diasParaTermino);

  return {
    fila,
    contagemPorPrioridade,
    taxaRecuperacaoGeralPct,
    reposicoesConcluidas,
    reposicoesNoShowTotal,
    reposicoesPendentesTotal,
    porEducador,
    vagasPorSala,
    cohort90d,
    renovacoesProximas,
    sprintUltimaSemana: isUltimaSemanaDoMes(hojeISO, mesAno),
  };
}
