import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app';
import { prisma } from '../../db';
import { GeradorFalso } from '../../test/gerador-falso';
import { criarDemanda, criarDemandante, criarUsuarioComSessao, data, limparBanco } from '../../test/fixtures';
import { pdfComTexto } from '../../test/pdf';

const LEITURA = '/api/demandas/sei/leitura';

const LINHAS = [
  'OFICIO N 77/2026-PRT6',
  'Ministerio Publico do Trabalho',
  'Assunto: Inspecao na Empresa Ficticia Ltda.',
  'Processo n 25000.000077/2026-11',
  'Solicito resposta no prazo de 10 dias.',
  'Documento assinado eletronicamente por Pessoa Ficticia, em 02/11/2026, as 10:21.',
];
const TEXTO = LINHAS.join('\n');

const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(64)]);

/** Sem IA de verdade: sem geradores, ou com falsos. */
const appSemIa = createApp({ gerador: null, geradorVisao: null });

beforeEach(limparBanco);
afterAll(() => prisma.$disconnect());

describe('permissões', () => {
  it('exige login e só o gestor lê documentos', async () => {
    await request(appSemIa).post(LEITURA).send({ texto: TEXTO }).expect(401);

    for (const perfil of ['inspetor', 'representante'] as const) {
      const { cookie } = await criarUsuarioComSessao(perfil);
      const res = await request(appSemIa).post(LEITURA).set('Cookie', cookie).send({ texto: TEXTO });
      expect(res.status).toBe(403);
      await request(appSemIa).get('/api/demandas/sei/configuracao').set('Cookie', cookie).expect(403);
    }
  });
});

describe('GET /api/demandas/sei/configuracao', () => {
  it('diz se a IA e a leitura de imagens estão disponíveis', async () => {
    const { cookie } = await criarUsuarioComSessao('gestor');
    const semIa = await request(appSemIa).get('/api/demandas/sei/configuracao').set('Cookie', cookie);
    expect(semIa.body).toEqual({ iaDisponivel: false, leImagens: false });

    const comIa = createApp({ gerador: new GeradorFalso('{}'), geradorVisao: new GeradorFalso('{}') });
    const res = await request(comIa).get('/api/demandas/sei/configuracao').set('Cookie', cookie);
    expect(res.body).toEqual({ iaDisponivel: true, leImagens: true });
  });
});

