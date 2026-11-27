import * as XLSX from 'xlsx';
import type {
  ParsedAlocacaoImport,
  ParsedImportWorkbook,
  ParsedSalaImport,
  ParsedTurnoImport,
} from '@/types/sala';
import { normalizeDiaSemana, normalizeText, parseDataDiaMes } from './mapa-rules';

const DAY_HEADER_REGEX =
  /^(SEGUNDA|TER[CÇ]A|QUARTA|QUINTA|SEXTA|S[AÁ]BADO|DOMINGO)(?:-FEIRA)?/i;

export interface ParsedCellDetails {
  tipo_celula: 'aluno' | 'bloqueado';
  nome_aluno: string | null;
  modalidade: string;
  atributos: string[];
  observacao: string | null;
  data_reposicao: string | null;
  reposicao_status: 'pendente' | null;
  aluno_novo_inicio: string | null;
  aluno_novo_expira_em: string | null;
}

function addUnique(arr: string[], val: string) {
  if (!arr.some((x) => normalizeText(x) === normalizeText(val))) {
    arr.push(val);
  }
}

/**
 * Interpreta o texto livre de uma célula da planilha Google Sheets atual,
 * separando nome do aluno, modalidade, atributos estruturados, datas e observação.
 */
export function parseCellRawText(
  rawValue: string,
  anoReferencia: number = new Date().getFullYear()
): ParsedCellDetails | null {
  const cleanedRaw = rawValue.replace(/\r/g, '').trim();
  if (!cleanedRaw) return null;

  if (/^x+$/i.test(cleanedRaw)) {
    return {
      tipo_celula: 'bloqueado',
      nome_aluno: null,
      modalidade: 'Normal',
      atributos: [],
      observacao: null,
      data_reposicao: null,
      reposicao_status: null,
      aluno_novo_inicio: null,
      aluno_novo_expira_em: null,
    };
  }

  let working = cleanedRaw;
  let modalidade = 'Normal';
  const atributos: string[] = [];
  const obsParts: string[] = [];
  let dataReposicao: string | null = null;
  let alunoNovoExpiraEm: string | null = null;

  // 1. Processa trechos entre parênteses (inclusive parêntese final esquecido na planilha)
  working = working.replace(/\(([^)\n]+)\)?/g, (_full, innerRaw: string) => {
    const inner = innerRaw.trim();
    const norm = normalizeText(inner);
    let consumed = false;

    // Reposição com ou sem data
    if (norm.includes('reposic')) {
      modalidade = 'Reposição';
      const dateMatch = inner.match(/(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?)/);
      if (dateMatch) {
        dataReposicao = parseDataDiaMes(dateMatch[1], anoReferencia);
      }
      consumed = true;
    }

    // Aula Teste
    if (norm.includes('aula teste')) {
      modalidade = 'Aula Teste';
      const dateMatch = inner.match(/(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?)/);
      if (dateMatch) {
        dataReposicao = parseDataDiaMes(dateMatch[1], anoReferencia);
      }
      if (norm.includes('robot')) obsParts.push('Robótica');
      consumed = true;
    }

    // Aula Inaugural
    if (norm.includes('aula inaugural')) {
      modalidade = 'Aula Inaugural';
      consumed = true;
    }

    // Robótica
    if (!consumed && norm.includes('robot')) {
      modalidade = 'Robótica';
      const extra = inner.replace(/rob[oó]tica/gi, '').trim();
      if (extra) obsParts.push(extra);
      consumed = true;
    }

    // Digitação
    if (!consumed && norm.includes('digitac')) {
      modalidade = 'Digitação';
      const extra = inner
        .replace(/aula\s*\+\s*/gi, '')
        .replace(/digita[cç][aã]o/gi, '')
        .trim();
      if (extra) obsParts.push(extra);
      consumed = true;
    }

    // Cuidador
    if (!consumed && norm.includes('cuidador')) {
      modalidade = 'Cuidador';
      consumed = true;
    }

    // Inglês / Kids
    if (!consumed && norm === 'ingles') {
      modalidade = 'Inglês';
      consumed = true;
    }
    if (!consumed && norm === 'kids') {
      modalidade = 'Kids';
      consumed = true;
    }

    // Aluno Novo / Aluna Nova (pode vir com data ex.: "aluno novo 01/12")
    if (norm.includes('aluno novo') || norm.includes('aluna nova')) {
      addUnique(atributos, 'Aluno Novo');
      const dateMatch = inner.match(/(\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{2,4})?)/);
      if (dateMatch) {
        alunoNovoExpiraEm = parseDataDiaMes(dateMatch[1], anoReferencia);
      }
      consumed = true;
    }

    // Prefeitura
    if (norm.includes('prefeitura')) {
      addUnique(atributos, 'Prefeitura');
      consumed = true;
    }

    // Nova Aliança / N. Aliança
    if (norm.includes('nova alianca') || norm.includes('n. alianca') || norm.includes('n alianca')) {
      addUnique(atributos, 'Nova Aliança');
      consumed = true;
    }

    // Bady / Cedral
    if (norm === 'bady' || norm.includes('bady bass')) {
      addUnique(atributos, 'Bady');
      consumed = true;
    }
    if (norm === 'cedral') {
      addUnique(atributos, 'Cedral');
      consumed = true;
    }

    // 1 Aula / 1 hora
    if (norm === '1 aula' || norm === '1 hora' || norm === '1h') {
      addUnique(atributos, '1 Aula');
      consumed = true;
    }

    // Revezamento
    if (norm.includes('revezamento')) {
      addUnique(atributos, 'Revezamento');
      consumed = true;
    }

    // Se não foi um marcador conhecido (ex: Book 2, Celular, Notebook, 19/11), preserva em observação
    if (!consumed && inner) {
      obsParts.push(inner);
    }

    return ' ';
  });

  // 2. Processa marcadores soltos fora de parênteses (quebras de linha ou sufixos)
  const lines = working
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const nameLines: string[] = [];
  for (const line of lines) {
    let cur = line;

    // prof. Pyetra / prof. Malone
    const profMatch = cur.match(/\bprof\.?\s+[A-Za-zÀ-ÿ]+/i);
    if (profMatch) {
      obsParts.push(profMatch[0].trim());
      cur = cur.replace(profMatch[0], ' ').trim();
    }

    // Aula Inaugural solto
    if (/\baula\s+inaugural\b/i.test(cur)) {
      if (modalidade === 'Normal') modalidade = 'Aula Inaugural';
      cur = cur.replace(/\baula\s+inaugural\b/gi, ' ').trim();
    }

    // Aluno Novo / Aluna Nova solto
    if (/\balun[oa]\s+nov[oa]\b/i.test(cur)) {
      addUnique(atributos, 'Aluno Novo');
      cur = cur.replace(/\balun[oa]\s+nov[oa]\b/gi, ' ').trim();
    }

    // Prefeitura solto
    if (/\bprefeitura\b/i.test(cur)) {
      addUnique(atributos, 'Prefeitura');
      cur = cur.replace(/\bprefeitura\b/gi, ' ').trim();
    }

    // CEDRAL solto
    if (/\bcedral\b/i.test(cur)) {
      addUnique(atributos, 'Cedral');
      cur = cur.replace(/\bcedral\b/gi, ' ').trim();
    }

    // Robótica solto (ex: "Benicio\nRobótica", "LEONARDO AGOSTINHO Robótica" ou "09hRobótica")
    cur = cur.replace(/(\d{1,2}h)(rob[oó]tica)/gi, '$1 $2');
    if (/\brob[oó]tica\b/i.test(cur)) {
      if (modalidade === 'Normal') modalidade = 'Robótica';
      const residual = cur.replace(/\brob[oó]tica\b/gi, ' ').trim();
      // Se sobrar texto como "09h" ou "e Digitação até 12h", guarda em observação
      if (/\d{1,2}h|digita[cç][aã]o/i.test(residual)) {
        const timeOrExtra = residual.match(/(\d{1,2}h.*|e\s+digita[cç][aã]o.*)/i);
        if (timeOrExtra) {
          obsParts.push(timeOrExtra[1].trim());
          cur = residual.replace(timeOrExtra[1], ' ').trim();
        } else {
          obsParts.push(cur);
          cur = '';
        }
      } else {
        cur = residual;
      }
    }

    // Digitação solto
    if (/\bdigita[cç][aã]o\b/i.test(cur)) {
      if (modalidade === 'Normal') modalidade = 'Digitação';
      cur = cur.replace(/\bdigita[cç][aã]o\b/gi, ' ').trim();
    }

    cur = cur.replace(/\s+/g, ' ').trim();
    if (cur) {
      nameLines.push(cur);
    }
  }

  const nomeFinal = nameLines.join(' ').replace(/\s+/g, ' ').trim();
  if (!nomeFinal) return null;

  return {
    tipo_celula: 'aluno',
    nome_aluno: nomeFinal,
    modalidade,
    atributos,
    observacao: obsParts.length > 0 ? Array.from(new Set(obsParts)).join(' | ') : null,
    data_reposicao: dataReposicao,
    reposicao_status: modalidade === 'Reposição' ? 'pendente' : null,
    aluno_novo_inicio: null,
    aluno_novo_expira_em: alunoNovoExpiraEm,
  };
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\r/g, '').trim();
}

