import XLSX from 'xlsx-js-style';
import type { Alocacao, ConfiguracaoMapa, Sala, Turno } from '@/types/sala';
import {
  buildCellDisplaySummary,
  calcularResumoMapa,
  calcularResumoTurno,
  extractOnlineSlotInfo,
  formatEducadorHeader,
  formatOnlineDayHeader,
  getContrastTextColor,
  getDiaColor,
  getDiaPastelBg,
  getEducadorBadgeStyle,
  getHojeISO,
  getSubtituloStyle,
  isDestaqueVermelho,
} from '@/lib/domain/mapa-rules';

const THIN_BORDER = {
  top: { style: 'thin', color: { rgb: '64748B' } },
  bottom: { style: 'thin', color: { rgb: '64748B' } },
  left: { style: 'thin', color: { rgb: '64748B' } },
  right: { style: 'thin', color: { rgb: '64748B' } },
};

export function exportSalaToExcel(
  sala: Sala,
  turnos: Turno[],
  alocacoes: Alocacao[],
  config: ConfiguracaoMapa
): void {
  const hojeISO = getHojeISO();
  const wb = XLSX.utils.book_new();
  const isOnlineSala = sala.tipo === 'online';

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

  const resumoSala = calcularResumoMapa(turnos, alocacoes, hojeISO, config.aluno_novo_dias);

  const wsData: unknown[][] = [];
  const merges: XLSX.Range[] = [];
  const cellStyles: Array<{ r: number; c: number; style: Record<string, unknown> }> = [];
  const rowHeights: XLSX.RowInfo[] = [];

  // Linha 1: Título discreto + data
  wsData.push([`${sala.nome.toUpperCase()} — Microlins Potirendaba`, `Gerado em ${hojeISO}`]);
  rowHeights.push({ hpt: 18 });

  let maxCols = isOnlineSala
    ? Math.max(2, turnos.length * 2)
    : 2;

  for (const bKey of blocoKeys) {
    const blocoTurnos = (blocosMap.get(bKey) || []).sort((a, b) => a.ordem - b.ordem);
    if (blocoTurnos.length === 0) continue;
    const colsCount = isOnlineSala ? blocoTurnos.length * 2 : blocoTurnos.length + 1;
    maxCols = Math.max(maxCols, colsCount);
  }

  // Linha 2: Faixa azul oficial #3C78D8 mesclada ("REPOSIÇÕES AGENDADAS: N")
  const bannerRowIdx = wsData.length;
  const bannerRow: string[] = Array.from({ length: maxCols }, (_, i) =>
    i === 0 ? `REPOSIÇÕES AGENDADAS:\n${resumoSala.reposicoesAgendadas}` : ''
  );
  wsData.push(bannerRow);
  rowHeights.push({ hpt: 32 });
  if (maxCols > 1) {
    merges.push({
      s: { r: bannerRowIdx, c: 0 },
      e: { r: bannerRowIdx, c: maxCols - 1 },
    });
  }
  for (let c = 0; c < maxCols; c++) {
    cellStyles.push({
      r: bannerRowIdx,
      c,
      style: {
        font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 11 },
        fill: { fgColor: { rgb: '3C78D8' } },
        alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
        border: THIN_BORDER,
      },
    });
  }

  wsData.push([]);
  rowHeights.push({ hpt: 10 });

  for (const bKey of blocoKeys) {
    const blocoTurnos = (blocosMap.get(bKey) || []).sort((a, b) => a.ordem - b.ordem);
    if (blocoTurnos.length === 0) continue;

    if (!isOnlineSala) {
      const hasSubtitulo = blocoTurnos.some((t) => Boolean(t.subtitulo?.trim()));
      const hasEducador = blocoTurnos.some((t) => Boolean(t.educador?.trim()));

      if (hasSubtitulo) {
        const subRowIdx = wsData.length;
        const subRow: string[] = [''];
        blocoTurnos.forEach((t, idx) => {
          subRow.push(t.subtitulo?.trim() || '');
          const st = getSubtituloStyle(t.subtitulo, t.educador);
          cellStyles.push({
            r: subRowIdx,
            c: idx + 1,
            style: {
              font: {
                bold: true,
                sz: 9,
                color: { rgb: st.text.replace('#', '') },
              },
              fill: { fgColor: { rgb: st.bg.replace('#', '') } },
              alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
              border: THIN_BORDER,
            },
          });
        });
        wsData.push(subRow);
        rowHeights.push({ hpt: 19 });
      }

      if (hasEducador) {
        const edRowIdx = wsData.length;
        const edRow: string[] = [''];
        blocoTurnos.forEach((t, idx) => {
          edRow.push(t.educador ? formatEducadorHeader(t.educador) : '');
          const st = getEducadorBadgeStyle(t.educador);
          cellStyles.push({
            r: edRowIdx,
            c: idx + 1,
            style: {
              font: {
                bold: true,
                sz: 9,
                color: { rgb: st.text.replace('#', '') },
              },
              fill: { fgColor: { rgb: st.bg.replace('#', '') } },
              alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
              border: THIN_BORDER,
            },
          });
        });
        wsData.push(edRow);
        rowHeights.push({ hpt: 19 });
      }
    }

    // Cabeçalho principal do bloco
    const headerRowIdx = wsData.length;
    const headerRow: string[] = [];

    if (isOnlineSala) {
      blocoTurnos.forEach((t, idx) => {
        const tAlocs = Array.from(alocByTurno.get(t.id)?.values() || []);
        const res = calcularResumoTurno(t, tAlocs, hojeISO);
        const dayHex = getDiaColor(t.dia_semana, config.cores_dias).replace('#', '');
        const dayFgHex = getContrastTextColor(dayHex).replace('#', '');

        const timeCol = idx * 2;
        const dayCol = idx * 2 + 1;

        headerRow.push('Horário');
        headerRow.push(`${formatOnlineDayHeader(t.dia_semana)}\nVAGAS LIVRES: ${res.vagasLivres}`);

        cellStyles.push({
          r: headerRowIdx,
          c: timeCol,
          style: {
            font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 },
            fill: { fgColor: { rgb: '434343' } },
            alignment: { horizontal: 'center', vertical: 'center' },
            border: THIN_BORDER,
          },
        });
        cellStyles.push({
          r: headerRowIdx,
          c: dayCol,
          style: {
            font: { bold: true, color: { rgb: dayFgHex }, sz: 10 },
            fill: { fgColor: { rgb: dayHex } },
            alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
            border: THIN_BORDER,
          },
        });
      });
    } else {
      headerRow.push('Nº');
      cellStyles.push({
        r: headerRowIdx,
        c: 0,
        style: {
          font: { bold: true, color: { rgb: 'FFFFFF' }, sz: 10 },
          fill: { fgColor: { rgb: '000000' } },
          alignment: { horizontal: 'center', vertical: 'center' },
          border: THIN_BORDER,
        },
      });

      blocoTurnos.forEach((t, idx) => {
        const tAlocs = Array.from(alocByTurno.get(t.id)?.values() || []);
        const res = calcularResumoTurno(t, tAlocs, hojeISO);
        headerRow.push(`${t.dia_semana}\n${t.horario}\nVAGAS LIVRES: ${res.vagasLivres}`);
        const hex = getDiaColor(t.dia_semana, config.cores_dias).replace('#', '');
        const fgHex = getContrastTextColor(hex).replace('#', '');
        cellStyles.push({
          r: headerRowIdx,
          c: idx + 1,
          style: {
            font: { bold: true, color: { rgb: fgHex }, sz: 10 },
            fill: { fgColor: { rgb: hex } },
            alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
            border: THIN_BORDER,
          },
        });
      });
    }

    wsData.push(headerRow);
    rowHeights.push({ hpt: isOnlineSala ? 30 : 42 });

    const maxCap = blocoTurnos.reduce((m, t) => Math.max(m, t.capacidade), isOnlineSala ? 6 : 10);
    for (let linha = 1; linha <= maxCap; linha++) {
      const rowIdx = wsData.length;
      const row: (string | number)[] = [];

      if (isOnlineSala) {
        blocoTurnos.forEach((t, idx) => {
          const timeCol = idx * 2;
          const dayCol = idx * 2 + 1;
          if (linha > t.capacidade) {
            row.push('', '');
            return;
          }
          const a = alocByTurno.get(t.id)?.get(linha);
          const slot = a ? extractOnlineSlotInfo(a.observacao) : { horario: '', complemento: '' };
          const text = a
            ? buildCellDisplaySummary(a, hojeISO, config.aluno_novo_dias, {
                hideOnlineModality: true,
                observacaoOverride: slot.complemento || null,
              })
            : '';

          row.push(slot.horario || '', text);

          cellStyles.push({
            r: rowIdx,
            c: timeCol,
            style: {
              font: { bold: true, sz: 9, color: { rgb: 'FFFFFF' } },
              fill: { fgColor: { rgb: '434343' } },
              alignment: { horizontal: 'center', vertical: 'center' },
              border: THIN_BORDER,
            },
          });

          const isBlocked = a?.tipo_celula === 'bloqueado';
          const isRed = a ? isDestaqueVermelho(a, hojeISO, config.aluno_novo_dias) : false;
          cellStyles.push({
            r: rowIdx,
            c: dayCol,
            style: {
              font: {
                bold: isBlocked || isRed,
                sz: 9,
                color: { rgb: isBlocked ? '64748B' : isRed ? '990000' : '0F172A' },
              },
              fill: { fgColor: { rgb: isBlocked ? 'E2E8F0' : 'FFFFFF' } },
              alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
              border: THIN_BORDER,
            },
          });
        });
      } else {
        row.push(linha);
        cellStyles.push({
          r: rowIdx,
          c: 0,
          style: {
            font: { bold: true, sz: 9, color: { rgb: 'FFFFFF' } },
            alignment: { horizontal: 'center', vertical: 'center' },
            fill: { fgColor: { rgb: '000000' } },
            border: THIN_BORDER,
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

          const isBlocked = a?.tipo_celula === 'bloqueado';
          const isRed = a ? isDestaqueVermelho(a, hojeISO, config.aluno_novo_dias) : false;
          const pastelHex = getDiaPastelBg(t.dia_semana).replace('#', '');

          cellStyles.push({
            r: rowIdx,
            c: idx + 1,
            style: {
              font: {
                bold: isBlocked || isRed,
                sz: 9,
                color: { rgb: isBlocked ? '64748B' : isRed ? '990000' : '0F172A' },
              },
              fill: { fgColor: { rgb: isBlocked ? 'E2E8F0' : pastelHex } },
              alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
              border: THIN_BORDER,
            },
          });
        });
      }

      wsData.push(row);
      rowHeights.push({ hpt: 22 });
    }

    wsData.push([]);
    rowHeights.push({ hpt: 12 });
  }

  const ws = XLSX.utils.aoa_to_sheet(wsData);
  for (const cs of cellStyles) {
    const addr = XLSX.utils.encode_cell({ r: cs.r, c: cs.c });
    if (!ws[addr]) {
      ws[addr] = { t: 's', v: '' };
    }
    ws[addr].s = cs.style;
  }

  if (merges.length > 0) {
    ws['!merges'] = merges;
  }
  ws['!rows'] = rowHeights;

  if (isOnlineSala) {
    ws['!cols'] = Array.from({ length: maxCols }, (_, i) => ({
      wch: i % 2 === 0 ? 10 : 28,
    }));
  } else {
    ws['!cols'] = [{ wch: 5 }, ...Array.from({ length: maxCols - 1 }, () => ({ wch: 28 }))];
  }

  const safeSheetName = sala.nome.replace(/[\\/?*[\]]/g, '').slice(0, 31) || 'Mapa';
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);

  const safeFile = `Mapa_${sala.nome.replace(/[^a-zA-Z0-9À-ÿ]+/g, '_')}_${hojeISO}.xlsx`;
  XLSX.writeFile(wb, safeFile);
}
