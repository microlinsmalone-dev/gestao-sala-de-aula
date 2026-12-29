import type {
  Alocacao,
  AtributoConfig,
  ConfiguracaoMapa,
  MapaFiltros,
  MapaResumo,
  Turno,
  TurnoResumo,
} from '@/types/sala';

export const DIAS_SEMANA_ORDEM = [
  'SEGUNDA',
  'TERÇA',
  'QUARTA',
  'QUINTA',
  'SEXTA',
  'SÁBADO',
  'DOMINGO',
] as const;

export const DEFAULT_DAY_COLORS: Record<string, string> = {
  SEGUNDA: '#F1C232',
  TERÇA: '#6AA84F',
  QUARTA: '#45818E',
  QUINTA: '#674EA7',
  SEXTA: '#A64D79',
  SÁBADO: '#FF9900',
  DOMINGO: '#64748B',
};

export const DAY_PASTEL_BG: Record<string, string> = {
  SEGUNDA: '#FCE5CD',
  TERÇA: '#D9EAD3',
  QUARTA: '#D0E0E3',
  QUINTA: '#D9D2E9',
  SEXTA: '#EAD1DC',
  SÁBADO: '#FCE5CD',
  DOMINGO: '#F1F5F9',
};

export function getDiaPastelBg(diaSemana: string): string {
  const norm = normalizeDiaSemana(diaSemana);
  return DAY_PASTEL_BG[norm] || '#FFFFFF';
}

export function getContrastTextColor(hexColor: string): '#0F172A' | '#FFFFFF' {
  const hex = hexColor.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return '#FFFFFF';
  const r = parseInt(hex.slice(0, 2), 16) / 255;
  const g = parseInt(hex.slice(2, 4), 16) / 255;
  const b = parseInt(hex.slice(4, 6), 16) / 255;
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const luminance = 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
  return luminance > 0.42 ? '#0F172A' : '#FFFFFF';
}

export function isDestaqueVermelho(
  alocacao: Pick<
    Alocacao,
    'tipo_celula' | 'modalidade' | 'atributos' | 'aluno_novo_inicio' | 'aluno_novo_expira_em'
  >,
  hojeISO: string = getHojeISO(),
  diasPadrao: number = 30
): boolean {
  if (alocacao.tipo_celula !== 'aluno') return false;
  const mod = normalizeText(alocacao.modalidade);
  if (['reposicao', 'robotica', 'digitacao', 'aula teste', 'aula inaugural'].includes(mod)) {
    return true;
  }
  const attrs = getEffectiveAtributos(alocacao, hojeISO, diasPadrao);
  return attrs.some((a) => {
    const n = normalizeText(a);
    return n === 'aluno novo' || n === 'prefeitura' || n === '1 aula';
  });
}

export function formatEducadorHeader(educador: string | null | undefined): string {
  const clean = educador?.trim();
  if (!clean) return '';
  const n = normalizeText(clean);
  const isFeminino =
    n.startsWith('amanda') ||
    n.startsWith('pyetra') ||
    n.startsWith('maria eduarda') ||
    n.startsWith('patricia');
  return `${isFeminino ? 'EDUCADORA' : 'EDUCADOR'}: ${clean.toUpperCase()}`;
}

export function getEducadorBadgeStyle(educador: string | null | undefined): {
  bg: string;
  text: string;
} {
  const n = normalizeText(educador);
  if (!n) return { bg: '#F1F5F9', text: '#64748B' };
  if (n.includes('malone')) return { bg: '#34D399', text: '#052E16' };
  if (n.includes('pyetra')) return { bg: '#A64D79', text: '#FFFFFF' };
  if (n.includes('amanda') || n.includes('maria eduarda')) {
    return { bg: '#F472B6', text: '#0F172A' };
  }
  if (n.includes('antonio')) return { bg: '#67E8F9', text: '#0F172A' };
  if (n.includes('cleber')) return { bg: '#FEF3C7', text: '#92400E' };
  if (n.includes('andrey')) return { bg: '#E0E7FF', text: '#3730A3' };
  return { bg: '#E2E8F0', text: '#1E293B' };
}

