import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { parseCellRawText, parseClassroomWorkbook } from '@/lib/domain/sheets-parser';

describe('Parser da Planilha Google Sheets (sheets-parser)', () => {
  it('interpreta X como vaga bloqueada', () => {
    const res = parseCellRawText('X', 2026);
    expect(res?.tipo_celula).toBe('bloqueado');
    expect(res?.nome_aluno).toBeNull();
  });

  it('separa nome, reposicao com data, prefeitura, aluno novo e observacoes', () => {
    const rep = parseCellRawText('Aluno Exemplo (Reposição 23/11)', 2026);
    expect(rep?.nome_aluno).toBe('Aluno Exemplo');
    expect(rep?.modalidade).toBe('Reposição');
    expect(rep?.data_reposicao).toBe('2026-11-23');

    const novoPref = parseCellRawText('Aluna Exemplo\nAluna Nova (Prefeitura)', 2026);
    expect(novoPref?.nome_aluno).toBe('Aluna Exemplo');
    expect(novoPref?.atributos).toEqual(expect.arrayContaining(['Aluno Novo', 'Prefeitura']));

    const novoData = parseCellRawText('Aluno Data( aluno novo 01/12)', 2026);
    expect(novoData?.nome_aluno).toBe('Aluno Data');
    expect(novoData?.atributos).toContain('Aluno Novo');
    expect(novoData?.aluno_novo_expira_em).toBe('2026-12-01');

    const robProf = parseCellRawText('Aluno Robo \n(Robótica) prof. Pyetra', 2026);
    expect(robProf?.nome_aluno).toBe('Aluno Robo');
    expect(robProf?.modalidade).toBe('Robótica');
    expect(robProf?.observacao).toBe('prof. Pyetra');

    const dig = parseCellRawText('Aluno Dig\n(Digitação 13:00)', 2026);
    expect(dig?.nome_aluno).toBe('Aluno Dig');
    expect(dig?.modalidade).toBe('Digitação');
    expect(dig?.observacao).toBe('13:00');

    const cedral = parseCellRawText('Aluno Cidade CEDRAL', 2026);
    expect(cedral?.nome_aluno).toBe('Aluno Cidade');
    expect(cedral?.atributos).toContain('Cedral');
  });

  it('le workbook sintetico no formato real multi-bloco (Dinamico, Robotica/Ingles e Online)', () => {
    const wb = XLSX.utils.book_new();

    const dinamicoRows = [
      [],
      ['REPOSIÇÕES AGENDADAS:\n1'],
      [],
      [],
      ['Nº', 'SEGUNDA\n14H - 16H\nVAGAS LIVRES: 8', 'TERÇA\n19H - 21H\nVAGAS LIVRES: 9'],
      ['1', 'Aluno Um (Prefeitura)', 'Aluno Dois (Reposição 24/11)'],
      ['2', 'Aluno Tres (Aluno Novo)', 'X'],
      ['3', '', ''],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dinamicoRows), 'Gestão Sala Dinamico');

    const sala2Rows = [
      [],
      [],
      ['', 'INGLÊS', 'ROBÓTICA'],
      ['', 'EDUCADORA: AMANDA', 'EDUCADOR: PYETRA'],
      ['Nº', 'SEGUNDA\n14H - 16H\nVAGAS LIVRES: 7', 'TERÇA\n08H - 10H\nVAGAS LIVRES: 6'],
      ['1', 'Aluno Ingles (Book 2)', 'Aluno Robotica (Robótica)'],
      ['2', '', 'X'],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sala2Rows), 'Gestão Sala Robótica - Ingles');

    const onlineRows = [
      [],
      ['', 'Horário', 'SEGUNDA-FEIRA', 'Horário', 'TERÇA-FEIRA'],
      ['', '19:00', 'Aluno Online (Celular)', '08:00', 'Aluna Online (Notebook)'],
      [],
      ['', 'Horário', 'SABÁDO'],
      ['', '12:00', 'Aluno Sabado (Notebook)'],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(onlineRows), 'Gestão Aula Online');

    // Aba de faltas deve ser ignorada pelo importador de mapa
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['ALUNO', 'DATA']]), 'Faltas Novembro 2026');

    const arr = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const parsed = parseClassroomWorkbook(arr, 2026);

    expect(parsed.resumo.totalSalas).toBe(3);
    expect(parsed.resumo.totalTurnos).toBe(7);
    expect(parsed.resumo.totalAlunos).toBe(8);
    expect(parsed.resumo.totalBloqueados).toBe(2);
    expect(parsed.resumo.totalReposicoes).toBe(1);
    expect(parsed.resumo.totalAlunosNovos).toBe(1);

    const onlineSala = parsed.salas.find((s) => s.nome === 'Aula Online');
    const sabOnline = onlineSala?.turnos.find((t) => t.dia_semana === 'SÁBADO');
    expect(sabOnline?.bloco_ordem).toBe(0);
    expect(sabOnline?.alocacoes[0].nome_aluno).toBe('Aluno Sabado');
    expect(sabOnline?.alocacoes[0].observacao).toBe('12:00 | Notebook');

    const sala2 = parsed.salas.find((s) => s.nome === 'Sala Robótica / Inglês');
    expect(sala2?.turnos[0].subtitulo).toBe('INGLÊS');
    expect(sala2?.turnos[0].educador).toBe('AMANDA');
    expect(sala2?.turnos[1].educador).toBe('PYETRA');
    expect(sala2?.turnos[0].capacidade).toBe(10);
  });

  it('separa horario colado em Robotica e ignora X de bloco anterior como subtitulo', () => {
    const pasted = parseCellRawText('Pedro Martins (Nova Aliança) 09hRobótica', 2026);
    expect(pasted?.nome_aluno).toBe('Pedro Martins');
    expect(pasted?.modalidade).toBe('Robótica');
    expect(pasted?.atributos).toContain('Nova Aliança');
    expect(pasted?.observacao).toContain('09h');

    const wb = XLSX.utils.book_new();
    const rows = [
      ['Nº', 'QUINTA\n08H - 10H\nVAGAS LIVRES: 0'],
      ['1', 'Aluno A'],
      ['2', 'X'],
      ['Nº', 'SEXTA\n09H - 10H\nVAGAS LIVRES: 10'],
      ['1', 'Aluno B'],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Gestão Sala Dinamico');
    const arr = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    const parsed = parseClassroomWorkbook(arr, 2026);

    const sextaTurno = parsed.salas[0].turnos.find((t) => t.dia_semana === 'SEXTA');
    expect(sextaTurno?.subtitulo).toBeNull();
  });
});
