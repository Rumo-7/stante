import { describe, expect, it } from 'vitest';
import {
  adicionarDiasUteis,
  encontrarAssuntoRotulado,
  encontrarDataDoDocumento,
  encontrarOrgaoNoTexto,
  encontrarPrazo,
  encontrarProcessoSei,
  encontrarTipoENumero,
  grafiaDoTipo,
} from './extracao';

// Documento fictício, no formato de um ofício exportado do SEI
const OFICIO = `
MINISTÉRIO PÚBLICO DO TRABALHO
Procuradoria Regional do Trabalho da 6ª Região

OFÍCIO Nº 123/2026-PRT6/GAB
Recife, 3 de novembro de 2026.

À VISAT/CEREST Recife

Assunto: Solicitação de inspeção nas condições de trabalho da Empresa Fictícia Ltda.

Referência: Processo nº 25000.012345/2026-11

Senhora Gestora,
Solicito inspeção no estabelecimento, no prazo de 15 (quinze) dias, com envio de relatório.

Documento assinado eletronicamente por Pessoa Fictícia, Procuradora, em 04/11/2026, às 10:21, conforme horário oficial de Brasília.
`;

describe('encontrarProcessoSei', () => {
  it('acha o processo rotulado', () => {
    expect(encontrarProcessoSei(OFICIO)).toBe('25000.012345/2026-11');
    expect(encontrarProcessoSei('Processo SEI 6012345.000123/2026-07 em andamento')).toBe('6012345.000123/2026-07');
    expect(encontrarProcessoSei('NUP: 25000.000001/2026-01')).toBe('25000.000001/2026-01');
  });

  it('sem rótulo, aceita só o formato do NUP', () => {
    expect(encontrarProcessoSei('Conforme 25000.000777/2026-31, segue.')).toBe('25000.000777/2026-31');
    expect(encontrarProcessoSei('Telefone 3355-1234, CEP 50.000-000')).toBeNull();
  });
});

describe('encontrarDataDoDocumento', () => {
  it('prefere a data da assinatura eletrônica do SEI', () => {
    expect(encontrarDataDoDocumento(OFICIO)).toBe('2026-11-04');
  });

  it('sem assinatura, usa a data por extenso', () => {
    expect(encontrarDataDoDocumento('Recife, 3 de novembro de 2026.')).toBe('2026-11-03');
    expect(encontrarDataDoDocumento('Recife, 1º de março de 2026.')).toBe('2026-03-01');
  });

  it('devolve null sem data reconhecível ou com data impossível', () => {
    expect(encontrarDataDoDocumento('Sem data aqui')).toBeNull();
    expect(encontrarDataDoDocumento('Recife, 31 de fevereiro de 2026.')).toBeNull();
  });
});

describe('encontrarPrazo', () => {
  it('conta dias corridos a partir da base', () => {
    expect(encontrarPrazo(OFICIO, '2026-11-04')).toEqual({ prazo: '2026-11-19' });
  });

  it('conta dias úteis pulando fins de semana e avisa sobre feriados', () => {
    // 2026-11-06 é sexta-feira: 3 dias úteis caem na quarta seguinte
    const lido = encontrarPrazo('no prazo de 3 (três) dias úteis', '2026-11-06');
    expect(lido?.prazo).toBe('2026-11-11');
    expect(lido?.aviso).toMatch(/feriados/);
  });

  it('uma data limite explícita vale mais que a quantidade de dias', () => {
    expect(encontrarPrazo('responder no prazo de 10 dias, até 20/11/2026', '2026-11-04')).toEqual({
      prazo: '2026-11-20',
    });
    expect(encontrarPrazo('até o dia 5 de dezembro de 2026', '2026-11-04')).toEqual({ prazo: '2026-12-05' });
  });

  it('ignora data limite anterior à base e textos sem prazo', () => {
    expect(encontrarPrazo('até 01/01/2020', '2026-11-04')).toBeNull();
    expect(encontrarPrazo('Encaminho para conhecimento.', '2026-11-04')).toBeNull();
  });
});

describe('adicionarDiasUteis', () => {
  it('não conta sábado nem domingo', () => {
    expect(adicionarDiasUteis('2026-11-06', 1)).toBe('2026-11-09');
    expect(adicionarDiasUteis('2026-11-09', 5)).toBe('2026-11-16');
  });
});

describe('encontrarTipoENumero', () => {
  it('lê o tipo com a grafia padrão e o número completo', () => {
    expect(encontrarTipoENumero(OFICIO)).toEqual({ tipo: 'Ofício', numero: '123/2026-PRT6/GAB' });
    expect(encontrarTipoENumero('MEMORANDO CIRCULAR N. 7/2026.')).toEqual({
      tipo: 'Memorando Circular',
      numero: '7/2026',
    });
    expect(encontrarTipoENumero('Requisicao numero 45/2026')).toEqual({ tipo: 'Requisição', numero: '45/2026' });
  });

  it('devolve null sem tipo seguido de número', () => {
    expect(encontrarTipoENumero('Encaminho o ofício anexo.')).toBeNull();
  });

  it('padroniza a grafia de tipos conhecidos e mantém os outros', () => {
    expect(grafiaDoTipo('OFICIO')).toBe('Ofício');
    expect(grafiaDoTipo('  Carta  ')).toBe('Carta');
  });
});

describe('encontrarAssuntoRotulado', () => {
  it('lê a linha "Assunto:"', () => {
    expect(encontrarAssuntoRotulado(OFICIO)).toBe(
      'Solicitação de inspeção nas condições de trabalho da Empresa Fictícia Ltda.',
    );
    expect(encontrarAssuntoRotulado('Sem rótulo')).toBeNull();
  });
});

describe('encontrarOrgaoNoTexto', () => {
  const orgaos = [
    { id: 1, nome: 'Tribunal Regional do Trabalho (TRT)' },
    { id: 2, nome: 'Ministério Público do Trabalho (MPT)' },
    { id: 3, nome: 'Sindicato dos Comerciários' },
  ];

  it('acha o órgão cadastrado que aparece primeiro, pelo nome ou pela sigla', () => {
    expect(encontrarOrgaoNoTexto(OFICIO, orgaos)?.id).toBe(2);
    expect(encontrarOrgaoNoTexto('Ofício do MPT, com cópia ao TRT', orgaos)?.id).toBe(2);
  });

  it('não confunde parte de palavra com sigla e devolve null sem órgão cadastrado', () => {
    expect(encontrarOrgaoNoTexto('Ofício da TRTX Engenharia', orgaos)).toBeNull();
    expect(encontrarOrgaoNoTexto('Ofício da Prefeitura de Olinda', orgaos)).toBeNull();
  });
});