export function getSubtituloStyle(
  subtitulo: string | null | undefined,
  educador?: string | null
): {
  bg: string;
  text: string;
} {
  const n = normalizeText(subtitulo);
  if (!n) return { bg: '#F1F5F9', text: '#64748B' };
  if (n.includes('ingles')) return { bg: '#F472B6', text: '#0F172A' };
  if (n.includes('kids')) return { bg: '#FB923C', text: '#0F172A' };
  if (n.includes('robotica') || n.includes('nova alianca')) {
    if (educador?.trim()) {
      return getEducadorBadgeStyle(educador);
    }
    return { bg: '#FFFFFF', text: '#0F172A' };
  }
  if (educador?.trim()) {
    return getEducadorBadgeStyle(educador);
  }
  return { bg: '#F1F5F9', text: '#0F172A' };
}

export const DEFAULT_CONFIG: ConfiguracaoMapa = {
  aluno_novo_dias: 30,
  alerta_faltas_atencao: 2,
  alerta_faltas_critico: 3,
  cores_dias: { ...DEFAULT_DAY_COLORS },
};

export const DEFAULT_ATRIBUTOS: AtributoConfig[] = [
  { id: 'm-normal', nome: 'Normal', categoria: 'modalidade', cor_bg: '#F1F5F9', cor_texto: '#0F172A', requer_data: false, expira_em_dias: null, ordem: 1, ativo: true },
  { id: 'm-reposicao', nome: 'Reposição', categoria: 'modalidade', cor_bg: '#FEF2F2', cor_texto: '#B91C1C', requer_data: true, expira_em_dias: null, ordem: 2, ativo: true },
  { id: 'm-robotica', nome: 'Robótica', categoria: 'modalidade', cor_bg: '#EEF2FF', cor_texto: '#3730A3', requer_data: false, expira_em_dias: null, ordem: 3, ativo: true },
  { id: 'm-digitacao', nome: 'Digitação', categoria: 'modalidade', cor_bg: '#FFF7ED', cor_texto: '#C2410C', requer_data: false, expira_em_dias: null, ordem: 4, ativo: true },
  { id: 'm-ingles', nome: 'Inglês', categoria: 'modalidade', cor_bg: '#ECFDF5', cor_texto: '#065F46', requer_data: false, expira_em_dias: null, ordem: 5, ativo: true },
  { id: 'm-kids', nome: 'Kids', categoria: 'modalidade', cor_bg: '#FDF2F8', cor_texto: '#9D174D', requer_data: false, expira_em_dias: null, ordem: 6, ativo: true },
  { id: 'm-online', nome: 'Online', categoria: 'modalidade', cor_bg: '#F0F9FF', cor_texto: '#0369A1', requer_data: false, expira_em_dias: null, ordem: 7, ativo: true },
  { id: 'm-cuidador', nome: 'Cuidador', categoria: 'modalidade', cor_bg: '#F5F3FF', cor_texto: '#5B21B6', requer_data: false, expira_em_dias: null, ordem: 8, ativo: true },
  { id: 'm-inaugural', nome: 'Aula Inaugural', categoria: 'modalidade', cor_bg: '#FEFCE8', cor_texto: '#854D0E', requer_data: false, expira_em_dias: null, ordem: 9, ativo: true },
  { id: 'm-teste', nome: 'Aula Teste', categoria: 'modalidade', cor_bg: '#FEFCE8', cor_texto: '#854D0E', requer_data: true, expira_em_dias: null, ordem: 10, ativo: true },
  { id: 'a-novo', nome: 'Aluno Novo', categoria: 'atributo', cor_bg: '#FEE2E2', cor_texto: '#991B1B', requer_data: false, expira_em_dias: 30, ordem: 1, ativo: true },
  { id: 'a-prefeitura', nome: 'Prefeitura', categoria: 'atributo', cor_bg: '#DBEAFE', cor_texto: '#1E40AF', requer_data: false, expira_em_dias: null, ordem: 2, ativo: true },
  { id: 'a-nova-alianca', nome: 'Nova Aliança', categoria: 'atributo', cor_bg: '#E0E7FF', cor_texto: '#3730A3', requer_data: false, expira_em_dias: null, ordem: 3, ativo: true },
  { id: 'a-cedral', nome: 'Cedral', categoria: 'atributo', cor_bg: '#CCFBF1', cor_texto: '#115E59', requer_data: false, expira_em_dias: null, ordem: 4, ativo: true },
  { id: 'a-bady', nome: 'Bady', categoria: 'atributo', cor_bg: '#FCE7F3', cor_texto: '#9D174D', requer_data: false, expira_em_dias: null, ordem: 5, ativo: true },
  { id: 'a-1aula', nome: '1 Aula', categoria: 'atributo', cor_bg: '#F3F4F6', cor_texto: '#374151', requer_data: false, expira_em_dias: null, ordem: 6, ativo: true },
  { id: 'a-revezamento', nome: 'Revezamento', categoria: 'atributo', cor_bg: '#FEF3C7', cor_texto: '#92400E', requer_data: false, expira_em_dias: null, ordem: 7, ativo: false },
];

