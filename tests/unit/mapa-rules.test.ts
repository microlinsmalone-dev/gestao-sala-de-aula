import { describe, expect, it } from 'vitest';
import {
  alocacaoCombinaFiltro,
  buildCellDisplaySummary,
  calcularResumoMapa,
  calcularResumoTurno,
  composeOnlineObservacao,
  extractOnlineSlotInfo,
  formatEducadorHeader,
  formatOnlineDayHeader,
  getContrastTextColor,
  getDiaPastelBg,
  getEducadorBadgeStyle,
  getEffectiveAtributos,
  getSubtituloStyle,
  INITIAL_FILTROS,
  isAlunoNovoAtivo,
  isDestaqueVermelho,
  isReposicaoVencida,
  parseDataDiaMes,
} from '@/lib/domain/mapa-rules';
import type { Alocacao, Turno } from '@/types/sala';

function makeAloc(partial: Partial<Alocacao>): Alocacao {
  return {
    id: 'a-1',
    turno_id: 't-1',
    linha: 1,
    tipo_celula: 'aluno',
    nome_aluno: 'Aluno Teste',
    modalidade: 'Normal',
    atributos: [],
    observacao: null,
    data_reposicao: null,
    reposicao_status: null,
    aluno_novo_inicio: null,
    aluno_novo_expira_em: null,
    ...partial,
  };
}

