import { describe, expect, it } from 'vitest';
import { criarDemandaSchema, ehRetornoDeEtapa, TAMANHO_MAXIMO_PROCESSO_SEI } from './demanda';

describe('ehRetornoDeEtapa', () => {
  it('identifica retorno quando o destino é uma etapa anterior na ordem do fluxo', () => {
    expect(ehRetornoDeEtapa('em_andamento', 'aberta')).toBe(true);
    expect(ehRetornoDeEtapa('concluida', 'em_andamento')).toBe(true);
    expect(ehRetornoDeEtapa('concluida', 'aberta')).toBe(true);
  });

  it('retorna false ao avançar de etapa', () => {
    expect(ehRetornoDeEtapa('aberta', 'em_andamento')).toBe(false);
    expect(ehRetornoDeEtapa('aberta', 'concluida')).toBe(false);
    expect(ehRetornoDeEtapa('em_andamento', 'concluida')).toBe(false);
  });

  it('retorna false para o mesmo status', () => {
    expect(ehRetornoDeEtapa('aberta', 'aberta')).toBe(false);
    expect(ehRetornoDeEtapa('em_andamento', 'em_andamento')).toBe(false);
    expect(ehRetornoDeEtapa('concluida', 'concluida')).toBe(false);
  });

  it('retorna false para status fora da ordem editável, como em_analise', () => {
    expect(ehRetornoDeEtapa('em_analise', 'aberta')).toBe(false);
    expect(ehRetornoDeEtapa('em_analise', 'em_andamento')).toBe(false);
    expect(ehRetornoDeEtapa('em_analise', 'concluida')).toBe(false);
    expect(ehRetornoDeEtapa('aberta', 'em_analise')).toBe(false);
    expect(ehRetornoDeEtapa('em_andamento', 'em_analise')).toBe(false);
    expect(ehRetornoDeEtapa('concluida', 'em_analise')).toBe(false);
    expect(ehRetornoDeEtapa('em_analise', 'em_analise')).toBe(false);
  });
});

describe('criarDemandaSchema: dados do SEI', () => {
  const base = { demandanteId: '1', assunto: 'Ofício do MPT' };

  it('aceita processo SEI e data de recebimento, sem espaços nas pontas', () => {
    const dados = criarDemandaSchema.parse({
      ...base,
      processoSei: ' 25000.012345/2026-11 ',
      recebidaEm: '2026-11-03',
    });
    expect(dados).toMatchObject({ processoSei: '25000.012345/2026-11', recebidaEm: '2026-11-03' });
  });

  it('campos vazios do formulário valem como não informados', () => {
    const dados = criarDemandaSchema.parse({ ...base, processoSei: '   ', recebidaEm: '' });
    expect(dados.processoSei).toBeUndefined();
    expect(dados.recebidaEm).toBeUndefined();
  });

  it('recusa data de recebimento inválida e processo longo demais', () => {
    const data = criarDemandaSchema.safeParse({ ...base, recebidaEm: '03/11/2026' });
    expect(data.success).toBe(false);
    expect(data.error?.issues[0]?.message).toBe('Data de recebimento inválida (use AAAA-MM-DD).');

    const processo = criarDemandaSchema.safeParse({
      ...base,
      processoSei: '1'.repeat(TAMANHO_MAXIMO_PROCESSO_SEI + 1),
    });
    expect(processo.success).toBe(false);
  });
});
