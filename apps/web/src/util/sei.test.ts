import { describe, expect, it } from 'vitest';
import type { LeituraDocumentoSei } from '@stante/shared';
import { aplicarLeitura, podeAnexar, tipoDeLeitura, type CamposNovaDemanda } from './sei';

const HOJE = '2026-11-10';

const vazio: CamposNovaDemanda = {
  demandanteId: '',
  outroNome: '',
  assunto: '',
  fiscalId: '7',
  prazo: '2026-12-10',
  processoSei: '',
  recebidaEm: '',
};

const leitura = (campos: Partial<LeituraDocumentoSei['campos']>): LeituraDocumentoSei => ({
  fonte: 'texto',
  usouIa: true,
  avisos: [],
  campos: {
    demandanteId: null,
    orgaoLido: null,
    processoSei: null,
    recebidaEm: null,
    prazo: null,
    tipoDocumento: null,
    numeroDocumento: null,
    assunto: null,
    ...campos,
  },
});

describe('aplicarLeitura', () => {
  it('preenche o que foi lido, mantém o fiscal e marca o que veio do documento', () => {
    const r = aplicarLeitura(
      vazio,
      leitura({
        demandanteId: 3,
        assunto: '[Ofício 1/2026] Inspeção',
        processoSei: '25000.000001/2026-11',
        recebidaEm: '2026-11-04',
        prazo: '2026-11-20',
      }),
      HOJE,
    );
    expect(r.campos).toEqual({
      ...vazio,
      demandanteId: '3',
      assunto: '[Ofício 1/2026] Inspeção',
      processoSei: '25000.000001/2026-11',
      recebidaEm: '2026-11-04',
      prazo: '2026-11-20',
    });
    expect(r.preenchidos).toEqual(['demandanteId', 'assunto', 'processoSei', 'recebidaEm', 'prazo']);
    expect(r.prazoDoDocumento).toBe(true);
  });

  it('órgão não cadastrado vai como "Outro", com o nome lido', () => {
    const r = aplicarLeitura(vazio, leitura({ orgaoLido: 'Sindicato Fictício' }), HOJE);
    expect(r.campos).toMatchObject({ demandanteId: 'outro', outroNome: 'Sindicato Fictício' });
  });

  it('sem prazo no documento, aplica o padrão a partir do recebimento (ou de hoje)', () => {
    const comRecebimento = aplicarLeitura(vazio, leitura({ recebidaEm: '2026-11-04' }), HOJE);
    expect(comRecebimento.campos.prazo).toBe('2026-12-04');
    expect(comRecebimento.prazoDoDocumento).toBe(false);

    expect(aplicarLeitura(vazio, leitura({}), HOJE).campos.prazo).toBe('2026-12-10');
  });

  it('não apaga o que a pessoa já tinha escrito quando o documento não traz o campo', () => {
    const preenchido = { ...vazio, demandanteId: '5', assunto: 'Escrito à mão', processoSei: '123' };
    const r = aplicarLeitura(preenchido, leitura({}), HOJE);
    expect(r.campos).toMatchObject({ demandanteId: '5', assunto: 'Escrito à mão', processoSei: '123' });
    expect(r.preenchidos).toEqual([]);
  });

  it('ao ler outro documento, limpa o que veio da leitura anterior e não foi mexido', () => {
    const primeira = aplicarLeitura(vazio, leitura({ demandanteId: 3, processoSei: '111', assunto: 'Primeiro' }), HOJE);
    // A pessoa corrigiu o assunto à mão: ele deixa de ser "da leitura" e fica
    const editado = { ...primeira.campos, assunto: 'Corrigido à mão' };
    const restantes = primeira.preenchidos.filter((campo) => campo !== 'assunto');

    const segunda = aplicarLeitura(editado, leitura({ orgaoLido: 'Sindicato Fictício' }), HOJE, restantes);
    expect(segunda.campos).toMatchObject({
      demandanteId: 'outro',
      outroNome: 'Sindicato Fictício',
      processoSei: '',
      assunto: 'Corrigido à mão',
    });
  });
});

describe('arquivos do SEI', () => {
  it('reconhece o que pode ser lido', () => {
    expect(tipoDeLeitura({ name: 'oficio.pdf', type: 'application/pdf' })).toBe('pdf');
    expect(tipoDeLeitura({ name: 'print.webp', type: 'image/webp' })).toBe('imagem');
    expect(tipoDeLeitura({ name: 'foto.JPG', type: '' })).toBe('imagem');
    expect(tipoDeLeitura({ name: 'planilha.csv', type: 'text/csv' })).toBeNull();
  });

  it('só anexa os tipos que a API aceita como anexo', () => {
    expect(podeAnexar({ name: 'print.png', type: 'image/png' })).toBe(true);
    expect(podeAnexar({ name: 'oficio.pdf', type: '' })).toBe(true);
    expect(podeAnexar({ name: 'print.webp', type: 'image/webp' })).toBe(false);
  });
});