function parseTurnoHeaderCell(text: string): { dia: string; horario: string } | null {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;
  if (!DAY_HEADER_REGEX.test(lines[0])) return null;

  const dia = normalizeDiaSemana(lines[0]);
  const horarioLine =
    lines.find((l, idx) => idx > 0 && !/vagas\s+livres/i.test(l)) || 'Horário';

  return { dia, horario: horarioLine };
}

function parseEducadorLine(text: string): string | null {
  const clean = text.trim();
  if (!clean) return null;
  const match = clean.match(/educador(?:a)?\s*:\s*(.+)/i);
  if (match) return match[1].trim();
  return null;
}

function parseGridSheet(
  sheetName: string,
  salaNome: string,
  ordemSala: number,
  rows: unknown[][],
  anoReferencia: number
): ParsedSalaImport {
  const turnos: ParsedTurnoImport[] = [];
  let blocoIndex = 0;

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] || [];
    const col0 = cellToString(row[0]);
    const isHeaderRow =
      /^n[º°o]\.?$/i.test(col0) ||
      row.some((c) => /vagas\s+livres/i.test(cellToString(c)));

    if (!isHeaderRow) continue;

    // Descobre colunas de turno nesta linha de cabeçalho
    const blockTurnos: Array<{ col: number; turno: ParsedTurnoImport }> = [];
    const maxCols = Math.max(row.length, 20);
    let ordemNoBloco = 0;

    for (let c = 1; c < maxCols; c++) {
      const headerTxt = cellToString(row[c]);
      const parsedHeader = parseTurnoHeaderCell(headerTxt);
      if (!parsedHeader) continue;

      // Checa até 2 linhas acima para subtitulo (ex: ROBÓTICA / INGLÊS) e EDUCADOR
      // Ignora linhas numeradas (fim do bloco anterior) e marcadores soltos "X"
      let subtitulo: string | null = null;
      let educador: string | null = null;
      for (let up = 1; up <= 2; up++) {
        const upRow = rows[r - up];
        if (!upRow) continue;
        const upCol0 = cellToString(upRow[0]);
        if (/^\d+(?:\.0+)?$/.test(upCol0)) continue;
        const upTxt = cellToString(upRow[c]);
        if (!upTxt || /^x+$/i.test(upTxt)) continue;
        const ed = parseEducadorLine(upTxt);
        if (ed) {
          educador = ed;
        } else if (!/reposi[cç][oõ]es/i.test(upTxt) && !DAY_HEADER_REGEX.test(upTxt)) {
          subtitulo = upTxt;
        }
      }

      blockTurnos.push({
        col: c,
        turno: {
          dia_semana: parsedHeader.dia,
          horario: parsedHeader.horario,
          subtitulo,
          educador,
          capacidade: 10,
          bloco_ordem: blocoIndex,
          ordem: ordemNoBloco++,
          alocacoes: [],
        },
      });
    }

    if (blockTurnos.length === 0) continue;

    // Lê as linhas numeradas (1, 2, 3...) abaixo do cabeçalho até encontrar próximo bloco ou fim dos números
    let maxLinha = 0;
    let nextRow = r + 1;
    let emptyStreak = 0;

    while (nextRow < rows.length) {
      const dataRow = rows[nextRow] || [];
      const firstCell = cellToString(dataRow[0]);

      // Parou ao encontrar outro cabeçalho de bloco
      if (
        /^n[º°o]\.?$/i.test(firstCell) ||
        dataRow.some((c) => /vagas\s+livres/i.test(cellToString(c)))
      ) {
        break;
      }

      const numMatch = firstCell.match(/^(\d+)(?:\.0+)?$/);
      if (!numMatch) {
        emptyStreak++;
        if (emptyStreak >= 3) break;
        nextRow++;
        continue;
      }

      emptyStreak = 0;
      const linhaNum = Number(numMatch[1]);
      if (linhaNum > maxLinha) maxLinha = linhaNum;

      for (const bt of blockTurnos) {
        const rawCell = cellToString(dataRow[bt.col]);
        if (!rawCell) continue;
        const parsed = parseCellRawText(rawCell, anoReferencia);
        if (!parsed) continue;
        bt.turno.alocacoes.push({
          linha: linhaNum,
          ...parsed,
          raw: rawCell,
        });
      }

      nextRow++;
    }

    const isSala2 = /rob[oó]tica|sala\s*2|ingl[eê]s/i.test(salaNome);
    const maxAlocLinha = blockTurnos.reduce((maxL, bt) => {
      const m = bt.turno.alocacoes.reduce((acc, a) => Math.max(acc, a.linha), 0);
      return Math.max(maxL, m);
    }, 0);

    for (const bt of blockTurnos) {
      bt.turno.capacidade = isSala2
        ? Math.max(10, maxAlocLinha)
        : Math.max(maxLinha, 8);
      turnos.push(bt.turno);
    }

    blocoIndex++;
    r = nextRow - 1;
  }

  const maxCap = turnos.reduce((acc, t) => Math.max(acc, t.capacidade), 16);

  return {
    nome: salaNome,
    sheetName,
    tipo: 'grade',
    capacidade_padrao: maxCap,
    ordem: ordemSala,
    turnos,
  };
}

