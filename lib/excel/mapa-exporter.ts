import XLSX from 'xlsx-js-style';
import type { Alocacao, ConfiguracaoMapa, Sala, Turno } from '@/types/sala';
import {
  buildCellDisplaySummary,
  calcularResumoTurno,
  getDiaColor,
  getHojeISO,
} from '@/lib/domain/mapa-rules';

export function exportSalaToExcel(
  sala: Sala,
  turnos: Turno[],
  alocacoes: Alocacao[],
  config: ConfiguracaoMapa
): void {
  const hojeISO = getHojeISO();
  const wb = XLSX.utils.book_new();

  // Agrupa turnos por bloco_ordem
  const blocosMap = new Map<number, Turno[]>();
  for (const t of turnos) {
    const list = blocosMap.get(t.bloco_ordem) || [];
    list.push(t);
    blocosMap.set(t.bloco_ordem, list);
  }
  const blocoKeys = Array.from(blocosMap.keys()).sort((a, b) => a - b);

  const alocByTurno = new Map<string, Map<number, Alocacao>>();
  for (const a of alocacoes) {
    if (!alocByTurno.has(a.turno_id)) {
      alocByTurno.set(a.turno_id, new Map());
    }
    alocByTurno.get(a.turno_id)!.set(a.linha, a);
  }

  const wsData: unknown[][] = [];
  const cellStyles: Array<{ r: number; c: number; style: Record<string, unknown> }> = [];

  wsData.push([`MAPA DE AULA — ${sala.nome.toUpperCase()}`, `Gerado em ${hojeISO}`]);
  wsData.push([]);

  let maxCols = 2;

  for (const bKey of blocoKeys) {
    const blocoTurnos = (blocosMap.get(bKey) || []).sort((a, b) => a.ordem - b.ordem);
    if (blocoTurnos.length === 0) continue;
    maxCols = Math.max(maxCols, blocoTurnos.length + 1);

    // Linha de subtítulo/educador se houver
    const hasMeta = blocoTurnos.some((t) => t.subtitulo || t.educador);
    if (hasMeta) {
      const metaRowIdx = wsData.length;
      const metaRow: string[] = [''];
      blocoTurnos.forEach((t, idx) => {
        const parts = [t.subtitulo, t.educador ? `Educador: ${t.educador}` : null].filter(Boolean);
        metaRow.push(parts.join(' — '));
        cellStyles.push({
          r: metaRowIdx,
          c: idx + 1,
          style: {
            font: { bold: true, sz: 9, color: { rgb: '1E293B' } },
            fill: { fgColor: { rgb: 'E2E8F0' } },
            alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
          },
        });
      });
      wsData.push(metaRow);
    }

    // Linha de cabeçalho principal
    const headerRowIdx = wsData.length;
    const headerRow: string[] = ['Nº'];
    cellStyles.push({
      r: headerRowIdx,
      c: 0,
      style: {
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 },
        fill: { fgColor: { rgb: '0F3B7D' } },
        alignment: { horizontal: 'center', vertical: 'center' },
      },
    });

    blocoTurnos.forEach((t, idx) => {
      const tAlocs = Array.from(alocByTurno.get(t.id)?.values() || []);
      const res = calcularResumoTurno(t, tAlocs, hojeISO);
      headerRow.push(`${t.dia_semana}\n${t.horario}\nVAGAS LIVRES: ${res.vagasLivres}`);
      const hex = getDiaColor(t.dia_semana, config.cores_dias).replace('#', '');
      cellStyles.push({
        r: headerRowIdx,
        c: idx + 1,
        style: {
          font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 },
          fill: { fgColor: { rgb: hex } },
          alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        },
      });
    });
    wsData.push(headerRow);

    const maxCap = blocoTurnos.reduce((m, t) => Math.max(m, t.capacidade), 10);
    for (let linha = 1; linha <= maxCap; linha++) {
      const rowIdx = wsData.length;
      const row: (string | number)[] = [linha];
      cellStyles.push({
        r: rowIdx,
        c: 0,
        style: {
          font: { bold: true, sz: 9, color: { rgb: '475569' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          fill: { fgColor: { rgb: 'F8FAFC' } },
        },
      });

      blocoTurnos.forEach((t, idx) => {
        if (linha > t.capacidade) {
          row.push('');
          return;
        }
        const a = alocByTurno.get(t.id)?.get(linha);
        const text = a ? buildCellDisplaySummary(a, hojeISO, config.aluno_novo_dias) : '';
        row.push(text);
        if (a?.tipo_celula === 'bloqueado') {
          cellStyles.push({
            r: rowIdx,
            c: idx + 1,
            style: {
              font: { bold: true, color: { rgb: '94A3B8' } },
              fill: { fgColor: { rgb: 'F1F5F9' } },
              alignment: { horizontal: 'center', vertical: 'center' },
            },
          });
        }
      });

      wsData.push(row);
    }

    wsData.push([]);
  }

  const ws = XLSX.utils.aoa_to_sheet(wsData);
  for (const cs of cellStyles) {
    const addr = XLSX.utils.encode_cell({ r: cs.r, c: cs.c });
    if (ws[addr]) {
      ws[addr].s = cs.style;
    }
  }

  ws['!cols'] = [{ wch: 5 }, ...Array.from({ length: maxCols - 1 }, () => ({ wch: 28 }))];

  const safeSheetName = sala.nome.replace(/[\\/?*[\]]/g, '').slice(0, 31) || 'Mapa';
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);

  const safeFile = `Mapa_${sala.nome.replace(/[^a-zA-Z0-9À-ÿ]+/g, '_')}_${hojeISO}.xlsx`;
  XLSX.writeFile(wb, safeFile);
}
