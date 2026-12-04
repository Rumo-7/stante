import { hojeNoFuso, numeroDemanda, TAMANHO_MAXIMO_TEXTO_SEI } from '@stante/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { exigirLogin, exigirPerfil } from '../../auth/middleware';
import { prisma } from '../../db';
import { env } from '../../env';
import { ErroHttp } from '../../http/erros';
import type { GeradorDeTexto } from '../relatorios/gerador';
import { lerDocumentoSei, type EntradaLeitura } from './leitura';
import { imagemDaPrimeiraPagina, textoDoPdf } from './pdf';

const TAMANHO_MAXIMO_ARQUIVO = 10 * 1024 * 1024;
// A imagem vai para a IA em base64 (um terço maior), e o serviço limita o tamanho do pedido
const TAMANHO_MAXIMO_IMAGEM = 3 * 1024 * 1024;
// Abaixo disso, o "texto" de um PDF é só ruído: é uma digitalização
const TEXTO_MINIMO = 30;

const multerLeitura = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: TAMANHO_MAXIMO_ARQUIVO, files: 1, fieldSize: TAMANHO_MAXIMO_TEXTO_SEI * 4 },
});

function receberDocumento(req: Request, res: Response, next: NextFunction) {
  if (!req.is('multipart/form-data')) return next();
  multerLeitura.single('arquivo')(req, res, (erro: unknown) => {
    if (!erro) return next();
    if (erro instanceof multer.MulterError) {
      if (erro.code === 'LIMIT_FILE_SIZE') return next(new ErroHttp(413, 'O arquivo pode ter no máximo 10 MB.'));
      if (erro.code === 'LIMIT_FIELD_VALUE') return next(new ErroHttp(413, 'O texto colado é longo demais.'));
      return next(new ErroHttp(400, 'Envie um único arquivo no campo "arquivo".'));
    }
    next(erro);
  });
}

type TipoDocumento = { tipo: 'pdf' } | { tipo: 'imagem'; mimeType: string };

/** Tipo pelos primeiros bytes: o nome e o mimetype enviados pelo navegador podem ser qualquer coisa. */
function detectarTipo(conteudo: Buffer): TipoDocumento | null {
  if (conteudo.subarray(0, 5).toString('latin1') === '%PDF-') return { tipo: 'pdf' };
  if (conteudo.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
    return { tipo: 'imagem', mimeType: 'image/png' };
  if (conteudo.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return { tipo: 'imagem', mimeType: 'image/jpeg' };
  if (conteudo.subarray(0, 4).toString('latin1') === 'RIFF' && conteudo.subarray(8, 12).toString('latin1') === 'WEBP') {
    return { tipo: 'imagem', mimeType: 'image/webp' };
  }
  return null;
}

/** Transforma o que chegou (arquivo ou texto colado) no que a leitura entende. */
async function entradaDaRequisicao(req: Request, temVisao: boolean): Promise<EntradaLeitura> {
  const arquivo = req.file;
  const texto = typeof req.body?.texto === 'string' ? req.body.texto.trim() : '';

  if (arquivo && texto) throw new ErroHttp(400, 'Envie o arquivo ou o texto do documento, não os dois.');

  if (texto) {
    if (texto.length > TAMANHO_MAXIMO_TEXTO_SEI) throw new ErroHttp(413, 'O texto colado é longo demais.');
    if (texto.length < TEXTO_MINIMO) throw new ErroHttp(400, 'O texto colado é curto demais para ser um documento.');
    return { fonte: 'texto', texto };
  }

  if (!arquivo) throw new ErroHttp(400, 'Envie o print ou o PDF do documento, ou cole o texto dele.');

  const tipo = detectarTipo(arquivo.buffer);
  if (!tipo) throw new ErroHttp(400, 'Tipo de arquivo não aceito. Envie um print (PNG, JPG ou WEBP) ou um PDF.');

  if (tipo.tipo === 'imagem') {
    if (arquivo.size > TAMANHO_MAXIMO_IMAGEM) {
      throw new ErroHttp(413, 'A imagem pode ter no máximo 3 MB. Recorte o print ou envie o PDF do documento.');
    }
    return { fonte: 'imagem', imagem: `data:${tipo.mimeType};base64,${arquivo.buffer.toString('base64')}` };
  }

  const textoDoArquivo = (await textoDoPdf(arquivo.buffer)).trim();
  if (textoDoArquivo.replace(/\s+/g, '').length >= TEXTO_MINIMO) return { fonte: 'pdf', texto: textoDoArquivo };

  // PDF digitalizado (só imagem): a primeira página vai para o modelo de visão
  if (!temVisao) {
    throw new ErroHttp(
      422,
      'Este PDF é uma digitalização, sem texto. Para lê-lo é preciso a IA, que não está configurada: cole o texto do documento.',
    );
  }
  return { fonte: 'pdf', imagem: await imagemDaPrimeiraPagina(arquivo.buffer) };
}

interface OpcoesSei {
  gerador: GeradorDeTexto | null;
  geradorVisao: GeradorDeTexto | null;
}

/** Recebe os geradores prontos: nos testes entram falsos, sem rede e sem chave. */
export function criarSeiRouter({ gerador, geradorVisao }: OpcoesSei): Router {
  const router = Router();
  // Só o gestor: é quem recebe as demandas do SEI (UH6)
  router.use(exigirLogin, exigirPerfil('gestor'));

  // Cada leitura pode ser uma chamada ao serviço de IA (plano com limite): o limite é por pessoa
  const limitarLeituras = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    keyGenerator: (req) => `usuario-${req.usuario?.id ?? 'anonimo'}`,
    message: { erro: 'Muitas leituras em pouco tempo. Aguarde alguns minutos.' },
  });

  router.get('/configuracao', (_req, res) => {
    res.json({ iaDisponivel: gerador !== null, leImagens: geradorVisao !== null });
  });

  /** Lê o documento e devolve os campos sugeridos. Não grava nada. */
  router.post('/leitura', limitarLeituras, receberDocumento, async (req, res) => {
    const entrada = await entradaDaRequisicao(req, geradorVisao !== null);
    const demandantes = await prisma.demandante.findMany({
      select: { id: true, nome: true },
      orderBy: { nome: 'asc' },
    });

    const leitura = await lerDocumentoSei(entrada, {
      hoje: hojeNoFuso(env.TZ_NEGOCIO),
      demandantes,
      unidade: env.UNIDADE_NOME,
      gerador,
      geradorVisao,
    });

    const processo = leitura.campos.processoSei;
    if (processo) {
      const existente = await prisma.demanda.findUnique({ where: { processoSei: processo }, select: { id: true } });
      if (existente) {
        leitura.avisos.unshift(
          `Já existe a demanda ${numeroDemanda(existente.id)} com o processo SEI ${processo}. Confira antes de criar outra.`,
        );
      }
    }

    res.json(leitura);
  });

  return router;
}