function parseOnlineSheet(
  sheetName: string,
  salaNome: string,
  ordemSala: number,
  rows: unknown[][],
  anoReferencia: number
): ParsedSalaImport {
  const turnos: ParsedTurnoImport[] = [];
  let blocoIndex = 0;

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] || [];
    const hasHorarioHeader = row.some((c) => normalizeText(cellToString(c)) === 'horario');
    if (!hasHorarioHeader) continue;

    const pairs: Array<{ timeCol: number; studentCol: number; turno: ParsedTurnoImport }> = [];
    let ordem = 0;

    for (let c = 0; c < row.length - 1; c++) {
      if (normalizeText(cellToString(row[c])) !== 'horario') continue;
      const dayTxt = cellToString(row[c + 1]);
      if (!dayTxt || !DAY_HEADER_REGEX.test(dayTxt)) continue;

      pairs.push({
        timeCol: c,
        studentCol: c + 1,
        turno: {
          dia_semana: normalizeDiaSemana(dayTxt),
          horario: 'Online',
          subtitulo: 'AULA ONLINE',
          educador: null,
          capacidade: 12,
          bloco_ordem: blocoIndex,
          ordem: ordem++,
          alocacoes: [],
        },
      });
    }

    if (pairs.length === 0) continue;

    let nextRow = r + 1;
    let emptyStreak = 0;
    const lineCounters = new Map<number, number>();

    while (nextRow < rows.length) {
      const dataRow = rows[nextRow] || [];
      if (dataRow.some((c) => normalizeText(cellToString(c)) === 'horario')) break;

      let rowHasAny = false;
      for (let idx = 0; idx < pairs.length; idx++) {
        const p = pairs[idx];
        const timeVal = cellToString(dataRow[p.timeCol]);
        const studentVal = cellToString(dataRow[p.studentCol]);
        if (!studentVal) continue;

        rowHasAny = true;
        const parsed = parseCellRawText(studentVal, anoReferencia);
        if (!parsed) continue;
        if (parsed.modalidade === 'Normal') {
          parsed.modalidade = 'Online';
        }
        if (timeVal) {
          parsed.observacao = parsed.observacao
            ? `${timeVal} | ${parsed.observacao}`
            : timeVal;
        }
        const curLine = (lineCounters.get(idx) || 0) + 1;
        lineCounters.set(idx, curLine);
        p.turno.alocacoes.push({
          linha: curLine,
          ...parsed,
          raw: `${timeVal} ${studentVal}`.trim(),
        });
      }

      if (!rowHasAny) {
        emptyStreak++;
        if (emptyStreak >= 8) break;
      } else {
        emptyStreak = 0;
      }
      nextRow++;
    }

    for (const p of pairs) {
      p.turno.capacidade = Math.max(10, p.turno.alocacoes.length + 4);
      turnos.push(p.turno);
    }

    blocoIndex++;
    r = nextRow - 1;
  }

  return {
    nome: salaNome,
    sheetName,
    tipo: 'online',
    capacidade_padrao: 12,
    ordem: ordemSala,
    turnos,
  };
}