describe('POST /api/demandas/sei/leitura', () => {
  it('lê texto colado e reconhece o órgão cadastrado, sem gravar nada', async () => {
    const { cookie } = await criarUsuarioComSessao('gestor');
    const mpt = await criarDemandante('Ministério Público do Trabalho (MPT)');

    const res = await request(appSemIa).post(LEITURA).set('Cookie', cookie).field('texto', TEXTO);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      fonte: 'texto',
      usouIa: false,
      campos: {
        demandanteId: mpt.id,
        processoSei: '25000.000077/2026-11',
        recebidaEm: '2026-11-02',
        prazo: '2026-11-12',
        assunto: '[Ofício 77/2026-PRT6] Inspecao na Empresa Ficticia Ltda.',
      },
    });
    expect(await prisma.demanda.count()).toBe(0);
  });

  it('lê o texto de um PDF e manda para a IA', async () => {
    const { cookie } = await criarUsuarioComSessao('gestor');
    const gerador = new GeradorFalso(JSON.stringify({ orgao: 'Sindicato Fictício', assunto: 'Pede vistoria' }));
    const app = createApp({ gerador, geradorVisao: null });

    const res = await request(app)
      .post(LEITURA)
      .set('Cookie', cookie)
      .attach('arquivo', pdfComTexto(LINHAS), { filename: 'oficio.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      fonte: 'pdf',
      usouIa: true,
      campos: { demandanteId: null, orgaoLido: 'Sindicato Fictício', processoSei: '25000.000077/2026-11' },
    });
    // O texto extraído do PDF foi o que a IA recebeu
    expect(gerador.chamadas[0]![1]!.content).toContain('25000.000077/2026-11');
  });

  it('PDF digitalizado (sem texto) vai como imagem para o modelo de visão', async () => {
    const { cookie } = await criarUsuarioComSessao('gestor');
    const geradorVisao = new GeradorFalso(JSON.stringify({ assunto: 'Lido da imagem', transcricao: TEXTO }));
    const app = createApp({ gerador: null, geradorVisao });

    const res = await request(app).post(LEITURA).set('Cookie', cookie).attach('arquivo', pdfComTexto(), 'scan.pdf');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ fonte: 'pdf', usouIa: true, campos: { recebidaEm: '2026-11-02' } });
    const conteudo = geradorVisao.chamadas[0]![1]!.content as { type: string; image_url?: { url: string } }[];
    expect(conteudo[1]!.image_url!.url).toMatch(/^data:image\/png;base64,/);
  });

  it('PDF digitalizado sem IA: 422 pedindo o texto', async () => {
    const { cookie } = await criarUsuarioComSessao('gestor');
    const res = await request(appSemIa)
      .post(LEITURA)
      .set('Cookie', cookie)
      .attach('arquivo', pdfComTexto(), 'scan.pdf');
    expect(res.status).toBe(422);
    expect(res.body.erro).toMatch(/digitalização/);
  });

  it('lê um print com o modelo de visão', async () => {
    const { cookie } = await criarUsuarioComSessao('gestor');
    const geradorVisao = new GeradorFalso(JSON.stringify({ orgao: 'MPT', transcricao: TEXTO }));
    await criarDemandante('Ministério Público do Trabalho (MPT)');
    const app = createApp({ gerador: null, geradorVisao });

    const res = await request(app).post(LEITURA).set('Cookie', cookie).attach('arquivo', PNG, 'print.png');

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ fonte: 'imagem', campos: { processoSei: '25000.000077/2026-11' } });
    const conteudo = geradorVisao.chamadas[0]![1]!.content as { type: string; image_url?: { url: string } }[];
    expect(conteudo[1]!.image_url!.url).toBe(`data:image/png;base64,${PNG.toString('base64')}`);
  });

  it('print sem IA configurada: 503 com a alternativa', async () => {
    const { cookie } = await criarUsuarioComSessao('gestor');
    const res = await request(appSemIa).post(LEITURA).set('Cookie', cookie).attach('arquivo', PNG, 'print.png');
    expect(res.status).toBe(503);
    expect(res.body.erro).toMatch(/Envie o PDF ou cole o texto/);
  });

  it('avisa quando o processo lido já tem demanda', async () => {
    const { cookie } = await criarUsuarioComSessao('gestor');
    const orgao = await criarDemandante();
    const existente = await criarDemanda({
      demandanteId: orgao.id,
      assunto: 'Já cadastrada',
      prazo: data('2026-12-01'),
      processoSei: '25000.000077/2026-11',
    });

    const res = await request(appSemIa).post(LEITURA).set('Cookie', cookie).send({ texto: TEXTO });

    expect(res.status).toBe(200);
    expect(res.body.avisos[0]).toBe(
      `Já existe a demanda DEM-${String(existente.id).padStart(4, '0')} com o processo SEI 25000.000077/2026-11. Confira antes de criar outra.`,
    );
  });

  it.each([
    ['nada enviado', (r: request.Test) => r.send({}), 400, /Envie o print ou o PDF/],
    ['texto curto demais', (r: request.Test) => r.send({ texto: 'oi' }), 400, /curto demais/],
    [
      'arquivo e texto juntos',
      (r: request.Test) => r.field('texto', TEXTO).attach('arquivo', PNG, 'print.png'),
      400,
      /não os dois/,
    ],
    [
      'arquivo de tipo não aceito (nome forjado)',
      (r: request.Test) => r.attach('arquivo', Buffer.from('#!/bin/sh\necho oi'), 'falso.pdf'),
      400,
      /Tipo de arquivo não aceito/,
    ],
    [
      'imagem grande demais para a IA',
      (r: request.Test) => r.attach('arquivo', Buffer.concat([PNG, Buffer.alloc(3 * 1024 * 1024)]), 'grande.png'),
      413,
      /no máximo 3 MB/,
    ],
    [
      'PDF corrompido',
      (r: request.Test) => r.attach('arquivo', Buffer.from('%PDF-1.4\nlixo sem estrutura'), 'quebrado.pdf'),
      400,
      /Não foi possível ler este PDF/,
    ],
  ])('recusa %s', async (_nome, montar, status, mensagem) => {
    const { cookie } = await criarUsuarioComSessao('gestor');
    const app = createApp({ gerador: null, geradorVisao: new GeradorFalso('{}') });
    const res = await montar(request(app).post(LEITURA).set('Cookie', cookie));
    expect(res.status).toBe(status);
    expect(res.body.erro).toMatch(mensagem);
  });
});
