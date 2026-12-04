import { describe, expect, it } from 'vitest';
import { ErroHttp } from '../../http/erros';
import { GeradorFalso } from '../../test/gerador-falso';
import { interpretarResposta, lerDocumentoSei, montarMensagens, type ContextoLeitura } from './leitura';

const ORGAOS = [
  { id: 1, nome: 'Ministério Público do Trabalho (MPT)' },
  { id: 2, nome: 'Tribunal Regional do Trabalho (TRT)' },
];

const TEXTO = `OFÍCIO Nº 123/2026-PRT6
Ministério Público do Trabalho
Assunto: Inspeção na Empresa Fictícia Ltda.
Processo nº 25000.012345/2026-11
Solicito resposta no prazo de 10 dias.
Documento assinado eletronicamente por Pessoa Fictícia, em 04/11/2026, às 10:21.`;

const contexto = (extra: Partial<ContextoLeitura> = {}): ContextoLeitura => ({
  hoje: '2026-11-10',
  demandantes: ORGAOS,
  unidade: 'VISAT/CEREST Recife',
  gerador: null,
  geradorVisao: null,
  ...extra,
});

const respostaIa = (campos: Record<string, unknown>) => `Aqui está:\n\`\`\`json\n${JSON.stringify(campos)}\n\`\`\``;

describe('interpretarResposta', () => {
  it('lê o JSON mesmo com cerca de código e texto em volta, e descarta valores inválidos', () => {
    const r = interpretarResposta(
      respostaIa({
        orgao: ' MPT ',
        dataDocumento: '04/11/2026',
        prazoDias: '15',
        prazoDiasUteis: 'true',
        assunto: 'null',
      }),
    );
    expect(r).toMatchObject({ orgao: 'MPT', dataDocumento: null, prazoDias: 15, prazoDiasUteis: true, assunto: null });
  });

  it('falha com mensagem legível quando não há JSON', () => {
    expect(() => interpretarResposta('Desculpe, não consegui.')).toThrow(/não deu para ler/);
  });
});

describe('montarMensagens', () => {
  it('lista os órgãos cadastrados e manda a imagem como parte da mensagem', () => {
    const [sistema, usuario] = montarMensagens(
      { fonte: 'imagem', imagem: 'data:image/png;base64,AAAA' },
      ORGAOS,
      'VISAT',
    );
    expect(sistema!.content).toMatch(/transcricao/);
    expect(usuario!.content).toEqual([
      { type: 'text', text: expect.stringContaining('Ministério Público do Trabalho (MPT)') },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,AAAA' } },
    ]);
  });
});

