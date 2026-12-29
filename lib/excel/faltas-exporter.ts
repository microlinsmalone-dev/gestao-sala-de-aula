import XLSX from 'xlsx-js-style';
import type { Alocacao, ConfiguracaoMapa, FaltaRegistro, Sala, Turno } from '@/types/sala';
import { formatarDataCurta, getHojeISO, normalizeText } from '@/lib/domain/mapa-rules';
import {
  calcularResumoFaltas,
  formatMesAnoLabel,
  getSeveridadeFalta,
} from '@/lib/domain/faltas-rules';

const THIN_BORDER = {
  top: { style: 'thin', color: { rgb: 'CBD5E1' } },
  bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
  left: { style: 'thin', color: { rgb: 'CBD5E1' } },
  right: { style: 'thin', color: { rgb: 'CBD5E1' } },
};

export function exportFaltasToExcel(
  mesAno: string,
  faltas: FaltaRegistro[],
  config: ConfiguracaoMapa,
  salas: Sala[],
  turnos: Turno[],
  alocacoes: Alocacao[]
): void {
  const wb = XLSX.utils.book_new();
  const resumo = calcularResumoFaltas(
    faltas,
    config.alerta_faltas_atencao,
    config.alerta_faltas_critico
  );

  const salaById = new Map(salas.map((s) => [s.id, s]));
  const turnoById = new Map(turnos.map((t) => [t.id, t]));
  const alocById = new Map(alocacoes.map((a) => [a.id, a]));

  const mesLabel = formatMesAnoLabel(mesAno);
  const rows: unknown[][] = [];
  const cellStyles: Array<{ r: number; c: number; style: Record<string, unknown> }> = [];
  const merges: XLSX.Range[] = [];

  // Linha 0: Título
  rows.push([`CONTROLE DE FALTAS — ${mesLabel.toUpperCase()}`, '', '', '', '', `Gerado em ${formatarDataCurta(getHojeISO())}`, '']);
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } });
  merges.push({ s: { r: 0, c: 5 }, e: { r: 0, c: 6 } });
  for (let c = 0; c < 7; c++) {
    cellStyles.push({
      r: 0,
      c,
      style: {
        font: { bold: true, sz: 12, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '1B245E' } },
        alignment: { vertical: 'center', horizontal: c >= 5 ? 'right' : 'left' },
      },
    });
  }

  // Linha 1: Resumo por instrutor
  const instrutoresTexto = Object.entries(resumo.porEducador)
    .sort((a, b) => b[1] - a[1])
    .map(([edu, qty]) => `${edu}: ${qty}`)
    .join('  |  ');
  rows.push([
    `Total de faltas: ${resumo.totalFaltas}  |  Histórico pendente: ${resumo.historicoPendente}${
      instrutoresTexto ? `  |  Por educador: ${instrutoresTexto}` : ''
    }`,
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 6 } });
  for (let c = 0; c < 7; c++) {
    cellStyles.push({
      r: 1,
      c,
      style: {
        font: { bold: true, sz: 10, color: { rgb: '1E293B' } },
        fill: { fgColor: { rgb: 'EFF6FF' } },
        alignment: { vertical: 'center', horizontal: 'left' },
        border: THIN_BORDER,
      },
    });
  }

  // Linha 2: Cabeçalho da tabela
  const headers = [
    'Aluno',
    'Data da Falta',
    'Educador',
    'Motivo da Falta',
    'Reposição Marcada Em',
    'Compareceu?',
    'Histórico',
  ];
  rows.push(headers);
  for (let c = 0; c < headers.length; c++) {
    cellStyles.push({
      r: 2,
      c,
      style: {
        font: { bold: true, sz: 10, color: { rgb: 'FFFFFF' } },
        fill: { fgColor: { rgb: '3C78D8' } },
        alignment: { vertical: 'center', horizontal: 'center' },
        border: THIN_BORDER,
      },
    });
  }

  // Dados
  faltas.forEach((f, idx) => {
    const r = 3 + idx;
    const count = resumo.contagemPorAluno[normalizeText(f.nome_aluno)] || 1;
    const sev = getSeveridadeFalta(
      count,
      config.alerta_faltas_atencao,
      config.alerta_faltas_critico
    );

    let reposicaoTexto = '';
    if (f.reposicao_data || f.reposicao_alocacao_id) {
      const dataFmt = f.reposicao_data ? formatarDataCurta(f.reposicao_data) : '';
      const aloc = f.reposicao_alocacao_id ? alocById.get(f.reposicao_alocacao_id) : null;
      const turno = aloc ? turnoById.get(aloc.turno_id) : null;
      const sala = turno ? salaById.get(turno.sala_id) : null;
      const slotInfo = turno ? `${sala ? `${sala.nome} · ` : ''}${turno.dia_semana} ${turno.horario}` : '';
      reposicaoTexto = [dataFmt, slotInfo].filter(Boolean).join(' — ');
    }

    const compareceuTexto =
      f.reposicao_compareceu === true
        ? 'Sim'
        : f.reposicao_compareceu === false
          ? 'Não'
          : f.reposicao_data || f.reposicao_alocacao_id
            ? 'Pendente'
            : '';

    rows.push([
      f.nome_aluno,
      formatarDataCurta(f.data_falta),
      f.educador || '',
      f.motivo || '',
      reposicaoTexto,
      compareceuTexto,
      f.historico_lancado ? 'Sim' : 'Não',
    ]);

    const bgHex =
      sev === 'critico' ? 'FEE2E2' : sev === 'atencao' ? 'FEF9C3' : 'FFFFFF';
    const fgHex =
      sev === 'critico' ? '991B1B' : sev === 'atencao' ? '713F12' : '0F172A';

    for (let c = 0; c < 7; c++) {
      cellStyles.push({
        r,
        c,
        style: {
          font: { sz: 10, color: { rgb: fgHex }, bold: c === 0 && sev !== 'normal' },
          fill: { fgColor: { rgb: bgHex } },
          alignment: {
            vertical: 'center',
            horizontal: c === 1 || c >= 5 ? 'center' : 'left',
          },
          border: THIN_BORDER,
        },
      });
    }
  });

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!merges'] = merges;
  ws['!cols'] = [
    { wch: 28 },
    { wch: 14 },
    { wch: 18 },
    { wch: 28 },
    { wch: 30 },
    { wch: 13 },
    { wch: 11 },
  ];

  for (const item of cellStyles) {
    const addr = XLSX.utils.encode_cell({ r: item.r, c: item.c });
    if (ws[addr]) {
      ws[addr].s = item.style;
    }
  }

  XLSX.utils.book_append_sheet(wb, ws, `Faltas ${mesAno}`);
  XLSX.writeFile(wb, `Controle_Faltas_${mesAno}.xlsx`);
}
