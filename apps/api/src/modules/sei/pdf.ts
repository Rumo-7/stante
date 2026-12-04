import { PDFParse } from 'pdf-parse';
import { ErroHttp } from '../../http/erros';

// O cabeçalho, o assunto e o prazo de um ofício ficam nas primeiras páginas
const PAGINAS_LIDAS = 5;

const MSG_PDF_ILEGIVEL = 'Não foi possível ler este PDF. Envie um print do documento ou cole o texto.';

async function comPdf<T>(conteudo: Buffer, usar: (pdf: PDFParse) => Promise<T>): Promise<T> {
  const pdf = new PDFParse({ data: new Uint8Array(conteudo) });
  try {
    return await usar(pdf);
  } catch (erro) {
    // PDF corrompido ou protegido por senha: o detalhe vai para o log, a pessoa recebe a alternativa
    console.error('Falha ao ler PDF:', erro instanceof Error ? erro.name : 'erro desconhecido');
    throw new ErroHttp(400, MSG_PDF_ILEGIVEL);
  } finally {
    await pdf.destroy().catch(() => undefined);
  }
}

/** Texto das primeiras páginas. Documentos gerados no SEI têm texto; digitalizações, não. */
export function textoDoPdf(conteudo: Buffer): Promise<string> {
  return comPdf(conteudo, async (pdf) => (await pdf.getText({ first: PAGINAS_LIDAS })).text);
}

/** A primeira página como imagem PNG (data URL), para a IA ler um PDF digitalizado. */
export function imagemDaPrimeiraPagina(conteudo: Buffer): Promise<string> {
  return comPdf(conteudo, async (pdf) => {
    const resultado = await pdf.getScreenshot({ first: 1, scale: 1.5, imageDataUrl: true, imageBuffer: false });
    const dataUrl = resultado.pages[0]?.dataUrl;
    if (!dataUrl) throw new Error('PDF sem páginas');
    return dataUrl;
  });
}