describe('Regras do Mapa de Aula (mapa-rules)', () => {
  it('calcula vagas livres descontando alunos e posicoes bloqueadas X sem ficar negativo', () => {
    const turno: Turno = {
      id: 't-1',
      sala_id: 's-1',
      dia_semana: 'QUINTA',
      horario: '08H - 10H',
      subtitulo: null,
      educador: 'Malone',
      capacidade: 10,
      bloco_ordem: 0,
      ordem: 0,
      ativo: true,
    };

    const alocacoes: Alocacao[] = [
      makeAloc({ id: '1', linha: 1, nome_aluno: 'Aluno A' }),
      makeAloc({ id: '2', linha: 2, nome_aluno: 'Aluno B', modalidade: 'Reposição', data_reposicao: '2026-11-20', reposicao_status: 'pendente' }),
      makeAloc({ id: '3', linha: 9, tipo_celula: 'bloqueado', nome_aluno: null }),
      makeAloc({ id: '4', linha: 10, tipo_celula: 'bloqueado', nome_aluno: null }),
    ];

    const resumo = calcularResumoTurno(turno, alocacoes, '2026-11-27');
    expect(resumo.ocupados).toBe(2);
    expect(resumo.bloqueados).toBe(2);
    expect(resumo.vagasLivres).toBe(6);
    expect(resumo.reposicoes).toBe(1);
    expect(resumo.reposicoesVencidas).toBe(1);
  });

  it('expira automaticamente o atributo Aluno Novo apos 30 dias configurados', () => {
    const recente = makeAloc({
      atributos: ['Aluno Novo', 'Prefeitura'],
      aluno_novo_inicio: '2026-11-10',
    });
    const expirado = makeAloc({
      atributos: ['Aluno Novo', 'Prefeitura'],
      aluno_novo_inicio: '2026-10-01',
    });
    const comDataExplicita = makeAloc({
      atributos: ['Aluno Novo'],
      aluno_novo_expira_em: '2026-12-01',
    });

    expect(isAlunoNovoAtivo(recente, '2026-11-27', 30)).toBe(true);
    expect(isAlunoNovoAtivo(expirado, '2026-11-27', 30)).toBe(false);
    expect(getEffectiveAtributos(expirado, '2026-11-27', 30)).toEqual(['Prefeitura']);
    expect(isAlunoNovoAtivo(comDataExplicita, '2026-11-27', 30)).toBe(true);
    expect(isAlunoNovoAtivo(comDataExplicita, '2026-12-02', 30)).toBe(false);
  });

  it('detecta reposicao vencida apenas quando data ja passou e ainda nao compareceu', () => {
    const vencida = makeAloc({
      modalidade: 'Reposição',
      data_reposicao: '2026-11-23',
      reposicao_status: 'pendente',
    });
    const futura = makeAloc({
      modalidade: 'Reposição',
      data_reposicao: '2026-11-30',
      reposicao_status: 'pendente',
    });
    const compareceu = makeAloc({
      modalidade: 'Reposição',
      data_reposicao: '2026-11-20',
      reposicao_status: 'compareceu',
    });

    expect(isReposicaoVencida(vencida, '2026-11-27')).toBe(true);
    expect(isReposicaoVencida(futura, '2026-11-27')).toBe(false);
    expect(isReposicaoVencida(compareceu, '2026-11-27')).toBe(false);
  });

  it('agrega KPIs globais sem duplicar alunos unicos', () => {
    const turnos: Turno[] = [
      { id: 't-1', sala_id: 's-1', dia_semana: 'SEGUNDA', horario: '14H - 16H', subtitulo: null, educador: null, capacidade: 10, bloco_ordem: 0, ordem: 0, ativo: true },
      { id: 't-2', sala_id: 's-1', dia_semana: 'QUINTA', horario: '14H - 16H', subtitulo: null, educador: null, capacidade: 10, bloco_ordem: 1, ordem: 0, ativo: true },
    ];
    const alocacoes: Alocacao[] = [
      makeAloc({ id: '1', turno_id: 't-1', linha: 1, nome_aluno: 'Maria Silva', modalidade: 'Robótica', atributos: ['Prefeitura'] }),
      makeAloc({ id: '2', turno_id: 't-2', linha: 1, nome_aluno: 'Maria  Silva', modalidade: 'Reposição', data_reposicao: '2026-11-20', reposicao_status: 'pendente' }),
    ];

    const resumo = calcularResumoMapa(turnos, alocacoes, '2026-11-27', 30);
    expect(resumo.totalAlocacoes).toBe(2);
    expect(resumo.alunosUnicos).toBe(1);
    expect(resumo.vagasLivresTotal).toBe(18);
    expect(resumo.reposicoesAgendadas).toBe(1);
    expect(resumo.reposicoesVencidas).toBe(1);
    expect(resumo.porModalidade['Robótica']).toBe(1);
    expect(resumo.porAtributo['Prefeitura']).toBe(1);
  });

  it('filtra celulas por busca sem acentos, modalidade e atributo', () => {
    const aloc = makeAloc({
      nome_aluno: 'João Lucas',
      modalidade: 'Robótica',
      atributos: ['Prefeitura'],
      observacao: 'prof. Pyetra',
    });

    expect(
      alocacaoCombinaFiltro(aloc, { ...INITIAL_FILTROS, busca: 'joao' }, '2026-11-27', 30)
    ).toBe(true);
    expect(
      alocacaoCombinaFiltro(aloc, { ...INITIAL_FILTROS, modalidade: 'Robótica', atributo: 'Prefeitura' }, '2026-11-27', 30)
    ).toBe(true);
    expect(
      alocacaoCombinaFiltro(aloc, { ...INITIAL_FILTROS, modalidade: 'Digitação' }, '2026-11-27', 30)
    ).toBe(false);
  });

  it('interpreta datas DD/MM e gera resumo textual limpo', () => {
    expect(parseDataDiaMes('24/11', 2026)).toBe('2026-11-24');
    expect(parseDataDiaMes('31/02', 2026)).toBeNull();

    const aloc = makeAloc({
      nome_aluno: 'Carlos Lima',
      modalidade: 'Reposição',
      data_reposicao: '2026-11-24',
      atributos: ['Prefeitura'],
    });
    expect(buildCellDisplaySummary(aloc, '2026-11-27', 30)).toBe(
      'Carlos Lima (Reposição 24/11 • Prefeitura)'
    );
  });

  it('aplica destaque vermelho e fundo pastel por dia conforme mapa original', () => {
    const alunoRegular = makeAloc({ nome_aluno: 'Aluno Regular', modalidade: 'Normal', atributos: [] });
    const alunoPrefeitura = makeAloc({ nome_aluno: 'Aluno Pref', modalidade: 'Normal', atributos: ['Prefeitura'] });
    const alunoNovo = makeAloc({ nome_aluno: 'Aluno Novo', modalidade: 'Normal', atributos: ['Aluno Novo'], aluno_novo_inicio: '2026-11-20' });
    const alunoRobo = makeAloc({ nome_aluno: 'Aluno Robo', modalidade: 'Robótica', atributos: [] });
    const aluno1Aula = makeAloc({ nome_aluno: 'Bruno Henrique', modalidade: 'Normal', atributos: ['1 Aula'] });

    expect(isDestaqueVermelho(alunoRegular, '2026-11-27', 30)).toBe(false);
    expect(isDestaqueVermelho(alunoPrefeitura, '2026-11-27', 30)).toBe(true);
    expect(isDestaqueVermelho(alunoNovo, '2026-11-27', 30)).toBe(true);
    expect(isDestaqueVermelho(alunoRobo, '2026-11-27', 30)).toBe(true);
    expect(isDestaqueVermelho(aluno1Aula, '2026-11-27', 30)).toBe(true);

    expect(getDiaPastelBg('SEGUNDA')).toBe('#FCE5CD');
    expect(getDiaPastelBg('TERÇA')).toBe('#D9EAD3');
    expect(getDiaPastelBg('QUARTA')).toBe('#D0E0E3');
    expect(getDiaPastelBg('QUINTA')).toBe('#D9D2E9');
    expect(getDiaPastelBg('SEXTA')).toBe('#EAD1DC');
    expect(getDiaPastelBg('SÁBADO')).toBe('#FCE5CD');

    expect(getContrastTextColor('#F1C232')).toBe('#0F172A');
    expect(getContrastTextColor('#FF9900')).toBe('#0F172A');
    expect(getContrastTextColor('#674EA7')).toBe('#FFFFFF');
    expect(formatEducadorHeader('Amanda')).toBe('EDUCADORA: AMANDA');
    expect(formatEducadorHeader('Malone')).toBe('EDUCADOR: MALONE');
    expect(getEducadorBadgeStyle('Malone')).toEqual({ bg: '#34D399', text: '#052E16' });
    expect(getEducadorBadgeStyle('Pyetra')).toEqual({ bg: '#A64D79', text: '#FFFFFF' });
    expect(getSubtituloStyle('INGLÊS', 'Amanda')).toEqual({ bg: '#F472B6', text: '#0F172A' });
    expect(getSubtituloStyle('ROBÓTICA', 'Pyetra')).toEqual({ bg: '#A64D79', text: '#FFFFFF' });
    expect(getSubtituloStyle(null)).toEqual({ bg: '#F1F5F9', text: '#64748B' });
  });

  it('separa e recompoe horario e dispositivo de Aula Online sem perder observacoes', () => {
    expect(extractOnlineSlotInfo('19:00 | Celular')).toEqual({
      horario: '19:00',
      complemento: 'Celular',
    });
    expect(extractOnlineSlotInfo('8:00')).toEqual({
      horario: '08:00',
      complemento: '',
    });
    expect(extractOnlineSlotInfo('Notebook')).toEqual({
      horario: '',
      complemento: 'Notebook',
    });
    expect(composeOnlineObservacao('19:00', 'Celular')).toBe('19:00 | Celular');
    expect(composeOnlineObservacao('20:00', '')).toBe('20:00');
    expect(composeOnlineObservacao('', '')).toBeNull();
    expect(formatOnlineDayHeader('SEGUNDA')).toBe('SEGUNDA-FEIRA');
    expect(formatOnlineDayHeader('SÁBADO')).toBe('SÁBADO');

    const onlineAloc = makeAloc({
      nome_aluno: 'Vagner Soares',
      modalidade: 'Online',
      observacao: '19:00 | Celular',
    });
    expect(
      buildCellDisplaySummary(onlineAloc, '2026-11-27', 30, {
        hideOnlineModality: true,
        observacaoOverride: 'Celular',
      })
    ).toBe('Vagner Soares (Celular)');
  });
});