describe('lerDocumentoSei', () => {
  it('sem IA, lê o texto só pelas regras fixas e avisa', async () => {
    const leitura = await lerDocumentoSei({ fonte: 'texto', texto: TEXTO }, contexto());

    expect(leitura.usouIa).toBe(false);
    expect(leitura.campos).toEqual({
      demandanteId: 1,
      orgaoLido: 'Ministério Público do Trabalho (MPT)',
      processoSei: '25000.012345/2026-11',
      recebidaEm: '2026-11-04',
      prazo: '2026-11-14',
      tipoDocumento: 'Ofício',
      numeroDocumento: '123/2026-PRT6',
      assunto: '[Ofício 123/2026-PRT6] Inspeção na Empresa Fictícia Ltda.',
    });
    expect(leitura.avisos).toEqual([
      'A IA não está configurada: os campos foram lidos só pelas regras fixas. Confira com atenção.',
      'Órgão identificado por ser citado no documento: confira se é ele o remetente.',
    ]);
  });

  it('com IA: órgão, tipo e assunto vêm dela; processo e datas continuam pela regra fixa', async () => {
    const gerador = new GeradorFalso(
      respostaIa({
        orgao: 'MPT',
        tipoDocumento: 'OFICIO',
        numeroDocumento: '123/2026',
        assunto: 'Pede inspeção na Empresa Fictícia',
        processoSei: '99999.999999/2026-99',
        dataDocumento: '2026-11-01',
      }),
    );
    const leitura = await lerDocumentoSei({ fonte: 'pdf', texto: TEXTO }, contexto({ gerador }));

    expect(leitura).toMatchObject({ fonte: 'pdf', usouIa: true, avisos: [] });
    expect(leitura.campos).toMatchObject({
      demandanteId: 1,
      processoSei: '25000.012345/2026-11',
      recebidaEm: '2026-11-04',
      assunto: '[Ofício 123/2026] Pede inspeção na Empresa Fictícia',
    });
    expect(gerador.chamadas[0]![1]!.content).toContain('25000.012345/2026-11');
  });

  it('órgão que a IA leu e não está cadastrado vem como nome, para cadastrar um novo', async () => {
    const gerador = new GeradorFalso(respostaIa({ orgao: 'Sindicato dos Metalúrgicos', assunto: 'Denúncia' }));
    const leitura = await lerDocumentoSei({ fonte: 'texto', texto: TEXTO }, contexto({ gerador }));

    expect(leitura.campos).toMatchObject({ demandanteId: null, orgaoLido: 'Sindicato dos Metalúrgicos' });
    expect(leitura.avisos).toContain(
      'O órgão "Sindicato dos Metalúrgicos" não está cadastrado: confira o nome, que será cadastrado como novo ao criar a demanda.',
    );
  });

  it('se a IA falhar, a leitura de texto segue pelas regras fixas', async () => {
    const gerador = new GeradorFalso(new ErroHttp(429, 'O limite de uso do serviço de IA foi atingido.'));
    const leitura = await lerDocumentoSei({ fonte: 'texto', texto: TEXTO }, contexto({ gerador }));

    expect(leitura.usouIa).toBe(false);
    expect(leitura.campos.processoSei).toBe('25000.012345/2026-11');
    expect(leitura.avisos[0]).toMatch(/A IA não ajudou nesta leitura \(O limite de uso/);
  });

  it('prazo e data da IA completam o que a regra fixa não achou; data no futuro é descartada', async () => {
    const gerador = new GeradorFalso(respostaIa({ dataDocumento: '2026-12-25', prazoDias: 5, prazoDiasUteis: true }));
    const leitura = await lerDocumentoSei(
      { fonte: 'texto', texto: 'Texto sem datas nem prazo, só um pedido.' },
      contexto({ gerador }),
    );

    expect(leitura.campos.recebidaEm).toBeNull();
    // 5 dias úteis a partir de hoje (terça, 10/11/2026)
    expect(leitura.campos.prazo).toBe('2026-11-17');
    expect(leitura.avisos).toEqual(
      expect.arrayContaining([
        'A data lida no documento está no futuro e foi descartada: informe a data de recebimento.',
        'Número do processo SEI não encontrado no documento.',
        'Não foi possível identificar o órgão que enviou o documento: selecione-o.',
        'Assunto não identificado: escreva o assunto da demanda.',
      ]),
    );
    expect(leitura.campos.assunto).toBeNull();
  });

  it('imagem: usa o modelo de visão e aplica as regras fixas na transcrição', async () => {
    const geradorVisao = new GeradorFalso(respostaIa({ orgao: 'TRT', assunto: 'Audiência', transcricao: TEXTO }));
    const leitura = await lerDocumentoSei(
      { fonte: 'imagem', imagem: 'data:image/png;base64,AAAA' },
      contexto({ geradorVisao, gerador: new GeradorFalso('não deve ser usado') }),
    );

    expect(leitura).toMatchObject({ fonte: 'imagem', usouIa: true });
    expect(leitura.campos).toMatchObject({
      demandanteId: 2,
      processoSei: '25000.012345/2026-11',
      recebidaEm: '2026-11-04',
    });
  });

  it('imagem sem modelo de visão: 503 com a alternativa', async () => {
    await expect(
      lerDocumentoSei({ fonte: 'imagem', imagem: 'data:image/png;base64,AAAA' }, contexto()),
    ).rejects.toMatchObject({
      status: 503,
      message: expect.stringMatching(/Envie o PDF ou cole o texto/),
    });
  });
});
