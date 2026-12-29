import { describe, expect, it } from 'vitest';
import {
  buildWhatsAppUrl,
  calcularResumoDashboardPedagogico,
  classificarFilaPedagogica,
  detectarCidadesExternas,
  gerarMensagemWhatsApp,
  isUltimaSemanaDoMes,
} from '@/lib/domain/dashboard-pedagogico-rules';
import type { Alocacao, FaltaRegistro, FichaContatoResumo, Sala, Turno } from '@/types/sala';

const makeFalta = (overrides: Partial<FaltaRegistro>): FaltaRegistro => ({
  id: 'f-1',
  mes_ano: '2026-12',
  nome_aluno: 'Aluno Teste',
  data_falta: '2026-12-10',
  educador: 'Malone',
  motivo: null,
  historico_lancado: false,
  reposicao_alocacao_id: null,
  reposicao_data: null,
  reposicao_compareceu: null,
  ...overrides,
});

describe('dashboard-pedagogico-rules', () => {
  it('prioriza no_show > financeiro > coordenacao > educador e ignora recuperados', () => {
    const faltas: FaltaRegistro[] = [
      makeFalta({ id: 'ok', nome_aluno: 'Recuperado', reposicao_compareceu: true }),
      makeFalta({ id: 'ed', nome_aluno: 'Primeira Falta', data_falta: '2026-12-14' }),
      makeFalta({
        id: 'coord1',
        nome_aluno: 'Reincidente',
        data_falta: '2026-12-05',
      }),
      makeFalta({
        id: 'coord2',
        nome_aluno: 'Reincidente',
        data_falta: '2026-12-12',
      }),
      makeFalta({
        id: 'fin',
        nome_aluno: 'Inadimplente',
        encaminhamento: 'financeiro',
      }),
      makeFalta({
        id: 'ns',
        nome_aluno: 'Faltou Reposicao',
        reposicao_data: '2026-12-11',
        reposicao_compareceu: false,
      }),
      makeFalta({
        id: 'venc',
        nome_aluno: 'Reposicao Vencida',
        reposicao_data: '2026-12-12',
        reposicao_compareceu: null,
      }),
    ];

    const fila = classificarFilaPedagogica({
      faltas,
      alocacoes: [],
      fichasPorNome: new Map(),
      hojeISO: '2026-12-15',
      alertaAtencao: 2,
    });

    expect(fila.some((i) => i.falta.id === 'ok')).toBe(false);
    expect(fila.map((i) => i.falta.id)).toEqual([
      'ns',
      'venc',
      'fin',
      'coord1',
      'coord2',
      'ed',
    ]);
    expect(fila[0].prioridade).toBe('no_show');
    expect(fila[1].prioridade).toBe('no_show');
    expect(fila[2].prioridade).toBe('financeiro');
    expect(fila[3].prioridade).toBe('coordenacao');
    expect(fila[5].prioridade).toBe('educador');
  });

  it('detecta aluno de outra cidade no Mapa e sugere Aula Online', () => {
    const alocacoes: Alocacao[] = [
      {
        id: 'a-1',
        turno_id: 't-1',
        linha: 1,
        tipo_celula: 'aluno',
        nome_aluno: 'Carlos Silva',
        modalidade: 'Normal',
        atributos: ['Nova Aliança'],
        observacao: null,
        data_reposicao: null,
        reposicao_status: null,
        aluno_novo_inicio: null,
        aluno_novo_expira_em: null,
      },
    ];

    const cidades = detectarCidadesExternas('carlos silva', alocacoes);
    expect(cidades).toEqual(['Nova Aliança']);

    const fila = classificarFilaPedagogica({
      faltas: [makeFalta({ nome_aluno: 'Carlos Silva' })],
      alocacoes,
      fichasPorNome: new Map(),
      hojeISO: '2026-12-15',
    });

    expect(fila[0].sugerirOnline).toBe(true);
    expect(fila[0].cenarioSugerido).toBe('outra_cidade_online');
  });

  it('identifica Sprint da Última Semana apenas nos últimos 7 dias do mês atual', () => {
    expect(isUltimaSemanaDoMes('2026-12-15', '2026-12')).toEqual({
      ativo: false,
      diasRestantes: 16,
    });
    expect(isUltimaSemanaDoMes('2026-12-26', '2026-12')).toEqual({
      ativo: true,
      diasRestantes: 5,
    });
    expect(isUltimaSemanaDoMes('2026-12-26', '2026-11')).toEqual({
      ativo: false,
      diasRestantes: 0,
    });
  });

  it('sanitiza telefone brasileiro e gera link wa.me sem inventar número ausente', () => {
    const msg = gerarMensagemWhatsApp('outra_cidade_online', {
      nomeAluno: 'Ana Clara',
      cidade: 'Cedral',
    });
    expect(msg).toContain('Oi, Ana!');
    expect(msg).toContain('Cedral');
    expect(msg).toContain('Aula Online');

    expect(buildWhatsAppUrl('(17) 99123-4567')).toBe('https://wa.me/5517991234567');
    expect(buildWhatsAppUrl('(17) 99123-4567', msg)).toMatch(
      /^https:\/\/wa\.me\/5517991234567\?text=/
    );
    expect(buildWhatsAppUrl(null, msg)).toBeNull();
    expect(buildWhatsAppUrl('123', msg)).toBeNull();
  });

  it('calcula Cohort 90d, Renovações próximas e vagas por sala', () => {
    const salas: Sala[] = [
      { id: 's1', nome: 'Sala Dinâmico', tipo: 'grade', capacidade_padrao: 16, ordem: 1, ativa: true },
      { id: 's2', nome: 'Aula Online', tipo: 'online', capacidade_padrao: 12, ordem: 2, ativa: true },
    ];
    const turnos: Turno[] = [
      {
        id: 't1',
        sala_id: 's2',
        dia_semana: 'QUARTA',
        horario: '14:00',
        subtitulo: null,
        educador: 'Malone',
        capacidade: 12,
        bloco_ordem: 1,
        ordem: 1,
        ativo: true,
      },
    ];
    const fichas: FichaContatoResumo[] = [
      {
        nome: 'Aluno Novo',
        telefone: '17999998888',
        data_inicio_curso: '2026-11-01',
        data_termino_curso: '2027-06-01',
      },
      {
        nome: 'Concluinte Logo',
        telefone: null,
        data_inicio_curso: '2025-01-10',
        data_termino_curso: '2027-01-10',
      },
    ];

    const resumo = calcularResumoDashboardPedagogico({
      mesAno: '2026-12',
      hojeISO: '2026-12-15',
      faltas: [makeFalta({ nome_aluno: 'Aluno Novo', data_falta: '2026-12-14' })],
      salas,
      turnos,
      alocacoes: [],
      fichas,
    });

    expect(resumo.cohort90d).toHaveLength(1);
    expect(resumo.cohort90d[0].nome_aluno).toBe('Aluno Novo');
    expect(resumo.renovacoesProximas).toHaveLength(1);
    expect(resumo.renovacoesProximas[0].nome_aluno).toBe('Concluinte Logo');
    expect(resumo.vagasPorSala.find((v) => v.tipo === 'online')?.vagasLivres).toBe(12);
  });
});