function resolveFriendlySalaName(sheetName: string): { nome: string; tipo: 'grade' | 'online' } | null {
  const norm = normalizeText(sheetName);
  if (norm.includes('faltas') || norm.includes('inaugural') || norm === 'on line') {
    return null;
  }
  if (norm.includes('dinamico')) {
    return { nome: 'Sala Dinâmico', tipo: 'grade' };
  }
  if (norm.includes('robotica') || norm.includes('ingles') || norm.includes('sala 2')) {
    return { nome: 'Sala Robótica / Inglês', tipo: 'grade' };
  }
  if (norm.includes('gestao aula online') || norm.includes('aula online')) {
    return { nome: 'Aula Online', tipo: 'online' };
  }
  return null;
}

export function parseClassroomWorkbook(
  data: ArrayBuffer | Uint8Array,
  anoReferencia: number = new Date().getFullYear()
): ParsedImportWorkbook {
  const wb = XLSX.read(data, { type: 'array' });
  const salas: ParsedSalaImport[] = [];
  const avisos: string[] = [];

  let ordemSala = 0;
  for (const sheetName of wb.SheetNames) {
    const resolved = resolveFriendlySalaName(sheetName);
    if (!resolved) continue;

    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      raw: false,
    });

    const parsed =
      resolved.tipo === 'online'
        ? parseOnlineSheet(sheetName, resolved.nome, ordemSala++, rows, anoReferencia)
        : parseGridSheet(sheetName, resolved.nome, ordemSala++, rows, anoReferencia);

    if (parsed.turnos.length === 0) {
      avisos.push(`Aba "${sheetName}" reconhecida, mas nenhum turno válido foi encontrado.`);
    } else {
      salas.push(parsed);
    }
  }

  if (salas.length === 0) {
    avisos.push(
      'Nenhuma aba de mapa de sala reconhecida (esperado: Gestão Sala Dinamico, Gestão Sala Robótica - Ingles ou Gestão Aula Online).'
    );
  }

  let totalTurnos = 0;
  let totalAlunos = 0;
  let totalBloqueados = 0;
  let totalReposicoes = 0;
  let totalAlunosNovos = 0;

  for (const s of salas) {
    totalTurnos += s.turnos.length;
    for (const t of s.turnos) {
      for (const a of t.alocacoes) {
        if (a.tipo_celula === 'bloqueado') {
          totalBloqueados++;
        } else {
          totalAlunos++;
          if (normalizeText(a.modalidade) === 'reposicao') totalReposicoes++;
          if (a.atributos.some((x) => normalizeText(x) === 'aluno novo')) {
            totalAlunosNovos++;
          }
        }
      }
    }
  }

  return {
    salas,
    resumo: {
      totalSalas: salas.length,
      totalTurnos,
      totalAlunos,
      totalBloqueados,
      totalReposicoes,
      totalAlunosNovos,
    },
    avisos,
  };
}
