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