export const INITIAL_FILTROS: MapaFiltros = {
  busca: '',
  diaSemana: '',
  modalidade: '',
  atributo: '',
  educador: '',
  apenasVagasLivres: false,
  apenasReposicoesVencidas: false,
};

export function normalizeText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function normalizeDiaSemana(raw: string): string {
  const norm = normalizeText(raw).replace(/-feira/g, '').trim();
  if (norm.startsWith('seg')) return 'SEGUNDA';
  if (norm.startsWith('ter')) return 'TERÇA';
  if (norm.startsWith('qua')) return 'QUARTA';
  if (norm.startsWith('qui')) return 'QUINTA';
  if (norm.startsWith('sex')) return 'SEXTA';
  if (norm.startsWith('sab')) return 'SÁBADO';
  if (norm.startsWith('dom')) return 'DOMINGO';
  return raw.trim().toUpperCase();
}

export function getHojeISO(refDate: Date = new Date()): string {
  const y = refDate.getFullYear();
  const m = String(refDate.getMonth() + 1).padStart(2, '0');
  const d = String(refDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  const ry = dt.getUTCFullYear();
  const rm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const rd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

export function formatarDataCurta(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}`;
}

export function parseDataDiaMes(ddmm: string, anoReferencia: number): string | null {
  const match = ddmm.trim().match(/^(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?$/);
  if (!match) return null;
  const dia = Number(match[1]);
  const mes = Number(match[2]);
  if (dia < 1 || dia > 31 || mes < 1 || mes > 12) return null;
  let ano = anoReferencia;
  if (match[3]) {
    const parsedYear = Number(match[3]);
    ano = parsedYear < 100 ? 2000 + parsedYear : parsedYear;
  }
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  if (dt.getUTCMonth() + 1 !== mes || dt.getUTCDate() !== dia) return null;
  return `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

export function isAlunoNovoAtivo(
  alocacao: Pick<Alocacao, 'tipo_celula' | 'atributos' | 'aluno_novo_inicio' | 'aluno_novo_expira_em'>,
  hojeISO: string = getHojeISO(),
  diasPadrao: number = 30
): boolean {
  if (alocacao.tipo_celula !== 'aluno') return false;
  const hasTag = (alocacao.atributos || []).some(
    (attr) => normalizeText(attr) === 'aluno novo'
  );
  if (!hasTag) return false;

  if (alocacao.aluno_novo_expira_em) {
    return hojeISO <= alocacao.aluno_novo_expira_em;
  }

  if (alocacao.aluno_novo_inicio) {
    const expira = addDaysISO(alocacao.aluno_novo_inicio, Math.max(1, diasPadrao));
    return hojeISO <= expira;
  }

  return true;
}

export function getEffectiveAtributos(
  alocacao: Pick<Alocacao, 'tipo_celula' | 'atributos' | 'aluno_novo_inicio' | 'aluno_novo_expira_em'>,
  hojeISO: string = getHojeISO(),
  diasPadrao: number = 30
): string[] {
  if (alocacao.tipo_celula !== 'aluno') return [];
  const ativo = isAlunoNovoAtivo(alocacao, hojeISO, diasPadrao);
  return (alocacao.atributos || []).filter((attr) => {
    if (normalizeText(attr) === 'aluno novo') return ativo;
    return true;
  });
}

export function isReposicaoVencida(
  alocacao: Pick<Alocacao, 'tipo_celula' | 'modalidade' | 'data_reposicao' | 'reposicao_status'>,
  hojeISO: string = getHojeISO()
): boolean {
  if (alocacao.tipo_celula !== 'aluno') return false;
  if (normalizeText(alocacao.modalidade) !== 'reposicao') return false;
  if (!alocacao.data_reposicao) return false;
  if (alocacao.reposicao_status === 'compareceu') return false;
  return alocacao.data_reposicao < hojeISO;
}

export function calcularResumoTurno(
  turno: Pick<Turno, 'id' | 'capacidade'>,
  alocacoesDoTurno: Alocacao[],
  hojeISO: string = getHojeISO()
): TurnoResumo {
  let ocupados = 0;
  let bloqueados = 0;
  let reposicoes = 0;
  let reposicoesVencidas = 0;

  for (const a of alocacoesDoTurno) {
    if (a.linha > turno.capacidade) continue;
    if (a.tipo_celula === 'bloqueado') {
      bloqueados += 1;
    } else if (a.nome_aluno && a.nome_aluno.trim()) {
      ocupados += 1;
      if (normalizeText(a.modalidade) === 'reposicao') {
        reposicoes += 1;
        if (isReposicaoVencida(a, hojeISO)) {
          reposicoesVencidas += 1;
        }
      }
    }
  }

  return {
    turnoId: turno.id,
    capacidade: turno.capacidade,
    ocupados,
    bloqueados,
    vagasLivres: Math.max(0, turno.capacidade - ocupados - bloqueados),
    reposicoes,
    reposicoesVencidas,
  };
}

export function calcularResumoMapa(
  turnos: Turno[],
  alocacoes: Alocacao[],
  hojeISO: string = getHojeISO(),
  diasPadrao: number = 30
): MapaResumo {
  const turnoMap = new Map<string, Turno>();
  for (const t of turnos) turnoMap.set(t.id, t);

  const porTurno = new Map<string, Alocacao[]>();
  for (const a of alocacoes) {
    if (!turnoMap.has(a.turno_id)) continue;
    const list = porTurno.get(a.turno_id) || [];
    list.push(a);
    porTurno.set(a.turno_id, list);
  }

  const nomesUnicos = new Set<string>();
  const porModalidade: Record<string, number> = {};
  const porAtributo: Record<string, number> = {};

  let totalAlocacoes = 0;
  let totalBloqueados = 0;
  let vagasLivresTotal = 0;
  let capacidadeUtilTotal = 0;
  let reposicoesAgendadas = 0;
  let reposicoesVencidas = 0;
  let alunosNovosAtivos = 0;

  for (const turno of turnos) {
    const list = porTurno.get(turno.id) || [];
    const resumoT = calcularResumoTurno(turno, list, hojeISO);
    totalAlocacoes += resumoT.ocupados;
    totalBloqueados += resumoT.bloqueados;
    vagasLivresTotal += resumoT.vagasLivres;
    capacidadeUtilTotal += Math.max(0, turno.capacidade - resumoT.bloqueados);
    reposicoesAgendadas += resumoT.reposicoes;
    reposicoesVencidas += resumoT.reposicoesVencidas;

    for (const a of list) {
      if (a.linha > turno.capacidade) continue;
      if (a.tipo_celula !== 'aluno' || !a.nome_aluno?.trim()) continue;

      nomesUnicos.add(normalizeText(a.nome_aluno));
      const mod = a.modalidade || 'Normal';
      porModalidade[mod] = (porModalidade[mod] || 0) + 1;

      const attrs = getEffectiveAtributos(a, hojeISO, diasPadrao);
      for (const attr of attrs) {
        porAtributo[attr] = (porAtributo[attr] || 0) + 1;
        if (normalizeText(attr) === 'aluno novo') {
          alunosNovosAtivos += 1;
        }
      }
    }
  }

  return {
    totalAlocacoes,
    alunosUnicos: nomesUnicos.size,
    totalBloqueados,
    vagasLivresTotal,
    capacidadeUtilTotal,
    reposicoesAgendadas,
    reposicoesVencidas,
    alunosNovosAtivos,
    porModalidade,
    porAtributo,
  };
}

export function hasActiveCellFilter(filtros: MapaFiltros): boolean {
  return Boolean(
    filtros.busca.trim() ||
      filtros.modalidade ||
      filtros.atributo ||
      filtros.apenasReposicoesVencidas
  );
}

export function alocacaoCombinaFiltro(
  alocacao: Alocacao,
  filtros: MapaFiltros,
  hojeISO: string = getHojeISO(),
  diasPadrao: number = 30
): boolean {
  if (alocacao.tipo_celula !== 'aluno' || !alocacao.nome_aluno?.trim()) {
    return false;
  }

  if (filtros.busca.trim()) {
    const q = normalizeText(filtros.busca);
    const haystack = normalizeText(
      `${alocacao.nome_aluno} ${alocacao.modalidade} ${(alocacao.atributos || []).join(' ')} ${alocacao.observacao || ''}`
    );
    if (!haystack.includes(q)) return false;
  }

  if (filtros.modalidade && normalizeText(alocacao.modalidade) !== normalizeText(filtros.modalidade)) {
    return false;
  }

  if (filtros.atributo) {
    const attrs = getEffectiveAtributos(alocacao, hojeISO, diasPadrao);
    if (!attrs.some((a) => normalizeText(a) === normalizeText(filtros.atributo))) {
      return false;
    }
  }

  if (filtros.apenasReposicoesVencidas && !isReposicaoVencida(alocacao, hojeISO)) {
    return false;
  }

  return true;
}

export function getDiaColor(diaSemana: string, coresDias: Record<string, string>): string {
  const norm = normalizeDiaSemana(diaSemana);
  return coresDias[norm] || DEFAULT_DAY_COLORS[norm] || '#334155';
}

export function getAtributoStyle(
  nome: string,
  catalog: AtributoConfig[]
): { bg: string; text: string } {
  const found = catalog.find((c) => normalizeText(c.nome) === normalizeText(nome));
  if (found) {
    return { bg: found.cor_bg, text: found.cor_texto };
  }
  return { bg: '#F1F5F9', text: '#334155' };
}

export function extractOnlineSlotInfo(observacao: string | null | undefined): {
  horario: string;
  complemento: string;
} {
  const raw = observacao?.trim() || '';
  if (!raw) return { horario: '', complemento: '' };

  const match = raw.match(/^(\d{1,2}:\d{2})(?:\s*(?:\||-|·)\s*(.*))?$/);
  if (!match) {
    return { horario: '', complemento: raw };
  }

  const [hh, mm] = match[1].split(':');
  const horario = `${hh.padStart(2, '0')}:${mm}`;
  const complemento = (match[2] || '').trim();
  return { horario, complemento };
}

export function composeOnlineObservacao(
  horario: string | null | undefined,
  complemento: string | null | undefined
): string | null {
  const h = horario?.trim() || '';
  const c = complemento?.trim() || '';
  if (h && c) return `${h} | ${c}`;
  if (h) return h;
  if (c) return c;
  return null;
}

export function formatOnlineDayHeader(diaSemana: string): string {
  const norm = normalizeDiaSemana(diaSemana);
  if (
    norm === 'SEGUNDA' ||
    norm === 'TERÇA' ||
    norm === 'QUARTA' ||
    norm === 'QUINTA' ||
    norm === 'SEXTA'
  ) {
    return `${norm}-FEIRA`;
  }
  return norm;
}

export function buildCellDisplaySummary(
  alocacao: Alocacao,
  hojeISO: string = getHojeISO(),
  diasPadrao: number = 30,
  options?: { hideOnlineModality?: boolean; observacaoOverride?: string | null }
): string {
  if (alocacao.tipo_celula === 'bloqueado') return 'X';
  if (!alocacao.nome_aluno?.trim()) return '';

  const tags: string[] = [];
  const modNorm = normalizeText(alocacao.modalidade);
  const omitMod =
    modNorm === 'normal' || (Boolean(options?.hideOnlineModality) && modNorm === 'online');

  if (alocacao.modalidade && !omitMod) {
    if (modNorm === 'reposicao' && alocacao.data_reposicao) {
      tags.push(`Reposição ${formatarDataCurta(alocacao.data_reposicao)}`);
    } else {
      tags.push(alocacao.modalidade);
    }
  }
  const attrs = getEffectiveAtributos(alocacao, hojeISO, diasPadrao);
  for (const attr of attrs) {
    tags.push(attr);
  }
  const obsToShow =
    options?.observacaoOverride !== undefined
      ? options.observacaoOverride?.trim()
      : alocacao.observacao?.trim();
  if (obsToShow) {
    tags.push(obsToShow);
  }

  return tags.length > 0
    ? `${alocacao.nome_aluno.trim()} (${tags.join(' • ')})`
    : alocacao.nome_aluno.trim();
}
