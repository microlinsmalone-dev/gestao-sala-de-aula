import { describe, expect, it } from 'vitest';
import {
  calcularResumoFaltas,
  compareceuToReposicaoStatus,
  encontrarPrimeiraLinhaLivre,
  filtrarFaltas,
  formatMesAnoLabel,
  getSeveridadeFalta,
  INITIAL_FALTAS_FILTROS,
  reposicaoStatusToCompareceu,
  shiftMesAno,
} from '@/lib/domain/faltas-rules';
import type { Alocacao, FaltaRegistro, Turno } from '@/types/sala';

function makeFalta(partial: Partial<FaltaRegistro>): FaltaRegistro {
  return {
    id: partial.id || 'f-1',
    mes_ano: partial.mes_ano || '2026-12',
    nome_aluno: partial.nome_aluno || 'Aluno Teste',
    data_falta: partial.data_falta || '2026-12-03',
    educador: partial.educador ?? 'MALONE',
    motivo: partial.motivo ?? null,
    historico_lancado: partial.historico_lancado ?? false,
    reposicao_alocacao_id: partial.reposicao_alocacao_id ?? null,
    reposicao_data: partial.reposicao_data ?? null,
    reposicao_compareceu: partial.reposicao_compareceu ?? null,
  };
}

describe('faltas-rules', () => {
  it('navega e formata mesAno corretamente', () => {
    expect(shiftMesAno('2026-12', 1)).toBe('2027-01');
    expect(shiftMesAno('2026-01', -1)).toBe('2025-12');
    expect(formatMesAnoLabel('2026-12')).toBe('Dezembro / 2026');
  });

  it('classifica severidade de reincidência com base nos limites configurados', () => {
    expect(getSeveridadeFalta(1, 2, 3)).toBe('normal');
    expect(getSeveridadeFalta(2, 2, 3)).toBe('atencao');
    expect(getSeveridadeFalta(3, 2, 3)).toBe('critico');
    expect(getSeveridadeFalta(5, 2, 3)).toBe('critico');
  });

  it('calcula resumo mensal por educador, histórico e alertas', () => {
    const faltas: FaltaRegistro[] = [
      makeFalta({ id: '1', nome_aluno: 'Ana Clara', educador: 'MALONE', historico_lancado: true }),
      makeFalta({
        id: '2',
        nome_aluno: 'ana clara',
        educador: 'AMANDA',
        reposicao_data: '2026-12-09',
        reposicao_compareceu: null,
      }),
      makeFalta({
        id: '3',
        nome_aluno: 'Pedro Silva',
        educador: 'MALONE',
        reposicao_data: '2026-12-05',
        reposicao_compareceu: true,
      }),
      makeFalta({ id: '4', nome_aluno: 'Pedro Silva', educador: 'PYETRA' }),
      makeFalta({ id: '5', nome_aluno: 'Pedro Silva', educador: 'PYETRA' }),
    ];

    const resumo = calcularResumoFaltas(faltas, 2, 3);
    expect(resumo.totalFaltas).toBe(5);
    expect(resumo.alunosUnicos).toBe(2);
    expect(resumo.historicoPendente).toBe(4);
    expect(resumo.reposicoesAgendadas).toBe(2);
    expect(resumo.reposicoesPendentes).toBe(1);
    expect(resumo.reposicoesCompareceram).toBe(1);
    expect(resumo.porEducador).toEqual({ MALONE: 2, AMANDA: 1, PYETRA: 2 });
    expect(resumo.alunosEmAlerta).toEqual([
      { nome: 'Pedro Silva', quantidade: 3, severidade: 'critico' },
      { nome: 'Ana Clara', quantidade: 2, severidade: 'atencao' },
    ]);
  });

  it('filtra por histórico pendente, reposição e reincidentes', () => {
    const faltas: FaltaRegistro[] = [
      makeFalta({ id: '1', nome_aluno: 'Lucas', educador: 'MALONE', historico_lancado: false }),
      makeFalta({ id: '2', nome_aluno: 'Lucas', educador: 'MALONE', historico_lancado: true }),
      makeFalta({
        id: '3',
        nome_aluno: 'Marina',
        educador: 'AMANDA',
        reposicao_data: '2026-12-10',
        reposicao_compareceu: null,
      }),
    ];
    const resumo = calcularResumoFaltas(faltas, 2, 3);

    expect(
      filtrarFaltas(
        faltas,
        { ...INITIAL_FALTAS_FILTROS, apenasReincidentes: true, historico: 'pendentes' },
        resumo.contagemPorAluno,
        2
      ).map((f) => f.id)
    ).toEqual(['1']);

    expect(
      filtrarFaltas(
        faltas,
        { ...INITIAL_FALTAS_FILTROS, reposicao: 'pendentes' },
        resumo.contagemPorAluno,
        2
      ).map((f) => f.id)
    ).toEqual(['3']);
  });

  it('encontra primeira linha livre respeitando ocupação e bloqueios X', () => {
    const turno: Turno = {
      id: 't1',
      sala_id: 's1',
      dia_semana: 'QUINTA',
      horario: '14H - 16H',
      subtitulo: null,
      educador: 'MALONE',
      capacidade: 4,
      bloco_ordem: 1,
      ordem: 1,
      ativo: true,
    };
    const alocacoes: Alocacao[] = [
      {
        id: 'a1',
        turno_id: 't1',
        linha: 1,
        tipo_celula: 'aluno',
        nome_aluno: 'João',
        modalidade: 'Normal',
        atributos: [],
        observacao: null,
        data_reposicao: null,
        reposicao_status: null,
        aluno_novo_inicio: null,
        aluno_novo_expira_em: null,
      },
      {
        id: 'a2',
        turno_id: 't1',
        linha: 2,
        tipo_celula: 'bloqueado',
        nome_aluno: null,
        modalidade: 'Normal',
        atributos: [],
        observacao: null,
        data_reposicao: null,
        reposicao_status: null,
        aluno_novo_inicio: null,
        aluno_novo_expira_em: null,
      },
    ];

    expect(encontrarPrimeiraLinhaLivre(turno, alocacoes)).toBe(3);
  });

  it('converte status de reposição entre Mapa e Faltas de forma consistente', () => {
    expect(reposicaoStatusToCompareceu('compareceu')).toBe(true);
    expect(reposicaoStatusToCompareceu('faltou')).toBe(false);
    expect(reposicaoStatusToCompareceu('pendente')).toBeNull();
    expect(compareceuToReposicaoStatus(true)).toBe('compareceu');
    expect(compareceuToReposicaoStatus(false)).toBe('faltou');
    expect(compareceuToReposicaoStatus(null)).toBe('pendente');
  });
});
