export type TipoSala = 'grade' | 'online';
export type TipoCelula = 'aluno' | 'bloqueado';
export type ReposicaoStatus = 'pendente' | 'compareceu' | 'faltou';
export type CategoriaAtributo = 'modalidade' | 'atributo';

export interface Sala {
  id: string;
  nome: string;
  tipo: TipoSala;
  capacidade_padrao: number;
  ordem: number;
  ativa: boolean;
  created_at?: string;
}

export interface Turno {
  id: string;
  sala_id: string;
  dia_semana: string;
  horario: string;
  subtitulo: string | null;
  educador: string | null;
  capacidade: number;
  bloco_ordem: number;
  ordem: number;
  ativo: boolean;
  created_at?: string;
}

export interface Alocacao {
  id: string;
  turno_id: string;
  linha: number;
  tipo_celula: TipoCelula;
  nome_aluno: string | null;
  modalidade: string;
  atributos: string[];
  observacao: string | null;
  data_reposicao: string | null; // YYYY-MM-DD
  reposicao_status: ReposicaoStatus | null;
  aluno_novo_inicio: string | null; // YYYY-MM-DD
  aluno_novo_expira_em: string | null; // YYYY-MM-DD
  educador?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AtributoConfig {
  id: string;
  nome: string;
  categoria: CategoriaAtributo;
  cor_bg: string;
  cor_texto: string;
  requer_data: boolean;
  expira_em_dias: number | null;
  ordem: number;
  ativo: boolean;
}

export interface ConfiguracaoMapa {
  aluno_novo_dias: number;
  alerta_faltas_atencao: number;
  alerta_faltas_critico: number;
  cores_dias: Record<string, string>;
}

export interface MapaFiltros {
  busca: string;
  diaSemana: string; // '' = todos
  modalidade: string; // '' = todas
  atributo: string; // '' = todos
  educador: string; // '' = todos
  apenasVagasLivres: boolean;
  apenasReposicoesVencidas: boolean;
}

export interface TurnoResumo {
  turnoId: string;
  capacidade: number;
  ocupados: number;
  bloqueados: number;
  vagasLivres: number;
  reposicoes: number;
  reposicoesVencidas: number;
}

export interface MapaResumo {
  totalAlocacoes: number;
  alunosUnicos: number;
  totalBloqueados: number;
  vagasLivresTotal: number;
  capacidadeUtilTotal: number;
  reposicoesAgendadas: number;
  reposicoesVencidas: number;
  alunosNovosAtivos: number;
  porModalidade: Record<string, number>;
  porAtributo: Record<string, number>;
}

export interface CellAddress {
  turnoId: string;
  linha: number;
}

export interface ClipboardItem {
  offsetLinha: number;
  tipo_celula: TipoCelula;
  nome_aluno: string | null;
  modalidade: string;
  atributos: string[];
  observacao: string | null;
  data_reposicao: string | null;
  reposicao_status: ReposicaoStatus | null;
  aluno_novo_inicio: string | null;
  aluno_novo_expira_em: string | null;
  educador?: string | null;
}

export interface ClipboardPayload {
  mode: 'copy' | 'cut';
  sourceAddresses: CellAddress[];
  items: ClipboardItem[];
}

export interface ParsedAlocacaoImport {
  linha: number;
  tipo_celula: TipoCelula;
  nome_aluno: string | null;
  modalidade: string;
  atributos: string[];
  observacao: string | null;
  data_reposicao: string | null;
  reposicao_status: ReposicaoStatus | null;
  aluno_novo_inicio: string | null;
  aluno_novo_expira_em: string | null;
  raw: string;
}

export interface ParsedTurnoImport {
  dia_semana: string;
  horario: string;
  subtitulo: string | null;
  educador: string | null;
  capacidade: number;
  bloco_ordem: number;
  ordem: number;
  alocacoes: ParsedAlocacaoImport[];
}

export interface ParsedSalaImport {
  nome: string;
  sheetName: string;
  tipo: TipoSala;
  capacidade_padrao: number;
  ordem: number;
  turnos: ParsedTurnoImport[];
}

export interface ParsedImportWorkbook {
  salas: ParsedSalaImport[];
  resumo: {
    totalSalas: number;
    totalTurnos: number;
    totalAlunos: number;
    totalBloqueados: number;
    totalReposicoes: number;
    totalAlunosNovos: number;
  };
  avisos: string[];
}

export type SeveridadeFalta = 'normal' | 'atencao' | 'critico';
export type EncaminhamentoSetor =
  | 'educador'
  | 'coordenacao'
  | 'financeiro'
  | 'comercial'
  | 'resolvido';
export type PrioridadeAcaoPedagogica =
  | 'no_show'
  | 'financeiro'
  | 'coordenacao'
  | 'educador';
export type CenarioWhatsApp =
  | 'primeira_falta'
  | 'no_show'
  | 'outra_cidade_online'
  | 'coordenacao_reincidente'
  | 'repasse_financeiro'
  | 'repasse_comercial';

export interface FaltaRegistro {
  id: string;
  mes_ano: string; // YYYY-MM
  nome_aluno: string;
  data_falta: string; // YYYY-MM-DD
  educador: string | null;
  motivo: string | null;
  historico_lancado: boolean;
  reposicao_alocacao_id: string | null;
  reposicao_data: string | null; // YYYY-MM-DD
  reposicao_compareceu: boolean | null; // null = pendente, true = sim, false = não
  encaminhamento?: EncaminhamentoSetor | null;
  ultimo_contato_em?: string | null;
  tentativas_contato?: number;
  created_at?: string;
}

export interface SaveFaltaInput {
  mes_ano: string;
  nome_aluno: string;
  data_falta: string;
  educador: string | null;
  motivo: string | null;
  historico_lancado: boolean;
  reposicao_alocacao_id?: string | null;
  reposicao_data?: string | null;
  reposicao_compareceu?: boolean | null;
  encaminhamento?: EncaminhamentoSetor | null;
  ultimo_contato_em?: string | null;
  tentativas_contato?: number;
}

export interface FichaContatoResumo {
  nome: string;
  telefone: string | null;
  data_inicio_curso: string | null;
  data_termino_curso: string | null;
}

export interface ItemFilaPedagogica {
  falta: FaltaRegistro;
  prioridade: PrioridadeAcaoPedagogica;
  setorResponsavel: EncaminhamentoSetor;
  motivoPrioridade: string;
  faltasNoMes: number;
  diasSemPresencaEstimado: number;
  cidadesExternas: string[];
  sugerirOnline: boolean;
  emCohort90d: boolean;
  telefone: string | null;
  cenarioSugerido: CenarioWhatsApp;
}

export interface ResumoEducadorPedagogico {
  educador: string;
  totalFaltas: number;
  reposicoesAgendadas: number;
  reposicoesRecuperadas: number;
  reposicoesNoShow: number;
  reposicoesPendentes: number;
  taxaRecuperacaoPct: number | null;
}

export interface ItemCohort90d {
  nome_aluno: string;
  data_inicio_curso: string | null;
  diasDesdeInicio: number | null;
  faltasNoMes: number;
  telefone: string | null;
  educador: string | null;
}

export interface ItemRenovacaoProxima {
  nome_aluno: string;
  data_termino_curso: string;
  diasParaTermino: number;
  telefone: string | null;
  textoRepasseComercial: string;
}

export interface ResumoDashboardPedagogico {
  fila: ItemFilaPedagogica[];
  contagemPorPrioridade: Record<PrioridadeAcaoPedagogica, number>;
  taxaRecuperacaoGeralPct: number | null;
  reposicoesConcluidas: number;
  reposicoesNoShowTotal: number;
  reposicoesPendentesTotal: number;
  porEducador: ResumoEducadorPedagogico[];
  vagasPorSala: Array<{
    salaId: string;
    salaNome: string;
    tipo: TipoSala;
    vagasLivres: number;
    capacidadeTotal: number;
  }>;
  cohort90d: ItemCohort90d[];
  renovacoesProximas: ItemRenovacaoProxima[];
  sprintUltimaSemana: {
    ativo: boolean;
    diasRestantes: number;
  };
}

export interface FaltasFiltros {
  busca: string;
  educador: string; // '' = todos
  historico: 'todos' | 'pendentes' | 'lancados';
  reposicao: 'todos' | 'sem_reposicao' | 'pendentes' | 'compareceu' | 'faltou';
  apenasReincidentes: boolean;
}

export interface FaltasResumoMes {
  totalFaltas: number;
  alunosUnicos: number;
  historicoPendente: number;
  reposicoesAgendadas: number;
  reposicoesPendentes: number;
  reposicoesCompareceram: number;
  reposicoesFaltaram: number;
  porEducador: Record<string, number>;
  contagemPorAluno: Record<string, number>;
  alunosEmAlerta: Array<{
    nome: string;
    quantidade: number;
    severidade: SeveridadeFalta;
  }>;
}
